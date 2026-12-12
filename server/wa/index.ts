// WhatsApp for GyManager, built on mcpunified-whatsapp (github.com/cakephp2/mcpunified-whatsapp) with MCPUnified as the
// WhatsApp provider.
//
// Connection (set in the app: WhatsApp → Rappels automatiques → Connexion WhatsApp; or in the server's .env, which wins):
//   MCPUNIFIED_API_KEY          the MCPUnified API key (none = "not connected": nothing is sent)
//   MCPUNIFIED_WEBHOOK_SECRET   the webhook signing secret from MCPUnified → Settings (the webhook refuses events without it)
//   WA_PUBLIC_ORIGIN            the app's public address, e.g. https://gym.example.com
// Other environment variables:
//   WA_BRAND_NAME               optional, the name in messages (default "Fitness Center")
//   ANTHROPIC_API_KEY           optional, turns on the library's AI agent screen
//
// Mounted routes:
//   POST /api/wa/chats | /marketing | /media | /alerts   the library's admin API (admins only)
//   GET  /api/wa/file/<name>                             files of templates / AI rules
//   POST /api/wa/webhook                                 MCPUnified webhook (set this URL in MCPUnified → Settings)
import type { Express, Request as ExpressRequest, Response as ExpressResponse } from "express";
import crypto from "crypto";
import path from "path";
import { readFile } from "fs/promises";
import jwt from "jsonwebtoken";
import {
  createWa, createPostgresDatabase, postgresStorage, applySchema, startWaTicker, onInbound, runWithHost,
  type WaHost, type WaContacts, type WaContactCard, type ContactRecord,
} from "mcpunified-whatsapp/server";
import { pool } from "../db";
import { createMcpUnifiedProvider, recordWebhookEvent, LOCAL_SCHEMA } from "./mcpunifiedProvider";
import { loadWaConfig, waApiKey, waWebhookSecret, waPublicOrigin, waBaseUrl, waClubId, noteWebhook } from "./config";

const JWT_SECRET = process.env.SESSION_SECRET || "gymanager-secret-key";
const TIMEZONE = "Africa/Casablanca";

export const waDb = createPostgresDatabase(pool);
export const mcpUnifiedConfigured = () => !!waApiKey();

/** Moroccan-friendly normalisation to digits with country code (0612345678 → 212612345678). */
export function waDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 10) d = "212" + d.slice(1);
  else if (d.length === 9 && /^[5-7]/.test(d)) d = "212" + d;
  if (d.length < 10 || d.length > 15) return null;
  return d;
}

// ---------- contacts: the gym's members ----------

type MemberRow = {
  id: string; first_name: string; last_name: string; phone: string | null; registration_date: string;
  photo: string | null; club_name: string | null; credit: string | null; last_seen: Date | null;
};

async function memberRows(where = "", params: unknown[] = []): Promise<MemberRow[]> {
  const { rows } = await pool.query<MemberRow>(`
    SELECT m.id, m.first_name, m.last_name, m.phone, m.registration_date, m.photo, c.name AS club_name,
           (SELECT SUM(total_amount - paid_amount) FROM subscriptions s
             WHERE s.member_id = m.id AND s.status <> 'cancelled' AND s.total_amount > s.paid_amount) AS credit,
           (SELECT MAX(access_time) FROM access_logs a WHERE a.member_id = m.id AND a.status = 'granted') AS last_seen
      FROM members m LEFT JOIN clubs c ON c.id = m.club_id
     WHERE m.phone IS NOT NULL AND m.phone <> ''
       -- Only clubs that use WhatsApp (Envoi automatique on): the number belongs to them, so chats, audiences and
       -- campaigns never reach members of other clubs.
       AND m.club_id IN (SELECT club_id FROM whatsapp_settings WHERE enabled)
       -- The number can be reserved for one club (Connexion WhatsApp): then only its members.
       AND ($${params.length + 1}::text = '' OR m.club_id = $${params.length + 1})
       ${where}`, [...params, waClubId()]);
  return rows;
}

const isoDate = (s: string) => { const t = Date.parse(s); return Number.isNaN(t) ? new Date(0).toISOString() : new Date(t).toISOString(); };

function toRecord(r: MemberRow): ContactRecord | null {
  const d = waDigits(r.phone);
  if (!d) return null;
  return {
    id: r.id, phone: "+" + d, name: `${r.first_name} ${r.last_name}`.trim(), firstName: r.first_name, email: "",
    locale: "fr", createdAt: isoDate(r.registration_date), country: "MA", timezone: TIMEZONE,
    lastSeenAt: r.last_seen ? new Date(r.last_seen).toISOString() : null,
    // What the member still owes (French "crédit"): drives the "Credits" filter and the {{credits}} variable.
    balance: Math.max(0, Number(r.credit ?? 0)),
    shopName: r.club_name ?? null,
  } as ContactRecord;
}

const gymContacts: WaContacts = {
  async list() {
    return (await memberRows()).map(toRecord).filter((x): x is ContactRecord => !!x);
  },
  async cards(phones) {
    const want = new Set(phones.map((p) => String(p).replace(/\D/g, "")).filter(Boolean));
    const out = new Map<string, WaContactCard>();
    if (!want.size) return out;
    // Members are stored in local format, so match on the last 9 digits, then confirm.
    const tails = [...want].map((p) => p.slice(-9));
    const rows = await memberRows(`AND RIGHT(REGEXP_REPLACE(m.phone, '\\D', '', 'g'), 9) = ANY($1::text[])`, [tails]);
    const origin = waPublicOrigin();
    for (const r of rows.sort((a, b) => a.registration_date.localeCompare(b.registration_date))) {
      const d = waDigits(r.phone);
      if (!d || !want.has(d) || out.has(d)) continue;
      const photo = r.photo?.startsWith("https://") ? r.photo : r.photo?.startsWith("/") && origin.startsWith("https://") ? origin + r.photo : null;
      out.set(d, {
        accountId: r.id, shopId: null, locale: "fr", photo, name: `${r.first_name} ${r.last_name}`.trim(), email: "",
        shop: r.club_name ?? null, host: null, country: "MA", orders30d: 0, joined: isoDate(r.registration_date),
      });
    }
    return out;
  },
};

// ---------- auth: GyManager admins and WhatsApp agents (same JWT as the rest of the API) ----------
// Admins get everything. Agents with the "whatsapp" permission get the chats only (read, answer, send a template,
// mark stopped) — never templates, AI agent settings, campaigns or limits: see AGENT_* below and the routes.

type WaUser = { id: string; username: string; role: string; permissions?: string[] };
function userOf(authorization: string | null | undefined): WaUser | null {
  const h = authorization ?? "";
  if (!h.startsWith("Bearer ")) return null;
  try { return jwt.verify(h.slice(7), JWT_SECRET) as WaUser; } catch { return null; }
}
const isWaAgent = (u: WaUser | null) => !!u && u.role !== "admin" && (u.permissions ?? []).includes("whatsapp");

async function adminOf(req: Request) {
  const u = userOf(req.headers.get("authorization"));
  return u && (u.role === "admin" || isWaAgent(u)) ? { id: String(u.id), email: u.username } : null;
}

/** What an agent may do on the marketing endpoint: only the read the chat screen needs (the number's state). */
const AGENT_MARKETING_ACTIONS = new Set(["overview"]);

// ---------- host ----------

export const waHost: WaHost = {
  db: waDb,
  storage: postgresStorage(waDb),
  provider: createMcpUnifiedProvider({ db: waDb, apiKey: waApiKey, baseUrl: waBaseUrl() }),
  contacts: gymContacts,
  auth: { admin: adminOf },
  brand: {
    name: process.env.WA_BRAND_NAME || "Fitness Center",
    get origin() { return waPublicOrigin(); }, // read on each use: it can be changed from the app
    mediaPath: "/api/wa/file",
    timezone: TIMEZONE,
    adminPath: "/whatsapp",
    color: "#EAB308",
  },
  // The AI agent: ANTHROPIC_API_KEY in .env (no key = "The AI isn't set up on the server"). Models are optional.
  ai: {
    apiKey: process.env.ANTHROPIC_API_KEY,
    models: {
      ...(process.env.WA_AI_MODEL_SMART ? { smart: process.env.WA_AI_MODEL_SMART } : {}),
      ...(process.env.WA_AI_MODEL_FAST ? { fast: process.env.WA_AI_MODEL_FAST } : {}),
    },
  },
};

/** Runs fn with the WhatsApp host in scope (needed for sendNotice and friends). */
export const withWa = <T>(fn: () => Promise<T>) => runWithHost(waHost, undefined, fn);

// ---------- Express glue ----------

/** Express request → Fetch Request (the library's handlers are written for Next.js route handlers). */
async function toFetchRequest(req: ExpressRequest): Promise<Request> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else if (v !== undefined) headers.set(k, String(v));
  }
  let body: Buffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    // express.json() already read JSON bodies (and kept the raw bytes); anything else (uploads) is still in the stream.
    body = (req as any).rawBody instanceof Buffer ? (req as any).rawBody : await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }
  return new Request(`http://localhost${req.originalUrl}`, { method: req.method, headers, body });
}

async function sendFetchResponse(res: ExpressResponse, r: Response) {
  res.status(r.status);
  r.headers.forEach((v, k) => { if (k.toLowerCase() !== "content-encoding") res.setHeader(k, v); });
  res.end(Buffer.from(await r.arrayBuffer()));
}

function signatureOk(raw: Buffer | undefined, header: string | undefined): boolean {
  const secret = waWebhookSecret();
  if (!secret || !raw || !header) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
  return header.length === expected.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

export async function registerWhatsApp(app: Express) {
  await loadWaConfig();
  // The library locates schema.sql with import.meta.url, which a CommonJS bundle doesn't have: read it ourselves.
  const schemaSql = await readFile(path.join(process.cwd(), "node_modules/mcpunified-whatsapp/schema/schema.sql"), "utf8");
  await applySchema(waDb, { sql: schemaSql });
  await pool.query(LOCAL_SCHEMA);

  const { handlers } = createWa(waHost);

  // MCPUnified webhook: customers' messages, reactions, delivery statuses.
  app.post("/api/wa/webhook", async (req, res) => {
    if (!waWebhookSecret()) return res.status(503).json({ message: "The webhook secret is not set (WhatsApp → Connexion WhatsApp)" });
    const signature = req.get("x-mcpunified-signature");
    if (!signatureOk((req as any).rawBody, signature)) {
      // Signed but refused: MCPUnified reaches us, the secret doesn't match. (Unsigned calls aren't MCPUnified's.)
      if (signature) void noteWebhook(false, req.get("x-mcpunified-attempt"));
      return res.sendStatus(401);
    }
    try {
      const inbound = await recordWebhookEvent(waDb, req.body);
      res.sendStatus(200);
      void noteWebhook(true);
      // Stop words are recorded at once, and the AI agent / alerts answer without waiting for the next timer.
      if (inbound) onInbound(waHost, inbound).catch((e) => console.error("[wa inbound]", e));
    } catch (e) {
      console.error("[wa webhook]", e);
      res.sendStatus(500); // MCPUnified retries
    }
  });

  app.get("/api/wa/file/:name", async (req, res) => sendFetchResponse(res, await handlers.GET(await toFetchRequest(req))));
  app.post(["/api/wa/chats", "/api/wa/marketing", "/api/wa/media", "/api/wa/alerts"], async (req, res) => {
    try {
      const u = userOf(req.get("authorization"));
      if (isWaAgent(u) && req.path === "/api/wa/marketing" && !AGENT_MARKETING_ACTIONS.has(String(req.body?.action ?? ""))) {
        return res.status(403).json({ error: "Réservé aux administrateurs" });
      }
      await sendFetchResponse(res, await handlers.POST(await toFetchRequest(req)));
    } catch (e: any) {
      console.error("[wa]", e);
      res.status(500).json({ error: e?.message ?? "error" });
    }
  });

  // The engine's timers: scheduled sends, delivery tracking, AI replies, alerts.
  startWaTicker(waHost, { ai: !!process.env.ANTHROPIC_API_KEY });
}

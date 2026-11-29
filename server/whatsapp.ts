// Automatic WhatsApp notifications through Meta's official WhatsApp Cloud API.
//
// Configuration (Replit → Secrets):
//   WHATSAPP_TOKEN            permanent System User access token (secret)
//   WHATSAPP_PHONE_NUMBER_ID  the sending number's Phone Number ID
//   WHATSAPP_VERIFY_TOKEN     any string you choose; typed again in Meta's webhook settings
//   WHATSAPP_APP_SECRET       (optional) Meta app secret, to verify webhook signatures
//   WHATSAPP_TEMPLATE_LANG    (optional) template language code, default "fr"
//   WHATSAPP_API_VERSION      (optional) Graph API version, default "v23.0"
//   CRON_SECRET               secret for the external daily trigger (POST /api/whatsapp/cron)
//
// Business-initiated messages must use templates approved in WhatsApp Manager.
// Template names and their {{n}} parameters are listed in TEMPLATES below and
// in docs/whatsapp-templates.md.

import crypto from "crypto";
import { sql, eq, and, desc } from "drizzle-orm";
import { db } from "./db";
import { clubs, members, whatsappSettings, whatsappMessages, type WhatsappSettings } from "@shared/schema";

export const TIMEZONE = "Africa/Casablanca";

export type MessageType = "welcome" | "expiry" | "birthday" | "credit" | "test";

export const TEMPLATES: Record<MessageType, string> = {
  welcome: "gym_welcome",                 // {{1}} first name, {{2}} club name
  expiry: "gym_subscription_expiring",    // {{1}} first name, {{2}} end date, {{3}} club name
  birthday: "gym_birthday",               // {{1}} first name, {{2}} club name
  credit: "gym_credit_reminder",          // {{1}} first name, {{2}} amount (MAD), {{3}} club name
  test: "gym_welcome",
};

export function isConfigured(): boolean {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

// ---------- helpers ----------

/** Moroccan-friendly normalisation to the digits-only international format Meta expects. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 10) d = "212" + d.slice(1);   // 06XXXXXXXX → 2126XXXXXXXX
  else if (d.length === 9 && /^[5-7]/.test(d)) d = "212" + d;         // 6XXXXXXXX → 2126XXXXXXXX
  if (d.length < 10 || d.length > 15) return null;
  return d;
}

/** Date and hour "now" in Morocco, independent of the server's timezone. */
export function localNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find(p => p.type === t)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: parseInt(get("hour"), 10) };
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function frDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------- Meta API ----------

async function callMeta(to: string, template: string, params: string[]) {
  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const base = process.env.WHATSAPP_API_BASE || "https://graph.facebook.com"; // override only for testing
  const url = `${base}/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "fr" },
      components: params.length
        ? [{ type: "body", parameters: params.map(text => ({ type: "text", text })) }]
        : [],
    },
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = json?.error;
    throw new Error(e ? `${e.code ?? res.status}: ${e.error_user_msg || e.message}` : `HTTP ${res.status}`);
  }
  return json?.messages?.[0]?.id as string | undefined;
}

/**
 * Send one template message, recorded in whatsapp_messages.
 * Returns "skipped" when this dedupeKey was already sent (never sends twice).
 */
export async function sendTemplate(opts: {
  clubId: string; memberId?: string | null; type: MessageType; phone: string;
  params: string[]; dedupeKey: string;
}): Promise<"sent" | "failed" | "skipped"> {
  const template = TEMPLATES[opts.type];
  const inserted = await db.insert(whatsappMessages).values({
    clubId: opts.clubId, memberId: opts.memberId ?? null, type: opts.type,
    phone: opts.phone, template, dedupeKey: opts.dedupeKey, status: "pending",
  }).onConflictDoNothing({ target: whatsappMessages.dedupeKey }).returning({ id: whatsappMessages.id });
  if (!inserted.length) return "skipped";
  const id = inserted[0].id;
  try {
    const waMessageId = await callMeta(opts.phone, template, opts.params);
    await db.update(whatsappMessages)
      .set({ status: "sent", waMessageId: waMessageId ?? null, updatedAt: new Date() })
      .where(eq(whatsappMessages.id, id));
    return "sent";
  } catch (err: any) {
    await db.update(whatsappMessages)
      .set({ status: "failed", error: String(err?.message || err).slice(0, 500), updatedAt: new Date() })
      .where(eq(whatsappMessages.id, id));
    return "failed";
  }
}

// ---------- settings ----------

export async function getSettings(clubId: string): Promise<WhatsappSettings> {
  const [row] = await db.select().from(whatsappSettings).where(eq(whatsappSettings.clubId, clubId));
  if (row) return row;
  const [created] = await db.insert(whatsappSettings).values({ clubId })
    .onConflictDoNothing().returning();
  return created ?? (await db.select().from(whatsappSettings).where(eq(whatsappSettings.clubId, clubId)))[0];
}

export async function updateSettings(clubId: string, patch: Partial<WhatsappSettings>) {
  await getSettings(clubId);
  const clamp = (v: any, min: number, max: number) =>
    v === undefined ? undefined : Math.min(max, Math.max(min, parseInt(v, 10) || min));
  const allowed: Partial<WhatsappSettings> = {
    enabled: patch.enabled, welcomeEnabled: patch.welcomeEnabled, expiryEnabled: patch.expiryEnabled,
    birthdayEnabled: patch.birthdayEnabled, creditEnabled: patch.creditEnabled,
    expiryDaysBefore: clamp(patch.expiryDaysBefore, 0, 30),
    creditIntervalDays: clamp(patch.creditIntervalDays, 1, 90),
    sendHour: clamp(patch.sendHour, 0, 23),
  };
  for (const k of Object.keys(allowed) as (keyof WhatsappSettings)[]) {
    if (allowed[k] === undefined) delete allowed[k];
  }
  const [row] = await db.update(whatsappSettings).set(allowed)
    .where(eq(whatsappSettings.clubId, clubId)).returning();
  return row;
}

async function clubName(clubId: string) {
  const [c] = await db.select({ name: clubs.name }).from(clubs).where(eq(clubs.id, clubId));
  return c?.name || "notre salle";
}

// ---------- events ----------

/** Called right after a member is created. Never throws. */
export async function onMemberCreated(member: { id: string; clubId: string; firstName: string; phone: string | null }) {
  try {
    if (!isConfigured()) return;
    const s = await getSettings(member.clubId);
    if (!s.enabled || !s.welcomeEnabled) return;
    const phone = normalizePhone(member.phone);
    if (!phone) return;
    await sendTemplate({
      clubId: member.clubId, memberId: member.id, type: "welcome", phone,
      params: [member.firstName.trim(), await clubName(member.clubId)],
      dedupeKey: `welcome:${member.id}`,
    });
  } catch (err) {
    console.error("WhatsApp welcome failed:", err);
  }
}

// ---------- daily job ----------

export type DailyResult = { clubId: string; sent: number; failed: number; skipped: number; ran: boolean; reason?: string };

async function runDailyForClub(clubId: string, today: string): Promise<DailyResult> {
  const s = await getSettings(clubId);
  const name = await clubName(clubId);
  const result: DailyResult = { clubId, sent: 0, failed: 0, skipped: 0, ran: true };
  const count = (r: "sent" | "failed" | "skipped") => { result[r]++; };
  const optedIn = sql`COALESCE(m.wa_opt_out, false) = false AND m.phone IS NOT NULL AND m.phone <> ''`;

  // 1. Subscription expiring in N days (member's latest active subscription only).
  if (s.expiryEnabled) {
    const target = addDays(today, s.expiryDaysBefore);
    const rows = await db.execute(sql`
      SELECT m.id, m.first_name, m.phone, x.end_date FROM members m
      JOIN (SELECT member_id, MAX(end_date) AS end_date FROM subscriptions
            WHERE club_id = ${clubId} AND status = 'active' GROUP BY member_id) x ON x.member_id = m.id
      WHERE m.club_id = ${clubId} AND x.end_date = ${target} AND ${optedIn}`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      count(await sendTemplate({
        clubId, memberId: r.id, type: "expiry", phone,
        params: [r.first_name.trim(), frDate(r.end_date), name],
        dedupeKey: `expiry:${r.id}:${r.end_date}`,
      }));
      await sleep(150);
    }
  }

  // 2. Birthdays today (29 Feb birthdays are wished on 28 Feb in non-leap years).
  if (s.birthdayEnabled) {
    const mmdd = today.slice(5);
    const year = parseInt(today.slice(0, 4), 10);
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const extra = mmdd === "02-28" && !isLeap ? "02-29" : mmdd;
    const rows = await db.execute(sql`
      SELECT m.id, m.first_name, m.phone FROM members m
      WHERE m.club_id = ${clubId} AND m.birth_date ~ '^\\d{4}-\\d{2}-\\d{2}'
        AND SUBSTRING(m.birth_date FROM 6 FOR 5) IN (${mmdd}, ${extra}) AND ${optedIn}`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      count(await sendTemplate({
        clubId, memberId: r.id, type: "birthday", phone,
        params: [r.first_name.trim(), name],
        dedupeKey: `birthday:${r.id}:${year}`,
      }));
      await sleep(150);
    }
  }

  // 3. Credit reminders, at most once every creditIntervalDays per member.
  if (s.creditEnabled) {
    const rows = await db.execute(sql`
      SELECT m.id, m.first_name, m.phone, c.credit FROM members m
      JOIN (SELECT member_id, SUM(total_amount - paid_amount) AS credit FROM subscriptions
            WHERE club_id = ${clubId} AND status <> 'cancelled' AND total_amount > paid_amount
            GROUP BY member_id) c ON c.member_id = m.id
      WHERE m.club_id = ${clubId} AND c.credit > 0 AND ${optedIn}
        AND NOT EXISTS (
          SELECT 1 FROM whatsapp_messages w
          WHERE w.member_id = m.id AND w.type = 'credit' AND w.status <> 'failed'
            AND w.created_at > now() - make_interval(days => ${s.creditIntervalDays}))`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      const amount = Number(r.credit).toFixed(2).replace(/\.00$/, "");
      count(await sendTemplate({
        clubId, memberId: r.id, type: "credit", phone,
        params: [r.first_name.trim(), `${amount} MAD`, name],
        dedupeKey: `credit:${r.id}:${today}`,
      }));
      await sleep(150);
    }
  }
  return result;
}

/**
 * Run the daily reminders for every enabled club whose send hour has passed
 * and that hasn't run today. Safe to call often and from several instances:
 * the claim on last_daily_run is atomic, and every message is deduplicated.
 */
export async function runDaily(opts: { force?: boolean; clubId?: string } = {}): Promise<DailyResult[]> {
  if (!isConfigured()) return [];
  const { date: today, hour } = localNow();
  const allClubs = await db.select({ id: clubs.id }).from(clubs);
  const results: DailyResult[] = [];
  for (const c of allClubs) {
    if (opts.clubId && c.id !== opts.clubId) continue;
    const s = await getSettings(c.id);
    if (!s.enabled) continue;
    if (!opts.force && hour < s.sendHour) continue;
    if (!opts.force) {
      const claimed = await db.update(whatsappSettings).set({ lastDailyRun: today })
        .where(and(eq(whatsappSettings.clubId, c.id),
          sql`${whatsappSettings.lastDailyRun} IS DISTINCT FROM ${today}`))
        .returning({ clubId: whatsappSettings.clubId });
      if (!claimed.length) continue;
    }
    try {
      results.push(await runDailyForClub(c.id, today));
    } catch (err: any) {
      console.error("WhatsApp daily run failed for club", c.id, err);
      results.push({ clubId: c.id, sent: 0, failed: 0, skipped: 0, ran: false, reason: err.message });
    }
  }
  return results;
}

/** In-process scheduler: checks every 10 minutes while the app is awake. */
export function startScheduler() {
  const tick = () => runDaily().catch(err => console.error("WhatsApp scheduler:", err));
  setTimeout(tick, 30_000);
  setInterval(tick, 10 * 60_000).unref();
}

// ---------- webhook (delivery status + STOP) ----------

export function verifySignature(rawBody: Buffer | undefined, header: string | undefined): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // optional
  if (!rawBody || !header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(header.slice(7)), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const STATUS_RANK: Record<string, number> = { pending: 0, failed: 1, sent: 2, delivered: 3, read: 4 };
const STOP_WORDS = ["stop", "arret", "arrêt", "arreter", "arrêter", "unsubscribe", "توقف", "ستوب"];

export async function handleWebhook(body: any) {
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      for (const st of value.statuses ?? []) {
        const [row] = await db.select().from(whatsappMessages).where(eq(whatsappMessages.waMessageId, st.id));
        if (!row) continue;
        const next = st.status === "failed" ? "failed" : st.status;
        if (!(next in STATUS_RANK)) continue;
        if (next !== "failed" && STATUS_RANK[next] <= STATUS_RANK[row.status]) continue;
        await db.update(whatsappMessages).set({
          status: next, updatedAt: new Date(),
          error: next === "failed" ? JSON.stringify(st.errors?.[0] ?? {}).slice(0, 500) : row.error,
        }).where(eq(whatsappMessages.id, row.id));
      }
      for (const msg of value.messages ?? []) {
        const text = String(msg?.text?.body ?? msg?.button?.text ?? "").trim().toLowerCase();
        if (!STOP_WORDS.includes(text)) continue;
        const from = normalizePhone(msg.from);
        if (!from) continue;
        // Members are stored in local format (06...), so compare on the last 9 digits.
        await db.execute(sql`
          UPDATE members SET wa_opt_out = true
          WHERE RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '\\D', '', 'g'), 9) = ${from.slice(-9)}`);
      }
    }
  }
}

// ---------- startup migration ----------

/** Creates the WhatsApp tables/column if missing, so a redeploy needs no manual migration. */
export async function ensureWhatsappSchema() {
  await db.execute(sql`ALTER TABLE members ADD COLUMN IF NOT EXISTS wa_opt_out boolean DEFAULT false`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS whatsapp_settings (
      club_id varchar PRIMARY KEY REFERENCES clubs(id),
      enabled boolean NOT NULL DEFAULT false,
      welcome_enabled boolean NOT NULL DEFAULT true,
      expiry_enabled boolean NOT NULL DEFAULT true,
      birthday_enabled boolean NOT NULL DEFAULT true,
      credit_enabled boolean NOT NULL DEFAULT true,
      expiry_days_before integer NOT NULL DEFAULT 3,
      credit_interval_days integer NOT NULL DEFAULT 7,
      send_hour integer NOT NULL DEFAULT 10,
      last_daily_run text
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      club_id varchar NOT NULL,
      member_id varchar,
      type text NOT NULL,
      phone text NOT NULL,
      template text NOT NULL,
      dedupe_key text NOT NULL UNIQUE,
      status text NOT NULL DEFAULT 'pending',
      wa_message_id text,
      error text,
      created_at timestamp DEFAULT now(),
      updated_at timestamp DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_club_idx ON whatsapp_messages (club_id, created_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_member_idx ON whatsapp_messages (member_id, type)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_wa_idx ON whatsapp_messages (wa_message_id)`);
}

export async function listMessages(clubId: string, limit = 100) {
  return db.select({
    id: whatsappMessages.id, type: whatsappMessages.type, phone: whatsappMessages.phone,
    status: whatsappMessages.status, error: whatsappMessages.error, createdAt: whatsappMessages.createdAt,
    memberId: whatsappMessages.memberId, firstName: members.firstName, lastName: members.lastName,
  }).from(whatsappMessages)
    .leftJoin(members, eq(members.id, whatsappMessages.memberId))
    .where(eq(whatsappMessages.clubId, clubId))
    .orderBy(desc(whatsappMessages.createdAt))
    .limit(Math.min(Math.max(limit, 1), 500));
}

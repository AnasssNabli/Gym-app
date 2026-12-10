// MCPUnified (mcpunified.com) as the WhatsApp provider of mcpunified-whatsapp.
//
// MCPUnified speaks the same API as Whatssy (the library's built-in provider) for sending and templates, but it does
// NOT store messages: what customers write is only POSTed to our webhook. So this provider keeps the chat history in
// our own table (wa_local_messages) and answers listConversations / getMessages from it:
//   - inbound messages, reactions and delivery statuses arrive through recordWebhookEvent() (server/wa/index.ts);
//   - outbound messages are recorded here when MCPUnified accepts them.
import type { WaProvider, WaDatabase } from "mcpunified-whatsapp/server";
import { createWhatssyProvider } from "mcpunified-whatsapp/server";

export const LOCAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS wa_local_messages (
  id            bigserial PRIMARY KEY,
  phone         text NOT NULL,
  direction     text NOT NULL,              -- 'in' (customer) | 'out' (us)
  wa_message_id text UNIQUE,
  provider_id   text,
  name          text,
  type          text NOT NULL DEFAULT 'text',
  text          text,
  status        text,
  source        text,
  reply_to      text,
  reactions     jsonb NOT NULL DEFAULT '[]'::jsonb,
  read_at       timestamptz,
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_local_messages_phone_at ON wa_local_messages (phone, at DESC);
ALTER TABLE wa_local_messages ADD COLUMN IF NOT EXISTS error text;
ALTER TABLE wa_local_messages ADD COLUMN IF NOT EXISTS failed_at timestamptz;
CREATE TABLE IF NOT EXISTS wa_local_events (
  id          text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now()
);`;

const digits = (p: unknown) => String(p ?? "").replace(/\D/g, "");
const fill = (m: string, vars: string[]) => m.replace(/\{\{(\d+)\}\}/g, (_, i: string) => vars[Number(i) - 1] ?? "");
const WINDOW_MS = 24 * 3600_000;

type Row = {
  id: string; phone: string; direction: string; wa_message_id: string | null; provider_id: string | null; name: string | null;
  type: string; text: string | null; status: string | null; source: string | null; reply_to: string | null;
  reactions: { from: string; emoji: string }[]; read_at: Date | null; at: Date;
};

export function createMcpUnifiedProvider(o: { db: WaDatabase; apiKey: () => string; baseUrl?: string }): WaProvider {
  const inner = createWhatssyProvider({ apiKey: o.apiKey, baseUrl: o.baseUrl ?? "https://mcpunified.com" });
  const q = <T = Row>(sql: string, params: unknown[] = []) => o.db.query<T & Record<string, unknown>>(sql, params);

  // Approved templates' text, so a sent template shows its real words in the chat.
  let tplCache: { at: number; list: { id: string; name: string; message: string }[] } = { at: 0, list: [] };
  async function templateText(id: string, vars: string[]): Promise<string> {
    if (Date.now() - tplCache.at > 5 * 60_000) {
      const l = await inner.listTemplates<{ id: string; name: string; message: string }[]>({}).catch(() => []);
      tplCache = { at: Date.now(), list: Array.isArray(l) ? l : [] };
    }
    const t = tplCache.list.find((x) => x.id === id);
    return t ? fill(t.message ?? "", vars) : `[template ${id}]`;
  }

  async function recordOut(phone: string, type: string, text: string, res: unknown, replyTo?: string | null) {
    const r = (res ?? {}) as { id?: string; wa_message_id?: string };
    await q(
      `INSERT INTO wa_local_messages (phone, direction, wa_message_id, provider_id, type, text, status, reply_to)
       VALUES ($1, 'out', $2, $3, $4, $5, 'sent', $6) ON CONFLICT (wa_message_id) DO NOTHING`,
      [digits(phone), r.wa_message_id ?? null, r.id ?? null, type, text, replyTo ?? null],
    ).catch((e) => console.error("[wa local] record out", e));
  }

  return {
    ...inner,
    name: "MCPUnified",

    async listConversations<T>(args: { limit?: number }) {
      const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
      const { rows } = await q<{ phone: string; name: string | null; last_in: Date | null; last_dir: string; last_text: string | null; last_at: Date; unread: number }>(`
        SELECT DISTINCT ON (m.phone) m.phone,
               (SELECT name FROM wa_local_messages n WHERE n.phone = m.phone AND n.direction = 'in' AND n.name IS NOT NULL ORDER BY n.at DESC LIMIT 1) AS name,
               (SELECT max(at) FROM wa_local_messages i WHERE i.phone = m.phone AND i.direction = 'in') AS last_in,
               m.direction AS last_dir, m.text AS last_text, m.at AS last_at,
               (SELECT count(*)::int FROM wa_local_messages u WHERE u.phone = m.phone AND u.direction = 'in' AND u.read_at IS NULL) AS unread
          FROM wa_local_messages m
         ORDER BY m.phone, m.at DESC`);
      const chats = rows
        .sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime())
        .slice(0, limit)
        .map((r) => ({
          phone: r.phone, name: r.name, unread: r.unread,
          window_open: !!r.last_in && Date.now() - new Date(r.last_in).getTime() < WINDOW_MS,
          last_message: { from: r.last_dir === "out" ? "you" : "customer", text: r.last_text, at: new Date(r.last_at).toISOString() },
        }));
      return chats as T;
    },

    async getMessages<T>(args: { phone: string; limit?: number }) {
      const phone = digits(args.phone), limit = Math.min(Math.max(args.limit ?? 80, 1), 500);
      const { rows } = await q(`SELECT * FROM (SELECT * FROM wa_local_messages WHERE phone = $1 ORDER BY at DESC LIMIT $2) x ORDER BY at ASC`, [phone, limit]);
      // Opening a chat reads it.
      await q(`UPDATE wa_local_messages SET read_at = now() WHERE phone = $1 AND direction = 'in' AND read_at IS NULL`, [phone]).catch(() => {});
      const byWa = new Map(rows.filter((r) => r.wa_message_id).map((r) => [r.wa_message_id!, r]));
      return rows.map((r) => {
        const quoted = r.reply_to ? byWa.get(r.reply_to) : undefined;
        return {
          id: r.provider_id ?? String(r.id), wa_message_id: r.wa_message_id ?? undefined,
          from: r.direction === "out" ? "you" : "customer", type: r.type, text: r.text, status: r.status, source: r.source,
          at: new Date(r.at).toISOString(),
          reply_to: r.reply_to ? { wa_message_id: r.reply_to, from: quoted?.direction === "out" ? "you" : "customer", text: quoted?.text ?? "" } : null,
          reactions: Array.isArray(r.reactions) ? r.reactions : [],
        };
      }) as T;
    },

    async sendMessage<T>(args: { to: string; message: string; reply_to?: string }, tenantId?: string) {
      const res = await inner.sendMessage(args, tenantId);
      await recordOut(args.to, "text", args.message, res, args.reply_to);
      return res as T;
    },

    async sendTemplate<T>(args: { to: string; template_id: string; variables?: string[]; [more: string]: unknown }, tenantId?: string) {
      const res = await inner.sendTemplate(args, tenantId);
      await recordOut(args.to, "template", await templateText(args.template_id, args.variables ?? []), res);
      return res as T;
    },

    async sendReaction<T>(args: { to: string; message_id: string; emoji: string }, tenantId?: string) {
      const res = await inner.sendReaction(args, tenantId);
      await setReaction(o.db, args.message_id, "you", args.emoji).catch(() => {});
      return res as T;
    },

    async createTemplate<T>(payload: Record<string, unknown>, tenantId?: string) {
      tplCache.at = 0;
      return inner.createTemplate<T>(payload, tenantId);
    },
  };
}

async function setReaction(db: WaDatabase, messageId: string, from: "you" | "customer", emoji: string | null) {
  await db.query(
    `UPDATE wa_local_messages
        SET reactions = (SELECT COALESCE(jsonb_agg(r), '[]'::jsonb) FROM jsonb_array_elements(reactions) r WHERE r->>'from' <> $2)
                        || CASE WHEN $3::text IS NULL OR $3 = '' THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('from', $2::text, 'emoji', $3::text)) END
      WHERE wa_message_id = $1 OR provider_id = $1`,
    [messageId, from, emoji],
  );
}

/** WhatsApp's reason for a failed delivery, whatever shape the event gives it in (text, object, Meta's errors[]). */
function statusError(d: any): string {
  const one = (e: any): string =>
    typeof e === "string" ? e
      : e && typeof e === "object" ? [e.code, e.title ?? e.message, e.error_data?.details ?? e.details].filter(Boolean).join(" · ")
      : "";
  const code = d.error_code ? `(#${d.error_code}) ` : "";
  const text = (one(d.error) && code + one(d.error)) || (Array.isArray(d.errors) ? d.errors.map(one).filter(Boolean).join(" | ") : "") || one(d.reason);
  return (text || "Échec de livraison (sans détail de WhatsApp)").slice(0, 500);
}

/** Stores one MCPUnified webhook event. Returns the inbound message (for onInbound) or null. Idempotent on the event id. */
export async function recordWebhookEvent(db: WaDatabase, evt: any): Promise<{ phone: string; text: string | null; buttonId: string | null } | null> {
  if (evt?.id) {
    const fresh = await db.query(`INSERT INTO wa_local_events (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id`, [String(evt.id)]);
    if (!fresh.rows.length) return null; // already handled (MCPUnified retries with the same id)
  }
  const d = evt?.data ?? {};
  switch (evt?.type) {
    case "message.received": {
      const phone = digits(d.from);
      if (!phone) return null;
      const text = d.text ?? d.media?.caption ?? (d.type && d.type !== "text" ? `[${d.type}]` : null);
      await db.query(
        `INSERT INTO wa_local_messages (phone, direction, wa_message_id, provider_id, name, type, text, reply_to, at)
         VALUES ($1, 'in', $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, now())) ON CONFLICT (wa_message_id) DO NOTHING`,
        [phone, d.wa_message_id ?? null, d.id ?? null, d.name ?? null, d.type ?? "text", text, d.reply_to ?? null, d.timestamp ?? null],
      );
      return { phone, text, buttonId: d.button_id ?? null };
    }
    case "message.status": {
      if (!d.wa_message_id && !d.id) return null;
      const rank = { sent: 1, delivered: 2, read: 3 } as Record<string, number>;
      const failed = d.status === "failed";
      await db.query(
        `UPDATE wa_local_messages SET status = $3,
                error = CASE WHEN $3 = 'failed' THEN $5 ELSE error END,
                failed_at = CASE WHEN $3 = 'failed' AND failed_at IS NULL THEN COALESCE($6::timestamptz, now()) ELSE failed_at END
          WHERE (wa_message_id = $1 OR provider_id = $2)
            AND ($3 = 'failed' OR COALESCE((CASE status WHEN 'sent' THEN 1 WHEN 'delivered' THEN 2 WHEN 'read' THEN 3 ELSE 0 END), 0) < $4)`,
        [d.wa_message_id ?? null, d.id ?? null, String(d.status ?? ""), rank[d.status] ?? 0, failed ? statusError(d) : null, evt?.created_at ?? null],
      );
      return null;
    }
    case "message.reaction": {
      const id = d.wa_message_id ?? d.message_id;
      if (id) await setReaction(db, id, "customer", d.emoji ?? null);
      return null;
    }
    default:
      return null;
  }
}

// Automatic WhatsApp messages for members: welcome with the club rules (first subscription), renewal (later
// subscriptions), subscription expiring, birthday, credit, win-back. Arabic + French in one message.
//
// Sent through mcpunified-whatsapp's sendNotice() with MCPUnified as provider (see server/wa/index.ts), so every
// message obeys the library's safeguards: a number that wrote STOP gets nothing, and outside WhatsApp's 24-hour
// window only an approved template leaves. Templates are created and approved in the WhatsApp page → Templates.
//
// Template names and their {{n}} variables are in TEMPLATES below (and docs/whatsapp-setup.md).
//
// CRON_SECRET: secret for the external daily trigger (POST /api/whatsapp/cron).

import { sql, eq, and, desc } from "drizzle-orm";
import { db } from "./db";
import { clubs, members, whatsappSettings, whatsappMessages, type WhatsappSettings } from "@shared/schema";
import { sendNotice } from "mcpunified-whatsapp/server";
import { withWa, mcpUnifiedConfigured, waDigits } from "./wa";
import { waClubAllowed } from "./wa/config";
import { checkAndAlert } from "./wa/alerts";

export const TIMEZONE = "Africa/Casablanca";

export type MessageType = "welcome" | "renewal" | "expiry" | "birthday" | "credit" | "winback" | "test";

// The bilingual templates hold the Arabic part then the French part, each with the same values: the variables are
// sent twice (see bilingual()). Variables listed for one language.
export const TEMPLATES: Record<MessageType, string> = {
  welcome: "gym_welcome_rules",           // first subscription: first name, club, start date, end date + club rules
  renewal: "gym_subscription_renewed",    // later subscriptions: first name, club, start date, end date
  expiry: "gym_expiring_ar_fr",           // first name, club, end date
  birthday: "gym_birthday_ar_fr",         // first name, club
  credit: "gym_credit_ar_fr",             // first name, amount (MAD), club
  winback: "gym_winback_v2",              // first name, club
  test: "gym_subscription_renewed",
};

/** Arabic part then French part, same values. */
const bilingual = (...v: string[]) => [...v, ...v];

export function isConfigured(): boolean {
  return mcpUnifiedConfigured();
}

export const normalizePhone = waDigits;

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

// ---------- sending ----------

/**
 * Send one reminder through the library's sendNotice, recorded in whatsapp_messages.
 * Returns "skipped" when this dedupeKey was already sent (never sends twice). A failed or not-yet-possible send
 * (template still in review, number stopped) can be tried again by a later run.
 */
/** "waiting": the template isn't approved by Meta yet; it's sent by a later run once it is. */
export type SendResult = "sent" | "failed" | "skipped" | "waiting";

/** A failed message is tried at most this many times in all (the first send included), then left as failed. */
export const MAX_ATTEMPTS = 3;

/**
 * Messages that left as "sent" but that WhatsApp refused afterwards (the failure arrives later through the webhook,
 * e.g. Meta's marketing limit #131049) become "failed" here, so the next run sends them again like any other failure.
 * Last 7 days only. The error is kept with a "Livraison : " prefix (the alert counts these from the webhook already).
 */
export async function syncFailedReceipts(clubId?: string) {
  const r = await db.execute(sql`
    WITH rc AS (
      SELECT w.id, (SELECT l.status || '|' || COALESCE(l.error, '') FROM wa_local_messages l
                     WHERE l.direction = 'out' AND l.phone = w.phone AND l.status IN ('delivered', 'read', 'failed')
                       AND l.at BETWEEN w.created_at - interval '2 minutes' AND w.updated_at + interval '2 minutes'
                     ORDER BY l.at DESC LIMIT 1) AS last
        FROM whatsapp_messages w
       WHERE w.status = 'sent' AND w.type <> 'test' AND w.updated_at > now() - interval '7 days'
         AND (${clubId ?? null}::text IS NULL OR w.club_id = ${clubId ?? null}))
    UPDATE whatsapp_messages w
       SET status = 'failed', updated_at = now(),
           error = left('Livraison : ' || COALESCE(NULLIF(substr(rc.last, 8), ''), 'refusé par WhatsApp'), 500)
      FROM rc
     WHERE rc.id = w.id AND rc.last LIKE 'failed|%'`);
  return (r as any).rowCount ?? 0;
}

export async function sendTemplate(opts: {
  clubId: string; memberId?: string | null; type: MessageType; phone: string;
  params: string[]; dedupeKey: string;
}): Promise<SendResult> {
  const template = TEMPLATES[opts.type];
  const claimed = await db.execute(sql`
    INSERT INTO whatsapp_messages (club_id, member_id, type, phone, template, dedupe_key, status)
    VALUES (${opts.clubId}, ${opts.memberId ?? null}, ${opts.type}, ${opts.phone}, ${template}, ${opts.dedupeKey}, 'pending')
    ON CONFLICT (dedupe_key) DO UPDATE SET status = 'pending', error = NULL, updated_at = now(),
        attempts = whatsapp_messages.attempts + 1
      WHERE whatsapp_messages.status = 'no_template'
         OR (whatsapp_messages.status = 'failed' AND whatsapp_messages.attempts < ${MAX_ATTEMPTS})
    RETURNING id`);
  const id = (claimed.rows[0] as any)?.id as string | undefined;
  if (!id) return "skipped";
  const r = await withWa(() => sendNotice({ phone: opts.phone, template: { name: template, variables: opts.params } }));
  const status = r.sent ? "sent" : r.why === "no_template" ? "no_template" : r.why === "stopped" ? "stopped" : "failed";
  await db.update(whatsappMessages)
    .set({ status, error: r.sent ? null : r.note.slice(0, 500), updatedAt: new Date() })
    .where(eq(whatsappMessages.id, id));
  return r.sent ? "sent" : status === "stopped" ? "skipped" : status === "no_template" ? "waiting" : "failed";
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
    winbackEnabled: patch.winbackEnabled, renewalEnabled: patch.renewalEnabled,
    winbackDays: clamp(patch.winbackDays, 7, 365),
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

/**
 * Called right after a subscription is created (payment activated). The member's first subscription gets the welcome
 * with the club rules, later ones the renewal message; both with the start and end dates. Trial sessions get nothing.
 * Never throws.
 */
export async function onSubscriptionCreated(sub: {
  id: string; clubId: string; memberId: string; startDate: string; endDate: string; isTrialSession?: boolean | null;
}) {
  try {
    if (!isConfigured() || sub.isTrialSession) return;
    const s = await getSettings(sub.clubId);
    if (!s.enabled || !waClubAllowed(sub.clubId)) return;
    const [m] = await db.select({ firstName: members.firstName, phone: members.phone, optOut: members.waOptOut })
      .from(members).where(eq(members.id, sub.memberId));
    const phone = normalizePhone(m?.phone);
    if (!m || !phone || m.optOut) return;
    const earlier = await db.execute(sql`
      SELECT 1 FROM subscriptions WHERE member_id = ${sub.memberId} AND id <> ${sub.id}
        AND status <> 'cancelled' AND COALESCE(is_trial_session, false) = false LIMIT 1`);
    const first = earlier.rows.length === 0;
    if (first ? !s.welcomeEnabled : !s.renewalEnabled) return;
    const dates = [frDate(sub.startDate.slice(0, 10)), frDate(sub.endDate.slice(0, 10))];
    await sendTemplate({
      clubId: sub.clubId, memberId: sub.memberId, type: first ? "welcome" : "renewal", phone,
      params: bilingual(m.firstName.trim(), await clubName(sub.clubId), ...dates),
      dedupeKey: first ? `welcome:${sub.memberId}` : `renewal:${sub.id}`,
    });
  } catch (err) {
    console.error("WhatsApp subscription message failed:", err);
  }
}

/**
 * Sends again the welcome / renewal messages that failed (server offline, MCPUnified unreachable, template not yet
 * approved). They're sent once when the subscription is created, so without this a failure would be final.
 * Messages from the last 7 days; each one waits 15 minutes between tries unless `force` (the "maintenant" button).
 */
export async function retrySubscriptionMessages(opts: { clubId?: string; force?: boolean } = {}) {
  const out = { sent: 0, failed: 0, skipped: 0, waiting: 0 };
  if (!isConfigured()) return out;
  await syncFailedReceipts(opts.clubId).catch(err => console.error("WhatsApp receipts sync:", err));
  const rows = await db.execute(sql`
    SELECT w.club_id, w.member_id, w.type, w.dedupe_key FROM whatsapp_messages w
     JOIN whatsapp_settings s ON s.club_id = w.club_id AND s.enabled
     WHERE w.type IN ('welcome', 'renewal')
       AND (w.status = 'no_template' OR (w.status = 'failed' AND w.attempts < ${MAX_ATTEMPTS}))
       AND w.created_at > now() - interval '7 days'
       AND (${!!opts.force} OR w.updated_at < now() - interval '15 minutes')
       AND (${opts.clubId ?? null}::text IS NULL OR w.club_id = ${opts.clubId ?? null})
     ORDER BY w.created_at LIMIT 200`);
  for (const r of rows.rows as any[]) {
    if (!waClubAllowed(r.club_id) || !r.member_id) continue;
    const s = await getSettings(r.club_id);
    if (r.type === "welcome" ? !s.welcomeEnabled : !s.renewalEnabled) continue;
    // The subscription the message was about: named in the renewal key, the member's first one for the welcome.
    const subId = r.type === "renewal" ? String(r.dedupe_key).split(":")[1] : null;
    const sub = (await db.execute(sql`
      SELECT s.start_date, s.end_date, m.first_name, m.phone, COALESCE(m.wa_opt_out, false) AS opt_out
        FROM subscriptions s JOIN members m ON m.id = s.member_id
       WHERE s.member_id = ${r.member_id} AND (${subId}::text IS NULL OR s.id = ${subId})
         AND s.status <> 'cancelled' AND COALESCE(s.is_trial_session, false) = false
       ORDER BY s.start_date, s.created_at LIMIT 1`)).rows[0] as any;
    const phone = normalizePhone(sub?.phone);
    if (!sub || !phone || sub.opt_out) continue;
    const res = await sendTemplate({
      clubId: r.club_id, memberId: r.member_id, type: r.type, phone,
      params: bilingual(sub.first_name.trim(), await clubName(r.club_id),
        frDate(String(sub.start_date).slice(0, 10)), frDate(String(sub.end_date).slice(0, 10))),
      dedupeKey: r.dedupe_key,
    });
    out[res]++;
    await sleep(150);
  }
  return out;
}

// ---------- daily job ----------

export type DailyResult = { clubId: string; sent: number; failed: number; skipped: number; waiting: number; ran: boolean; reason?: string };

async function runDailyForClub(clubId: string, today: string): Promise<DailyResult> {
  const s = await getSettings(clubId);
  const name = await clubName(clubId);
  const result: DailyResult = { clubId, sent: 0, failed: 0, skipped: 0, waiting: 0, ran: true };
  const count = (r: SendResult) => { result[r]++; };
  const optedIn = sql`COALESCE(m.wa_opt_out, false) = false AND m.phone IS NOT NULL AND m.phone <> ''`;

  // 1. Subscription expiring within N days (member's latest active subscription only). Sent once per end date (the
  //    dedupe key); every day until then it's tried again if it failed, so a bad day doesn't lose the reminder.
  if (s.expiryEnabled) {
    const target = addDays(today, s.expiryDaysBefore);
    const rows = await db.execute(sql`
      SELECT m.id, m.first_name, m.phone, x.end_date FROM members m
      JOIN (SELECT member_id, MAX(end_date) AS end_date FROM subscriptions
            WHERE club_id = ${clubId} AND status = 'active' GROUP BY member_id) x ON x.member_id = m.id
      WHERE m.club_id = ${clubId} AND x.end_date >= ${today} AND x.end_date <= ${target} AND ${optedIn}`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      count(await sendTemplate({
        clubId, memberId: r.id, type: "expiry", phone,
        params: bilingual(r.first_name.trim(), name, frDate(r.end_date)),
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
        params: bilingual(r.first_name.trim(), name),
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
          WHERE w.member_id = m.id AND w.type = 'credit' AND w.status = 'sent'
            AND w.created_at > now() - make_interval(days => ${s.creditIntervalDays}))`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      const amount = Number(r.credit).toFixed(2).replace(/\.00$/, "");
      count(await sendTemplate({
        clubId, memberId: r.id, type: "credit", phone,
        params: bilingual(r.first_name.trim(), `${amount} MAD`, name),
        dedupeKey: `credit:${r.id}:${today}`,
      }));
      await sleep(150);
    }
  }
  // 4. Win-back: the member's last subscription ended winbackDays ago (or up to 60 days more, so nobody is missed
  //    if a day is skipped) and they haven't renewed. Sent once per lapse (the dedupe key holds that end date).
  if (s.winbackEnabled) {
    const from = addDays(today, -(s.winbackDays + 60));
    const to = addDays(today, -s.winbackDays);
    const rows = await db.execute(sql`
      SELECT m.id, m.first_name, m.phone, x.end_date FROM members m
      JOIN (SELECT member_id, MAX(end_date) AS end_date FROM subscriptions
            WHERE club_id = ${clubId} AND status <> 'cancelled' AND COALESCE(is_trial_session, false) = false
            GROUP BY member_id) x ON x.member_id = m.id
      WHERE m.club_id = ${clubId} AND x.end_date > ${from} AND x.end_date <= ${to} AND ${optedIn}
        -- one win-back per lapse: skip members already reached since that end date (e.g. by the old bulk button)
        AND NOT EXISTS (SELECT 1 FROM whatsapp_messages w WHERE w.member_id = m.id AND w.type = 'winback'
                          AND w.status IN ('sent', 'pending') AND w.created_at >= x.end_date::date)`);
    for (const r of rows.rows as any[]) {
      const phone = normalizePhone(r.phone);
      if (!phone) continue;
      count(await sendTemplate({
        clubId, memberId: r.id, type: "winback", phone,
        params: bilingual(r.first_name.trim(), name),
        dedupeKey: `winback:${r.id}:${r.end_date}`,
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
  await syncFailedReceipts(opts.clubId).catch(err => console.error("WhatsApp receipts sync:", err));
  const { date: today, hour } = localNow();
  const allClubs = await db.select({ id: clubs.id }).from(clubs);
  const results: DailyResult[] = [];
  for (const c of allClubs) {
    if (opts.clubId && c.id !== opts.clubId) continue;
    if (!waClubAllowed(c.id)) continue; // the number is reserved for another club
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
      results.push({ clubId: c.id, sent: 0, failed: 0, skipped: 0, waiting: 0, ran: false, reason: err.message });
    }
  }
  return results;
}

/** In-process scheduler: checks every 10 minutes while the app is awake. */
export function startScheduler() {
  const tick = () => {
    Promise.allSettled([
      runDaily().catch(err => console.error("WhatsApp scheduler:", err)),
      retrySubscriptionMessages().catch(err => console.error("WhatsApp retry:", err)),
    ]).then(() => checkAndAlert()).catch(err => console.error("WhatsApp alert email:", err));
  };
  setTimeout(tick, 30_000);
  setInterval(tick, 10 * 60_000).unref();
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
  await db.execute(sql`ALTER TABLE whatsapp_messages ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 1`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_club_idx ON whatsapp_messages (club_id, created_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_member_idx ON whatsapp_messages (member_id, type)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS whatsapp_messages_wa_idx ON whatsapp_messages (wa_message_id)`);
  await db.execute(sql`ALTER TABLE whatsapp_settings ADD COLUMN IF NOT EXISTS winback_enabled boolean NOT NULL DEFAULT true`);
  await db.execute(sql`ALTER TABLE whatsapp_settings ADD COLUMN IF NOT EXISTS renewal_enabled boolean NOT NULL DEFAULT true`);
  await db.execute(sql`ALTER TABLE whatsapp_settings ADD COLUMN IF NOT EXISTS winback_days integer NOT NULL DEFAULT 30`);
  await db.execute(sql`ALTER TABLE whatsapp_settings ALTER COLUMN winback_enabled SET DEFAULT true`);
  // The win-back runs automatically (one message per member, winbackDays after the end). A previous version switched
  // it off for every club; switch it back on once. After that it is the club's own setting again.
  await db.execute(sql`CREATE TABLE IF NOT EXISTS wa_app_config (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
  const done = await db.execute(sql`INSERT INTO wa_app_config (key, value) VALUES ('winback_restored', 'v1') ON CONFLICT (key) DO NOTHING RETURNING key`);
  if (done.rows.length) {
    await db.execute(sql`UPDATE whatsapp_settings SET winback_enabled = true`);
    console.log("[wa] automatic win-back switched back on for every club");
  }
}

export async function listMessages(clubId: string, opts: { limit?: number; from?: string; to?: string } = {}) {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const conds = [eq(whatsappMessages.clubId, clubId)];
  // Dates are Morocco calendar days (Africa/Casablanca), both ends included.
  if (opts.from && day.test(opts.from))
    conds.push(sql`${whatsappMessages.createdAt} >= (${opts.from}::date::timestamp AT TIME ZONE 'Africa/Casablanca')`);
  if (opts.to && day.test(opts.to))
    conds.push(sql`${whatsappMessages.createdAt} < ((${opts.to}::date + 1)::timestamp AT TIME ZONE 'Africa/Casablanca')`);
  // Delivery / read receipts arrive later through the webhook (wa_local_messages, same phone, sent just then):
  // a message that left as "sent" shows what WhatsApp said afterwards (received, read, or failed and why).
  const receipt = (col: string) => sql.raw(`(SELECT l.${col} FROM wa_local_messages l
      WHERE l.direction = 'out' AND l.phone = whatsapp_messages.phone AND l.status IN ('delivered', 'read', 'failed')
        AND l.at BETWEEN whatsapp_messages.created_at - interval '2 minutes' AND whatsapp_messages.updated_at + interval '2 minutes'
      ORDER BY l.at DESC LIMIT 1)`);
  return db.select({
    id: whatsappMessages.id, type: whatsappMessages.type, phone: whatsappMessages.phone,
    status: sql<string>`CASE WHEN ${whatsappMessages.status} = 'sent' THEN COALESCE(${receipt("status")}, 'sent') ELSE ${whatsappMessages.status} END`,
    error: sql<string | null>`CASE WHEN ${whatsappMessages.status} = 'sent' THEN ${receipt("error")} ELSE ${whatsappMessages.error} END`,
    createdAt: whatsappMessages.createdAt,
    memberId: whatsappMessages.memberId, firstName: members.firstName, lastName: members.lastName,
  }).from(whatsappMessages)
    .leftJoin(members, eq(members.id, whatsappMessages.memberId))
    .where(and(...conds))
    .orderBy(desc(whatsappMessages.createdAt))
    .limit(Math.min(Math.max(opts.limit ?? 100, 1), 2000));
}

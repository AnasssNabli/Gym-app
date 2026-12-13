// WhatsApp alerts to the owner when automatic messages can't be sent: Meta payment problem, account blocked, wrong API key,
// template refused, number not on WhatsApp… Checked every 10 minutes (whatsapp.ts scheduler). Each kind of problem is
// reported once, then again only if it is still happening later (6 h for account problems that block everything, 24 h else).
//
// The owner's number is set in the app (WhatsApp → Connexion WhatsApp → Alertes WhatsApp) or WA_ALERT_PHONE in .env.
// Sent with the template gym_admin_alert, or as plain text when the owner wrote to the number in the last 24 h.
// Note: when Meta blocks the number (payment), this alert may be blocked too; the problem also shows in the app.
import { classifyError } from "mcpunified-whatsapp/core";
import { sendNotice } from "mcpunified-whatsapp/server";
import { pool } from "../db";
import { waAlertPhone } from "./config";
import { withWa } from "./index";

export const ALERT_TEMPLATE = "gym_admin_alert"; // {{1}} count, {{2}} cause, {{3}} what to do

const STATE_KEY = "alert_state";
const HOUR = 3600_000;

type Failure = { source: "send" | "delivery"; error: string; phone: string; member: string | null; type: string | null; club: string | null; at: Date };
type Group = { key: string; level: string; reason: string; failures: Failure[] };

const TYPE_LABEL: Record<string, string> = {
  welcome: "Bienvenue", renewal: "Renouvellement", expiry: "Expiration", birthday: "Anniversaire",
  credit: "Crédit", winback: "Relance", test: "Test",
};

/** What the problem means and what to do, in French, by WhatsApp's error text. */
function explain(error: string, reason: string): { title: string; fix: string } {
  const t = error.toLowerCase();
  if (/payment|billing|eligibility|131042/.test(t))
    return { title: "Problème de paiement Meta (WhatsApp Business)", fix: "Ajoutez ou vérifiez le moyen de paiement : business.facebook.com → WhatsApp Manager → Paramètres de paiement. Aucun message modèle ne part tant que ce n'est pas réglé." };
  if (/api key|unauthori[sz]ed|\b401\b|access token|\b190\b/.test(t))
    return { title: "Clé API MCPUnified refusée", fix: "Copiez une nouvelle clé dans MCPUnified → Settings, puis collez-la dans GyManager → WhatsApp → Connexion WhatsApp." };
  if (/fetch failed|enotfound|econnrefused|etimedout|timeout|unreachable/.test(t))
    return { title: "Le serveur n'arrive pas à joindre MCPUnified", fix: "Vérifiez la connexion réseau du serveur (Contabo) vers mcpunified.com." };
  if (/no number connected|not connected/.test(t))
    return { title: "Aucun numéro WhatsApp connecté", fix: "Reconnectez le numéro dans MCPUnified." };
  if (/spam rate|131048|rate limit|130429|80007|too many requests|messaging limit|limit reached|131064/.test(t))
    return { title: "Limite d'envoi WhatsApp atteinte", fix: "Meta limite temporairement le numéro. Les envois reprendront ; évitez les gros envois pendant quelques heures." };
  if (/locked|restricted|disabled|blocked|suspended|131031|polic|\b368\b/.test(t))
    return { title: "Compte WhatsApp restreint ou bloqué par Meta", fix: "Consultez WhatsApp Manager (business.facebook.com) pour la raison et faites appel si besoin." };
  if (reason === "template")
    return { title: "Modèle de message refusé ou mal rempli", fix: "Vérifiez dans MCPUnified que le modèle est approuvé et que ses variables sont correctes." };
  if (reason === "undeliverable")
    return { title: "Numéro sans WhatsApp ou invalide", fix: "Corrigez le numéro de téléphone du membre dans GyManager." };
  if (reason === "stopped")
    return { title: "Le membre a refusé les messages (STOP)", fix: "Rien à faire : il ne recevra plus de messages automatiques." };
  if (reason === "meta_limit")
    return { title: "Meta a bloqué ce message pour ce membre", fix: "Meta limite les messages marketing par personne. Rien à faire, un prochain message pourra passer." };
  return { title: "Message non envoyé", fix: "Voir l'erreur ci-dessous ; si elle se répète, contactez le support MCPUnified." };
}

async function readState(): Promise<{ checkedAt: string; sent: Record<string, string> }> {
  const { rows } = await pool.query(`SELECT value FROM wa_app_config WHERE key = $1`, [STATE_KEY]);
  try { return JSON.parse(rows[0]?.value); } catch { return { checkedAt: new Date(Date.now() - HOUR).toISOString(), sent: {} }; }
}
async function writeState(state: { checkedAt: string; sent: Record<string, string> }) {
  await pool.query(
    `INSERT INTO wa_app_config (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [STATE_KEY, JSON.stringify(state)]);
}

async function failuresSince(since: Date): Promise<Failure[]> {
  // Refused right away (MCPUnified / WhatsApp said no when sending).
  const sends = await pool.query(`
    SELECT w.error, w.phone, w.type, w.updated_at AS at, c.name AS club,
           NULLIF(trim(coalesce(m.first_name, '') || ' ' || coalesce(m.last_name, '')), '') AS member
      FROM whatsapp_messages w
      LEFT JOIN members m ON m.id = w.member_id
      LEFT JOIN clubs c ON c.id = w.club_id
     WHERE w.status = 'failed' AND w.type <> 'test' AND w.updated_at > $1
       AND COALESCE(w.error, '') NOT LIKE 'Livraison : %'  -- counted below from the webhook
     ORDER BY w.updated_at DESC LIMIT 500`, [since]);
  // Accepted, then not delivered (WhatsApp's answer arrives later through the webhook: payment problems show up here).
  const deliveries = await pool.query(`
    SELECT l.error, l.phone, l.failed_at AS at, w.type, c.name AS club,
           NULLIF(trim(coalesce(m.first_name, '') || ' ' || coalesce(m.last_name, '')), '') AS member
      FROM wa_local_messages l
      LEFT JOIN LATERAL (
        SELECT * FROM whatsapp_messages w WHERE w.phone = l.phone AND w.created_at BETWEEN l.at - interval '2 minutes' AND l.at + interval '2 minutes'
         ORDER BY w.created_at DESC LIMIT 1) w ON true
      LEFT JOIN members m ON m.id = w.member_id
      LEFT JOIN clubs c ON c.id = w.club_id
     WHERE l.direction = 'out' AND l.status = 'failed' AND l.failed_at > $1
     ORDER BY l.failed_at DESC LIMIT 500`, [since]);
  return [
    ...sends.rows.map((r: any) => ({ source: "send" as const, error: r.error || "Erreur inconnue", phone: r.phone, member: r.member, type: r.type, club: r.club, at: r.at })),
    ...deliveries.rows.map((r: any) => ({ source: "delivery" as const, error: r.error || "Échec de livraison", phone: r.phone, member: r.member, type: r.type, club: r.club, at: r.at })),
  ];
}

function group(failures: Failure[]): Group[] {
  const groups = new Map<string, Group>();
  for (const f of failures) {
    const c = classifyError(f.error);
    const title = explain(f.error, c.reason).title;
    const key = `${c.level}:${title}`;
    if (!groups.has(key)) groups.set(key, { key, level: c.level, reason: c.reason, failures: [] });
    groups.get(key)!.failures.push(f);
  }
  // Account problems first: they stop every message.
  return Array.from(groups.values()).sort((a, b) => Number(b.level === "account") - Number(a.level === "account") || b.failures.length - a.failures.length);
}

const when = (d: Date) => new Date(d).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" });

/** The alert: template variables (main cause) and the fuller plain text (all causes, some members). */
function render(groups: Group[]): { variables: string[]; text: string } {
  const total = groups.reduce((n, g) => n + g.failures.length, 0);
  const main = explain(groups[0].failures[0].error, groups[0].reason);
  const others = groups.length > 1 ? ` (+ ${groups.length - 1} autre(s) cause(s))` : "";
  const variables = [String(total), `${main.title}${others}`, main.fix];
  const lines = [`⚠️ Alerte GyManager : ${total} message(s) WhatsApp automatique(s) non envoyé(s).`];
  for (const g of groups) {
    const e = explain(g.failures[0].error, g.reason);
    lines.push("", `*${e.title}* (${g.failures.length})`, `À faire : ${e.fix}`, `Erreur : ${g.failures[0].error.slice(0, 160)}`);
    for (const f of g.failures.slice(0, 4)) {
      lines.push(`• ${when(f.at)} · ${f.member ?? "+" + f.phone} · ${TYPE_LABEL[f.type ?? ""] ?? f.type ?? "—"}${f.club ? " · " + f.club : ""}`);
    }
    if (g.failures.length > 4) lines.push(`… et ${g.failures.length - 4} autre(s)`);
  }
  let text = lines.join("\n");
  if (text.length > 1000) text = text.slice(0, 990) + "\n…";
  return { variables, text };
}

/** Sends one alert to the owner's number. Throws with the reason if it couldn't leave. */
async function sendAlert(phone: string, variables: string[], text: string) {
  const r = await withWa(() => sendNotice({ phone, template: { name: ALERT_TEMPLATE, variables }, text }));
  if (r.sent) return;
  const why: Record<string, string> = {
    not_connected: "WhatsApp n'est pas connecté (clé API MCPUnified).",
    bad_number: "Numéro d'alerte invalide.",
    stopped: "Ce numéro a envoyé STOP : il ne reçoit plus de messages.",
    no_template: `Le modèle ${ALERT_TEMPLATE} n'est pas encore approuvé par Meta. En attendant, envoyez un message (ex. « bonjour ») à votre numéro WhatsApp Business depuis ce téléphone : les alertes passeront pendant 24 h.`,
  };
  throw new Error(why[r.why] ?? `Refusé par WhatsApp : ${r.note}`);
}

let running = false;
/** Looks for new sending failures and sends them to the owner on WhatsApp. Called by the scheduler every 10 minutes. */
export async function checkAndAlert(): Promise<{ sent: boolean; failures: number }> {
  const to = waAlertPhone();
  if (!to || running) return { sent: false, failures: 0 };
  running = true;
  try {
    const now = new Date();
    const state = await readState();
    // The alerts themselves are left out, so a blocked number doesn't alert about its own alerts.
    const failures = (await failuresSince(new Date(state.checkedAt))).filter((f) => f.phone !== to);
    // Only the kinds of problem not already emailed recently.
    const due = group(failures).filter((g) => {
      const last = state.sent[g.key] ? new Date(state.sent[g.key]).getTime() : 0;
      return now.getTime() - last > (g.level === "account" ? 6 : 24) * HOUR;
    });
    if (due.length) {
      const alert = render(due);
      try {
        await sendAlert(to, alert.variables, alert.text);
      } catch (e: any) {
        // Not marked as reported: tried again at the next check (the failures stay in the window).
        console.warn("[wa alerts] alert not sent:", e.message);
        return { sent: false, failures: failures.length };
      }
      for (const g of due) state.sent[g.key] = now.toISOString();
    }
    // Forget kinds not seen for a week.
    for (const [k, v] of Object.entries(state.sent)) if (now.getTime() - new Date(v).getTime() > 7 * 24 * HOUR) delete state.sent[k];
    state.checkedAt = now.toISOString();
    await writeState(state);
    return { sent: due.length > 0, failures: failures.length };
  } finally {
    running = false;
  }
}

/** "Envoyer un test" in the app. */
export async function sendTestAlert(phone: string) {
  await sendAlert(phone, ["0", "Test des alertes", "Rien, c'est un test. Vous recevrez ce type de message si des envois automatiques échouent."],
    "✅ GyManager : test des alertes WhatsApp. Vous recevrez un message ici si des messages automatiques ne partent pas (paiement Meta, compte bloqué, modèle refusé…).");
}

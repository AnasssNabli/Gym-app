// Email alerts when WhatsApp messages can't be sent: Meta payment problem, account blocked, wrong API key, template
// refused, number not on WhatsApp… Checked every 10 minutes (whatsapp.ts scheduler). Each kind of problem is emailed once,
// then again only if it is still happening later (6 h for account problems that block everything, 24 h for the rest).
//
// Needs, in the server's .env:  SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASS, optionally SMTP_FROM.
// The recipient is set in the app (WhatsApp → Connexion WhatsApp → Email d'alerte) or WA_ALERT_EMAIL in .env.
import nodemailer from "nodemailer";
import { classifyError } from "mcpunified-whatsapp/core";
import { pool } from "../db";
import { waAlertEmail, waPublicOrigin, smtpConfigured } from "./config";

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

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]!));
const when = (d: Date) => new Date(d).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" });

function render(groups: Group[]): { subject: string; html: string; text: string } {
  const blocking = groups.find((g) => g.level === "account");
  const total = groups.reduce((n, g) => n + g.failures.length, 0);
  const subject = blocking
    ? `⚠️ WhatsApp GyManager : ${explain(blocking.failures[0].error, blocking.reason).title}`
    : `⚠️ WhatsApp GyManager : ${total} message${total > 1 ? "s" : ""} non envoyé${total > 1 ? "s" : ""}`;
  const link = waPublicOrigin() ? `${waPublicOrigin()}/whatsapp` : "";
  const parts: string[] = [];
  const lines: string[] = [];
  for (const g of groups) {
    const e = explain(g.failures[0].error, g.reason);
    const rows = g.failures.slice(0, 15).map((f) =>
      `<tr><td>${when(f.at)}</td><td>${esc(f.member ?? "—")}</td><td>${esc(TYPE_LABEL[f.type ?? ""] ?? f.type ?? "—")}</td><td>+${esc(f.phone)}</td><td>${esc(f.club ?? "")}</td></tr>`).join("");
    parts.push(`
      <h3 style="margin:20px 0 4px;color:${g.level === "account" ? "#b91c1c" : "#92400e"}">${esc(e.title)} — ${g.failures.length} message${g.failures.length > 1 ? "s" : ""}</h3>
      <p style="margin:4px 0"><b>Que faire :</b> ${esc(e.fix)}</p>
      <p style="margin:4px 0;color:#555;font-size:13px"><b>Erreur WhatsApp :</b> ${esc(g.failures[0].error)}</p>
      <table cellpadding="4" style="border-collapse:collapse;font-size:13px;margin-top:6px" border="1">
        <tr style="background:#f3f4f6"><th>Date</th><th>Membre</th><th>Type</th><th>Téléphone</th><th>Club</th></tr>${rows}
      </table>${g.failures.length > 15 ? `<p style="font-size:13px">… et ${g.failures.length - 15} autre(s).</p>` : ""}`);
    lines.push(`${e.title} (${g.failures.length})\nQue faire : ${e.fix}\nErreur : ${g.failures[0].error}\n`);
  }
  const html = `<div style="font-family:Arial,sans-serif;max-width:720px">
    <p>Des messages WhatsApp automatiques de GyManager n'ont pas pu être envoyés.</p>${parts.join("")}
    ${link ? `<p style="margin-top:20px"><a href="${esc(link)}">Ouvrir WhatsApp → Rappels automatiques</a></p>` : ""}
    <p style="color:#888;font-size:12px;margin-top:20px">Le même problème n'est signalé à nouveau que s'il continue (6 h pour un blocage du compte, 24 h sinon).</p></div>`;
  return { subject, html, text: `Des messages WhatsApp de GyManager n'ont pas pu être envoyés.\n\n${lines.join("\n")}${link ? `\n${link}` : ""}` };
}

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!smtpConfigured()) throw new Error("Envoi d'emails non configuré : ajoutez SMTP_HOST, SMTP_PORT, SMTP_USER et SMTP_PASS dans le fichier .env du serveur.");
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({ from: process.env.SMTP_FROM || `GyManager <${process.env.SMTP_USER}>`, to, subject, html, text });
}

let running = false;
/** Looks for new sending failures and emails them. Called by the scheduler every 10 minutes. */
export async function checkAndAlert(): Promise<{ emailed: boolean; failures: number }> {
  const to = waAlertEmail();
  if (!to || running) return { emailed: false, failures: 0 };
  running = true;
  try {
    const now = new Date();
    const state = await readState();
    const failures = await failuresSince(new Date(state.checkedAt));
    // Only the kinds of problem not already emailed recently.
    const due = group(failures).filter((g) => {
      const last = state.sent[g.key] ? new Date(state.sent[g.key]).getTime() : 0;
      return now.getTime() - last > (g.level === "account" ? 6 : 24) * HOUR;
    });
    if (due.length) {
      if (!smtpConfigured()) {
        console.warn("[wa alerts] failures found but SMTP_* is not set in .env: no email sent");
        return { emailed: false, failures: failures.length };
      }
      const mail = render(due);
      await sendMail(to, mail.subject, mail.html, mail.text);
      for (const g of due) state.sent[g.key] = now.toISOString();
    }
    // Forget kinds not seen for a week.
    for (const [k, v] of Object.entries(state.sent)) if (now.getTime() - new Date(v).getTime() > 7 * 24 * HOUR) delete state.sent[k];
    state.checkedAt = now.toISOString();
    await writeState(state);
    return { emailed: due.length > 0, failures: failures.length };
  } finally {
    running = false;
  }
}

/** "Envoyer un email de test" in the app. */
export async function sendTestAlert(to: string) {
  await sendMail(to, "✅ GyManager : test des alertes WhatsApp",
    `<div style="font-family:Arial,sans-serif"><p>Les alertes fonctionnent.</p><p>Vous recevrez un email ici si des messages WhatsApp automatiques ne partent pas (problème de paiement Meta, compte bloqué, modèle refusé, etc.).</p></div>`,
    "Les alertes fonctionnent. Vous recevrez un email ici si des messages WhatsApp automatiques ne partent pas.");
}

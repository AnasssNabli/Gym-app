// WhatsApp connection settings, set from the app (WhatsApp → Rappels automatiques → Connexion) so nobody has to edit
// the server. Stored in the database; a value in the server's .env, if any, takes precedence.
// The secrets are never sent back to the browser: only whether they are set, and the last 4 characters of the key.
import { pool } from "../db";
import { envFile } from "../env";

type Key = "api_key" | "webhook_secret" | "public_origin" | "club_id" | "alert_email";
const ENV: Record<Key, string> = {
  api_key: "MCPUNIFIED_API_KEY",
  webhook_secret: "MCPUNIFIED_WEBHOOK_SECRET",
  public_origin: "WA_PUBLIC_ORIGIN",
  club_id: "WA_CLUB_ID",
  alert_email: "WA_ALERT_EMAIL",
};

const saved = new Map<Key, string>();

export async function loadWaConfig() {
  await pool.query(`CREATE TABLE IF NOT EXISTS wa_app_config (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
  const { rows } = await pool.query<{ key: Key; value: string }>(`SELECT key, value FROM wa_app_config`);
  saved.clear();
  for (const r of rows) saved.set(r.key, r.value);
}

const fromEnv = (k: Key) => (process.env[ENV[k]] ?? "").trim();
const value = (k: Key) => fromEnv(k) || saved.get(k) || "";

export const waApiKey = () => value("api_key");
export const waWebhookSecret = () => value("webhook_secret");
export const waPublicOrigin = () => value("public_origin").replace(/\/$/, "");
/** The club the WhatsApp number is reserved for ("" = any club with Envoi automatique on). */
export const waClubId = () => value("club_id");
/** Whether this club may use the WhatsApp number. */
export const waClubAllowed = (clubId: string) => !waClubId() || waClubId() === clubId;
/** Where to email WhatsApp sending problems (Meta payment, account blocked, failures). */
export const waAlertEmail = () => value("alert_email");
export const smtpConfigured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
export const waBaseUrl = () => (process.env.MCPUNIFIED_BASE_URL || "https://mcpunified.com").replace(/\/$/, "");

/** What the settings screen shows: never the secrets themselves. */
export function waConnectionInfo() {
  const key = waApiKey();
  return {
    apiKeySet: !!key,
    apiKeyTail: key ? key.slice(-4) : null,
    apiKeyFromEnv: !!fromEnv("api_key"),
    webhookSecretSet: !!waWebhookSecret(),
    webhookSecretFromEnv: !!fromEnv("webhook_secret"),
    publicOrigin: waPublicOrigin() || null,
    publicOriginFromEnv: !!fromEnv("public_origin"),
    clubId: waClubId() || null,
    alertEmail: waAlertEmail() || null,
    alertEmailFromEnv: !!fromEnv("alert_email"),
    smtpConfigured: smtpConfigured(),
    // Helps find why .env isn't picked up: which file this server process read, and which WhatsApp names it held.
    envFile: { path: envFile.path, found: envFile.found, names: envFile.names.filter((n) => /^(MCPUNIFIED|WA|SMTP)_/.test(n)), pid: envFile.pid },
  };
}

/**
 * Checks a key against MCPUnified. "ok": accepted; "refused": MCPUnified says the key is wrong;
 * "unreachable": the check couldn't be done (network, firewall, MCPUnified down), with the reason.
 */
export async function checkApiKey(key: string): Promise<{ result: "ok" | "refused" | "unreachable"; detail?: string }> {
  try {
    const r = await fetch(`${waBaseUrl()}/api/templates`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": "GyManager/1.0" },
      signal: AbortSignal.timeout(15000),
    });
    const text = await r.text().catch(() => "");
    if (r.ok) return { result: "ok" };
    if (r.status === 401) return { result: "refused" };
    return { result: "unreachable", detail: `MCPUnified a répondu ${r.status} ${text.replace(/\s+/g, " ").slice(0, 160)}` };
  } catch (e: any) {
    const c = e?.cause;
    const detail = [e?.name === "TimeoutError" ? "délai dépassé (15 s)" : e?.message, c?.code, c?.message].filter(Boolean).join(" · ");
    console.error("[wa] MCPUnified check failed:", e, c ?? "");
    return { result: "unreachable", detail };
  }
}

/** Saves the given values ("" removes one). Undefined fields are left as they are. */
export async function saveWaConfig(patch: Partial<Record<Key, string>>) {
  for (const k of Object.keys(ENV) as Key[]) {
    const v = patch[k];
    if (v === undefined) continue;
    const t = v.trim();
    if (t) {
      await pool.query(
        `INSERT INTO wa_app_config (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [k, t],
      );
      saved.set(k, t);
    } else {
      await pool.query(`DELETE FROM wa_app_config WHERE key = $1`, [k]);
      saved.delete(k);
    }
  }
}

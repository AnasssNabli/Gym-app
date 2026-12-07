// WhatsApp connection settings, set from the app (WhatsApp → Rappels automatiques → Connexion) so nobody has to edit
// the server. Stored in the database; a value in the server's .env, if any, takes precedence.
// The secrets are never sent back to the browser: only whether they are set, and the last 4 characters of the key.
import { pool } from "../db";

type Key = "api_key" | "webhook_secret" | "public_origin";
const ENV: Record<Key, string> = {
  api_key: "MCPUNIFIED_API_KEY",
  webhook_secret: "MCPUNIFIED_WEBHOOK_SECRET",
  public_origin: "WA_PUBLIC_ORIGIN",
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
  };
}

/** Checks a key against MCPUnified: true if accepted, false if refused, throws if MCPUnified can't be reached. */
export async function checkApiKey(key: string): Promise<boolean> {
  const r = await fetch(`${waBaseUrl()}/api/templates`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
  if (r.status === 401 || r.status === 403) return false;
  if (!r.ok) throw new Error(`MCPUnified answered ${r.status}`);
  return true;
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

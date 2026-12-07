// Loads a .env file from the project root when there is one (self-hosted servers, e.g. Contabo).
// Values already set in the environment win. Imported first by server/index.ts, before anything reads process.env.
import fs from "fs";
import path from "path";

const file = path.join(process.cwd(), ".env");
/** Where the .env file was looked for, and what it held (names only), for the WhatsApp settings screen. */
export const envFile = { path: file, found: false, names: [] as string[], pid: process.pid };
if (fs.existsSync(file)) {
  envFile.found = true;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    envFile.names.push(m[1]);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

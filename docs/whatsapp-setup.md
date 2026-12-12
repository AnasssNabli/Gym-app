# WhatsApp — setup

GyManager's WhatsApp page (sidebar → WhatsApp, admins only) has two tabs:

- **Discussions**: the WhatsApp admin from [mcpunified-whatsapp](https://github.com/cakephp2/mcpunified-whatsapp):
  chats like WhatsApp Web, templates (write, check against Meta's rules, submit for review), AI agent, campaigns,
  limits. Members appear beside their chats with their club.
- **Rappels automatiques**: the gym's automatic messages: welcome, subscription expiring, birthday, credit
  reminder, and win-back (members expired 30+ days who haven't renewed, sent once per lapse). Switched on per club.

Messages go through **MCPUnified** (mcpunified.com), which connects the gym's WhatsApp Business number.
Safeguards from the library apply to everything: a number that wrote STOP gets nothing, free text only inside
WhatsApp's 24-hour window (otherwise an approved template), nothing is ever sent twice.

## 1. MCPUnified

1. In the MCPUnified dashboard, open WhatsApp → **Connect with Facebook** and connect the gym's own number
   (a `+1 555…` number is Meta's test number: it can only write to a few allowed numbers).
2. Settings → copy the **API key**.
3. Settings → **Webhook URL**: `https://<your-app-domain>/api/wa/webhook`, and copy the **webhook signing secret**.

## 2. Connect from the app

WhatsApp → **Rappels automatiques** → **Connexion WhatsApp**: paste the API key and the webhook signing secret, check
the app's address, then **Enregistrer**. The key is checked with MCPUnified before it's saved. They're stored in the
database (table `wa_app_config`), never shown again in the browser (only the key's last 4 characters), and nothing
needs restarting. The card also shows the webhook URL to paste in MCPUnified.

Alternatively, put them in the `.env` file at the app's root on the server and restart; a value in `.env` wins
over the one saved in the app:

| Variable | Value |
|---|---|
| `MCPUNIFIED_API_KEY` | the API key from step 1.2 |
| `MCPUNIFIED_WEBHOOK_SECRET` | the signing secret from step 1.3 (without it the webhook refuses every event) |
| `WA_PUBLIC_ORIGIN` | the app's address, e.g. `https://gym.example.com` |
| `CRON_SECRET` | optional, any long random text (step 4) |
| `WA_BRAND_NAME` | optional, the name in messages (default `Fitness Center`) |
| `ANTHROPIC_API_KEY` | optional, turns on the AI agent that answers members |

The tables are created when the app starts; no migration to run.

## 3. Templates

WhatsApp only lets a business write first with a template it approved. In **WhatsApp → Discussions →
Templates → New template**, create these (already submitted on the MCPUnified account; language French, names exactly as below). `{{1}}`, `{{2}}`… are
filled in by the app.

| Name | When | Language | Variables (Arabic part, then the same for French) |
|---|---|---|---|
| `gym_welcome_rules` | first paid subscription: welcome, dates, club rules | Arabic + French | first name, club, start date, end date |
| `gym_subscription_renewed` | every later subscription: new dates | Arabic + French | first name, club, start date, end date |
| `gym_expiring_ar_fr` | N days before the end date | Arabic + French | first name, club, end date |
| `gym_credit_ar_fr` | every N days while money is owed | Arabic + French | first name, amount, club |
| `gym_winback_v2` | once, 30+ days after the end, if not renewed | Arabic + French | first name, club |
| `gym_birthday_ar_fr` | on the birthday | Arabic + French | first name, club |

All are already submitted on the MCPUnified account (category Utility, except `gym_birthday_ar_fr`: Marketing). The
bilingual templates repeat their variables for the French part; the app sends each value twice. The older
French-only templates and `gym_winback_ar_fr` (`gym_welcome`, `gym_subscription_expiring`, `gym_credit_reminder`, `gym_member_winback`)
are no longer used.

Until a template is approved, its reminders wait (status "Modèle non approuvé") and are tried again on the next run.
A member who wrote in the last 24 hours gets the same words as a plain message.

## 4. Daily trigger

The app checks by itself every 10 minutes, so on an always-on server this step is optional. As a backup, create a daily job (cron on the server, or e.g.
cron-job.org) shortly after the "Heure d'envoi" set in Rappels automatiques (default 10:00 Africa/Casablanca):

- URL: `https://<your-app-domain>/api/whatsapp/cron`
- Method: `POST`
- Header: `x-cron-secret: <CRON_SECRET>`

While the app is awake it also checks by itself every 10 minutes, and the library's engine runs its own timers
(scheduled campaigns, delivery tracking, AI replies).

## 5. Test

Rappels automatiques → *Tester* → your own number → **Envoyer un test** (uses `gym_subscription_renewed`, so it must be
approved). Then switch **Envoi automatique** on.

## How it fits together

- `server/wa/index.ts`: mounts the library's handlers on Express at `/api/wa/*`, the MCPUnified webhook, and the
  member directory (gym members → library contacts).
- `server/wa/mcpunifiedProvider.ts`: MCPUnified doesn't store messages, so chat history is kept in
  `wa_local_messages` (fed by the webhook and by our own sends) and served to the library from there.
- `server/whatsapp.ts`: the gym reminders, sent with the library's `sendNotice`.
- The library is installed from GitHub, pinned to a commit in `package.json`. `.npmrc` sets `legacy-peer-deps`
  because the library declares React 19 and the app runs React 18 (tested: it works).

## WhatsApp alerts when messages can't be sent

Every 10 minutes the server looks for automatic messages that failed: refused right away, or accepted and then
not delivered (WhatsApp's answer comes later through the webhook; a Meta payment problem, error 131042, shows up there).
If there are any, it sends the owner a WhatsApp message: how many failed, the cause and what to do. The same kind of
problem is reported again only if it continues: after 6 h for account problems (payment, account blocked, API key), 24 h otherwise.

1. Number: WhatsApp → Rappels automatiques → Connexion WhatsApp → **Alertes WhatsApp** (or `WA_ALERT_PHONE` in `.env`),
   digits with the country code, e.g. `212612345678`.
2. Template: `gym_admin_alert` (UTILITY, French): `{{1}}` number of failed messages, `{{2}}` cause, `{{3}}` what to do.
   Until Meta approves it, the alert goes as plain text only if the owner wrote to the business number in the last 24 h.
3. Click **Envoyer un test** to check.

Limit: when Meta blocks the number itself (payment, account restricted), the alert can be blocked too. The failures
still show in the app (Historique, and the "Auto : Échec" badges).

## Webhook not receiving events

WhatsApp → Rappels automatiques → Connexion WhatsApp shows the webhook's state:

- **Webhook OK**: events arrive.
- **Secret incorrect** (red): MCPUnified reaches the server but its signature doesn't match. Copy the
  *Webhook signing secret* again from mcpunified.com → Settings into the app (or fix `MCPUNIFIED_WEBHOOK_SECRET` in `.env`,
  which takes precedence over the app).
- **Aucun événement reçu** (yellow): nothing signed by MCPUnified ever arrived.
  1. Check the Webhook URL in mcpunified.com → Settings is exactly `https://gymanager.online/api/wa/webhook`
     (not `www.`: the redirect turns the POST into a GET, and not `http://`).
  2. Check MCPUnified → Logs for the delivery error.
  3. If MCPUnified runs on the same machine as GyManager (both domains on one IP), it can fail to reach
     gymanager.online through the public IP (same problem as GyManager → mcpunified.com). Give MCPUnified's container
     a route through the host, in its docker-compose service:
     ```yaml
     extra_hosts:
       - "gymanager.online:host-gateway"
     ```
     then `docker compose up -d`. MCPUnified retries waiting events (for 72 h), so they arrive once it's fixed.

## AI agent (WhatsApp → Discussions → AI Agent)

Needs an Anthropic API key in the server's `.env`, then a restart:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Optional: `WA_AI_MODEL_SMART` (answers, default claude-sonnet-5-5) and `WA_AI_MODEL_FAST` (classifiers, default
claude-haiku-5-5). Without the key the page says "The AI can't answer on this server". The `@anthropic-ai/sdk`
package is a dependency of the app (`npm install` on the server after pulling).

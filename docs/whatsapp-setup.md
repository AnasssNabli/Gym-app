# WhatsApp automatic messages — setup

GyManager sends 4 automatic messages through Meta's official WhatsApp Cloud API:
welcome, subscription expiring soon, happy birthday, and credit reminder.
Nothing is sent until the steps below are done **and** "Envoi automatique" is
switched on in the app (sidebar → WhatsApp, admin only, per club).

## 1. Meta account (business.facebook.com / developers.facebook.com)

1. Create (or pick) the gym's **Business portfolio** and start **Business verification**.
2. At developers.facebook.com → **Create app** → type **Business** → add the **WhatsApp** product, linked to that portfolio.
3. WhatsApp → **API Setup**: add the gym's phone number (it must not be active in the WhatsApp / WhatsApp Business app) and get the display name approved.
4. Add a **payment method** in WhatsApp Manager.
5. Business Settings → **System users** → create an Admin system user → **Assign assets**: the app and the WhatsApp account (full control) → **Generate token** with permissions `whatsapp_business_messaging` and `whatsapp_business_management`, expiry **Never**.

## 2. Templates (WhatsApp Manager → Message templates → Create)

Create these 4 templates, language **French (fr)**, names exactly as below.
Variables `{{1}}`, `{{2}}`… are filled in by the app.

### `gym_welcome` — category Utility
```
Bonjour {{1}} 👋

Bienvenue chez {{2}} ! Nous sommes ravis de vous compter parmi nos membres.
Pour toute question, répondez simplement à ce message.

À très vite à la salle 💪
```
Sample values: `Youssef`, `Fitness Center`

### `gym_subscription_expiring` — category Utility
```
Bonjour {{1}},

Votre abonnement se termine le {{2}}. Pensez à le renouveler à l'accueil de {{3}} pour continuer à vous entraîner sans interruption.

Merci et à bientôt !
```
Sample values: `Youssef`, `02/12/2026`, `Fitness Center`

### `gym_birthday` — category Marketing
```
🎂 Joyeux anniversaire {{1}} !

Toute l'équipe de {{2}} vous souhaite une excellente journée. Continuez à dépasser vos limites, on est fiers de vous 💪

🎉 Bonne fête !
```
Sample values: `Youssef`, `Fitness Center`

### `gym_credit_reminder` — category Utility
```
Bonjour {{1}},

Il reste un montant de {{2}} à régler pour votre abonnement chez {{3}}. Merci de régulariser votre paiement à l'accueil.

Cordialement.
```
Sample values: `Youssef`, `300 MAD`, `Fitness Center`

Members can reply **STOP** to any message to stop receiving automatic messages.

## 3. Replit Secrets (Tools → Secrets), then redeploy

| Secret | Value |
|---|---|
| `WHATSAPP_TOKEN` | the system user token from step 1.5 |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → API Setup → Phone number ID |
| `WHATSAPP_VERIFY_TOKEN` | any long random text you choose (used in step 4) |
| `WHATSAPP_APP_SECRET` | App settings → Basic → App secret (verifies webhooks) |
| `CRON_SECRET` | any long random text you choose (used in step 5) |

Optional: `WHATSAPP_TEMPLATE_LANG` (default `fr`), `WHATSAPP_API_VERSION` (default `v23.0`).

## 4. Webhook (delivery status + STOP replies)

Developer app → WhatsApp → **Configuration** → Webhook:
- Callback URL: `https://<your-app-domain>/api/whatsapp/webhook`
- Verify token: the same text as `WHATSAPP_VERIFY_TOKEN`
- Subscribe to the **messages** field.

## 5. Daily trigger

The deployment is Replit *autoscale*, which sleeps when nobody uses the app, so
an external scheduler wakes it once a day. Create a free job at e.g.
cron-job.org (every day at 10:00 Africa/Casablanca, or a bit after the "Heure
d'envoi" set in the app):

- URL: `https://<your-app-domain>/api/whatsapp/cron`
- Method: `POST`
- Header: `x-cron-secret: <CRON_SECRET>`

While the app is awake it also checks by itself every 10 minutes. Each club's
daily run happens once per day, and each message is recorded so it is never
sent twice.

## 6. Test

In the app: sidebar → **WhatsApp** → enter your own number under *Tester* →
**Envoyer un test**. Then switch **Envoi automatique** on.

// "Connexion WhatsApp": paste the MCPUnified API key and webhook secret from the app instead of the server's .env.
// The secrets are write-only: the server only says whether they're set (and the key's last 4 characters).
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, CheckCircle2, Copy, KeyRound, BellRing } from "lucide-react";

export type ConnectionInfo = {
  apiKeySet: boolean; apiKeyTail: string | null; apiKeyFromEnv: boolean;
  webhookSecretSet: boolean; webhookSecretFromEnv: boolean;
  publicOrigin: string | null; publicOriginFromEnv: boolean;
  envFile?: { path: string; found: boolean; names: string[]; pid: number };
  clubId?: string | null;
  alertPhone?: string | null; alertPhoneFromEnv?: boolean;
  webhook?: { lastOkAt: string | null; lastRefusedAt: string | null; refusedSinceOk: number; lastAttempt: string | null };
};

const ago = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

/** Is the webhook receiving MCPUnified's events? Tells "can't reach us" apart from "wrong secret". */
function WebhookStatus({ info }: { info: ConnectionInfo }) {
  const w = info.webhook;
  if (!info.webhookSecretSet) return null;
  const refusedLast = w?.lastRefusedAt && (!w.lastOkAt || w.lastRefusedAt > w.lastOkAt);
  if (refusedLast) {
    return (
      <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm" data-testid="wa-webhook-status">
        <b>Webhook : secret incorrect.</b> MCPUnified arrive bien jusqu'au serveur, mais ses événements sont refusés
        ({w!.refusedSinceOk} refus, dernier le {ago(w!.lastRefusedAt!)}). Copiez à nouveau le <i>Webhook signing secret</i> depuis
        mcpunified.com → Settings et collez-le ci-dessous (Modifier → Secret du webhook)
        {info.webhookSecretFromEnv ? " — il est défini dans le fichier .env du serveur : corrigez MCPUNIFIED_WEBHOOK_SECRET là-bas" : ""}.
      </div>
    );
  }
  if (w?.lastOkAt) {
    return (
      <p className="text-xs text-green-500" data-testid="wa-webhook-status">
        Webhook OK : dernier événement reçu de MCPUnified le {ago(w.lastOkAt)}.
      </p>
    );
  }
  return (
    <div className="rounded-md border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-sm" data-testid="wa-webhook-status">
      <b>Webhook : aucun événement reçu de MCPUnified.</b> Vérifiez dans mcpunified.com → Settings que la Webhook URL est exactement
      l'adresse indiquée ici, puis la page Logs de MCPUnified. Si l'URL est correcte, MCPUnified n'arrive pas à joindre ce serveur
      (les deux sont sur la même machine : il faut une route interne, voir docs/whatsapp-setup.md).
    </div>
  );
}

/** authFetch throws "<status>: <body>": keep only the server's message. */
function serverMessage(e: any): string {
  const m = /^\d+: (.*)$/s.exec(e?.message ?? "");
  let msg = e?.message ?? "Erreur";
  try { if (m) msg = JSON.parse(m[1]).message ?? msg; } catch { if (m) msg = m[1]; }
  return msg;
}

export default function WhatsAppConnection({ info, clubId, numberClubName }: { info: ConnectionInfo; clubId: string; numberClubName: string | null }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(!info.apiKeySet || !info.webhookSecretSet);
  const [apiKey, setApiKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [origin, setOrigin] = useState(info.publicOrigin ?? window.location.origin);
  const webhookUrl = `${(info.publicOrigin ?? window.location.origin).replace(/\/$/, "")}/api/wa/webhook`;

  const save = useMutation({
    mutationFn: async () => {
      const body: Record<string, string> = {};
      if (apiKey.trim()) body.apiKey = apiKey.trim();
      if (webhookSecret.trim()) body.webhookSecret = webhookSecret.trim();
      if (!info.publicOriginFromEnv && origin.trim() !== (info.publicOrigin ?? "")) body.publicOrigin = origin.trim();
      try {
        return await (await authFetch("/api/whatsapp/connection", { method: "PUT", body: JSON.stringify(body) })).json();
      } catch (e: any) { throw new Error(serverMessage(e)); }
    },
    onSuccess: (r: { warning?: string }) => {
      setApiKey(""); setWebhookSecret("");
      if (r.warning) toast({ title: "Attention", description: r.warning, variant: "destructive" });
      else { setOpen(false); toast({ title: "Connexion enregistrée" }); }
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/settings", clubId] });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  // Reserve the number for the club being viewed, or lift the reservation.
  const reserve = useMutation({
    mutationFn: async (club: string) => {
      const r = await authFetch("/api/whatsapp/connection", { method: "PUT", body: JSON.stringify({ clubId: club }) });
      return r.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/settings"] }),
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });
  const reservedHere = info.clubId === clubId;

  // WhatsApp alerts to the owner when messages can't be sent (Meta payment problem, account blocked…).
  const [alertPhone, setAlertPhone] = useState(info.alertPhone ?? "");
  const saveAlert = useMutation({
    mutationFn: async () => {
      try {
        return await (await authFetch("/api/whatsapp/connection", { method: "PUT", body: JSON.stringify({ alertPhone: alertPhone.trim() }) })).json();
      } catch (e: any) { throw new Error(serverMessage(e)); }
    },
    onSuccess: () => {
      toast({ title: alertPhone.trim() ? "Numéro d'alerte enregistré" : "Alertes WhatsApp désactivées" });
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/settings"] });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });
  const testAlert = useMutation({
    mutationFn: async () => {
      try { return await (await authFetch("/api/whatsapp/alert-test", { method: "POST" })).json(); }
      catch (e: any) { throw new Error(serverMessage(e)); }
    },
    onSuccess: (r: { to: string }) => toast({ title: "Alerte de test envoyée", description: `Vérifiez WhatsApp sur +${r.to}.` }),
    onError: (e: any) => toast({ title: "Alerte non envoyée", description: e.message, variant: "destructive" }),
  });

  const copy = () => navigator.clipboard?.writeText(webhookUrl).then(() => toast({ title: "Adresse copiée" }));
  const ready = info.apiKeySet;

  return (
    <Card className={ready ? "" : "border-yellow-500/50"}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3">
            {ready ? <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" /> : <AlertTriangle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />}
            <div>
              <CardTitle className="text-base">Connexion WhatsApp</CardTitle>
              <CardDescription>
                {ready
                  ? `Clé API MCPUnified enregistrée (…${info.apiKeyTail}). Webhook ${info.webhookSecretSet ? "configuré" : "non configuré : les réponses des membres n'arrivent pas"}.`
                  : "WhatsApp n'est pas encore connecté : collez la clé API MCPUnified ci-dessous. Aucun message n'est envoyé tant que ce n'est pas fait."}
              </CardDescription>
            </div>
          </div>
          {ready && (
            <Button variant="outline" size="sm" onClick={() => setOpen((o) => !o)} data-testid="button-wa-connection-toggle">
              {open ? "Fermer" : "Modifier"}
            </Button>
          )}
        </div>
      </CardHeader>
      {ready && (
        <CardContent className="pt-0 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/50 px-3 py-2 text-sm" data-testid="wa-number-club">
            <span>
              Numéro réservé à :{" "}
              <b>{info.clubId ? (numberClubName ?? "un autre club") : "aucun club (tous les clubs où l'envoi est activé)"}</b>
            </span>
            {reservedHere ? (
              <Button variant="ghost" size="sm" onClick={() => reserve.mutate("")} disabled={reserve.isPending} data-testid="button-wa-unreserve">
                Retirer la réservation
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => reserve.mutate(clubId)} disabled={reserve.isPending} data-testid="button-wa-reserve">
                Réserver à ce club
              </Button>
            )}
          </div>
          <div className="mt-3"><WebhookStatus info={info} /></div>
          <form className="mt-3 rounded-md border border-border/50 px-3 py-3 space-y-2" data-testid="wa-alert-phone"
            onSubmit={(e) => { e.preventDefault(); saveAlert.mutate(); }}>
            <Label htmlFor="wa-alert-phone" className="flex items-center gap-2"><BellRing className="w-4 h-4" /> Alertes WhatsApp</Label>
            <p className="text-xs text-muted-foreground">
              Votre numéro reçoit un message WhatsApp si des messages automatiques ne partent pas : problème de paiement Meta, compte bloqué, modèle refusé…
            </p>
            <div className="flex flex-wrap gap-2">
              <Input id="wa-alert-phone" type="tel" inputMode="tel" className="flex-1 min-w-[220px]" value={alertPhone} placeholder="212612345678"
                onChange={(e) => setAlertPhone(e.target.value)} disabled={info.alertPhoneFromEnv} data-testid="input-wa-alert-phone" />
              {!info.alertPhoneFromEnv && (
                <Button type="submit" variant="outline" disabled={saveAlert.isPending || alertPhone.trim() === (info.alertPhone ?? "")} data-testid="button-wa-alert-save">
                  Enregistrer
                </Button>
              )}
              <Button type="button" variant="ghost" onClick={() => testAlert.mutate()} disabled={testAlert.isPending || !info.alertPhone} data-testid="button-wa-alert-test">
                {testAlert.isPending ? "Envoi…" : "Envoyer un test"}
              </Button>
            </div>
            {info.alertPhoneFromEnv && <p className="text-xs text-muted-foreground">Défini dans le fichier .env du serveur (WA_ALERT_PHONE).</p>}
          </form>
        </CardContent>
      )}
      {open && (
        <CardContent>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wa-api-key">Clé API MCPUnified</Label>
                <Input id="wa-api-key" type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)}
                  placeholder={info.apiKeySet ? `Enregistrée (…${info.apiKeyTail}) : laissez vide pour la garder` : "wsk_…"}
                  disabled={info.apiKeyFromEnv} data-testid="input-wa-api-key" />
                <p className="text-xs text-muted-foreground">
                  {info.apiKeyFromEnv ? "Définie dans le fichier .env du serveur." : "mcpunified.com → Settings → API key. Elle est vérifiée avant d'être enregistrée."}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-webhook-secret">Secret du webhook</Label>
                <Input id="wa-webhook-secret" type="password" autoComplete="off" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder={info.webhookSecretSet ? "Enregistré : laissez vide pour le garder" : "Webhook signing secret"}
                  disabled={info.webhookSecretFromEnv} data-testid="input-wa-webhook-secret" />
                <p className="text-xs text-muted-foreground">
                  {info.webhookSecretFromEnv ? "Défini dans le fichier .env du serveur." : "mcpunified.com → Settings → Webhook signing secret. Permet de recevoir les réponses et les STOP."}
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-origin">Adresse de l'application</Label>
              <Input id="wa-origin" value={origin} onChange={(e) => setOrigin(e.target.value)} disabled={info.publicOriginFromEnv}
                placeholder="https://gym.exemple.com" data-testid="input-wa-origin" />
            </div>
            <div className="rounded-md bg-muted/40 p-3 text-sm space-y-1">
              <p>Dans mcpunified.com → Settings → <b>Webhook URL</b>, collez :</p>
              <div className="flex items-center gap-2">
                <code className="text-xs break-all flex-1">{webhookUrl}</code>
                <Button type="button" variant="ghost" size="icon" onClick={copy} aria-label="Copier"><Copy className="w-4 h-4" /></Button>
              </div>
            </div>
            {info.envFile && (
              <p className="text-xs text-muted-foreground" data-testid="text-wa-envfile">
                Fichier <code>.env</code> du serveur : <code>{info.envFile.path}</code>{" "}
                {info.envFile.found
                  ? info.envFile.names.length
                    ? <>trouvé, avec {info.envFile.names.map((n) => <code key={n} className="mx-0.5">{n}</code>)}</>
                    : <>trouvé, mais sans variable MCPUNIFIED_… (vérifiez les noms)</>
                  : <>introuvable : le serveur n'a pas lu de fichier .env</>}
                {" "}· processus {info.envFile.pid}
              </p>
            )}
            <Button type="submit" disabled={save.isPending} className="gap-2" data-testid="button-wa-connection-save">
              <KeyRound className="w-4 h-4" /> {save.isPending ? "Vérification…" : "Enregistrer"}
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  );
}

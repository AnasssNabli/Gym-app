import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Send, Play, CheckCircle2, Users } from "lucide-react";
import WhatsAppConnection, { type ConnectionInfo } from "./whatsapp-connection";
import WhatsAppHistory from "./whatsapp-history";

type Settings = {
  clubId: string; enabled: boolean; welcomeEnabled: boolean; expiryEnabled: boolean;
  birthdayEnabled: boolean; creditEnabled: boolean; expiryDaysBefore: number;
  creditIntervalDays: number; winbackEnabled: boolean; winbackDays: number; renewalEnabled: boolean; sendHour: number; lastDailyRun: string | null;
};
type SettingsResponse = {
  configured: boolean; webhookConfigured: boolean; cronConfigured: boolean; connection: ConnectionInfo;
  templates: Record<string, string>; settings: Settings;
  clubAllowed?: boolean; numberClubName?: string | null;
};
export default function WhatsAppReminders() {
  const { activeClubId } = useAuth();
  const { toast } = useToast();
  const [testPhone, setTestPhone] = useState("");

  const { data, isLoading } = useQuery<SettingsResponse>({
    queryKey: ["/api/whatsapp/settings", activeClubId],
    queryFn: async () => (await authFetch(`/api/whatsapp/settings?clubId=${activeClubId}`)).json(),
    enabled: !!activeClubId,
  });
  const save = useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      const res = await authFetch("/api/whatsapp/settings", {
        method: "PUT", body: JSON.stringify({ clubId: activeClubId, ...patch }),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/settings", activeClubId] }),
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  // Win-back message to every former member (subscription ended, not renewed), after a confirmation with the count.
  const winbackAll = useMutation({
    mutationFn: async () => {
      const read = async (r: Response) => { const j = await r.json(); if (!r.ok) throw new Error(j.message); return j; };
      const { count } = await read(await authFetch(`/api/whatsapp/winback-all?clubId=${activeClubId}`));
      if (!count) return { queued: 0, empty: true };
      if (!window.confirm(`Envoyer le message de relance à ${count} ancien(s) membre(s) ?\n\nIl part en arabe et en français (modèle ${data?.templates?.winback ?? "gym_winback_v2"}). Les membres relancés ces 7 derniers jours et ceux qui ont demandé STOP ne le reçoivent pas.`)) {
        return { queued: 0, cancelled: true };
      }
      return read(await authFetch("/api/whatsapp/winback-all", { method: "POST", body: JSON.stringify({ clubId: activeClubId }) }));
    },
    onSuccess: (r: { queued: number; empty?: boolean; cancelled?: boolean; alreadyRunning?: boolean }) => {
      if (r.cancelled) return;
      if (r.alreadyRunning) return toast({ title: "Un envoi est déjà en cours", description: "Suivez-le dans l'Historique." });
      if (r.empty) return toast({ title: "Aucun ancien membre à relancer", description: "Tous ont déjà été relancés ces 7 derniers jours, ou ont renouvelé." });
      toast({ title: `Envoi en cours à ${r.queued} membre(s)`, description: "Environ 5 par seconde. Les statuts (Envoyé, Reçu, Lu, Échec) apparaissent dans l'Historique." });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/messages", activeClubId] }), 5000);
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const runNow = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/whatsapp/run-now", { method: "POST", body: JSON.stringify({ clubId: activeClubId }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message);
      return body;
    },
    onSuccess: (r: any) => {
      const parts = [`${r.sent} envoyé(s)`, `${r.failed} échec(s)`];
      if (r.waiting) parts.push(`${r.waiting} en attente d'approbation du modèle par Meta`);
      parts.push(`${r.skipped} déjà envoyé(s)`);
      const why = (r.reasons ?? []).map((x: { error: string | null; n: number }) => `• ${x.n} × ${x.error ?? "erreur inconnue"}`).join("\n");
      toast({
        title: "Rappels envoyés",
        description: parts.join(", ") + (why ? `\n\nPourquoi les échecs :\n${why}` : ""),
        variant: r.failed ? "destructive" : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/messages", activeClubId] });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const sendTest = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/whatsapp/test", { method: "POST", body: JSON.stringify({ clubId: activeClubId, phone: testPhone }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || body.message || "Échec");
      return body;
    },
    onSuccess: () => {
      toast({ title: "Message de test envoyé" });
      queryClient.invalidateQueries({ queryKey: ["/api/whatsapp/messages", activeClubId] });
    },
    onError: (e: any) => toast({ title: "Échec de l'envoi", description: e.message, variant: "destructive" }),
  });

  if (!activeClubId) {
    return <div className="p-6 text-muted-foreground">Sélectionnez un club.</div>;
  }
  if (isLoading || !data) {
    return <div className="p-6 space-y-4"><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  }

  const s = data.settings;
  const toggles: { key: keyof Settings; title: string; desc: string; template: string }[] = [
    { key: "welcomeEnabled", title: "Bienvenue + règlement intérieur", desc: "Au premier abonnement payé : dates d'inscription et d'expiration, règlement du club", template: data.templates.welcome },
    { key: "renewalEnabled", title: "Nouvel abonnement", desc: "À chaque abonnement suivant : nouvelles dates", template: data.templates.renewal },
    { key: "expiryEnabled", title: "Abonnement bientôt expiré", desc: `${s.expiryDaysBefore} jour(s) avant la date de fin`, template: data.templates.expiry },
    { key: "birthdayEnabled", title: "Joyeux anniversaire", desc: "Le jour de l'anniversaire du membre", template: data.templates.birthday },
    { key: "creditEnabled", title: "Rappel de crédit", desc: `Tous les ${s.creditIntervalDays} jours tant qu'un montant reste à payer`, template: data.templates.credit },
    { key: "winbackEnabled", title: "Relance des anciens membres", desc: `Une fois, ${s.winbackDays} jours après la fin de l'abonnement, s'ils n'ont pas renouvelé`, template: data.templates.winback },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold">Rappels automatiques</h2>
          <p className="text-muted-foreground">Messages en arabe et en français, envoyés via MCPUnified</p>
        </div>
        <div className="flex items-center gap-3">
          <Label htmlFor="wa-enabled" className="text-sm text-right">
            Envoi automatique
            <span className="block text-xs font-normal text-muted-foreground">pour ce club uniquement</span>
          </Label>
          <Switch id="wa-enabled" data-testid="switch-wa-enabled" checked={s.enabled && data.clubAllowed !== false}
            disabled={data.clubAllowed === false}
            onCheckedChange={(v) => save.mutate({ enabled: v })} />
        </div>
      </div>

      <WhatsAppConnection info={data.connection} clubId={activeClubId} numberClubName={data.numberClubName ?? null} />
      {data.clubAllowed === false && (
        <Card className="border-yellow-500/50" data-testid="wa-reserved-elsewhere">
          <CardContent className="pt-6 text-sm">
            <p className="font-semibold">Ce numéro WhatsApp est réservé à {data.numberClubName ?? "un autre club"}</p>
            <p className="text-muted-foreground">Aucun message n'est envoyé pour ce club, et ses membres n'apparaissent pas dans les discussions ni les campagnes.</p>
          </CardContent>
        </Card>
      )}
      {data.configured && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge className="bg-green-600 text-white gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> MCPUnified connecté</Badge>
          <Badge variant={data.webhookConfigured ? "default" : "outline"}>Webhook {data.webhookConfigured ? "configuré" : "non configuré"}</Badge>
          <Badge variant={data.cronConfigured ? "default" : "outline"}>Déclencheur quotidien {data.cronConfigured ? "configuré" : "non configuré"}</Badge>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Messages</CardTitle>
          <CardDescription>Chaque message utilise un modèle WhatsApp approuvé (nom indiqué à droite), créé dans l'onglet Discussions → Templates.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {toggles.map((tg) => (
            <div key={tg.key} className="flex items-center justify-between gap-4 border-b border-border/40 pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium">{tg.title}</p>
                <p className="text-sm text-muted-foreground">{tg.desc}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <code className="text-xs text-muted-foreground hidden sm:inline">{tg.template}</code>
                <Switch data-testid={`switch-${tg.key}`} checked={!!s[tg.key]}
                  onCheckedChange={(v) => save.mutate({ [tg.key]: v } as Partial<Settings>)} />
              </div>
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <NumberSetting label="Jours avant expiration" value={s.expiryDaysBefore} min={0} max={30}
              onSave={(v) => save.mutate({ expiryDaysBefore: v })} />
            <NumberSetting label="Intervalle rappel crédit (jours)" value={s.creditIntervalDays} min={1} max={90}
              onSave={(v) => save.mutate({ creditIntervalDays: v })} />
            <NumberSetting label="Relance après (jours d'expiration)" value={s.winbackDays} min={7} max={365}
              onSave={(v) => save.mutate({ winbackDays: v })} />
            <NumberSetting label="Heure d'envoi (Maroc)" value={s.sendHour} min={0} max={23}
              onSave={(v) => save.mutate({ sendHour: v })} />
          </div>
          <p className="text-xs text-muted-foreground">
            Dernier envoi quotidien : {s.lastDailyRun ?? "jamais"}. Un membre ne reçoit jamais deux fois le même message, et ceux qui répondent STOP ne reçoivent plus rien.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Tester</CardTitle></CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3">
          <Input placeholder="06XXXXXXXX" value={testPhone} onChange={(e) => setTestPhone(e.target.value)}
            className="sm:max-w-xs" data-testid="input-wa-test-phone" />
          <Button onClick={() => sendTest.mutate()} disabled={!data.configured || data.clubAllowed === false || !testPhone || sendTest.isPending}
            data-testid="button-wa-test" className="gap-2">
            <Send className="w-4 h-4" /> Envoyer un test
          </Button>
          <Button variant="outline" onClick={() => runNow.mutate()} disabled={!data.configured || data.clubAllowed === false || !s.enabled || runNow.isPending}
            data-testid="button-wa-run-now" className="gap-2 sm:ml-auto">
            <Play className="w-4 h-4" /> Envoyer les rappels du jour maintenant
          </Button>
        </CardContent>
        <CardContent className="pt-0 flex flex-col sm:flex-row sm:items-center gap-3 border-t border-border/40 mt-2 pt-4">
          <p className="text-sm text-muted-foreground flex-1">
            Relance des anciens membres : envoie le message « Vous nous manquez » à tous les membres dont l'abonnement est terminé et qui n'ont pas renouvelé.
          </p>
          <Button variant="outline" onClick={() => winbackAll.mutate()} disabled={!data.configured || data.clubAllowed === false || winbackAll.isPending}
            data-testid="button-wa-winback-all" className="gap-2">
            <Users className="w-4 h-4" /> {winbackAll.isPending ? "Préparation…" : "Relancer tous les anciens membres"}
          </Button>
        </CardContent>
      </Card>

      <WhatsAppHistory />
    </div>
  );
}

function NumberSetting({ label, value, min, max, onSave }: {
  label: string; value: number; min: number; max: number; onSave: (v: number) => void;
}) {
  const [v, setV] = useState(String(value));
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      <Input type="number" min={min} max={max} value={v} onChange={(e) => setV(e.target.value)}
        onBlur={() => { const n = parseInt(v, 10); if (!isNaN(n) && n !== value) onSave(Math.min(max, Math.max(min, n))); else setV(String(value)); }} />
    </div>
  );
}


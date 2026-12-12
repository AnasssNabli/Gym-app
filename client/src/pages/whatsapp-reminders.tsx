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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Send, Play, CheckCircle2 } from "lucide-react";
import WhatsAppConnection, { type ConnectionInfo } from "./whatsapp-connection";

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
type Msg = {
  id: string; type: string; phone: string; status: string; error: string | null;
  createdAt: string; firstName: string | null; lastName: string | null;
};

const TYPE_LABEL: Record<string, string> = {
  welcome: "Bienvenue", renewal: "Renouvellement", expiry: "Expiration", birthday: "Anniversaire", credit: "Crédit", winback: "Relance", test: "Test",
};
const STATUS_STYLE: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  no_template: "bg-yellow-600 text-white",
  stopped: "bg-muted text-muted-foreground",
  sent: "bg-blue-600 text-white",
  delivered: "bg-green-600 text-white",
  read: "bg-green-700 text-white",
  failed: "bg-red-600 text-white",
};
const STATUS_LABEL: Record<string, string> = {
  pending: "En attente", no_template: "Modèle non approuvé", stopped: "STOP", sent: "Envoyé", delivered: "Reçu", read: "Lu", failed: "Échec",
};

export default function WhatsAppReminders() {
  const { activeClubId } = useAuth();
  const { toast } = useToast();
  const [testPhone, setTestPhone] = useState("");
  const [range, setRange] = useState(() => presetRange(7));
  const [statusFilter, setStatusFilter] = useState<"all" | "failed" | "waiting">("all");

  const { data, isLoading } = useQuery<SettingsResponse>({
    queryKey: ["/api/whatsapp/settings", activeClubId],
    queryFn: async () => (await authFetch(`/api/whatsapp/settings?clubId=${activeClubId}`)).json(),
    enabled: !!activeClubId,
  });
  const { data: messages } = useQuery<Msg[]>({
    queryKey: ["/api/whatsapp/messages", activeClubId, range.from, range.to],
    queryFn: async () => {
      const q = new URLSearchParams({ clubId: activeClubId!, from: range.from, to: range.to, limit: "2000" });
      return (await authFetch(`/api/whatsapp/messages?${q}`)).json();
    },
    enabled: !!activeClubId,
    refetchInterval: 30_000,
  });

  const shown = (messages ?? []).filter((m) =>
    statusFilter === "failed" ? m.status === "failed" : statusFilter === "waiting" ? m.status === "no_template" || m.status === "pending" : true);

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
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Historique</CardTitle>
            {messages && (
              <span className="text-sm text-muted-foreground">
                {messages.length} message{messages.length > 1 ? "s" : ""}
                {messages.length > 0 && ` · ${messages.filter((m) => ["sent", "delivered", "read"].includes(m.status)).length} envoyés · ${messages.filter((m) => m.status === "failed").length} échecs`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="wa-from" className="text-xs">Du</Label>
              <Input id="wa-from" type="date" className="h-9 w-40" value={range.from} max={range.to || undefined}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="wa-to" className="text-xs">Au</Label>
              <Input id="wa-to" type="date" className="h-9 w-40" value={range.to} min={range.from || undefined}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
            </div>
            {([["all", "Tous"], ["failed", "Échecs"], ["waiting", "En attente"]] as const).map(([v, label]) => (
              <Button key={v} size="sm" variant={statusFilter === v ? "secondary" : "ghost"} className="h-9"
                onClick={() => setStatusFilter(v)} data-testid={`button-wa-filter-${v}`}>
                {label}
              </Button>
            ))}
            <span className="w-px h-6 bg-border mx-1 hidden sm:block" />
            {([["Aujourd'hui", 1], ["7 jours", 7], ["30 jours", 30], ["Tout", 0]] as const).map(([label, days]) => {
              const p = presetRange(days);
              const active = p.from === range.from && p.to === range.to;
              return (
                <Button key={label} size="sm" variant={active ? "default" : "outline"} className="h-9" onClick={() => setRange(p)}>
                  {label}
                </Button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {!shown.length ? (
            <p className="text-sm text-muted-foreground">Aucun message sur cette période.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead><TableHead>Membre</TableHead><TableHead>Type</TableHead>
                  <TableHead>Téléphone</TableHead><TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-sm">{new Date(m.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</TableCell>
                    <TableCell>{m.firstName ? `${m.firstName} ${m.lastName ?? ""}` : "—"}</TableCell>
                    <TableCell>{TYPE_LABEL[m.type] ?? m.type}</TableCell>
                    <TableCell className="text-sm">+{m.phone}</TableCell>
                    <TableCell>
                      <Badge className={STATUS_STYLE[m.status] ?? ""} title={m.error ?? undefined}>{STATUS_LABEL[m.status] ?? m.status}</Badge>
                      {["failed", "no_template"].includes(m.status) && m.error && (
                        <p className={`text-xs text-red-400 mt-1 max-w-sm ${statusFilter === "failed" ? "whitespace-normal break-words" : "truncate"}`} title={m.error}>{m.error}</p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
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

/** Morocco-local YYYY-MM-DD for `days` back (1 = today only, 0 = no limit). */
function presetRange(days: number): { from: string; to: string } {
  if (!days) return { from: "", to: "" };
  const fmt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
  const now = new Date();
  return { from: fmt(new Date(now.getTime() - (days - 1) * 86_400_000)), to: fmt(now) };
}

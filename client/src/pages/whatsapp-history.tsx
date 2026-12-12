// "Historique": every automatic WhatsApp message with its status (sent, received, read, failed and why).
// Shown to admins under Rappels automatiques, and to agents with the "whatsapp" permission on its own tab.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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

export default function WhatsAppHistory() {
  const { activeClubId } = useAuth();
  const [range, setRange] = useState(() => presetRange(7));
  const [statusFilter, setStatusFilter] = useState<"all" | "failed" | "waiting">("all");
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

  return (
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
  );
}

/** Morocco-local YYYY-MM-DD for `days` back (1 = today only, 0 = no limit). */
function presetRange(days: number): { from: string; to: string } {
  if (!days) return { from: "", to: "" };
  const fmt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
  const now = new Date();
  return { from: fmt(new Date(now.getTime() - (days - 1) * 86_400_000)), to: fmt(now) };
}

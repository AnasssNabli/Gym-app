// Next to the manual WhatsApp icon (wa.me link), shows the automatic messages sent to the member through the
// WhatsApp API (MCPUnified): how many, and on hover the last one with its delivery status.
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import { Zap } from "lucide-react";

export type WaApiStat = {
  sent: number; failed: number; lastType: string; lastStatus: string; lastAt: string;
};

const TYPE: Record<string, string> = {
  welcome: "Bienvenue", renewal: "Renouvellement", expiry: "Expiration", birthday: "Anniversaire",
  credit: "Crédit", winback: "Relance",
};
const STATUS: Record<string, string> = {
  sent: "envoyé", delivered: "reçu", read: "lu", failed: "échec", no_template: "modèle non approuvé",
  pending: "en cours", stopped: "STOP",
};

/** All members' API message stats for a club (one request per page). */
export function useWaApiStats(clubId: string | null | undefined) {
  return useQuery<Record<string, WaApiStat>>({
    queryKey: ["/api/whatsapp/member-stats", clubId],
    queryFn: async () => (await authFetch(`/api/whatsapp/member-stats?clubId=${clubId}`)).json(),
    enabled: !!clubId,
    refetchInterval: 60_000,
  });
}

// Short status word shown in the badge (the last automatic message).
const LABEL: Record<string, string> = {
  sent: "Envoyé", delivered: "Reçu", read: "Lu", failed: "Échec", no_template: "En attente",
  pending: "En cours", stopped: "STOP",
};
const COLOR: Record<string, string> = {
  sent: "text-violet-300 bg-violet-500/15", delivered: "text-green-300 bg-green-500/15", read: "text-sky-300 bg-sky-500/15",
  failed: "text-red-300 bg-red-500/15", no_template: "text-yellow-300 bg-yellow-500/15",
};

export function WaApiBadge({ stat, memberId }: { stat?: WaApiStat; memberId: string }) {
  if (!stat || (stat.sent === 0 && stat.failed === 0)) return null;
  const color = COLOR[stat.lastStatus] ?? "text-muted-foreground bg-muted";
  const total = stat.sent + stat.failed;
  const when = stat.lastAt ? new Date(stat.lastAt).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  const title =
    `Messages automatiques (API WhatsApp) : ${stat.sent} envoyé(s)` + (stat.failed ? `, ${stat.failed} en échec` : "") +
    `\nDernier : ${TYPE[stat.lastType] ?? stat.lastType}, ${STATUS[stat.lastStatus] ?? stat.lastStatus}${when ? ` le ${when}` : ""}`;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${color}`}
      title={title}
      aria-label={title}
      data-testid={`badge-wa-api-${memberId}`}
    >
      <Zap className="w-3 h-3 shrink-0" />
      <span>Auto : {LABEL[stat.lastStatus] ?? stat.lastStatus}</span>
      {total > 1 && <span className="opacity-70">({total})</span>}
    </span>
  );
}

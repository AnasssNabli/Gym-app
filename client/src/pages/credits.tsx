import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ArrowLeft, CreditCard, AlertCircle, Send } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { useLocation, Link } from "wouter";

type CreditMember = {
  id: string;
  memberName: string;
  memberId: string;
  credit: number;
  type: string;
  startDate: string;
  endDate: string;
  lateDays: number;
  phone: string;
  waSentCount: number;
};

function WaCounterPopover({
  memberId,
  phone,
  waUrl,
  waSentCount,
  onSent,
}: {
  memberId: string;
  phone: string;
  waUrl: string;
  waSentCount: number;
  onSent: (newCount: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(1);
  const [custom, setCustom] = useState("");

  const effectiveCount = custom !== "" ? Math.max(1, parseInt(custom) || 1) : chosen;

  const handleSend = async () => {
    const newTotal = waSentCount + effectiveCount;
    window.open(waUrl, "_blank");
    try {
      await authFetch(`/api/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waSentCount: newTotal }),
      });
      onSent(newTotal);
    } catch (_) {}
    setOpen(false);
    setCustom("");
    setChosen(1);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="inline-flex items-center gap-1.5 text-green-500 hover:text-green-400 text-sm font-medium"
          data-testid={`btn-wa-trigger-${memberId}`}
        >
          <SiWhatsapp className="w-4 h-4" />
          {waSentCount > 0 && (
            <span className="bg-green-500/20 text-green-400 text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
              {waSentCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-3 space-y-2" side="left" data-testid={`popover-wa-${memberId}`}>
        <p className="text-xs font-semibold text-muted-foreground">Notifications envoyées</p>
        <div className="flex gap-1">
          {[1, 3, 6].map((n) => (
            <button
              key={n}
              onClick={() => { setChosen(n); setCustom(""); }}
              className={`flex-1 rounded-md border text-xs py-1 font-medium transition-colors ${
                custom === "" && chosen === n
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border hover:bg-accent"
              }`}
              data-testid={`btn-wa-quick-${n}-${memberId}`}
            >
              +{n}
            </button>
          ))}
        </div>
        <Input
          type="number"
          min={1}
          placeholder="Autre..."
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="h-7 text-xs"
          data-testid={`input-wa-custom-${memberId}`}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            Total: <strong className="text-foreground">{waSentCount + effectiveCount}</strong>
          </span>
          <Button size="sm" className="h-7 text-xs gap-1" onClick={handleSend} data-testid={`btn-wa-send-${memberId}`}>
            <Send className="w-3 h-3" />
            Envoyer
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function CreditsPage() {
  const { t } = useI18n();
  const { activeClubId } = useAuth();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const [localCounts, setLocalCounts] = useState<Record<string, number>>({});

  const { data: dashData, isLoading } = useQuery<any>({
    queryKey: ["/api/dashboard", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/dashboard?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const membersWithCredit: CreditMember[] = dashData?.membersWithCredit || [];
  const totalCredit = membersWithCredit.reduce((sum, m) => sum + m.credit, 0);

  const getWaCount = (m: CreditMember) =>
    localCounts[m.memberId] !== undefined ? localCounts[m.memberId] : m.waSentCount;

  const handleSent = (memberId: string, newCount: number) => {
    setLocalCounts((prev) => ({ ...prev, [memberId]: newCount }));
  };

  const formatPhone = (phone: string) => {
    let clean = phone.replace(/[\s\-\(\)]/g, "").replace(/^\+/, "");
    if (clean.startsWith("0")) clean = "212" + clean.substring(1);
    return clean;
  };

  const buildWhatsAppUrl = (phone: string, message: string) =>
    `https://wa.me/${formatPhone(phone)}?text=${encodeURIComponent(message)}`;

  const getCreditMessage = (name: string, credit: number) =>
    `Bonjour ${name}, vous avez un solde restant de ${credit.toFixed(2)} MAD au Fitness Center. Merci de régulariser votre paiement. Cordialement.`;

  const sendAllWhatsApp = () => {
    membersWithCredit
      .filter((m) => m.phone)
      .forEach((item, index) => {
        setTimeout(() => {
          window.open(buildWhatsAppUrl(item.phone, getCreditMessage(item.memberName, item.credit)), "_blank");
        }, index * 800);
      });
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto" />
          <p className="text-muted-foreground">{t("common.selectClub")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back-dashboard">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-credits-title">{t("credits.title")}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t("credits.subtitle")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {membersWithCredit.filter((m) => m.phone).length > 0 && (
            <Button
              variant="outline"
              className="text-green-500 gap-1"
              onClick={sendAllWhatsApp}
              data-testid="button-send-all-credit-wa"
            >
              <SiWhatsapp className="w-4 h-4" />
              {t("common.sendAll")}
            </Button>
          )}
          <Badge variant="secondary" className="no-default-active-elevate gap-1 text-sm py-1.5 px-3" data-testid="badge-credit-count">
            <CreditCard className="w-3 h-3" />
            {membersWithCredit.length} {t("credits.members")}
          </Badge>
          <Badge variant="default" className="no-default-active-elevate gap-1.5 text-sm py-1.5 px-4 font-bold" data-testid="badge-credit-total">
            {t("common.total")}: {totalCredit.toFixed(2)} MAD
          </Badge>
        </div>
      </div>

      <Card className="glass-card border-0">
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 rounded-md" />
              ))}
            </div>
          ) : membersWithCredit.length === 0 ? (
            <div className="text-center py-12">
              <CreditCard className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("credits.noCredits")}</h3>
              <p className="text-sm text-muted-foreground">{t("credits.allPaid")}</p>
            </div>
          ) : (
            <div className="overflow-auto max-h-[70vh]" data-testid="table-credits">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("subscriptions.member")}</TableHead>
                    <TableHead>{t("common.amount")}</TableHead>
                    <TableHead>{t("credits.lateDays")}</TableHead>
                    <TableHead>{t("credits.type")}</TableHead>
                    <TableHead>{t("credits.endDate")}</TableHead>
                    <TableHead>WhatsApp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {membersWithCredit.map((m) => (
                    <TableRow key={m.id} data-testid={`row-credit-${m.id}`}>
                      <TableCell>
                        <Link
                          href={`/members/${m.memberId}`}
                          className="font-medium text-primary hover:underline cursor-pointer"
                          data-testid={`link-credit-member-${m.memberId}`}
                        >
                          {m.memberName}
                        </Link>
                      </TableCell>
                      <TableCell className="font-semibold text-red-500">{m.credit.toFixed(2)} MAD</TableCell>
                      <TableCell>
                        <Badge
                          variant={m.lateDays > 30 ? "destructive" : m.lateDays > 7 ? "default" : "secondary"}
                          className="no-default-active-elevate text-xs font-bold"
                          data-testid={`badge-late-days-${m.id}`}
                        >
                          {m.lateDays} {t("credits.days")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize text-xs">{m.type}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{m.endDate}</TableCell>
                      <TableCell>
                        {m.phone ? (
                          <WaCounterPopover
                            memberId={m.memberId}
                            phone={m.phone}
                            waUrl={buildWhatsAppUrl(m.phone, getCreditMessage(m.memberName, m.credit))}
                            waSentCount={getWaCount(m)}
                            onSent={(count) => handleSent(m.memberId, count)}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ArrowLeft, CreditCard, AlertCircle, Banknote } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { SiWhatsapp } from "react-icons/si";
import { useLocation, Link } from "wouter";
import { useWaApiStats, WaApiBadge } from "@/components/wa-api-badge";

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

export default function CreditsPage() {
  const { t } = useI18n();
  const { activeClubId } = useAuth();
  const [, navigate] = useLocation();

  const [localCounts, setLocalCounts] = useState<Record<string, number>>({});
  const { data: apiStats } = useWaApiStats(activeClubId);
  const { toast } = useToast();
  const [payFor, setPayFor] = useState<CreditMember | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [payComment, setPayComment] = useState("");
  const [paying, setPaying] = useState(false);

  const openPay = (m: CreditMember) => {
    setPayFor(m);
    setPayAmount(m.credit.toFixed(2));
    setPayMethod("cash");
    setPayComment("Règlement du crédit");
  };

  const todayLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const submitPay = async () => {
    if (!payFor || !activeClubId) return;
    const amount = parseFloat(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: "Montant invalide", variant: "destructive" });
      return;
    }
    if (amount > payFor.credit + 0.001) {
      toast({ title: `Le montant dépasse le crédit (${payFor.credit.toFixed(2)} MAD)`, variant: "destructive" });
      return;
    }
    setPaying(true);
    try {
      const res = await authFetch(`/api/members/${payFor.memberId}/settle-credit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId: activeClubId, amount, method: payMethod, comment: payComment, date: todayLocal() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Erreur");
      toast({
        title: `Paiement de ${amount.toFixed(2)} MAD enregistré`,
        description: data.remaining > 0 ? `Reste à payer : ${Number(data.remaining).toFixed(2)} MAD` : "Crédit soldé",
      });
      setPayFor(null);
      for (const key of ["/api/dashboard", "/api/payments", "/api/subscriptions", "/api/closures", "/api/members"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    } catch (e: any) {
      toast({ title: "Échec du paiement", description: e.message, variant: "destructive" });
    } finally {
      setPaying(false);
    }
  };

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

  const getWaCount = (memberId: string, base: number) =>
    localCounts[memberId] !== undefined ? localCounts[memberId] : base;

  const handleWaClick = async (memberId: string, currentCount: number, waUrl: string) => {
    const newCount = currentCount + 1;
    setLocalCounts((prev) => ({ ...prev, [memberId]: newCount }));
    window.open(waUrl, "_blank");
    try {
      await authFetch(`/api/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waSentCount: newCount }),
      });
    } catch (_) {}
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
                    <TableHead className="text-right">Paiement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {membersWithCredit.map((m) => {
                    const count = getWaCount(m.memberId, m.waSentCount);
                    const waUrl = buildWhatsAppUrl(m.phone, getCreditMessage(m.memberName, m.credit));
                    return (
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
                          <div className="flex items-center gap-2">
                          {m.phone ? (
                            <button
                              onClick={() => handleWaClick(m.memberId, count, waUrl)}
                              className="inline-flex items-center gap-1.5 text-green-500 hover:text-green-400 transition-colors"
                              data-testid={`btn-wa-${m.memberId}`}
                            >
                              <SiWhatsapp className="w-4 h-4" />
                              {count > 0 && (
                                <span
                                  className="bg-green-500/20 text-green-400 text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1"
                                  data-testid={`badge-wa-count-${m.memberId}`}
                                >
                                  {count}
                                </span>
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                          <WaApiBadge stat={apiStats?.[m.memberId]} memberId={m.memberId} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" className="gap-1" onClick={() => openPay(m)} data-testid={`btn-pay-credit-${m.memberId}`}>
                            <Banknote className="w-4 h-4" />
                            Encaisser
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!payFor} onOpenChange={(o) => { if (!o) setPayFor(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Encaisser le crédit — {payFor?.memberName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Crédit restant : <span className="font-semibold text-red-500">{payFor?.credit.toFixed(2)} MAD</span>.
              Le montant est enregistré comme un nouveau paiement à la date d'aujourd'hui.
            </p>
            <div className="space-y-1.5">
              <Label>Montant (MAD)</Label>
              <Input type="number" min="0" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} data-testid="input-pay-credit-amount" />
            </div>
            <div className="space-y-1.5">
              <Label>{t("common.method")}</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger data-testid="select-pay-credit-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t("common.cash")}</SelectItem>
                  <SelectItem value="card">{t("common.card")}</SelectItem>
                  <SelectItem value="transfer">{t("common.transfer")}</SelectItem>
                  <SelectItem value="check">{t("common.check")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Commentaire</Label>
              <Input value={payComment} onChange={(e) => setPayComment(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor(null)}>Annuler</Button>
            <Button onClick={submitPay} disabled={paying} data-testid="button-confirm-pay-credit">
              {paying ? "..." : "Enregistrer le paiement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

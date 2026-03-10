import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Payment, Subscription, Member, Club } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, Wallet, AlertCircle, ArrowLeft, Clock, CalendarDays, X, Download, Search } from "lucide-react";
import { format } from "date-fns";
import { useLocation, Link } from "wouter";

export default function PaymentsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [, navigate] = useLocation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const DEFAULT_DISPLAY_COUNT = 20;
  const [form, setForm] = useState({
    memberId: "", subscriptionId: "", amount: "",
    method: "cash" as "cash" | "card" | "transfer" | "check",
    reference: "", comment: "", date: format(new Date(), "yyyy-MM-dd"),
  });

  const { data: payments = [], isLoading } = useQuery<(Payment & { memberName?: string; packName?: string; createdAt?: string })[]>({
    queryKey: ["/api/payments", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/payments?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: members = [] } = useQuery<Member[]>({
    queryKey: ["/api/members", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/members?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: subscriptions = [] } = useQuery<(Subscription & { memberName?: string })[]>({
    queryKey: ["/api/subscriptions", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/subscriptions?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: clubs = [] } = useQuery<Club[]>({
    queryKey: ["/api/clubs"],
    queryFn: async () => {
      const res = await authFetch("/api/clubs");
      return res.json();
    },
  });

  const activeClub = clubs.find(c => c.id === activeClubId);

  const memberSubs = subscriptions.filter((s) => s.memberId === form.memberId && s.status === "active");

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/payments", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payments", activeClubId] });
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("payments.recorded") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({ clubId: activeClubId, ...form });
  };

  const methodColors: Record<string, string> = {
    cash: "default",
    card: "secondary",
    transfer: "secondary",
    check: "secondary",
  };

  const downloadReceipt = (p: Payment & { memberName?: string; packName?: string; createdAt?: string }) => {
    const clubName = activeClub?.name || "Fitness Center";
    const clubAddress = activeClub?.address || "";
    const clubPhone = activeClub?.phone || "";
    const timeStr = p.createdAt ? format(new Date(p.createdAt), "HH:mm") : "";
    const methodLabel: Record<string, string> = { cash: "Espèces", card: "Carte", transfer: "Virement", check: "Chèque" };

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Reçu #${p.id.slice(0,8)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Segoe UI',Arial,sans-serif;padding:20px;max-width:400px;margin:0 auto;color:#1a1a1a}
.header{text-align:center;border-bottom:2px solid #222;padding-bottom:16px;margin-bottom:16px}
.header h1{font-size:22px;font-weight:700;letter-spacing:1px}
.header p{font-size:12px;color:#555;margin-top:4px}
.receipt-no{text-align:center;font-size:13px;color:#666;margin-bottom:16px}
.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed #ddd;font-size:14px}
.row .label{color:#666;font-weight:500}
.row .value{font-weight:600;text-align:right}
.total{display:flex;justify-content:space-between;padding:14px 0;margin-top:8px;border-top:2px solid #222;font-size:18px;font-weight:700}
.footer{text-align:center;margin-top:24px;padding-top:16px;border-top:1px solid #ddd;font-size:11px;color:#888}
@media print{body{padding:10px}}
</style></head><body>
<div class="header">
<h1>${clubName}</h1>
${clubAddress ? `<p>${clubAddress}</p>` : ""}
${clubPhone ? `<p>Tél: ${clubPhone}</p>` : ""}
</div>
<div class="receipt-no">Reçu N° ${p.id.slice(0,8).toUpperCase()}</div>
<div class="row"><span class="label">Date</span><span class="value">${p.date}${timeStr ? " " + timeStr : ""}</span></div>
<div class="row"><span class="label">Membre</span><span class="value">${(p as any).memberName || "—"}</span></div>
<div class="row"><span class="label">Pack</span><span class="value">${(p as any).packName || "—"}</span></div>
<div class="row"><span class="label">Méthode</span><span class="value">${methodLabel[p.method] || p.method}</span></div>
${p.reference ? `<div class="row"><span class="label">Référence</span><span class="value">${p.reference}</span></div>` : ""}
${p.comment ? `<div class="row"><span class="label">Commentaire</span><span class="value">${p.comment}</span></div>` : ""}
<div class="total"><span>Total</span><span>${p.amount} MAD</span></div>
<div class="footer">
<p>Merci pour votre paiement!</p>
<p style="margin-top:4px">${clubName}</p>
</div>
</body></html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const printWindow = window.open(url, "_blank");
    if (printWindow) {
      printWindow.onload = () => {
        printWindow.print();
      };
    }
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("common.selectClubMsg")}</p>
        </div>
      </div>
    );
  }

  const hasDateFilter = dateFrom || dateTo;
  const hasSearch = searchQuery.trim().length > 0;
  const searchLower = searchQuery.trim().toLowerCase();
  const filteredPayments = payments.filter(p => {
    if (dateFrom && p.date < dateFrom) return false;
    if (dateTo && p.date > dateTo) return false;
    if (hasSearch) {
      const memberName = ((p as any).memberName || "").toLowerCase();
      if (!memberName.includes(searchLower)) return false;
    }
    return true;
  });

  const hasAnyFilter = hasDateFilter || hasSearch;
  const filteredTotal = hasAnyFilter ? filteredPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0) : 0;

  const displayedPayments = hasAnyFilter ? filteredPayments : payments.slice(0, DEFAULT_DISPLAY_COUNT);

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back-dashboard">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-payments-title">{t("payments.title")}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t("payments.allPayments")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="secondary" className="no-default-active-elevate gap-1 text-sm py-1.5 px-3" data-testid="badge-payment-count">
            <Wallet className="w-3 h-3" />
            {displayedPayments.length} {t("payments.totalPayments")}
          </Badge>
          <Button onClick={() => { setForm({ memberId: "", subscriptionId: "", amount: "", method: "cash", reference: "", comment: "", date: format(new Date(), "yyyy-MM-dd") }); setDialogOpen(true); }} data-testid="button-add-payment">
            <Plus className="w-4 h-4 mr-2" />
            {t("payments.recordPayment")}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder={t("payments.searchMember")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 w-48 glass-input"
            data-testid="input-search-member"
          />
        </div>
        <CalendarDays className="w-4 h-4 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.from")}</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); }}
            className="w-auto glass-input"
            data-testid="input-date-from"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.to")}</Label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); }}
            className="w-auto glass-input"
            data-testid="input-date-to"
          />
        </div>
        {(dateFrom || dateTo || searchQuery) && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setDateFrom(""); setDateTo(""); setSearchQuery(""); }}
            data-testid="button-clear-date-filter"
          >
            <X className="w-4 h-4" />
          </Button>
        )}
        <div className="ml-auto">
          <Badge variant="default" className="no-default-active-elevate gap-1.5 text-sm py-1.5 px-4 font-bold" data-testid="badge-filtered-total">
            {t("common.total")}: {filteredTotal.toFixed(2)} MAD
          </Badge>
        </div>
      </div>

      <Card className="glass-card border-0">
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 rounded-md" />)}
            </div>
          ) : payments.length === 0 ? (
            <div className="text-center py-12">
              <Wallet className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("payments.noPayments")}</h3>
              <p className="text-sm text-muted-foreground">{t("payments.recordFirst")}</p>
            </div>
          ) : (
            <div className="overflow-auto max-h-[70vh]" data-testid="table-payments">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("common.date")}</TableHead>
                    <TableHead>{t("payments.time")}</TableHead>
                    <TableHead>{t("subscriptions.member")}</TableHead>
                    <TableHead>{t("payments.pack")}</TableHead>
                    <TableHead>{t("common.amount")}</TableHead>
                    <TableHead>{t("common.method")}</TableHead>
                    <TableHead>{t("common.reference")}</TableHead>
                    <TableHead>{t("common.comment")}</TableHead>
                    <TableHead>{t("payments.receipt")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedPayments.map((p) => {
                    const timeStr = p.createdAt ? format(new Date(p.createdAt), "HH:mm") : "—";
                    return (
                      <TableRow key={p.id} data-testid={`row-payment-${p.id}`}>
                        <TableCell className="text-sm whitespace-nowrap">{p.date}</TableCell>
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{timeStr}</span>
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/members/${p.memberId}`}
                            className="font-medium text-primary hover:underline cursor-pointer"
                            data-testid={`link-member-${p.memberId}`}
                          >
                            {(p as any).memberName || p.memberId}
                          </Link>
                        </TableCell>
                        <TableCell className="text-sm">{(p as any).packName || "—"}</TableCell>
                        <TableCell className="font-semibold text-green-500">{p.amount} MAD</TableCell>
                        <TableCell><Badge variant={methodColors[p.method] as any} className="capitalize text-xs">{p.method}</Badge></TableCell>
                        <TableCell className="text-sm text-muted-foreground">{p.reference || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">{p.comment || "—"}</TableCell>
                        <TableCell>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => downloadReceipt(p)}
                            data-testid={`btn-receipt-${p.id}`}
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {!hasDateFilter && payments.length > DEFAULT_DISPLAY_COUNT && (
                <div className="pt-4 mt-4 border-t border-border/50 text-center">
                  <p className="text-sm text-muted-foreground">
                    {t("payments.showingRecent", { count: DEFAULT_DISPLAY_COUNT, total: payments.length })}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("payments.recordPayment")}</DialogTitle>
            <DialogDescription>{t("payments.addPayment")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("subscriptions.member")} *</Label>
              <Select value={form.memberId} onValueChange={(v) => setForm({ ...form, memberId: v, subscriptionId: "" })}>
                <SelectTrigger data-testid="select-payment-member"><SelectValue placeholder={t("payments.selectMember")} /></SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.firstName} {m.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("payments.subscription")} *</Label>
              <Select value={form.subscriptionId} onValueChange={(v) => setForm({ ...form, subscriptionId: v })}>
                <SelectTrigger data-testid="select-payment-subscription"><SelectValue placeholder={t("payments.selectSubscription")} /></SelectTrigger>
                <SelectContent>
                  {memberSubs.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.type} ({s.startDate} → {s.endDate}) - Credit: {(parseFloat(s.totalAmount) - parseFloat(s.paidAmount)).toFixed(2)} MAD</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("payments.amountMAD")} *</Label>
                <Input data-testid="input-payment-amount" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label>{t("common.method")}</Label>
                <Select value={form.method} onValueChange={(v: any) => setForm({ ...form, method: v })}>
                  <SelectTrigger data-testid="select-payment-method"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">{t("common.cash")}</SelectItem>
                    <SelectItem value="card">{t("common.card")}</SelectItem>
                    <SelectItem value="transfer">{t("common.transfer")}</SelectItem>
                    <SelectItem value="check">{t("common.check")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("common.date")}</Label>
                <Input data-testid="input-payment-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{t("common.reference")}</Label>
                <Input data-testid="input-payment-reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("common.comment")}</Label>
              <Textarea data-testid="input-payment-comment" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} className="resize-none" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending} data-testid="button-save-payment">
                {t("payments.recordPayment")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

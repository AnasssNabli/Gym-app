import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Payment, Subscription, Member } from "@shared/schema";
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
import { Plus, Wallet, AlertCircle, ChevronLeft, ChevronRight, ArrowLeft, Clock, CalendarDays, X } from "lucide-react";
import { format } from "date-fns";
import { useLocation, Link } from "wouter";

export default function PaymentsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [, navigate] = useLocation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const ITEMS_PER_PAGE = 5;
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

  const filteredPayments = payments.filter(p => {
    if (dateFrom && p.date < dateFrom) return false;
    if (dateTo && p.date > dateTo) return false;
    return true;
  });

  const filteredTotal = filteredPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0);

  const totalPages = Math.ceil(filteredPayments.length / ITEMS_PER_PAGE);
  const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
  const displayedPayments = showAll ? filteredPayments : filteredPayments.slice(startIdx, startIdx + ITEMS_PER_PAGE);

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
          {payments.length > 0 && (
            <Button
              variant="outline"
              onClick={() => { setShowAll(!showAll); setCurrentPage(1); }}
              data-testid="button-show-all-payments"
            >
              {showAll ? t("common.showLess") : t("common.showAll")}
            </Button>
          )}
          <Badge variant="secondary" className="no-default-active-elevate gap-1 text-sm py-1.5 px-3" data-testid="badge-payment-count">
            <Wallet className="w-3 h-3" />
            {filteredPayments.length} {t("payments.totalPayments")}
          </Badge>
          <Button onClick={() => { setForm({ memberId: "", subscriptionId: "", amount: "", method: "cash", reference: "", comment: "", date: format(new Date(), "yyyy-MM-dd") }); setDialogOpen(true); }} data-testid="button-add-payment">
            <Plus className="w-4 h-4 mr-2" />
            {t("payments.recordPayment")}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <CalendarDays className="w-4 h-4 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.from")}</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
            className="w-auto glass-input"
            data-testid="input-date-from"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.to")}</Label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
            className="w-auto glass-input"
            data-testid="input-date-to"
          />
        </div>
        {(dateFrom || dateTo) && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setDateFrom(""); setDateTo(""); setCurrentPage(1); }}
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
            <div className="overflow-auto" data-testid="table-payments">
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
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {!showAll && totalPages > 1 && (
                <div className="flex items-center justify-between gap-4 pt-4 mt-4 border-t border-border/50">
                  <p className="text-sm text-muted-foreground">
                    {startIdx + 1}–{Math.min(startIdx + ITEMS_PER_PAGE, payments.length)} / {payments.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => p - 1)}
                      data-testid="button-payment-prev-page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <Button
                        key={page}
                        size="icon"
                        variant={page === currentPage ? "default" : "ghost"}
                        onClick={() => setCurrentPage(page)}
                        data-testid={`button-payment-page-${page}`}
                      >
                        {page}
                      </Button>
                    ))}
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage((p) => p + 1)}
                      data-testid="button-payment-next-page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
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

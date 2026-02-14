import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { DailyClosure } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  AlertCircle, Lock, ArrowDownToLine, ArrowUpFromLine, Minus, Banknote,
  CreditCard, ArrowRightLeft, FileCheck, RefreshCw, UserPlus, Clock,
} from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";

interface ClosureData {
  totalIncome: number;
  totalExpenses: number;
  totalTrialSessions: number;
  netAmount: number;
  byMethod: { cash: number; card: number; transfer: number; check: number };
  newSubscriptions: number;
  renewals: number;
  trialSessions: number;
  paymentDetails: { id: string; memberName: string; amount: number; method: string; type: string; isRenewal: boolean; isTrialSession: boolean; date: string }[];
  expenseDetails: { id: string; title: string; category: string; amount: number }[];
  existingClosure: DailyClosure | null;
}

export default function ClosuresPage() {
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [dateFrom, setDateFrom] = useState(format(new Date(), "yyyy-MM-dd"));
  const [dateTo, setDateTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [closureNotes, setClosureNotes] = useState("");
  const [transferMethod, setTransferMethod] = useState("transfer");
  const [transferReference, setTransferReference] = useState("");

  const { data: closureData, isLoading: dataLoading } = useQuery<ClosureData>({
    queryKey: ["/api/closures/data", activeClubId, dateFrom, dateTo],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/closures/data?clubId=${activeClubId}&dateFrom=${dateFrom}&dateTo=${dateTo}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: closures = [], isLoading: closuresLoading } = useQuery<(DailyClosure & { closedByName?: string })[]>({
    queryKey: ["/api/closures", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/closures?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const closeMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/closures", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/closures", activeClubId] });
      queryClient.invalidateQueries({ queryKey: ["/api/closures/data", activeClubId, dateFrom, dateTo] });
      setConfirmDialogOpen(false);
      toast({ title: t("closures.periodClosed") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const handleCloseDay = () => {
    if (!closureData || !activeClubId) return;
    closeMutation.mutate({
      clubId: activeClubId,
      date: dateFrom,
      dateEnd: dateTo !== dateFrom ? dateTo : null,
      totalIncome: closureData.totalIncome.toFixed(2),
      totalExpenses: closureData.totalExpenses.toFixed(2),
      totalTrialSessions: closureData.totalTrialSessions.toFixed(2),
      netAmount: closureData.netAmount.toFixed(2),
      transferMethod,
      transferReference,
      notes: closureNotes,
    });
  };

  const dateLabel = dateFrom === dateTo ? dateFrom : `${dateFrom} to ${dateTo}`;

  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: "MAD", minimumFractionDigits: 0 }).format(n);
  const isClosed = closureData?.existingClosure?.status === "closed";

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("closures.selectClub")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-closures-title">{t("closures.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("closures.subtitle")}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">{t("common.from")}</Label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  if (e.target.value > dateTo) setDateTo(e.target.value);
                }}
                className="w-auto"
                data-testid="input-closure-date-from"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">{t("common.to")}</Label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  if (e.target.value < dateFrom) setDateFrom(e.target.value);
                }}
                min={dateFrom}
                className="w-auto"
                data-testid="input-closure-date-to"
              />
            </div>
          </div>
          {isClosed ? (
            <Badge variant="default" className="no-default-active-elevate gap-1 text-sm py-1.5 px-3" data-testid="badge-day-closed">
              <Lock className="w-3 h-3" />
              {t("closures.closed")}
            </Badge>
          ) : (
            <Button
              onClick={() => { setClosureNotes(""); setTransferReference(""); setConfirmDialogOpen(true); }}
              disabled={!closureData || closureData.totalIncome === 0}
              data-testid="button-close-day"
            >
              <FileCheck className="w-4 h-4 mr-2" />
              {t("closures.closePeriod")}
            </Button>
          )}
        </div>
      </div>

      {dataLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      ) : closureData ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-4 stat-gradient-green" data-testid="card-closure-income">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{t("closures.totalIncome")}</p>
                  <p className="text-2xl font-bold mt-1">{fmt(closureData.totalIncome)}</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
                  <ArrowDownToLine className="w-5 h-5 text-foreground/70" />
                </div>
              </div>
            </div>
            <div className="glass-card p-4 stat-gradient-red" data-testid="card-closure-expenses">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{t("closures.totalExpenses")}</p>
                  <p className="text-2xl font-bold mt-1">{fmt(closureData.totalExpenses)}</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
                  <ArrowUpFromLine className="w-5 h-5 text-foreground/70" />
                </div>
              </div>
            </div>
            <div className="glass-card p-4 stat-gradient-yellow" data-testid="card-closure-net">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{t("closures.netAmount")}</p>
                  <p className="text-2xl font-bold mt-1">{fmt(closureData.netAmount)}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t("closures.toTransfer")}</p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
                  <Minus className="w-5 h-5 text-foreground/70" />
                </div>
              </div>
            </div>
            <div className="glass-card p-4 stat-gradient-blue" data-testid="card-closure-breakdown">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{t("closures.breakdown")}</p>
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-3 h-3 text-muted-foreground" />
                    <span className="text-sm">{t("closures.new")}: {closureData.newSubscriptions}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 text-muted-foreground" />
                    <span className="text-sm">{t("closures.renewals")}: {closureData.renewals}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-3 h-3 text-muted-foreground" />
                    <span className="text-sm">{t("closures.trials")}: {closureData.trialSessions}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="glass-card p-3 text-center" data-testid="card-method-cash">
              <Banknote className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t("common.cash")}</p>
              <p className="text-lg font-bold">{fmt(closureData.byMethod.cash)}</p>
            </div>
            <div className="glass-card p-3 text-center" data-testid="card-method-card">
              <CreditCard className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t("common.card")}</p>
              <p className="text-lg font-bold">{fmt(closureData.byMethod.card)}</p>
            </div>
            <div className="glass-card p-3 text-center" data-testid="card-method-transfer">
              <ArrowRightLeft className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t("common.transfer")}</p>
              <p className="text-lg font-bold">{fmt(closureData.byMethod.transfer)}</p>
            </div>
            <div className="glass-card p-3 text-center" data-testid="card-method-check">
              <FileCheck className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{t("common.check")}</p>
              <p className="text-lg font-bold">{fmt(closureData.byMethod.check)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="glass-card border-0">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-base font-semibold">{t("closures.payments")}</CardTitle>
                <Badge variant="secondary" className="no-default-active-elevate">{closureData.paymentDetails.length}</Badge>
              </CardHeader>
              <CardContent>
                <div className="max-h-80 overflow-auto" data-testid="table-closure-payments">
                  {closureData.paymentDetails.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">{t("closures.noPayments")}</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("common.name")}</TableHead>
                          <TableHead>{t("common.type")}</TableHead>
                          <TableHead>{t("common.amount")}</TableHead>
                          <TableHead>{t("common.method")}</TableHead>
                          <TableHead>{t("common.date")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {closureData.paymentDetails.map((p) => (
                          <TableRow key={p.id} data-testid={`row-closure-payment-${p.id}`}>
                            <TableCell className="font-medium">
                              {p.memberName}
                              {p.isRenewal && <Badge variant="outline" className="ml-1 text-xs no-default-active-elevate">{t("closures.renewals")}</Badge>}
                              {p.isTrialSession && <Badge variant="outline" className="ml-1 text-xs no-default-active-elevate">{t("closures.trials")}</Badge>}
                            </TableCell>
                            <TableCell className="text-sm">{p.type}</TableCell>
                            <TableCell className="font-semibold">{fmt(p.amount)}</TableCell>
                            <TableCell><Badge variant="secondary" className="text-xs">{p.method}</Badge></TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {p.date.includes("T")
                                ? new Date(p.date).toLocaleString("fr-MA", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" })
                                : p.date}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="glass-card border-0">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-base font-semibold">{t("closures.expenses")}</CardTitle>
                <Badge variant="secondary" className="no-default-active-elevate">{closureData.expenseDetails.length}</Badge>
              </CardHeader>
              <CardContent>
                <div className="max-h-80 overflow-auto" data-testid="table-closure-expenses">
                  {closureData.expenseDetails.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">{t("closures.noExpenses")}</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("common.name")}</TableHead>
                          <TableHead>{t("common.type")}</TableHead>
                          <TableHead>{t("common.amount")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {closureData.expenseDetails.map((e) => (
                          <TableRow key={e.id} data-testid={`row-closure-expense-${e.id}`}>
                            <TableCell className="font-medium">{e.title}</TableCell>
                            <TableCell><Badge variant="secondary" className="capitalize text-xs">{e.category}</Badge></TableCell>
                            <TableCell className="font-semibold">{fmt(e.amount)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-semibold">{t("closures.closureHistory")}</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/closures/history")}
                data-testid="button-show-all-closures"
              >
                {t("common.showAll")}
              </Button>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-auto" data-testid="table-closure-history">
                {closuresLoading ? (
                  <Skeleton className="h-32 rounded-md" />
                ) : closures.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">{t("closureHistory.noClosures")}</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("common.date")}</TableHead>
                        <TableHead>{t("closures.income")}</TableHead>
                        <TableHead>{t("closures.expenses")}</TableHead>
                        <TableHead>{t("closures.net")}</TableHead>
                        <TableHead>{t("common.method")}</TableHead>
                        <TableHead>{t("closures.closedBy")}</TableHead>
                        <TableHead>{t("closures.closedAt")}</TableHead>
                        <TableHead>{t("common.status")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {closures.slice(0, 5).map((c) => (
                        <TableRow key={c.id} data-testid={`row-closure-${c.id}`}>
                          <TableCell className="font-medium">{c.dateEnd ? `${c.date} — ${c.dateEnd}` : c.date}</TableCell>
                          <TableCell className="text-green-500">{fmt(parseFloat(c.totalIncome))}</TableCell>
                          <TableCell className="text-destructive">{fmt(parseFloat(c.totalExpenses))}</TableCell>
                          <TableCell className="font-bold">{fmt(parseFloat(c.netAmount))}</TableCell>
                          <TableCell>{c.transferMethod || "-"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{c.closedByName || "-"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            {c.closedAt
                              ? new Date(c.closedAt).toLocaleString("fr-MA", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" })
                              : "-"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.status === "closed" ? "default" : "secondary"} className="gap-1">
                              {c.status === "closed" && <Lock className="w-3 h-3" />}
                              {c.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-md">
          <DialogHeader>
            <DialogTitle>{t("closures.confirmTitle")} - {dateLabel}</DialogTitle>
            <DialogDescription>{t("closures.confirmDesc")}</DialogDescription>
          </DialogHeader>
          {closureData && (
            <div className="space-y-4">
              <div className="glass-card p-4 space-y-2">
                <div className="flex justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("closures.totalIncome")}</span>
                  <span className="font-semibold text-green-500">{fmt(closureData.totalIncome)}</span>
                </div>
                <div className="flex justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("closures.totalExpenses")}</span>
                  <span className="font-semibold text-destructive">- {fmt(closureData.totalExpenses)}</span>
                </div>
                <div className="border-t border-border/30 pt-2 flex justify-between gap-2 flex-wrap">
                  <span className="font-semibold">{t("closures.netTransfer")}</span>
                  <span className="text-lg font-bold">{fmt(closureData.netAmount)}</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("closures.transferMethod")}</Label>
                <Select value={transferMethod} onValueChange={setTransferMethod}>
                  <SelectTrigger data-testid="select-transfer-method"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="transfer">{t("closures.bankTransfer")}</SelectItem>
                    <SelectItem value="cash">{t("closures.cashDeposit")}</SelectItem>
                    <SelectItem value="check">{t("common.check")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("common.reference")}</Label>
                <Input
                  placeholder={t("closures.referencePlaceholder")}
                  value={transferReference}
                  onChange={(e) => setTransferReference(e.target.value)}
                  data-testid="input-transfer-reference"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.notes")}</Label>
                <Textarea
                  placeholder={t("closures.notesPlaceholder")}
                  value={closureNotes}
                  onChange={(e) => setClosureNotes(e.target.value)}
                  className="resize-none"
                  data-testid="input-closure-notes"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={handleCloseDay} disabled={closeMutation.isPending} data-testid="button-confirm-close">
              <Lock className="w-4 h-4 mr-2" />
              {t("closures.confirmClosure")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

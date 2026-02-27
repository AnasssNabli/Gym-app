import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { DailyClosure } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Lock, ArrowLeft, AlertCircle, History, CalendarDays, X } from "lucide-react";
import { useLocation } from "wouter";

export default function ClosureHistoryPage() {
  const { activeClubId } = useAuth();
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: closures = [], isLoading } = useQuery<(DailyClosure & { closedByName?: string })[]>({
    queryKey: ["/api/closures", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/closures?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: "MAD", minimumFractionDigits: 0 }).format(n);

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("closureHistory.selectClub")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/closures")} data-testid="button-back-closures">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-closure-history-title">{t("closureHistory.title")}</h1>
            <p className="text-sm text-muted-foreground mt-1">{t("closureHistory.subtitle")}</p>
          </div>
        </div>
        <Badge variant="secondary" className="no-default-active-elevate gap-1 text-sm py-1.5 px-3" data-testid="badge-closure-count">
          <History className="w-3 h-3" />
          {closures.length} {closures.length === 1 ? t("closureHistory.closure") : t("closureHistory.closures")}
        </Badge>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <CalendarDays className="w-4 h-4 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.from")}</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-auto glass-input" data-testid="input-closure-date-from" />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.to")}</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-auto glass-input" data-testid="input-closure-date-to" />
        </div>
        {(dateFrom || dateTo) && (
          <Button variant="ghost" size="icon" onClick={() => { setDateFrom(""); setDateTo(""); }} data-testid="button-clear-closure-date">
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      <Card className="glass-card border-0">
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 rounded-md" />)}
            </div>
          ) : closures.length === 0 ? (
            <div className="text-center py-12">
              <History className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-lg font-medium mb-1">{t("closureHistory.noClosures")}</p>
              <p className="text-sm text-muted-foreground">{t("closureHistory.willAppear")}</p>
            </div>
          ) : (
            <div className="overflow-auto" data-testid="table-full-closure-history">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("closureHistory.datePeriod")}</TableHead>
                    <TableHead>{t("closures.income")}</TableHead>
                    <TableHead>{t("closures.expenses")}</TableHead>
                    <TableHead>{t("closures.trials")}</TableHead>
                    <TableHead>{t("closures.netAmount")}</TableHead>
                    <TableHead>{t("closureHistory.transferMethod")}</TableHead>
                    <TableHead>{t("common.reference")}</TableHead>
                    <TableHead>{t("common.notes")}</TableHead>
                    <TableHead>{t("closures.closedBy")}</TableHead>
                    <TableHead>{t("closures.closedAt")}</TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {closures.filter(c => {
                    if (dateFrom && c.date < dateFrom) return false;
                    if (dateTo && c.date > dateTo) return false;
                    return true;
                  }).map((c) => (
                    <TableRow key={c.id} data-testid={`row-history-closure-${c.id}`}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {c.dateEnd ? `${c.date} — ${c.dateEnd}` : c.date}
                      </TableCell>
                      <TableCell className="text-green-500 font-semibold">{fmt(parseFloat(c.totalIncome))}</TableCell>
                      <TableCell className="text-destructive font-semibold">{fmt(parseFloat(c.totalExpenses))}</TableCell>
                      <TableCell>{fmt(parseFloat(c.totalTrialSessions || "0"))}</TableCell>
                      <TableCell className="font-bold">{fmt(parseFloat(c.netAmount))}</TableCell>
                      <TableCell>
                        {c.transferMethod ? (
                          <Badge variant="secondary" className="capitalize text-xs">{c.transferMethod}</Badge>
                        ) : "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[120px] truncate">
                        {c.transferReference || "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate">
                        {c.notes || "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{c.closedByName || "-"}</TableCell>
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
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

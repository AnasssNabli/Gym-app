import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  TrendingUp, TrendingDown, Users, DollarSign, AlertTriangle, Crown,
  Package, BarChart3, Clock, Filter, Layers, FileDown, Wallet, Target,
  MessageCircle, Activity,
} from "lucide-react";
import { Redirect } from "wouter";
import { buildBirthdayMessage, buildWhatsAppUrl } from "@/lib/whatsapp";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
const pct = (current: number, previous: number): { value: number; positive: boolean } => {
  if (previous === 0) return { value: current > 0 ? 100 : 0, positive: current >= 0 };
  const v = ((current - previous) / Math.abs(previous)) * 100;
  return { value: Math.round(v), positive: v >= 0 };
};

function KpiCard({ label, value, suffix, change, invertColor }: { label: string; value: number; suffix?: string; change?: { value: number; positive: boolean }; invertColor?: boolean }) {
  const showTrend = change !== undefined;
  const isGood = invertColor ? !change?.positive : change?.positive;
  return (
    <Card className="glass-card border" data-testid={`kpi-${label}`}>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
        <div className="flex items-baseline gap-2 mt-1">
          <p className="text-2xl font-bold">{fmt(value)}{suffix}</p>
          {showTrend && (
            <span className={`text-xs flex items-center gap-0.5 ${isGood ? "text-green-500" : "text-red-500"}`}>
              {change!.positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {Math.abs(change!.value)}%
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function HeatmapCell({ value, max }: { value: number; max: number }) {
  const intensity = max > 0 ? value / max : 0;
  const bg = intensity === 0 ? "bg-muted/20" :
    intensity < 0.25 ? "bg-emerald-500/20" :
    intensity < 0.5 ? "bg-emerald-500/40" :
    intensity < 0.75 ? "bg-emerald-500/60" : "bg-emerald-500/90";
  return (
    <div className={`h-7 rounded text-[10px] flex items-center justify-center ${bg}`} title={`${value}`}>
      {value > 0 ? value : ""}
    </div>
  );
}

function GenderBar({ womenPct, menPct }: { womenPct: number; menPct: number }) {
  return (
    <div className="w-full h-3 rounded-full overflow-hidden flex bg-muted/30">
      <div className="bg-pink-500 h-full" style={{ width: `${womenPct}%` }} />
      <div className="bg-blue-500 h-full" style={{ width: `${menPct}%` }} />
    </div>
  );
}

function GenderReportTab({ activeClubId }: { activeClubId: string }) {
  const { t } = useI18n();
  const monthStart = new Date().toISOString().split("T")[0].substring(0, 7) + "-01";
  const today = new Date().toISOString().split("T")[0];
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);

  const { data, isLoading } = useQuery<any>({
    queryKey: ["/api/reports/gender", activeClubId, from, to],
    queryFn: async () => {
      const params = new URLSearchParams({ clubId: activeClubId });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await authFetch(`/api/reports/gender?${params.toString()}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  return (
    <div className="space-y-4">
      <Card className="glass-card border print:hidden">
        <CardContent className="p-4 flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs text-muted-foreground mb-1">{t("analytics.fromDate")}</p>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
              className="bg-background border border-border rounded-md px-2 py-1.5 text-sm" data-testid="input-gender-from" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">{t("analytics.toDate")}</p>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
              className="bg-background border border-border rounded-md px-2 py-1.5 text-sm" data-testid="input-gender-to" />
          </div>
          <Button variant="outline" size="sm" onClick={() => { setFrom(monthStart); setTo(today); }} data-testid="button-gender-month">
            {t("analytics.thisMonth")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setFrom(""); setTo(""); }} data-testid="button-gender-alltime">
            {t("analytics.allTime")}
          </Button>
        </CardContent>
      </Card>

      {isLoading || !data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" />{t("analytics.membersByGender")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <GenderBar womenPct={data.members.women.pct} menPct={data.members.men.pct} />
              <div className="space-y-3">
                <div className="flex items-center justify-between" data-testid="row-members-women">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-pink-500" />{t("analytics.women")}</span>
                  <span className="text-right">
                    <span className="font-bold">{data.members.women.count}</span>
                    <span className="text-muted-foreground text-sm"> ({data.members.women.pct}%) · {data.members.women.active} {t("analytics.activeCount")}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between" data-testid="row-members-men">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-blue-500" />{t("analytics.men")}</span>
                  <span className="text-right">
                    <span className="font-bold">{data.members.men.count}</span>
                    <span className="text-muted-foreground text-sm"> ({data.members.men.pct}%) · {data.members.men.active} {t("analytics.activeCount")}</span>
                  </span>
                </div>
                {data.members.unspecified.count > 0 && (
                  <div className="flex items-center justify-between text-muted-foreground" data-testid="row-members-unspecified">
                    <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-muted" />{t("analytics.unspecified")}</span>
                    <span>{data.members.unspecified.count} ({data.members.unspecified.pct}%)</span>
                  </div>
                )}
                <div className="border-t border-border/40 pt-2 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{t("analytics.totalMembers")}</span>
                  <span className="font-bold" data-testid="text-gender-total-members">{data.members.total}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><DollarSign className="w-4 h-4" />{t("analytics.revenueByGender")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <GenderBar womenPct={data.revenue.women.pct} menPct={data.revenue.men.pct} />
              <div className="space-y-3">
                <div className="flex items-center justify-between" data-testid="row-revenue-women">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-pink-500" />{t("analytics.women")}</span>
                  <span className="text-right">
                    <span className="font-bold">{fmt(data.revenue.women.amount)} MAD</span>
                    <span className="text-muted-foreground text-sm"> ({data.revenue.women.pct}%) · {data.revenue.women.payers} {t("analytics.payers")}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between" data-testid="row-revenue-men">
                  <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-blue-500" />{t("analytics.men")}</span>
                  <span className="text-right">
                    <span className="font-bold">{fmt(data.revenue.men.amount)} MAD</span>
                    <span className="text-muted-foreground text-sm"> ({data.revenue.men.pct}%) · {data.revenue.men.payers} {t("analytics.payers")}</span>
                  </span>
                </div>
                {data.revenue.unspecified.amount > 0 && (
                  <div className="flex items-center justify-between text-muted-foreground" data-testid="row-revenue-unspecified">
                    <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full bg-muted" />{t("analytics.unspecified")}</span>
                    <span>{fmt(data.revenue.unspecified.amount)} MAD ({data.revenue.unspecified.pct}%)</span>
                  </div>
                )}
                <div className="border-t border-border/40 pt-2 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">{t("analytics.totalRevenue")}</span>
                  <span className="font-bold text-primary" data-testid="text-gender-total-revenue">{fmt(data.revenue.total)} MAD</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  const { activeClubId, user } = useAuth();
  const { t } = useI18n();

  if (user?.role !== "admin") return <Redirect to="/" />;

  const { data, isLoading } = useQuery<any>({
    queryKey: ["/api/analytics", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/analytics?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  if (!activeClubId) {
    return <div className="p-6 text-muted-foreground">{t("nav.selectClubFirst")}</div>;
  }
  if (isLoading || !data) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const dayLabels = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const heatMax = Math.max(1, ...data.heatmap.flat());

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <BarChart3 className="w-7 h-7 text-primary" />
            {t("analytics.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("analytics.subtitle")}</p>
        </div>
        <Button onClick={() => window.print()} variant="outline" size="sm" data-testid="button-print-pdf">
          <FileDown className="w-4 h-4 mr-2" />
          {t("analytics.exportPdf")}
        </Button>
      </div>

      {/* 1. KPI Overview */}
      <section>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2"><Activity className="w-5 h-5" />{t("analytics.kpiOverview")}</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard label={t("analytics.revenue")} value={data.kpi.revenue.current} suffix=" MAD" change={pct(data.kpi.revenue.current, data.kpi.revenue.previous)} />
          <KpiCard label={t("analytics.activeMembers")} value={data.kpi.activeMembers.current} />
          <KpiCard label={t("analytics.newSignups")} value={data.kpi.newSignups.current} change={pct(data.kpi.newSignups.current, data.kpi.newSignups.previous)} />
          <KpiCard label={t("analytics.churnRate")} value={data.kpi.churnRate.current} suffix="%" invertColor />
          <KpiCard label={t("analytics.netProfit")} value={data.kpi.netProfit.current} suffix=" MAD" change={pct(data.kpi.netProfit.current, data.kpi.netProfit.previous)} />
          <KpiCard label={t("analytics.outstandingCredits")} value={data.kpi.outstandingCredits.current} suffix=" MAD" invertColor />
        </div>
      </section>

      <Tabs defaultValue="forecast" className="w-full">
        <TabsList className="flex flex-wrap h-auto gap-1 print:hidden">
          <TabsTrigger value="forecast" data-testid="tab-forecast">{t("analytics.forecast")}</TabsTrigger>
          <TabsTrigger value="risk" data-testid="tab-risk">{t("analytics.atRisk")}</TabsTrigger>
          <TabsTrigger value="vip" data-testid="tab-vip">{t("analytics.vip")}</TabsTrigger>
          <TabsTrigger value="packs" data-testid="tab-packs">{t("analytics.packs")}</TabsTrigger>
          <TabsTrigger value="pnl" data-testid="tab-pnl">{t("analytics.pnl")}</TabsTrigger>
          <TabsTrigger value="hours" data-testid="tab-hours">{t("analytics.peakHours")}</TabsTrigger>
          <TabsTrigger value="funnel" data-testid="tab-funnel">{t("analytics.funnel")}</TabsTrigger>
          <TabsTrigger value="cohort" data-testid="tab-cohort">{t("analytics.cohort")}</TabsTrigger>
          <TabsTrigger value="gender" data-testid="tab-gender">{t("analytics.gender")}</TabsTrigger>
        </TabsList>

        <TabsContent value="gender" className="mt-4">
          <GenderReportTab activeClubId={activeClubId} />
        </TabsContent>

        {/* 2. Revenue Forecast */}
        <TabsContent value="forecast" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Card className="glass-card border-primary/30">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">{t("analytics.expectedRevenue")}</p>
                <p className="text-2xl font-bold text-primary mt-1">{fmt(data.forecast.expectedRevenue)} MAD</p>
              </CardContent>
            </Card>
            <Card className="glass-card border">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">{t("analytics.bestCase")}</p>
                <p className="text-xl font-semibold text-green-500 mt-1">{fmt(data.forecast.bestCase)} MAD</p>
              </CardContent>
            </Card>
            <Card className="glass-card border">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">{t("analytics.worstCase")}</p>
                <p className="text-xl font-semibold text-red-500 mt-1">{fmt(data.forecast.worstCase)} MAD</p>
              </CardContent>
            </Card>
            <Card className="glass-card border">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground uppercase">{t("analytics.renewalRate")}</p>
                <p className="text-2xl font-bold mt-1">{data.forecast.renewalRate}%</p>
                <p className="text-xs text-muted-foreground">{data.forecast.expiringCount} {t("analytics.expiring30d")}</p>
              </CardContent>
            </Card>
          </div>
          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base">{t("analytics.expiringList")}</CardTitle></CardHeader>
            <CardContent className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="text-left py-2">{t("common.member")}</th><th className="text-left">{t("common.type")}</th><th className="text-right">{t("common.amount")}</th><th className="text-right">{t("analytics.endsOn")}</th></tr>
                </thead>
                <tbody>
                  {data.forecast.expiringList.map((s: any) => (
                    <tr key={s.id} className="border-t border-border/30" data-testid={`row-expiring-${s.id}`}>
                      <td className="py-1.5">{s.memberName}</td>
                      <td className="text-muted-foreground">{s.type}</td>
                      <td className="text-right">{fmt(s.amount)} MAD</td>
                      <td className="text-right text-muted-foreground">{s.endDate}</td>
                    </tr>
                  ))}
                  {data.forecast.expiringList.length === 0 && <tr><td colSpan={4} className="text-center py-4 text-muted-foreground">—</td></tr>}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. At-Risk Members */}
        <TabsContent value="risk" className="mt-4">
          <Card className="glass-card border-amber-500/30">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                {data.atRiskMembers.length} {t("analytics.atRiskCount")}
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[600px] overflow-y-auto space-y-2">
              {data.atRiskMembers.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-lg border border-border/30 bg-card/30" data-testid={`risk-${m.id}`}>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{m.memberName}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {m.reasons.includes("inactive7d") && <Badge variant="outline" className="text-xs">{t("analytics.inactive7d")}</Badge>}
                      {m.reasons.includes("noScans") && <Badge variant="outline" className="text-xs">{t("analytics.noScans")}</Badge>}
                      {m.reasons.includes("expiringSoon") && <Badge variant="outline" className="text-xs text-amber-500">{t("analytics.expiringSoon")}: {m.endDate}</Badge>}
                    </div>
                  </div>
                  {m.phone && (
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700 text-white shrink-0"
                      onClick={() => window.open(buildWhatsAppUrl(m.phone, `Bonjour ${m.memberName.split(" ")[0]}, on espère te revoir bientôt à la salle 💪`), "_blank")}
                      data-testid={`button-risk-wa-${m.id}`}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              {data.atRiskMembers.length === 0 && <p className="text-center py-8 text-muted-foreground">{t("analytics.noAtRisk")}</p>}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. VIP Members */}
        <TabsContent value="vip" className="mt-4">
          <Card className="glass-card border">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Crown className="w-5 h-5 text-yellow-500" />{t("analytics.top20Vip")}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="text-left py-2">#</th><th className="text-left">{t("common.member")}</th><th className="text-right">{t("analytics.totalSpent")}</th><th className="text-right">{t("analytics.payments")}</th><th className="text-right">{t("analytics.renewals")}</th><th className="text-right">{t("analytics.memberSince")}</th></tr>
                </thead>
                <tbody>
                  {data.vipMembers.map((m: any, i: number) => (
                    <tr key={m.id} className="border-t border-border/30" data-testid={`vip-${m.id}`}>
                      <td className="py-1.5 text-muted-foreground">{i + 1}</td>
                      <td className="font-medium">{m.memberName}</td>
                      <td className="text-right font-semibold text-primary">{fmt(m.totalSpent)} MAD</td>
                      <td className="text-right">{m.paymentCount}</td>
                      <td className="text-right">{m.renewals}</td>
                      <td className="text-right text-muted-foreground text-xs">{m.memberSince}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Pack Performance */}
        <TabsContent value="packs" className="mt-4">
          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Package className="w-5 h-5" />{t("analytics.packPerf")}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="text-left py-2">{t("common.name")}</th><th className="text-right">{t("analytics.price")}</th><th className="text-right">{t("analytics.soldMonth")}</th><th className="text-right">{t("analytics.soldTotal")}</th><th className="text-right">{t("analytics.totalRevenue")}</th><th className="text-right">{t("analytics.renewalRate")}</th></tr>
                </thead>
                <tbody>
                  {data.packPerformance.map((p: any) => (
                    <tr key={p.id} className="border-t border-border/30" data-testid={`pack-${p.id}`}>
                      <td className="py-1.5 font-medium">{p.name}</td>
                      <td className="text-right">{fmt(p.price)} MAD</td>
                      <td className="text-right">{p.monthSold}</td>
                      <td className="text-right">{p.totalSold}</td>
                      <td className="text-right text-primary font-semibold">{fmt(p.totalRevenue)} MAD</td>
                      <td className="text-right">
                        <span className={p.renewalRate >= 50 ? "text-green-500" : "text-red-500"}>{p.renewalRate}%</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. P&L */}
        <TabsContent value="pnl" className="mt-4 space-y-4">
          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Wallet className="w-5 h-5" />{t("analytics.pnl12m")}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="text-left py-2">{t("analytics.month")}</th><th className="text-right">{t("analytics.income")}</th><th className="text-right">{t("analytics.expensesTotal")}</th><th className="text-right">{t("analytics.netProfit")}</th><th className="text-right">{t("analytics.margin")}</th></tr>
                </thead>
                <tbody>
                  {data.pnl.map((m: any) => (
                    <tr key={m.month} className="border-t border-border/30">
                      <td className="py-1.5">{m.month}</td>
                      <td className="text-right text-green-500">{fmt(m.income)} MAD</td>
                      <td className="text-right text-red-500">−{fmt(m.expenses)} MAD</td>
                      <td className={`text-right font-semibold ${m.netProfit >= 0 ? "text-primary" : "text-red-500"}`}>{m.netProfit >= 0 ? "" : "−"}{fmt(Math.abs(m.netProfit))} MAD</td>
                      <td className="text-right text-muted-foreground">{m.margin}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card className="glass-card border">
            <CardHeader><CardTitle className="text-base">{t("analytics.expensesByCategory")}</CardTitle></CardHeader>
            <CardContent>
              {data.expensesByCategory.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-4">—</p>
              ) : (
                <div className="space-y-2">
                  {data.expensesByCategory.map((c: any) => {
                    const total = data.expensesByCategory.reduce((s: number, x: any) => s + x.amount, 0);
                    const percentage = total > 0 ? (c.amount / total) * 100 : 0;
                    return (
                      <div key={c.category}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="capitalize">{c.category}</span>
                          <span className="font-semibold">{fmt(c.amount)} MAD ({Math.round(percentage)}%)</span>
                        </div>
                        <div className="h-2 bg-muted/30 rounded-full overflow-hidden">
                          <div className="h-full bg-primary" style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. Peak Hours */}
        <TabsContent value="hours" className="mt-4">
          <Card className="glass-card border">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Clock className="w-5 h-5" />{t("analytics.peakHoursTitle")}</CardTitle>
              <p className="text-xs text-muted-foreground">{t("analytics.peakHoursDesc")}</p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <div className="min-w-[600px]">
                <div className="grid grid-cols-[40px_repeat(24,minmax(20px,1fr))] gap-0.5 text-[10px] text-muted-foreground mb-1">
                  <div></div>
                  {Array.from({ length: 24 }).map((_, h) => <div key={h} className="text-center">{h}</div>)}
                </div>
                {data.heatmap.map((row: number[], di: number) => (
                  <div key={di} className="grid grid-cols-[40px_repeat(24,minmax(20px,1fr))] gap-0.5 mb-0.5">
                    <div className="text-xs text-muted-foreground flex items-center">{dayLabels[di]}</div>
                    {row.map((v, hi) => <HeatmapCell key={hi} value={v} max={heatMax} />)}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 8. Conversion Funnel */}
        <TabsContent value="funnel" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card className="glass-card border"><CardContent className="p-4"><p className="text-xs text-muted-foreground uppercase">{t("analytics.totalTrials")}</p><p className="text-2xl font-bold mt-1">{data.conversionFunnel.totalTrials}</p></CardContent></Card>
            <Card className="glass-card border-green-500/30"><CardContent className="p-4"><p className="text-xs text-muted-foreground uppercase">{t("analytics.converted")}</p><p className="text-2xl font-bold text-green-500 mt-1">{data.conversionFunnel.converted}</p></CardContent></Card>
            <Card className="glass-card border-red-500/30"><CardContent className="p-4"><p className="text-xs text-muted-foreground uppercase">{t("analytics.notConverted")}</p><p className="text-2xl font-bold text-red-500 mt-1">{data.conversionFunnel.notConverted}</p></CardContent></Card>
            <Card className="glass-card border-primary/30"><CardContent className="p-4"><p className="text-xs text-muted-foreground uppercase">{t("analytics.conversionRate")}</p><p className="text-2xl font-bold text-primary mt-1">{data.conversionFunnel.conversionRate}%</p></CardContent></Card>
          </div>
          <Card className="glass-card border-amber-500/30">
            <CardContent className="p-4">
              <p className="text-sm">{t("analytics.revenueLost")}: <span className="font-bold text-amber-500">{fmt(data.conversionFunnel.revenueLost)} MAD</span></p>
            </CardContent>
          </Card>
          {data.conversionFunnel.unconvertedList.length > 0 && (
            <Card className="glass-card border">
              <CardHeader><CardTitle className="text-base">{t("analytics.unconvertedList")}</CardTitle></CardHeader>
              <CardContent className="space-y-2 max-h-96 overflow-y-auto">
                {data.conversionFunnel.unconvertedList.map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between p-2 rounded border border-border/30">
                    <span className="text-sm">{m.memberName}</span>
                    {m.phone && (
                      <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => window.open(buildWhatsAppUrl(m.phone, `Bonjour ${m.memberName.split(" ")[0]}, prêt à passer à un abonnement ? 💪`), "_blank")}>
                        <MessageCircle className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 9. Cohort Retention */}
        <TabsContent value="cohort" className="mt-4">
          <Card className="glass-card border">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Layers className="w-5 h-5" />{t("analytics.cohortTitle")}</CardTitle>
              <p className="text-xs text-muted-foreground">{t("analytics.cohortDesc")}</p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr><th className="text-left py-2">{t("analytics.cohortMonth")}</th><th className="text-right">{t("analytics.size")}</th><th className="text-right">M+1</th><th className="text-right">M+3</th><th className="text-right">M+6</th><th className="text-right">M+12</th></tr>
                </thead>
                <tbody>
                  {data.cohorts.map((c: any) => (
                    <tr key={c.month} className="border-t border-border/30">
                      <td className="py-1.5 font-medium">{c.month}</td>
                      <td className="text-right">{c.size}</td>
                      <td className="text-right">{c.m1 !== null ? `${c.m1}%` : "—"}</td>
                      <td className="text-right">{c.m3 !== null ? `${c.m3}%` : "—"}</td>
                      <td className="text-right">{c.m6 !== null ? `${c.m6}%` : "—"}</td>
                      <td className="text-right">{c.m12 !== null ? `${c.m12}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground text-center print:block">
        {t("analytics.generatedAt")}: {new Date(data.generatedAt).toLocaleString("fr-FR")}
      </p>
    </div>
  );
}

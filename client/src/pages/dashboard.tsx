import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DollarSign,
  Users,
  CreditCard,
  TrendingDown,
  AlertCircle,
  Banknote,
  CalendarClock,
  TrendingUp,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { Link } from "wouter";
import { format } from "date-fns";

interface DashboardStats {
  revenue: { today: number; week: number; month: number; year: number };
  todayByMethod: { cash: number; card: number; transfer: number; check: number };
  expenses: { today: number; week: number; month: number; year: number };
  netProfitBreakdown: { week: number; month: number; year: number };
  credits: { total: number; membersCount: number; month: number };
  subscriptions: { active: number; expiringToday: number; expiringMonth: number };
  access: { todayGranted: number; todayDenied: number };
  members: { total: number; active: number };
  revenueByDay: { date: string; amount: number }[];
  revenueByMethod: { method: string; amount: number }[];
  expensesByCategory: { category: string; amount: number }[];
  subscriptionsByType: { type: string; count: number }[];
  todaySubPayments: { id: string; memberName: string; amount: number; method: string; credit: number; time: string }[];
  expiringTodayMembers: { id: string; memberName: string; memberId: string; endDate: string; type: string; phone: string }[];
  expiringMonthMembers: { id: string; memberName: string; memberId: string; endDate: string; type: string; phone: string }[];
  membersWithCredit: { id: string; memberName: string; memberId: string; credit: number; type: string; endDate: string; phone: string }[];
  activeMembers: number;
  renewalPercent: number;
  netProfit: number;
  todayBreakdown: { newSubscriptions: number; renewals: number; trialSessions: number; netAmount: number };
  closureStatus: string | null;
}

const CHART_COLORS = [
  "hsl(45, 90%, 50%)",
  "hsl(200, 70%, 50%)",
  "hsl(168, 70%, 45%)",
  "hsl(30, 90%, 55%)",
  "hsl(340, 75%, 55%)",
  "hsl(280, 60%, 55%)",
];

const TOOLTIP_STYLE = {
  background: "rgba(10, 25, 30, 0.92)",
  border: "1px solid rgba(100, 220, 200, 0.15)",
  borderRadius: 8,
};

function StatCard({ title, value, children, icon: Icon, gradient, testId }: {
  title: string; value: string | number; children?: React.ReactNode;
  icon: any; gradient: string; testId: string;
}) {
  return (
    <div className={`glass-card p-4 ${gradient}`} data-testid={testId}>
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold mt-1 tracking-tight" data-testid={`stat-value-${testId}`}>{value}</p>
          {children}
        </div>
        <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-foreground/70" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { activeClubId, user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { t } = useI18n();

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const [dateFrom, setDateFrom] = useState(todayStr);
  const [dateTo, setDateTo] = useState(todayStr);
  const [showAllPayments, setShowAllPayments] = useState(false);

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard", activeClubId, dateFrom, dateTo],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/dashboard?clubId=${activeClubId}&date=${todayStr}&dateFrom=${dateFrom}&dateTo=${dateTo}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("common.selectClubMsg")}
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex-1 p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  const defaults: DashboardStats = {
    revenue: { today: 0, week: 0, month: 0, year: 0 },
    todayByMethod: { cash: 0, card: 0, transfer: 0, check: 0 },
    expenses: { today: 0, week: 0, month: 0, year: 0 },
    netProfitBreakdown: { week: 0, month: 0, year: 0 },
    credits: { total: 0, membersCount: 0, month: 0 },
    subscriptions: { active: 0, expiringToday: 0, expiringMonth: 0 },
    access: { todayGranted: 0, todayDenied: 0 },
    members: { total: 0, active: 0 },
    revenueByDay: [],
    revenueByMethod: [],
    expensesByCategory: [],
    subscriptionsByType: [],
    todaySubPayments: [],
    expiringTodayMembers: [],
    expiringMonthMembers: [],
    membersWithCredit: [],
    activeMembers: 0,
    renewalPercent: 0,
    netProfit: 0,
    todayBreakdown: { newSubscriptions: 0, renewals: 0, trialSessions: 0, netAmount: 0 },
    closureStatus: null,
  };
  const s: DashboardStats = { ...defaults, ...stats };

  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: "MAD", minimumFractionDigits: 0 }).format(n);

  const methodData = s.revenueByMethod.filter(m => m.amount > 0);
  const subTypeData = s.subscriptionsByType.filter(t => t.count > 0);

  const dateLabel = dateFrom === dateTo ? dateFrom : `${dateFrom} to ${dateTo}`;

  const formatPhone = (phone: string) => {
    let clean = phone.replace(/[\s\-\(\)]/g, "").replace(/^\+/, "");
    if (clean.startsWith("0")) {
      clean = "212" + clean.substring(1);
    }
    return clean;
  };

  const buildWhatsAppUrl = (phone: string, message: string) => {
    const cleanPhone = formatPhone(phone);
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  };

  const getExpiryMessage = (name: string, endDate: string) =>
    `Bonjour ${name}, votre abonnement au Fitness Center expire le ${endDate}. Merci de renouveler votre abonnement. Cordialement.`;

  const getCreditMessage = (name: string, credit: number) =>
    `Bonjour ${name}, vous avez un solde restant de ${fmt(credit)} au Fitness Center. Merci de régulariser votre paiement. Cordialement.`;

  const sendAllWhatsApp = (items: { phone: string; message: string }[]) => {
    const withPhone = items.filter(i => i.phone);
    withPhone.forEach((item, index) => {
      setTimeout(() => {
        window.open(buildWhatsAppUrl(item.phone, item.message), "_blank");
      }, index * 800);
    });
  };

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("dashboard.subtitle")}</p>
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
                data-testid="input-dashboard-date-from"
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
                data-testid="input-dashboard-date-to"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="stat-cards-row">
        <StatCard
          title={t("dashboard.revenue")}
          value={fmt(s.revenue.today)}
          icon={DollarSign}
          gradient="stat-gradient-green"
          testId="card-today-revenue"
        >
          {isAdmin && (
            <>
              <p className="text-xs text-muted-foreground mt-1">{t("dashboard.week")}: {fmt(s.revenue.week)}</p>
              <p className="text-xs text-muted-foreground">{t("dashboard.month")}: {fmt(s.revenue.month)}</p>
              <p className="text-xs text-muted-foreground">{t("dashboard.year")}: {fmt(s.revenue.year)}</p>
            </>
          )}
        </StatCard>

        <StatCard
          title={t("dashboard.expenses")}
          value={fmt(s.expenses.today)}
          icon={TrendingDown}
          gradient="stat-gradient-red"
          testId="card-today-expenses"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("dashboard.week")}: {fmt(s.expenses.week)}</p>
          <p className="text-xs text-muted-foreground">{t("dashboard.month")}: {fmt(s.expenses.month)}</p>
          <p className="text-xs text-muted-foreground">{t("dashboard.year")}: {fmt(s.expenses.year)}</p>
        </StatCard>

        <StatCard
          title={t("dashboard.netProfit")}
          value={fmt(s.netProfit)}
          icon={TrendingUp}
          gradient={s.netProfit >= 0 ? "stat-gradient-green" : "stat-gradient-red"}
          testId="card-net-profit"
        >
          {isAdmin && (
            <>
              <p className="text-xs text-muted-foreground mt-1">{t("dashboard.week")}: {fmt(s.netProfitBreakdown.week)}</p>
              <p className="text-xs text-muted-foreground">{t("dashboard.month")}: {fmt(s.netProfitBreakdown.month)}</p>
              <p className="text-xs text-muted-foreground">{t("dashboard.year")}: {fmt(s.netProfitBreakdown.year)}</p>
            </>
          )}
        </StatCard>

        <StatCard
          title={t("dashboard.activeMembers")}
          value={s.activeMembers}
          icon={UserCheck}
          gradient="stat-gradient-blue"
          testId="card-active-members"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("common.total")}: {s.members.total}</p>
          <p className="text-xs text-muted-foreground">{t("dashboard.renewalRate")}: {s.renewalPercent}%</p>
        </StatCard>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={t("dashboard.cashBreakdown")}
          value={fmt(s.todayByMethod.cash)}
          icon={Banknote}
          gradient="stat-gradient-yellow"
          testId="card-cash-breakdown"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("common.card")}: {fmt(s.todayByMethod.card)}</p>
          <p className="text-xs text-muted-foreground">{t("common.transfer")}: {fmt(s.todayByMethod.transfer)}</p>
          <p className="text-xs text-muted-foreground">{t("common.check")}: {fmt(s.todayByMethod.check)}</p>
        </StatCard>

        <StatCard
          title={t("dashboard.outstandingCredit")}
          value={fmt(s.credits.total)}
          icon={CreditCard}
          gradient="stat-gradient-orange"
          testId="card-today-credit"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("dashboard.month")}: {fmt(s.credits.month)}</p>
          <p className="text-xs text-muted-foreground">{s.credits.membersCount} {t("dashboard.members")}</p>
        </StatCard>

        <StatCard
          title={t("dashboard.activeSubscriptions")}
          value={s.subscriptions.active}
          icon={Users}
          gradient="stat-gradient-blue"
          testId="card-active-subs"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("dashboard.expiringToday")}: {s.subscriptions.expiringToday}</p>
          <p className="text-xs text-muted-foreground">{t("dashboard.expiringThisMonth")}: {s.subscriptions.expiringMonth}</p>
        </StatCard>

        <StatCard
          title={t("dashboard.renewalRate")}
          value={`${s.renewalPercent}%`}
          icon={RefreshCw}
          gradient="stat-gradient-green"
          testId="card-renewal-rate"
        >
          <p className="text-xs text-muted-foreground mt-1">{t("dashboard.membersReSubscribed")}</p>
        </StatCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" data-testid="row-2">
        <div className="lg:col-span-1">
          <Card className="glass-card border-0 h-full">
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-semibold">{t("dashboard.subscriptions")} ({dateLabel})</CardTitle>
              <Badge variant="secondary" className="no-default-active-elevate">{s.todaySubPayments.length}</Badge>
            </CardHeader>
            <CardContent>
              <div className="space-y-2" data-testid="table-today-subscriptions">
                {s.todaySubPayments.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">{t("dashboard.noSubsInPeriod")}</p>
                ) : (
                  <>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-muted-foreground border-b">
                          <th className="text-left py-1 font-medium">{t("common.name")}</th>
                          <th className="text-right py-1 font-medium">{t("common.amount")}</th>
                          <th className="text-right py-1 font-medium">{t("dashboard.credit")}</th>
                          <th className="text-right py-1 font-medium">{t("common.method")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(showAllPayments ? s.todaySubPayments : s.todaySubPayments.slice(0, 3)).map((p) => (
                          <tr key={p.id} className="border-b border-border/30" data-testid={`row-sub-payment-${p.id}`}>
                            <td className="py-1.5">
                              <Link href={`/members/${p.id}`} className="text-primary hover:underline" data-testid={`link-member-${p.id}`}>
                                {p.memberName}
                              </Link>
                            </td>
                            <td className="text-right py-1.5">{fmt(p.amount)}</td>
                            <td className="text-right py-1.5">
                              {p.credit > 0 ? (
                                <Badge variant="destructive" className="text-xs no-default-active-elevate" data-testid={`badge-credit-${p.id}`}>{fmt(p.credit)}</Badge>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                            <td className="text-right py-1.5">
                              <Badge variant="outline" className="text-xs no-default-active-elevate" data-testid={`badge-method-${p.id}`}>{p.method}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={() => setShowAllPayments(!showAllPayments)}
                      data-testid="button-show-more-payments"
                    >
                      {showAllPayments ? t("common.showLess") : t("common.showMore")} ({s.todaySubPayments.length})
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card className="glass-card border-0 h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">{t("dashboard.operations")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-operations">
                {methodData.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-sm text-muted-foreground">{t("common.noData")}</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={methodData}
                        dataKey="amount"
                        nameKey="method"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={80}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      >
                        {methodData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1 space-y-4">
          <Card className="glass-card border-0" data-testid="card-expiring-subscriptions">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">{t("dashboard.expiringSubscriptions")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.expiringToday")}</span>
                  <span className="text-lg font-bold" data-testid="stat-expiring-today">{s.subscriptions.expiringToday}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.expiringThisMonth")}</span>
                  <span className="text-lg font-bold" data-testid="stat-expiring-month">{s.subscriptions.expiringMonth}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.activeSubscriptions")}</span>
                  <span className="text-lg font-bold" data-testid="stat-active-subs">{s.subscriptions.active}</span>
                </div>
              </div>
              {s.expiringTodayMembers.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/30 max-h-32 overflow-auto">
                  <p className="text-xs text-muted-foreground font-medium mb-1">{t("dashboard.expiringToday2")}</p>
                  {s.expiringTodayMembers.map((m) => (
                    <div key={m.id} className="text-xs flex items-center justify-between gap-2 flex-wrap py-0.5" data-testid={`row-expiring-${m.id}`}>
                      <Link href={`/members/${m.memberId}`} className="text-primary hover:underline" data-testid={`link-expiring-${m.id}`}>{m.memberName}</Link>
                      <Badge variant="outline" className="text-xs no-default-active-elevate">{m.type}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-card border-0" data-testid="card-members">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">{t("dashboard.activeMembers")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.totalMembers")}</span>
                  <span className="text-lg font-bold" data-testid="stat-total-members">{s.members.total}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.activeMembers")}</span>
                  <span className="text-lg font-bold" data-testid="stat-active-members">{s.activeMembers}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">{t("dashboard.renewalRate")}</span>
                  <span className="text-lg font-bold" data-testid="stat-renewal-rate">{s.renewalPercent}%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="row-3">
        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">{t("dashboard.revenueTrend")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64" data-testid="chart-revenue-trend">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={s.revenueByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#ccc" }} />
                  <Line type="monotone" dataKey="amount" stroke="hsl(45, 90%, 50%)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">{t("dashboard.subscriptionTypes")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64" data-testid="chart-subscription-types">
              {subTypeData.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <p className="text-sm text-muted-foreground">{t("common.noData")}</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={subTypeData}
                      dataKey="count"
                      nameKey="type"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={80}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {subTypeData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="row-whatsapp">
        <Card className="glass-card border-0" data-testid="card-expiring-whatsapp">
          <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <CalendarClock className="w-4 h-4" />
              {t("dashboard.expiringSoon")}
            </CardTitle>
            <div className="flex items-center gap-2">
              {s.expiringMonthMembers.filter(m => m.phone).length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-green-500 gap-1"
                  data-testid="btn-send-all-expiring"
                  onClick={() => sendAllWhatsApp(
                    s.expiringMonthMembers
                      .filter(m => m.phone)
                      .map(m => ({ phone: m.phone, message: getExpiryMessage(m.memberName, m.endDate) }))
                  )}
                >
                  <SiWhatsapp className="w-3.5 h-3.5" />
                  {t("common.sendAll")}
                </Button>
              )}
              <Badge variant="secondary" className="no-default-active-elevate">{s.expiringMonthMembers.length}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="max-h-72 overflow-auto space-y-2" data-testid="list-expiring-whatsapp">
              {s.expiringMonthMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{t("dashboard.noExpiring")}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground border-b">
                      <th className="text-left py-1 font-medium">{t("dashboard.member")}</th>
                      <th className="text-left py-1 font-medium">{t("dashboard.expires")}</th>
                      <th className="text-right py-1 font-medium">{t("dashboard.action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.expiringMonthMembers.map((m) => (
                      <tr key={m.id} className="border-b border-border/30" data-testid={`row-expiring-wa-${m.id}`}>
                        <td className="py-1.5">
                          <Link href={`/members/${m.memberId}`} className="text-primary hover:underline" data-testid={`link-expiring-wa-${m.id}`}>
                            {m.memberName}
                          </Link>
                        </td>
                        <td className="py-1.5 text-muted-foreground">{m.endDate}</td>
                        <td className="text-right py-1.5">
                          {m.phone ? (
                            <Button size="sm" variant="ghost" className="text-green-500 gap-1" asChild data-testid={`btn-wa-expiring-${m.id}`}>
                              <a
                                href={buildWhatsAppUrl(m.phone, getExpiryMessage(m.memberName, m.endDate))}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <SiWhatsapp className="w-4 h-4" />
                                {t("common.send")}
                              </a>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">{t("common.noPhone")}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-0" data-testid="card-credit-whatsapp">
          <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              {t("dashboard.membersWithCredit")}
            </CardTitle>
            <div className="flex items-center gap-2">
              {s.membersWithCredit.filter(m => m.phone).length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-green-500 gap-1"
                  data-testid="btn-send-all-credit"
                  onClick={() => sendAllWhatsApp(
                    s.membersWithCredit
                      .filter(m => m.phone)
                      .map(m => ({ phone: m.phone, message: getCreditMessage(m.memberName, m.credit) }))
                  )}
                >
                  <SiWhatsapp className="w-3.5 h-3.5" />
                  {t("common.sendAll")}
                </Button>
              )}
              <Badge variant="secondary" className="no-default-active-elevate">{s.membersWithCredit.length}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="max-h-72 overflow-auto space-y-2" data-testid="list-credit-whatsapp">
              {s.membersWithCredit.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{t("dashboard.noCredit")}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground border-b">
                      <th className="text-left py-1 font-medium">{t("dashboard.member")}</th>
                      <th className="text-right py-1 font-medium">{t("dashboard.credit")}</th>
                      <th className="text-right py-1 font-medium">{t("dashboard.action")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.membersWithCredit.map((m) => (
                      <tr key={m.id} className="border-b border-border/30" data-testid={`row-credit-wa-${m.id}`}>
                        <td className="py-1.5">
                          <Link href={`/members/${m.memberId}`} className="text-primary hover:underline" data-testid={`link-credit-wa-${m.id}`}>
                            {m.memberName}
                          </Link>
                        </td>
                        <td className="text-right py-1.5">
                          <Badge variant="destructive" className="text-xs no-default-active-elevate">{fmt(m.credit)}</Badge>
                        </td>
                        <td className="text-right py-1.5">
                          {m.phone ? (
                            <Button size="sm" variant="ghost" className="text-green-500 gap-1" asChild data-testid={`btn-wa-credit-${m.id}`}>
                              <a
                                href={buildWhatsAppUrl(m.phone, getCreditMessage(m.memberName, m.credit))}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <SiWhatsapp className="w-4 h-4" />
                                {t("common.send")}
                              </a>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">{t("common.noPhone")}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

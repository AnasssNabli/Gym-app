import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DollarSign,
  Users,
  CreditCard,
  TrendingDown,
  AlertCircle,
  Banknote,
  CalendarClock,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { Link } from "wouter";

interface DashboardStats {
  revenue: { today: number; month: number; year: number };
  todayByMethod: { cash: number; card: number; transfer: number; check: number };
  expenses: { today: number; month: number; year: number };
  credits: { total: number; membersCount: number; month: number };
  subscriptions: { active: number; expiringToday: number; expiringMonth: number };
  access: { todayGranted: number; todayDenied: number };
  members: { total: number; active: number };
  revenueByDay: { date: string; amount: number }[];
  revenueByMethod: { method: string; amount: number }[];
  expensesByCategory: { category: string; amount: number }[];
  subscriptionsByType: { type: string; count: number }[];
  todaySubPayments: { id: string; memberName: string; amount: number; method: string; credit: number; time: string }[];
  expiringTodayMembers: { id: string; memberName: string; memberId: string; endDate: string; type: string }[];
}

const CHART_COLORS = [
  "hsl(250, 80%, 62%)",
  "hsl(173, 80%, 40%)",
  "hsl(43, 74%, 49%)",
  "hsl(340, 75%, 55%)",
  "hsl(197, 37%, 45%)",
  "hsl(30, 90%, 55%)",
];

const TOOLTIP_STYLE = {
  background: "rgba(30,30,50,0.9)",
  border: "1px solid rgba(255,255,255,0.1)",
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
  const { activeClubId } = useAuth();

  const today = new Date().toISOString().split("T")[0];

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard", activeClubId, today],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/dashboard?clubId=${activeClubId}&date=${today}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">No Club Selected</h2>
          <p className="text-sm text-muted-foreground">
            Please select a club from the sidebar or create one in the Clubs page to view the dashboard.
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

  const s = stats || {
    revenue: { today: 0, month: 0, year: 0 },
    todayByMethod: { cash: 0, card: 0, transfer: 0, check: 0 },
    expenses: { today: 0, month: 0, year: 0 },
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
  };

  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: "MAD", minimumFractionDigits: 0 }).format(n);

  const methodData = s.revenueByMethod.filter(m => m.amount > 0);
  const subTypeData = s.subscriptionsByType.filter(t => t.count > 0);

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Overview of your gym performance</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="stat-cards-row">
        <StatCard
          title="Today's Revenue"
          value={fmt(s.revenue.today)}
          icon={DollarSign}
          gradient="stat-gradient-green"
          testId="card-today-revenue"
        >
          <p className="text-xs text-muted-foreground mt-1">Month: {fmt(s.revenue.month)}</p>
          <p className="text-xs text-muted-foreground">Year: {fmt(s.revenue.year)}</p>
        </StatCard>

        <StatCard
          title="Cash Breakdown"
          value={fmt(s.todayByMethod.cash)}
          icon={Banknote}
          gradient="stat-gradient-yellow"
          testId="card-cash-breakdown"
        >
          <p className="text-xs text-muted-foreground mt-1">Card: {fmt(s.todayByMethod.card)}</p>
          <p className="text-xs text-muted-foreground">Transfer: {fmt(s.todayByMethod.transfer)}</p>
          <p className="text-xs text-muted-foreground">Check: {fmt(s.todayByMethod.check)}</p>
        </StatCard>

        <StatCard
          title="Today's Credit"
          value={fmt(s.credits.total)}
          icon={CreditCard}
          gradient="stat-gradient-orange"
          testId="card-today-credit"
        >
          <p className="text-xs text-muted-foreground mt-1">Month: {fmt(s.credits.month)}</p>
          <p className="text-xs text-muted-foreground">{s.credits.membersCount} members</p>
        </StatCard>

        <StatCard
          title="Today's Expenses"
          value={fmt(s.expenses.today)}
          icon={TrendingDown}
          gradient="stat-gradient-red"
          testId="card-today-expenses"
        >
          <p className="text-xs text-muted-foreground mt-1">Month: {fmt(s.expenses.month)}</p>
          <p className="text-xs text-muted-foreground">Year: {fmt(s.expenses.year)}</p>
        </StatCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" data-testid="row-2">
        <div className="lg:col-span-1">
          <Card className="glass-card border-0 h-full">
            <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-base font-semibold">Today's Subscriptions</CardTitle>
              <Badge variant="secondary" className="no-default-active-elevate">{s.todaySubPayments.length}</Badge>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-auto space-y-2" data-testid="table-today-subscriptions">
                {s.todaySubPayments.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No subscriptions today</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-muted-foreground border-b">
                        <th className="text-left py-1 font-medium">Name</th>
                        <th className="text-right py-1 font-medium">Amount</th>
                        <th className="text-right py-1 font-medium">Credit</th>
                        <th className="text-right py-1 font-medium">Method</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.todaySubPayments.map((p) => (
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
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card className="glass-card border-0 h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">Operations</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" data-testid="chart-operations">
                {methodData.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-sm text-muted-foreground">No data available</p>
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
              <CardTitle className="text-base font-semibold">Expiring Subscriptions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">Expiring Today</span>
                  <span className="text-lg font-bold" data-testid="stat-expiring-today">{s.subscriptions.expiringToday}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">Expiring This Month</span>
                  <span className="text-lg font-bold" data-testid="stat-expiring-month">{s.subscriptions.expiringMonth}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">Active Subscriptions</span>
                  <span className="text-lg font-bold" data-testid="stat-active-subs">{s.subscriptions.active}</span>
                </div>
              </div>
              {s.expiringTodayMembers.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/30 max-h-32 overflow-auto">
                  <p className="text-xs text-muted-foreground font-medium mb-1">Expiring today:</p>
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
              <CardTitle className="text-base font-semibold">Members</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">Total Members</span>
                  <span className="text-lg font-bold" data-testid="stat-total-members">{s.members.total}</span>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm text-muted-foreground">Active Members</span>
                  <span className="text-lg font-bold" data-testid="stat-active-members">{s.members.active}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="row-3">
        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Revenue Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64" data-testid="chart-revenue-trend">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={s.revenueByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ color: "#ccc" }} />
                  <Line type="monotone" dataKey="amount" stroke="hsl(250, 80%, 62%)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Subscription Types</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64" data-testid="chart-subscription-types">
              {subTypeData.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <p className="text-sm text-muted-foreground">No data available</p>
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
    </div>
  );
}

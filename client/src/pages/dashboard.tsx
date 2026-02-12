import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DollarSign,
  Users,
  CreditCard,
  TrendingDown,
  ShieldCheck,
  ShieldX,
  CalendarClock,
  AlertCircle,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";

interface DashboardStats {
  revenue: { today: number; month: number; year: number };
  expenses: { today: number; month: number; year: number };
  credits: { total: number; membersCount: number };
  subscriptions: { active: number; expiringToday: number; expiringMonth: number };
  access: { todayGranted: number; todayDenied: number };
  revenueByDay: { date: string; amount: number }[];
  revenueByMethod: { method: string; amount: number }[];
  expensesByCategory: { category: string; amount: number }[];
}

const CHART_COLORS = [
  "hsl(250, 80%, 62%)",
  "hsl(173, 80%, 40%)",
  "hsl(43, 74%, 49%)",
  "hsl(340, 75%, 55%)",
  "hsl(197, 37%, 45%)",
  "hsl(30, 90%, 55%)",
];

function StatCard({ title, value, subtitle, icon: Icon, gradient }: {
  title: string; value: string | number; subtitle?: string;
  icon: any; gradient: string;
}) {
  return (
    <div className={`glass-card p-4 ${gradient}`}>
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold mt-1 tracking-tight" data-testid={`stat-${title.toLowerCase().replace(/\s/g, "-")}`}>{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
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

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/dashboard?clubId=${activeClubId}`);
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
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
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
    expenses: { today: 0, month: 0, year: 0 },
    credits: { total: 0, membersCount: 0 },
    subscriptions: { active: 0, expiringToday: 0, expiringMonth: 0 },
    access: { todayGranted: 0, todayDenied: 0 },
    revenueByDay: [],
    revenueByMethod: [],
    expensesByCategory: [],
  };

  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency: "MAD", minimumFractionDigits: 0 }).format(n);

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-dashboard-title">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Overview of your gym performance</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today Revenue" value={fmt(s.revenue.today)} subtitle={`Month: ${fmt(s.revenue.month)}`} icon={DollarSign} gradient="stat-gradient-green" />
        <StatCard title="Year Revenue" value={fmt(s.revenue.year)} icon={DollarSign} gradient="stat-gradient-green" />
        <StatCard title="Today Expenses" value={fmt(s.expenses.today)} subtitle={`Month: ${fmt(s.expenses.month)}`} icon={TrendingDown} gradient="stat-gradient-orange" />
        <StatCard title="Unpaid Credits" value={fmt(s.credits.total)} subtitle={`${s.credits.membersCount} members`} icon={AlertCircle} gradient="stat-gradient-red" />
        <StatCard title="Active Subs" value={s.subscriptions.active} subtitle={`${s.subscriptions.expiringToday} expiring today`} icon={CreditCard} gradient="stat-gradient-purple" />
        <StatCard title="Expiring Month" value={s.subscriptions.expiringMonth} icon={CalendarClock} gradient="stat-gradient-blue" />
        <StatCard title="Entries Today" value={s.access.todayGranted} icon={ShieldCheck} gradient="stat-gradient-green" />
        <StatCard title="Denied Today" value={s.access.todayDenied} icon={ShieldX} gradient="stat-gradient-red" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Revenue Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={s.revenueByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="rgba(255,255,255,0.3)" />
                  <Tooltip
                    contentStyle={{ background: "rgba(30,30,50,0.9)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
                    labelStyle={{ color: "#ccc" }}
                  />
                  <Line type="monotone" dataKey="amount" stroke="hsl(250, 80%, 62%)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-0">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Revenue by Method</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={s.revenueByMethod} dataKey="amount" nameKey="method" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {s.revenueByMethod.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "rgba(30,30,50,0.9)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="glass-card border-0 lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Expenses by Category</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={s.expensesByCategory} dataKey="amount" nameKey="category" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {s.expensesByCategory.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "rgba(30,30,50,0.9)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

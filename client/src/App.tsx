import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { I18nProvider, useI18n, Language } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Moon, Sun, Search, Globe } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import type { Member } from "@shared/schema";
import NotFound from "@/pages/not-found";
import LoginPage from "@/pages/login";
import DashboardPage from "@/pages/dashboard";
import ClubsPage from "@/pages/clubs";
import MembersPage from "@/pages/members";
import SubscriptionsPage from "@/pages/subscriptions";
import PaymentsPage from "@/pages/payments";
import ExpensesPage from "@/pages/expenses";
import AgentsPage from "@/pages/agents";
import PacksPage from "@/pages/packs";
import MemberProfilePage from "@/pages/member-profile";
import ClosuresPage from "@/pages/closures";
import ClosureHistoryPage from "@/pages/closure-history";
import ExpiredMembersPage from "@/pages/expired-members";
import BirthdaysPage from "@/pages/birthdays";
import WhatsAppPage from "@/pages/whatsapp";
import CreditsPage from "@/pages/credits";
import HikDevicesPage from "@/pages/hik-devices";
import AccessControlPage from "@/pages/access-control";
import AnalyticsPage from "@/pages/analytics";
import ReferralsPage from "@/pages/referrals";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <Button size="icon" variant="ghost" onClick={toggleTheme} data-testid="button-theme-toggle">
      {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  );
}

const languageLabels: Record<Language, string> = { fr: "Français", ar: "العربية", en: "English" };

function LanguageSwitcher() {
  const { language, setLanguage } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" data-testid="button-language-toggle">
          <Globe className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {(["fr", "ar", "en"] as Language[]).map((lang) => (
          <DropdownMenuItem
            key={lang}
            onClick={() => setLanguage(lang)}
            className={language === lang ? "bg-accent" : ""}
            data-testid={`option-lang-${lang}`}
          >
            {languageLabels[lang]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={DashboardPage} />
      <Route path="/clubs" component={ClubsPage} />
      <Route path="/members" component={MembersPage} />
      <Route path="/members/expired" component={ExpiredMembersPage} />
      <Route path="/members/birthdays" component={BirthdaysPage} />
      <Route path="/members/:id" component={MemberProfilePage} />
      <Route path="/subscriptions" component={SubscriptionsPage} />
      <Route path="/payments" component={PaymentsPage} />
      <Route path="/expenses" component={ExpensesPage} />
      <Route path="/packs" component={PacksPage} />
      <Route path="/credits" component={CreditsPage} />
      <Route path="/closures" component={ClosuresPage} />
      <Route path="/closures/history" component={ClosureHistoryPage} />
      <Route path="/agents" component={AgentsPage} />
      <Route path="/hik" component={HikDevicesPage} />
      <Route path="/access" component={AccessControlPage} />
      <Route path="/analytics" component={AnalyticsPage} />
      <Route path="/referrals" component={ReferralsPage} />
      <Route path="/whatsapp" component={WhatsAppPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [, navigate] = useLocation();
  const { activeClubId } = useAuth();
  const { t } = useI18n();

  const { data: allMembers = [] } = useQuery<Member[]>({
    queryKey: ["/api/members", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/members?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const filtered = query.length >= 2
    ? allMembers.filter(m =>
      `${m.firstName} ${m.lastName}`.toLowerCase().includes(query.toLowerCase()) ||
      (m.cin && m.cin.toLowerCase().includes(query.toLowerCase())) ||
      m.accessCode.toLowerCase().includes(query.toLowerCase())
    ).slice(0, 8)
    : [];

  return (
    <div className="relative flex-1 max-w-xs">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
      <Input
        data-testid="input-global-search"
        placeholder={t("app.searchMembers")}
        className="pl-8 h-9 text-sm"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 200)}
      />
      {open && filtered.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-popover border border-border rounded-md shadow-lg z-50 max-h-64 overflow-auto">
          {filtered.map(m => (
            <button
              key={m.id}
              className="w-full text-left px-3 py-2 text-sm hover-elevate flex items-center gap-2"
              data-testid={`search-result-${m.id}`}
              onMouseDown={() => {
                navigate(`/members/${m.id}`);
                setQuery("");
                setOpen(false);
              }}
            >
              <span className="font-medium">{m.firstName} {m.lastName}</span>
              <span className="text-muted-foreground text-xs">{m.accessCode}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AuthenticatedApp() {
  const [, navigate] = useLocation();
  const { hasPermission } = useAuth();

  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 min-w-0 gradient-bg">
          <header className="flex items-center justify-between gap-2 p-3 border-b border-border/50 sticky top-0 z-50 bg-background/60 backdrop-blur-md">
            <div className="flex items-center gap-2 flex-wrap">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <GlobalSearch />
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </header>
          <main className="flex-1 overflow-auto">
            <Router />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function AppContent() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <LoginPage />;
  return <AuthenticatedApp />;
}

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <AuthProvider>
              <AppContent />
            </AuthProvider>
            <Toaster />
          </TooltipProvider>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;

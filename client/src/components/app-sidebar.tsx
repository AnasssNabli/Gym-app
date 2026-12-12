import { useLocation, Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/auth";
import type { Club } from "@shared/schema";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Building2,
  Users,
  Receipt,
  Dumbbell,
  LogOut,
  ChevronRight,
  Shield,
  Package,
  FileCheck,
  UserX,
  Wallet,
  CreditCard,
  Fingerprint,
  Activity,
  Cake,
  BarChart3,
  Gift,
  MessageCircle,
} from "lucide-react";

const navItems = [
  { titleKey: "nav.dashboard", url: "/", icon: LayoutDashboard, permission: "dashboard", needsClub: false },
  { titleKey: "nav.analytics", url: "/analytics", icon: BarChart3, permission: "admin", needsClub: true },
  { titleKey: "nav.referrals", url: "/referrals", icon: Gift, permission: "members", needsClub: true },
  { titleKey: "nav.clubs", url: "/clubs", icon: Building2, permission: "clubs", needsClub: false },
  { titleKey: "nav.members", url: "/members", icon: Users, permission: "members", needsClub: true },
  { titleKey: "nav.expiredMembers", url: "/members/expired", icon: UserX, permission: "members", needsClub: true },
  { titleKey: "nav.birthdays", url: "/members/birthdays", icon: Cake, permission: "members", needsClub: true },
  { titleKey: "nav.packs", url: "/packs", icon: Package, permission: "subscriptions", needsClub: true },
  { titleKey: "nav.payments", url: "/payments", icon: Wallet, permission: "payments", needsClub: true },
  { titleKey: "nav.credits", url: "/credits", icon: CreditCard, permission: "credits", needsClub: true },
  { titleKey: "nav.expenses", url: "/expenses", icon: Receipt, permission: "expenses", needsClub: true },
  { titleKey: "nav.closures", url: "/closures", icon: FileCheck, permission: "closures", needsClub: true },
  { titleKey: "nav.agents", url: "/agents", icon: Shield, permission: "agents", needsClub: false },
  { titleKey: "nav.hikDevices", url: "/hik", icon: Fingerprint, permission: "admin", needsClub: false },
  { titleKey: "nav.accessControl", url: "/access", icon: Activity, permission: "admin", needsClub: true },
  { titleKey: "nav.whatsapp", url: "/whatsapp", icon: MessageCircle, permission: "whatsapp", needsClub: true },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { activeClubId, setActiveClubId, logout, user, hasPermission } = useAuth();
  const { t } = useI18n();

  const { data: clubs = [] } = useQuery<Club[]>({
    queryKey: ["/api/clubs"],
    queryFn: async () => {
      const res = await authFetch("/api/clubs");
      return res.json();
    },
  });

  const visibleItems = navItems.filter(item => {
    if (item.permission === "admin") return user?.role === "admin";
    if (item.permission === "clubs" && user?.role !== "admin") return false;
    if (item.url === "/packs" && user?.role !== "admin") return false;
    return hasPermission(item.permission);
  });

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
            <Dumbbell className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold tracking-tight truncate" data-testid="text-app-title">GyManager</h2>
            <p className="text-xs text-sidebar-foreground/60 truncate">{user?.displayName || user?.username}</p>
          </div>
        </div>
      </SidebarHeader>

      <div className="px-4 pb-3">
        {user?.role === "admin" ? (
          <Select
            value={activeClubId || ""}
            onValueChange={(val) => setActiveClubId(val)}
          >
            <SelectTrigger
              className="w-full glass-input text-sidebar-foreground text-sm"
              data-testid="select-club"
            >
              <SelectValue placeholder={t("nav.selectClub")} />
            </SelectTrigger>
            <SelectContent>
              {clubs.map((club) => (
                <SelectItem key={club.id} value={club.id} data-testid={`option-club-${club.id}`}>
                  {club.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : clubs.length > 0 ? (
          <div className="px-3 py-2 rounded-md bg-sidebar-accent/30 text-sm text-sidebar-foreground" data-testid="text-agent-club">
            {clubs[0]?.name}
          </div>
        ) : null}
      </div>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/50 uppercase text-xs tracking-wider">{t("nav.navigation")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item) => {
                const isActive = location === item.url || (item.url !== "/" && location.startsWith(item.url));
                const isDisabled = item.needsClub && !activeClubId;
                const label = t(item.titleKey);

                return (
                  <SidebarMenuItem key={item.titleKey}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      disabled={isDisabled}
                      tooltip={isDisabled ? t("nav.selectClubFirst") : label}
                    >
                      <Link href={isDisabled ? "#" : item.url} data-testid={`link-${item.url.replace("/", "") || "dashboard"}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{label}</span>
                        {isActive && <ChevronRight className="ml-auto w-3 h-3 opacity-60" />}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <Button
          variant="ghost"
          className="w-full justify-start text-sidebar-foreground/70"
          onClick={logout}
          data-testid="button-logout"
        >
          <LogOut className="w-4 h-4 mr-2" />
          {t("nav.signOut")}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}

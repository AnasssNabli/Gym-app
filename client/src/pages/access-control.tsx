import { useState, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users, DoorOpen, DoorClosed, LogIn, LogOut,
  AlertTriangle, RefreshCw, Activity, Clock, Shield,
  Fingerprint, ScanFace, Unlock, CheckCircle, XCircle,
  User, TrendingUp,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import type { HikDevice } from "@shared/schema";

interface AttendanceData {
  allEvents: AccessEvent[];
  todayEntries: number;
  todayExits: number;
  todayDenied: number;
  insideCount: number;
  insideMembers: any[];
  recentDenied: AccessEvent[];
}

interface AccessEvent {
  employeeNo: string;
  name: string;
  time: string;
  eventType: string;
  direction: string;
  status: "granted" | "denied";
  deviceId: string;
  deviceName: string;
  deviceRole: string;
  member: any | null;
}

function timeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60}min`;
}

function formatTime(isoStr: string): string {
  try {
    return new Date(isoStr).toLocaleTimeString("fr-MA", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch { return isoStr; }
}

function getRoleBadge(role: string) {
  if (role === "entrance") return <Badge className="text-[10px] bg-green-500/15 text-green-600 border-green-300/40">Entrée</Badge>;
  if (role === "exit") return <Badge className="text-[10px] bg-blue-500/15 text-blue-600 border-blue-300/40">Sortie</Badge>;
  return <Badge className="text-[10px] bg-purple-500/15 text-purple-600 border-purple-300/40">Entrée+Sortie</Badge>;
}

export default function AccessControlPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [unlocking, setUnlocking] = useState<Record<string, boolean>>({});
  const [lastRefresh, setLastRefresh] = useState(new Date());

  useEffect(() => {
    const stored = localStorage.getItem("activeClubId");
    if (stored) setActiveClubId(stored);
    const handler = () => setActiveClubId(localStorage.getItem("activeClubId"));
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const { data: devices = [], isLoading: loadingDevices } = useQuery<HikDevice[]>({
    queryKey: ["/api/hik/devices", activeClubId],
    queryFn: async () => {
      if (!activeClubId || user?.role !== "admin") return [];
      const res = await authFetch(`/api/hik/devices?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId && user?.role === "admin",
  });

  const { data: attendance, isLoading: loadingAttendance, refetch } = useQuery<AttendanceData>({
    queryKey: ["/api/hik/attendance", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return null;
      const res = await authFetch(`/api/hik/attendance?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId && user?.role === "admin",
    refetchInterval: autoRefresh ? 60000 : false,
  });

  const handleRefresh = useCallback(() => {
    refetch();
    setLastRefresh(new Date());
  }, [refetch]);

  useEffect(() => {
    if (autoRefresh) {
      setLastRefresh(new Date());
    }
  }, [attendance]);

  const handleUnlock = async (deviceId: string) => {
    setUnlocking(p => ({ ...p, [deviceId]: true }));
    try {
      const res = await authFetch(`/api/hik/devices/${deviceId}/unlock`, { method: "POST" });
      const result = await res.json();
      if (result.ok) {
        toast({ title: "Porte ouverte", description: "La porte s'est déverrouillée" });
      } else {
        toast({ title: "Erreur", description: result.message, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
    setUnlocking(p => ({ ...p, [deviceId]: false }));
  };

  if (user?.role !== "admin") {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <Shield className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Accès administrateur requis</p>
        </div>
      </div>
    );
  }

  if (!activeClubId) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <Shield className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Veuillez sélectionner un club</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            Contrôle d'Accès — Temps Réel
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Surveillance en direct · Dernière MAJ: {lastRefresh.toLocaleTimeString("fr-MA")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={autoRefresh ? "default" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh(p => !p)}
            className="gap-2"
            data-testid="btn-toggle-autorefresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? "animate-spin" : ""}`} style={autoRefresh ? { animationDuration: "3s" } : {}} />
            {autoRefresh ? "Auto (60s)" : "Auto OFF"}
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-2" data-testid="btn-refresh-attendance">
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </Button>
        </div>
      </div>

      {/* Door Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loadingDevices ? (
          [1, 2].map(i => <Skeleton key={i} className="h-28 rounded-xl" />)
        ) : devices.map(d => (
          <Card key={d.id} className="glass-card border-0" data-testid={`card-door-${d.id}`}>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-3 h-3 rounded-full ${d.isActive ? "bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.6)]" : "bg-muted-foreground"}`} />
                  <div>
                    <p className="text-sm font-semibold">{d.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{d.ip}:{d.port ?? 80}</p>
                  </div>
                </div>
                {getRoleBadge((d as any).role || "entrance")}
              </div>
              <Button
                className="w-full gap-2"
                variant="outline"
                onClick={() => handleUnlock(d.id)}
                disabled={unlocking[d.id]}
                data-testid={`btn-unlock-${d.id}`}
              >
                <Unlock className={`w-4 h-4 ${unlocking[d.id] ? "animate-pulse text-orange-500" : "text-primary"}`} />
                {unlocking[d.id] ? "Ouverture..." : "Ouvrir la porte"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Stats Row */}
      {loadingAttendance ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : attendance && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="glass-card border-0">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                  <Users className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Actuellement à l'intérieur</p>
                  <p className="text-2xl font-bold text-green-600" data-testid="stat-inside-count">{attendance.insideCount}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card border-0">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <LogIn className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Entrées aujourd'hui</p>
                  <p className="text-2xl font-bold" data-testid="stat-today-entries">{attendance.todayEntries}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card border-0">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                  <LogOut className="w-5 h-5 text-blue-500" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Sorties aujourd'hui</p>
                  <p className="text-2xl font-bold text-blue-500" data-testid="stat-today-exits">{attendance.todayExits}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="glass-card border-0">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Accès refusés</p>
                  <p className="text-2xl font-bold text-red-500" data-testid="stat-today-denied">{attendance.todayDenied}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Who's inside */}
        <Card className="glass-card border-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="w-4 h-4 text-green-500" />
              Membres à l'intérieur
              {attendance && (
                <Badge className="ml-auto bg-green-500/15 text-green-600 border-green-300/40">
                  {attendance.insideCount}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingAttendance ? (
              <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
            ) : !attendance || attendance.insideMembers.length === 0 ? (
              <div className="text-center py-8">
                <DoorClosed className="w-10 h-10 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm text-muted-foreground">Aucun membre détecté</p>
                <p className="text-xs text-muted-foreground mt-1">Nécessite terminal de sortie configuré</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {attendance.insideMembers.map((m: any, i) => (
                  <div key={i} className="flex items-center gap-2.5 p-2 rounded-lg bg-green-500/5 border border-green-500/15">
                    {m.photo ? (
                      <img src={m.photo} alt={m.firstName} className="w-9 h-9 rounded-full object-cover flex-shrink-0 border border-green-300/30" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0">
                        <User className="w-4 h-4 text-green-600" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{m.firstName} {m.lastName}</p>
                      <p className="text-xs text-muted-foreground">#{m.memberNumber}</p>
                    </div>
                    <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live access feed */}
        <Card className="glass-card border-0 lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              Flux d'accès en direct
              <span className="ml-auto flex items-center gap-1.5">
                {autoRefresh && <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />}
                <span className="text-xs font-normal text-muted-foreground">{autoRefresh ? "Live" : "Pausé"}</span>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loadingAttendance ? (
              <div className="space-y-2">{[1,2,3,4,5].map(i => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>
            ) : !attendance || attendance.allEvents.length === 0 ? (
              <div className="text-center py-12">
                <ScanFace className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-40" />
                <p className="text-sm text-muted-foreground">Aucun événement d'accès récent</p>
                <p className="text-xs text-muted-foreground mt-1">Les événements des 24 dernières heures apparaîtront ici</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                {attendance.allEvents.map((evt, i) => {
                  const isGranted = evt.status === "granted";
                  const isEntry = evt.deviceRole === "entrance" || evt.deviceRole === "both";
                  const isExit = evt.deviceRole === "exit";
                  return (
                    <div
                      key={i}
                      className={`flex items-center gap-3 p-2.5 rounded-lg border transition-all ${
                        !isGranted
                          ? "bg-red-500/5 border-red-300/30"
                          : isExit
                          ? "bg-blue-500/5 border-blue-300/20"
                          : "bg-green-500/5 border-green-300/20"
                      }`}
                      data-testid={`event-row-${i}`}
                    >
                      {evt.member?.photo ? (
                        <img src={evt.member.photo} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0 border border-border/40" />
                      ) : (
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                          !isGranted ? "bg-red-500/10" : isExit ? "bg-blue-500/10" : "bg-green-500/10"
                        }`}>
                          {!isGranted
                            ? <XCircle className="w-4 h-4 text-red-500" />
                            : isExit
                            ? <LogOut className="w-4 h-4 text-blue-500" />
                            : <LogIn className="w-4 h-4 text-green-600" />
                          }
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate">
                            {evt.member ? `${evt.member.firstName} ${evt.member.lastName}` : evt.name || `#${evt.employeeNo}`}
                          </p>
                          {!isGranted && (
                            <Badge variant="destructive" className="text-[9px] px-1.5 py-0">Refusé</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{evt.deviceName}</span>
                          <span>·</span>
                          {getRoleBadge(evt.deviceRole)}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        <span className="text-xs font-mono text-muted-foreground">{formatTime(evt.time)}</span>
                        <span className="text-[10px] text-muted-foreground">{timeAgo(evt.time)} ago</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Denied access alerts */}
      {attendance && attendance.recentDenied.length > 0 && (
        <Card className="glass-card border-0 border-red-300/30 bg-red-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-4 h-4" />
              Alertes — Accès refusés aujourd'hui
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {attendance.recentDenied.map((evt, i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-red-500/10 border border-red-300/30">
                  <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">
                      {evt.member ? `${evt.member.firstName} ${evt.member.lastName}` : evt.name || `Inconnu #${evt.employeeNo}`}
                    </p>
                    <p className="text-xs text-muted-foreground">{evt.deviceName} · {formatTime(evt.time)}</p>
                  </div>
                  <Badge variant="destructive" className="text-xs">Accès refusé</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

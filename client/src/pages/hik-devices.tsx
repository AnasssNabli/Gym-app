import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Fingerprint, ScanFace, Wifi, WifiOff, Plus, Trash2, RefreshCw,
  AlertCircle, Activity, Settings, ChevronDown, ChevronUp, User, Unlock, LogIn, LogOut, Shield,
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import type { HikDevice } from "@shared/schema";

type DeviceForm = {
  name: string;
  ip: string;
  port: string;
  username: string;
  password: string;
  isActive: boolean;
  role: string;
  doorNo: string;
};

const EMPTY_FORM: DeviceForm = {
  name: "", ip: "", port: "80", username: "admin", password: "", isActive: true, role: "entrance", doorNo: "1",
};

export default function HikDevicesPage() {
  const { activeClubId, user } = useAuth();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDevice, setEditDevice] = useState<HikDevice | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<DeviceForm>(EMPTY_FORM);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [syncing, setSyncing] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [expandedEvents, setExpandedEvents] = useState<string | null>(null);
  const [events, setEvents] = useState<Record<string, any[]>>({});
  const [loadingEvents, setLoadingEvents] = useState<Record<string, boolean>>({});

  const { data: devices = [], isLoading } = useQuery<HikDevice[]>({
    queryKey: ["/api/hik/devices", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/hik/devices?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/hik/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, clubId: activeClubId }),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hik/devices", activeClubId] });
      toast({ title: "Appareil ajouté avec succès" });
      setDialogOpen(false);
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await authFetch(`/api/hik/devices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).message);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hik/devices", activeClubId] });
      toast({ title: "Appareil mis à jour" });
      setDialogOpen(false);
      setEditDevice(null);
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await authFetch(`/api/hik/devices/${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/hik/devices", activeClubId] });
      toast({ title: "Appareil supprimé" });
      setDeleteId(null);
    },
  });

  const handleOpenAdd = () => {
    setEditDevice(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const handleOpenEdit = (d: HikDevice) => {
    setEditDevice(d);
    setForm({
      name: d.name,
      ip: d.ip,
      port: String(d.port ?? 80),
      username: d.username,
      password: "",
      isActive: d.isActive ?? true,
      role: (d as any).role || "entrance",
      doorNo: String((d as any).doorNo ?? 1),
    });
    setDialogOpen(true);
  };

  const [unlocking, setUnlocking] = useState<Record<string, boolean>>({});

  const handleUnlock = async (id: string) => {
    setUnlocking(p => ({ ...p, [id]: true }));
    try {
      const res = await authFetch(`/api/hik/devices/${id}/unlock`, { method: "POST" });
      const result = await res.json();
      if (result.ok) {
        toast({ title: "Porte ouverte", description: "La porte s'est déverrouillée" });
      } else {
        toast({ title: "Erreur ouverture", description: result.message, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
    setUnlocking(p => ({ ...p, [id]: false }));
  };

  const handleSubmit = () => {
    const data = { ...form, port: parseInt(form.port) || 80, doorNo: parseInt(form.doorNo) || 1 };
    if (!form.name || !form.ip) return toast({ title: "Nom et IP sont requis", variant: "destructive" });
    if (editDevice) {
      const payload: any = { ...data };
      if (!form.password) delete payload.password;
      updateMutation.mutate({ id: editDevice.id, data: payload });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleTest = async (id: string) => {
    setTesting((p) => ({ ...p, [id]: true }));
    try {
      const res = await authFetch(`/api/hik/devices/${id}/test`, { method: "POST" });
      const result = await res.json();
      setTestResults((p) => ({ ...p, [id]: result }));
    } catch (e: any) {
      setTestResults((p) => ({ ...p, [id]: { ok: false, message: e.message } }));
    }
    setTesting((p) => ({ ...p, [id]: false }));
  };

  const handleSync = async (id: string) => {
    setSyncing((p) => ({ ...p, [id]: true }));
    try {
      const res = await authFetch(`/api/hik/devices/${id}/sync`, { method: "POST" });
      const result = await res.json();
      if (result.ok) {
        toast({
          title: "Synchronisation terminée",
          description: `${result.added} ajoutés · ${result.removed} révoqués · ${result.faceUploaded} visages · ${result.errors} erreurs`,
        });
      } else {
        toast({ title: "Erreur sync", description: result.message, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
    setSyncing((p) => ({ ...p, [id]: false }));
  };

  const [syncingAll, setSyncingAll] = useState(false);

  const handleSyncAll = async () => {
    if (!devices.length) return;
    setSyncingAll(true);
    const summary: string[] = [];
    for (const d of devices) {
      setSyncing((p) => ({ ...p, [d.id]: true }));
      try {
        const res = await authFetch(`/api/hik/devices/${d.id}/sync`, { method: "POST" });
        const result = await res.json();
        if (result.ok) {
          summary.push(`${d.name}: +${result.added} -${result.removed} (${result.faceUploaded} visages)`);
        } else {
          summary.push(`${d.name}: erreur — ${result.message}`);
        }
      } catch (e: any) {
        summary.push(`${d.name}: ${e.message}`);
      }
      setSyncing((p) => ({ ...p, [d.id]: false }));
    }
    toast({
      title: `Sync complète — ${devices.length} terminal(s)`,
      description: summary.join(" · "),
    });
    setSyncingAll(false);
  };

  const handleLoadEvents = async (id: string) => {
    if (expandedEvents === id) {
      setExpandedEvents(null);
      return;
    }
    setExpandedEvents(id);
    if (events[id]) return;
    setLoadingEvents((p) => ({ ...p, [id]: true }));
    try {
      const res = await authFetch(`/api/hik/devices/${id}/events`);
      const data = await res.json();
      setEvents((p) => ({ ...p, [id]: Array.isArray(data) ? data : [] }));
    } catch {
      setEvents((p) => ({ ...p, [id]: [] }));
    }
    setLoadingEvents((p) => ({ ...p, [id]: false }));
  };

  if (user?.role !== "admin") {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Accès administrateur requis</p>
        </div>
      </div>
    );
  }

  if (!activeClubId) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Veuillez sélectionner un club</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Fingerprint className="w-6 h-6 text-primary" />
            Contrôle d'Accès Biométrique
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gestion des terminaux Hikvision DS-K1T343MFWX — Face + Empreinte
          </p>
        </div>
        <div className="flex items-center gap-2">
          {devices.length > 0 && (
            <Button
              variant="outline"
              onClick={handleSyncAll}
              disabled={syncingAll}
              data-testid="button-sync-all-devices"
              className="gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${syncingAll ? "animate-spin" : ""}`} />
              {syncingAll ? "Sync en cours..." : `Sync tous (${devices.length})`}
            </Button>
          )}
          <Button onClick={handleOpenAdd} data-testid="button-add-device" className="gap-2">
            <Plus className="w-4 h-4" />
            Ajouter un appareil
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="glass-card border-0">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                <ScanFace className="w-5 h-5 text-green-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Reconnaissance faciale</p>
                <p className="text-sm font-semibold">Enrôlement via photo membre</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="glass-card border-0">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Fingerprint className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Empreinte digitale</p>
                <p className="text-sm font-semibold">Enrôlement sur le terminal</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="glass-card border-0">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <Activity className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Accès automatique</p>
                <p className="text-sm font-semibold">Bloqué si abonnement expiré</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      ) : devices.length === 0 ? (
        <Card className="glass-card border-0">
          <CardContent className="py-16 text-center">
            <Fingerprint className="w-14 h-14 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Aucun appareil configuré</h3>
            <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
              Ajoutez votre terminal Hikvision DS-K1T343MFWX pour activer le contrôle d'accès biométrique.
            </p>
            <Button onClick={handleOpenAdd} className="gap-2">
              <Plus className="w-4 h-4" />
              Ajouter un appareil
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {devices.map((d) => {
            const testResult = testResults[d.id];
            const isSyncing = syncing[d.id];
            const isTesting = testing[d.id];
            const isExpanded = expandedEvents === d.id;
            const deviceEvents = events[d.id] || [];
            const isLoadingEvs = loadingEvents[d.id];

            const deviceRole = (d as any).role || "entrance";
            const isUnlocking = unlocking[d.id];

            return (
              <Card key={d.id} className="glass-card border-0" data-testid={`card-device-${d.id}`}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${d.isActive ? "bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.5)]" : "bg-muted-foreground"}`} />
                      <span className="text-base">{d.name}</span>
                      <Badge variant="outline" className="text-xs font-mono">{d.ip}:{d.port ?? 80}</Badge>
                      {deviceRole === "entrance" && <Badge className="text-[10px] bg-green-500/10 text-green-600 border-green-300/40 gap-1"><LogIn className="w-3 h-3" />Entrée</Badge>}
                      {deviceRole === "exit" && <Badge className="text-[10px] bg-blue-500/10 text-blue-600 border-blue-300/40 gap-1"><LogOut className="w-3 h-3" />Sortie</Badge>}
                      {deviceRole === "both" && <Badge className="text-[10px] bg-purple-500/10 text-purple-600 border-purple-300/40">Entrée+Sortie</Badge>}
                      {testResult && (
                        <Badge variant={testResult.ok ? "default" : "destructive"} className="text-xs">
                          {testResult.ok ? <Wifi className="w-3 h-3 mr-1" /> : <WifiOff className="w-3 h-3 mr-1" />}
                          {testResult.message}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleUnlock(d.id)}
                        disabled={isUnlocking}
                        data-testid={`btn-unlock-${d.id}`}
                        className="gap-1.5 text-primary border-primary/30 hover:bg-primary/10"
                      >
                        <Unlock className={`w-3.5 h-3.5 ${isUnlocking ? "animate-pulse" : ""}`} />
                        {isUnlocking ? "Ouverture..." : "Ouvrir"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleTest(d.id)}
                        disabled={isTesting}
                        data-testid={`btn-test-${d.id}`}
                        className="gap-1.5"
                      >
                        <Wifi className={`w-3.5 h-3.5 ${isTesting ? "animate-pulse" : ""}`} />
                        {isTesting ? "Test..." : "Tester"}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleSync(d.id)}
                        disabled={isSyncing}
                        data-testid={`btn-sync-${d.id}`}
                        className="gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                        {isSyncing ? "Sync..." : "Synchroniser"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleLoadEvents(d.id)}
                        data-testid={`btn-events-${d.id}`}
                        className="gap-1.5"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        Événements
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleOpenEdit(d)} data-testid={`btn-edit-${d.id}`}>
                        <Settings className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleteId(d.id)} data-testid={`btn-delete-${d.id}`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex items-center gap-6 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> {d.username}</span>
                    <span className="flex items-center gap-1.5"><ScanFace className="w-3.5 h-3.5" /> Reconnaissance faciale active</span>
                    <span className="flex items-center gap-1.5"><Fingerprint className="w-3.5 h-3.5" /> Empreinte active</span>
                  </div>

                  <div className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3 space-y-1">
                    <p className="font-medium text-foreground">Comment fonctionne la synchronisation :</p>
                    <p>• Membres avec abonnement actif → ajoutés au terminal avec date d'expiration</p>
                    <p>• Membres avec abonnement expiré → supprimés du terminal (accès révoqué)</p>
                    <p>• Photo du membre → uploadée automatiquement pour la reconnaissance faciale</p>
                  </div>

                  {isExpanded && (
                    <div>
                      <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                        <Activity className="w-4 h-4" />
                        Événements récents (7 jours)
                      </p>
                      {isLoadingEvs ? (
                        <div className="space-y-2">
                          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-8 rounded" />)}
                        </div>
                      ) : deviceEvents.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-6">
                          Aucun événement récent ou appareil non connecté
                        </p>
                      ) : (
                        <div className="overflow-auto max-h-64 rounded-lg border border-border/50">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">Heure</TableHead>
                                <TableHead className="text-xs">Membre</TableHead>
                                <TableHead className="text-xs">ID</TableHead>
                                <TableHead className="text-xs">Direction</TableHead>
                                <TableHead className="text-xs">Statut</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {deviceEvents.slice(0, 50).map((ev, i) => (
                                <TableRow key={i} data-testid={`row-event-${i}`}>
                                  <TableCell className="text-xs text-muted-foreground">{ev.time ? new Date(ev.time).toLocaleString("fr-FR") : "—"}</TableCell>
                                  <TableCell className="text-xs font-medium">{ev.name || "—"}</TableCell>
                                  <TableCell className="text-xs font-mono">{ev.employeeNo || "—"}</TableCell>
                                  <TableCell className="text-xs">{ev.direction || "—"}</TableCell>
                                  <TableCell>
                                    <Badge
                                      variant={ev.status === "granted" ? "default" : "destructive"}
                                      className="text-[10px] no-default-active-elevate"
                                    >
                                      {ev.status === "granted" ? "Accordé" : "Refusé"}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditDevice(null); }}>
        <DialogContent className="glass-card border-0 max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Fingerprint className="w-5 h-5 text-primary" />
              {editDevice ? "Modifier l'appareil" : "Ajouter un terminal Hikvision"}
            </DialogTitle>
            <DialogDescription>
              Terminal biométrique DS-K1T343MFWX (Face + Empreinte)
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nom de l'appareil *</Label>
              <Input
                placeholder="Ex: Entrée principale"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                data-testid="input-device-name"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-2">
                <Label>Adresse IP *</Label>
                <Input
                  placeholder="192.168.1.100"
                  value={form.ip}
                  onChange={(e) => setForm((p) => ({ ...p, ip: e.target.value }))}
                  data-testid="input-device-ip"
                />
              </div>
              <div className="space-y-2">
                <Label>Port</Label>
                <Input
                  placeholder="80"
                  value={form.port}
                  onChange={(e) => setForm((p) => ({ ...p, port: e.target.value }))}
                  data-testid="input-device-port"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Utilisateur</Label>
                <Input
                  placeholder="admin"
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                  data-testid="input-device-username"
                />
              </div>
              <div className="space-y-2">
                <Label>{editDevice ? "Nouveau mot de passe" : "Mot de passe *"}</Label>
                <Input
                  type="password"
                  placeholder={editDevice ? "Laisser vide = inchangé" : "Mot de passe"}
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  data-testid="input-device-password"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Rôle du terminal</Label>
                <Select value={form.role} onValueChange={(v) => setForm(p => ({ ...p, role: v }))}>
                  <SelectTrigger data-testid="select-device-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrance">Entrée</SelectItem>
                    <SelectItem value="exit">Sortie</SelectItem>
                    <SelectItem value="both">Entrée + Sortie</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Numéro de porte</Label>
                <Input
                  placeholder="1"
                  value={form.doorNo}
                  onChange={(e) => setForm(p => ({ ...p, doorNo: e.target.value }))}
                  data-testid="input-device-doorno"
                  type="number"
                  min="1"
                />
              </div>
            </div>
            <div className="flex items-center gap-3 glass-card p-3 rounded-lg">
              <Switch
                checked={form.isActive}
                onCheckedChange={(v) => setForm((p) => ({ ...p, isActive: v }))}
                data-testid="switch-device-active"
              />
              <Label className="text-sm">Appareil actif</Label>
            </div>

            <div className="text-xs text-muted-foreground bg-muted/20 rounded-lg p-3">
              <strong>Note réseau :</strong> L'appareil doit être accessible depuis ce serveur (même réseau local ou IP publique avec redirection de port).
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
            <Button
              onClick={handleSubmit}
              disabled={createMutation.isPending || updateMutation.isPending}
              data-testid="button-save-device"
            >
              {editDevice ? "Mettre à jour" : "Ajouter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent className="glass-card border-0">
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer l'appareil ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La configuration sera supprimée mais les membres resteront sur l'appareil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

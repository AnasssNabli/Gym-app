import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import { AVAILABLE_PERMISSIONS } from "@shared/schema";
import type { User } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Plus, Users, Pencil, Trash2, ShieldCheck } from "lucide-react";

export default function AgentsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { t } = useI18n();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAgent, setDeletingAgent] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({
    username: "",
    displayName: "",
    password: "",
    role: "agent" as "admin" | "agent",
    permissions: [] as string[],
  });

  const { activeClubId } = useAuth();

  const { data: agents = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/agents", activeClubId],
    queryFn: async () => {
      const url = activeClubId ? `/api/agents?clubId=${activeClubId}` : "/api/agents";
      const res = await authFetch(url);
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/agents", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agents", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("agents.created") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const res = await authFetch(`/api/agents/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agents", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("agents.updated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await authFetch(`/api/agents/${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agents", activeClubId] });
      setDeleteDialogOpen(false);
      setDeletingAgent(null);
      toast({ title: t("agents.deleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ username: "", displayName: "", password: "", role: "agent", permissions: [] });
    setDialogOpen(true);
  };

  const openEdit = (agent: User) => {
    setEditing(agent);
    setForm({
      username: agent.username,
      displayName: agent.displayName || "",
      password: "",
      role: agent.role as "admin" | "agent",
      permissions: agent.permissions || [],
    });
    setDialogOpen(true);
  };

  const openDelete = (agent: User) => {
    setDeletingAgent(agent);
    setDeleteDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: any = {
      username: form.username,
      displayName: form.displayName,
      role: form.role,
      permissions: form.role === "admin" ? [...AVAILABLE_PERMISSIONS] : form.permissions,
      clubId: activeClubId,
    };
    if (form.password) {
      data.password = form.password;
    }
    if (editing) {
      updateMutation.mutate({ id: editing.id, ...data });
    } else {
      if (!form.password) {
        toast({ title: t("common.error"), description: t("agents.passwordRequired"), variant: "destructive" });
        return;
      }
      createMutation.mutate(data);
    }
  };

  const togglePermission = (perm: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  if (user?.role !== "admin") {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <ShieldCheck className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("agents.accessDenied")}</h2>
          <p className="text-sm text-muted-foreground">{t("agents.adminOnly")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-agents-title">{t("agents.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("agents.subtitle")}</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-agent">
          <Plus className="w-4 h-4 mr-2" />
          {t("agents.addAgent")}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : agents.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("agents.noAgents")}</h3>
          <p className="text-sm text-muted-foreground">{t("agents.addFirst")}</p>
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("agents.username")}</TableHead>
                  <TableHead>{t("agents.displayName")}</TableHead>
                  <TableHead>{t("agents.role")}</TableHead>
                  <TableHead>{t("agents.permissions")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agents.map((agent: any) => (
                  <TableRow key={agent.id} data-testid={`row-agent-${agent.id}`}>
                    <TableCell className="font-medium" data-testid={`text-agent-username-${agent.id}`}>{agent.username}</TableCell>
                    <TableCell data-testid={`text-agent-displayname-${agent.id}`}>{agent.displayName || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={agent.role === "admin" ? "default" : "secondary"} data-testid={`badge-agent-role-${agent.id}`}>
                        {agent.role === "admin" ? t("agents.admin") : t("agents.agent")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        {agent.role === "admin" ? (
                          <Badge variant="secondary" className="text-xs no-default-hover-elevate">{t("agents.allPermissions")}</Badge>
                        ) : (agent.permissions || []).length > 0 ? (
                          (agent.permissions || []).map((p: string) => (
                            <Badge key={p} variant="secondary" className="text-xs capitalize no-default-hover-elevate">{p}</Badge>
                          ))
                        ) : (
                          <span className="text-sm text-muted-foreground">{t("agents.none")}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(agent)} data-testid={`button-edit-agent-${agent.id}`}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => openDelete(agent)} data-testid={`button-delete-agent-${agent.id}`}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t("agents.editAgent") : t("agents.addAgent")}</DialogTitle>
            <DialogDescription>{editing ? t("agents.updateDetails") : t("agents.createNew")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("agents.username")} *</Label>
              <Input
                data-testid="input-agent-username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>{t("agents.displayName")}</Label>
              <Input
                data-testid="input-agent-displayname"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{editing ? t("agents.passwordEdit") : t("agents.passwordNew")}</Label>
              <Input
                data-testid="input-agent-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={!editing}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("agents.role")}</Label>
              <Select
                value={form.role}
                onValueChange={(v: "admin" | "agent") => setForm({ ...form, role: v })}
              >
                <SelectTrigger data-testid="select-agent-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">{t("agents.admin")}</SelectItem>
                  <SelectItem value="agent">{t("agents.agent")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("agents.permissions")}</Label>
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border bg-muted/30">
                {AVAILABLE_PERMISSIONS.map((perm) => {
                  const isAdmin = form.role === "admin";
                  const checked = isAdmin || form.permissions.includes(perm);
                  return (
                    <div key={perm} className="flex items-center gap-2">
                      <Checkbox
                        id={`perm-${perm}`}
                        data-testid={`checkbox-permission-${perm}`}
                        checked={checked}
                        disabled={isAdmin}
                        onCheckedChange={() => togglePermission(perm)}
                      />
                      <Label htmlFor={`perm-${perm}`} className="text-sm capitalize cursor-pointer">
                        {perm}
                      </Label>
                    </div>
                  );
                })}
              </div>
              {form.role === "admin" && (
                <p className="text-xs text-muted-foreground">{t("agents.adminsAllPerms")}</p>
              )}
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-agent">
                {editing ? t("common.save") : t("agents.createAgent")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="glass-card border-0">
          <DialogHeader>
            <DialogTitle>{t("agents.deleteAgent")}</DialogTitle>
            <DialogDescription>
              {t("agents.deleteConfirm")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)} data-testid="button-cancel-delete">
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deletingAgent && deleteMutation.mutate(deletingAgent.id)}
              disabled={deleteMutation.isPending}
              data-testid="button-confirm-delete"
            >
              {t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

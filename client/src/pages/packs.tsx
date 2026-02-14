import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Pack } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Package, Pencil, Trash2, AlertCircle } from "lucide-react";

export default function PacksPage() {
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const { t } = useI18n();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<Pack | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", durationDays: "30", price: "" });

  function formatDuration(days: number): string {
    if (days === 1) return `1 ${t("duration.day")}`;
    if (days < 30) return `${days} ${t("duration.days")}`;
    const months = Math.round(days / 30);
    if (months === 1) return `1 ${t("duration.month")}`;
    if (months < 12) return `${months} ${t("duration.months")}`;
    const years = Math.round(days / 365);
    if (years === 1) return `1 ${t("duration.year")}`;
    return `${years} ${t("duration.years")}`;
  }

  const { data: packsList = [], isLoading } = useQuery<Pack[]>({
    queryKey: ["/api/packs", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/packs?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/packs", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/packs", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("packs.created") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await authFetch(`/api/packs/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/packs", activeClubId] });
      setDialogOpen(false);
      setEditingPack(null);
      toast({ title: t("packs.updated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/packs/${id}`, { method: "DELETE" });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/packs", activeClubId] });
      setDeleteId(null);
      toast({ title: t("packs.deleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const openCreate = () => {
    setEditingPack(null);
    setForm({ name: "", durationDays: "30", price: "" });
    setDialogOpen(true);
  };

  const openEdit = (pack: Pack) => {
    setEditingPack(pack);
    setForm({ name: pack.name, durationDays: String(pack.durationDays), price: pack.price });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      clubId: activeClubId,
      name: form.name,
      durationDays: parseInt(form.durationDays),
      price: form.price,
    };
    if (editingPack) {
      updateMutation.mutate({ id: editingPack.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("packs.selectClub")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-packs-title">{t("packs.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{packsList.length} {t("packs.subtitle")}</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-pack">
          <Plus className="w-4 h-4 mr-2" />
          {t("packs.addPack")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-md" />)}
        </div>
      ) : packsList.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("packs.noPacks")}</h3>
          <p className="text-sm text-muted-foreground">{t("packs.createLike")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {packsList.map((pack) => (
            <Card key={pack.id} className="glass-card border-0 overflow-visible" data-testid={`card-pack-${pack.id}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Package className="w-4 h-4 text-primary flex-shrink-0" />
                      <h3 className="font-semibold text-base truncate" data-testid={`text-pack-name-${pack.id}`}>{pack.name}</h3>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <Badge variant="secondary" data-testid={`badge-pack-duration-${pack.id}`}>
                        {formatDuration(pack.durationDays)}
                      </Badge>
                      <span className="text-lg font-bold text-primary" data-testid={`text-pack-price-${pack.id}`}>
                        {pack.price} MAD
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(pack)} data-testid={`button-edit-pack-${pack.id}`}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => setDeleteId(pack.id)} data-testid={`button-delete-pack-${pack.id}`}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPack ? t("packs.editPack") : t("packs.newPack")}</DialogTitle>
            <DialogDescription>{editingPack ? t("packs.updateThis") : t("packs.createNew")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("packs.packName")} *</Label>
              <Input
                data-testid="input-pack-name"
                placeholder="e.g. Monthly, 3 Months, Annual"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("packs.durationDays")} *</Label>
                <Input
                  data-testid="input-pack-duration"
                  type="number"
                  min="1"
                  placeholder="30"
                  value={form.durationDays}
                  onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>{t("packs.priceMAD")} *</Label>
                <Input
                  data-testid="input-pack-price"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="200"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  required
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("packs.preview")}: {form.name || "Pack"} - {form.durationDays ? formatDuration(parseInt(form.durationDays)) : "?"} - {form.price || "?"} MAD
            </p>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-pack">
                {editingPack ? t("packs.updatePack") : t("packs.createPack")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("packs.deletePack")}</AlertDialogTitle>
            <AlertDialogDescription>{t("packs.deleteConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              data-testid="button-confirm-delete"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

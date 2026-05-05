import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Subscription, Member, Pack } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { useToast } from "@/hooks/use-toast";
import { Plus, CreditCard, AlertCircle, Check, ChevronsUpDown, Clock, RefreshCw, X, MessageCircle } from "lucide-react";
import { buildWelcomeMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { format, addDays, addMonths } from "date-fns";
import { DateRangePicker } from "@/components/ui/date-range-picker";

function calcEndDate(start: Date, durationDays: number): Date {
  if (durationDays >= 28 && durationDays % 30 <= 2) {
    const months = Math.round(durationDays / 30);
    return addMonths(start, months);
  }
  if (durationDays === 365 || durationDays === 366) {
    return addMonths(start, 12);
  }
  return addDays(start, durationDays);
}

const TRIAL_PRICE = 30;
const TRIAL_DURATION = 1;

export default function SubscriptionsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [isTrialMode, setIsTrialMode] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [form, setForm] = useState({
    memberId: "", packId: "", type: "", startDate: format(new Date(), "yyyy-MM-dd"),
    endDate: "", totalAmount: "", paidAmount: "0", isRenewal: false, isTrialSession: false,
    discount: "0",
  });
  const [formErrors, setFormErrors] = useState<Record<string, boolean>>({});
  const [waDialogOpen, setWaDialogOpen] = useState(false);
  const [waDialogData, setWaDialogData] = useState<{ phone: string; message: string } | null>(null);

  const { data: subscriptions = [], isLoading } = useQuery<(Subscription & { memberName?: string })[]>({
    queryKey: ["/api/subscriptions", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/subscriptions?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: members = [] } = useQuery<Member[]>({
    queryKey: ["/api/members", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/members?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: packsList = [] } = useQuery<Pack[]>({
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
      const res = await authFetch("/api/subscriptions", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions", activeClubId] });
      setDialogOpen(false);
      toast({ title: isTrialMode ? t("subscriptions.trialCreated") : t("subscriptions.created") });
      const member = (members as Member[]).find((m) => m.id === variables.memberId);
      if (member?.phone && variables.startDate && variables.endDate) {
        setWaDialogData({
          phone: member.phone,
          message: buildWelcomeMessage(member.firstName, variables.startDate, variables.endDate),
        });
        setWaDialogOpen(true);
      }
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const handlePackChange = (packId: string) => {
    const pack = packsList.find((p) => p.id === packId);
    if (pack && form.startDate) {
      const start = new Date(form.startDate);
      const endDate = format(calcEndDate(start, pack.durationDays), "yyyy-MM-dd");
      const discountVal = parseFloat(form.discount || "0") || 0;
      const total = Math.max(0, parseFloat(pack.price) - discountVal);
      setForm({ ...form, packId, type: pack.name, endDate, totalAmount: total.toFixed(2) });
    } else {
      setForm({ ...form, packId, type: "", endDate: "", totalAmount: "" });
    }
  };

  const handleDiscountChange = (value: string) => {
    const pack = packsList.find((p) => p.id === form.packId);
    if (pack) {
      const discountVal = parseFloat(value || "0") || 0;
      const total = Math.max(0, parseFloat(pack.price) - discountVal);
      setForm({ ...form, discount: value, totalAmount: total.toFixed(2) });
    } else {
      setForm({ ...form, discount: value });
    }
  };

  const handleStartDateChange = (startDate: string) => {
    if (isTrialMode) {
      const endDate = format(addDays(new Date(startDate), TRIAL_DURATION), "yyyy-MM-dd");
      setForm({ ...form, startDate, endDate });
      return;
    }
    const pack = packsList.find((p) => p.id === form.packId);
    if (pack && startDate) {
      const start = new Date(startDate);
      const endDate = format(calcEndDate(start, pack.durationDays), "yyyy-MM-dd");
      setForm({ ...form, startDate, endDate });
    } else {
      setForm({ ...form, startDate });
    }
  };

  const openCreateDialog = (trial = false) => {
    setIsTrialMode(trial);
    const today = format(new Date(), "yyyy-MM-dd");
    if (trial) {
      const endDate = format(addDays(new Date(today), TRIAL_DURATION), "yyyy-MM-dd");
      setForm({
        memberId: "", packId: "", type: "S\u00e9ance Essai", startDate: today,
        endDate, totalAmount: TRIAL_PRICE.toString(), paidAmount: TRIAL_PRICE.toString(),
        isRenewal: false, isTrialSession: true, discount: "0",
      });
    } else {
      setForm({
        memberId: "", packId: "", type: "", startDate: today,
        endDate: "", totalAmount: "", paidAmount: "0",
        isRenewal: false, isTrialSession: false, discount: "0",
      });
    }
    setMemberSearchOpen(false);
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, boolean> = {};
    if (!form.memberId) errors.memberId = true;
    if (!isTrialMode && !form.packId) errors.packId = true;
    if (!form.startDate) errors.startDate = true;
    if (!form.totalAmount || parseFloat(form.totalAmount) <= 0) errors.totalAmount = true;
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast({ title: t("common.error"), description: t("common.requiredFields"), variant: "destructive" });
      return;
    }
    setFormErrors({});
    createMutation.mutate({
      clubId: activeClubId,
      memberId: form.memberId,
      packId: form.packId || undefined,
      type: form.type,
      startDate: form.startDate,
      endDate: form.endDate,
      totalAmount: form.totalAmount,
      paidAmount: form.paidAmount,
      isRenewal: form.isRenewal,
      isTrialSession: form.isTrialSession,
      createdAt: new Date().toISOString(),
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "expired": return "destructive";
      case "cancelled": return "secondary";
      default: return "secondary";
    }
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("common.selectClubMsg")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-subscriptions-title">{t("subscriptions.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{subscriptions.length} {t("subscriptions.totalSubs")}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" onClick={() => openCreateDialog(true)} data-testid="button-add-trial">
            <Clock className="w-4 h-4 mr-2" />
            {t("subscriptions.trialSession")} ({TRIAL_PRICE} MAD)
          </Button>
          <Button onClick={() => openCreateDialog(false)} data-testid="button-add-subscription">
            <Plus className="w-4 h-4 mr-2" />
            {t("subscriptions.addSubscription")}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <DateRangePicker
          from={dateFrom}
          to={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
          onClear={() => { setDateFrom(""); setDateTo(""); }}
          placeholder="Filtrer par période"
          data-testid="input-sub-date-range"
        />
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-md" />)}
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <CreditCard className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("subscriptions.noSubs")}</h3>
          <p className="text-sm text-muted-foreground">{t("subscriptions.createForMember")}</p>
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("subscriptions.member")}</TableHead>
                  <TableHead>{t("common.type")}</TableHead>
                  <TableHead>{t("subscriptions.period")}</TableHead>
                  <TableHead>{t("common.total")}</TableHead>
                  <TableHead>{t("common.paid")}</TableHead>
                  <TableHead>{t("subscriptions.reste")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.filter(sub => {
                  if (dateFrom && sub.startDate < dateFrom) return false;
                  if (dateTo && sub.startDate > dateTo) return false;
                  return true;
                }).map((sub) => {
                  const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                  return (
                    <TableRow key={sub.id} data-testid={`row-subscription-${sub.id}`}>
                      <TableCell className="font-medium">
                        {(sub as any).memberName || sub.memberId}
                        {sub.isRenewal && <Badge variant="outline" className="ml-1 text-xs no-default-active-elevate" data-testid={`badge-renewal-${sub.id}`}>{t("subscriptions.renewal")}</Badge>}
                        {sub.isTrialSession && <Badge variant="outline" className="ml-1 text-xs no-default-active-elevate" data-testid={`badge-trial-${sub.id}`}>{t("subscriptions.trialSession")}</Badge>}
                      </TableCell>
                      <TableCell className="capitalize">{sub.type}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{sub.startDate} → {sub.endDate}</TableCell>
                      <TableCell>{sub.totalAmount} MAD</TableCell>
                      <TableCell>{sub.paidAmount} MAD</TableCell>
                      <TableCell className={credit > 0 ? "text-destructive font-medium" : "text-green-500"}>
                        {credit > 0 ? `${credit.toFixed(2)} MAD` : t("common.paid")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusColor(sub.status) as any}>{sub.status}</Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setFormErrors({}); }}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{isTrialMode ? t("subscriptions.newTrial") : t("subscriptions.newSubscription")}</DialogTitle>
            <DialogDescription>
              {isTrialMode ? `${t("subscriptions.recordTrial")} ${TRIAL_PRICE} MAD` : t("subscriptions.createForMember")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("subscriptions.member")} *</Label>
              <Popover open={memberSearchOpen} onOpenChange={setMemberSearchOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={memberSearchOpen}
                    className={cn("w-full justify-between font-normal", formErrors.memberId && "border-destructive ring-1 ring-destructive")}
                    data-testid="select-subscription-member"
                  >
                    {form.memberId
                      ? (() => {
                          const m = members.find((m) => m.id === form.memberId);
                          return m ? `${m.firstName} ${m.lastName}` : t("subscriptions.searchMember");
                        })()
                      : t("subscriptions.searchMember")}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder={t("subscriptions.searchByName")} data-testid="input-member-search" />
                    <CommandList>
                      <CommandEmpty>{t("subscriptions.noMemberFound")}</CommandEmpty>
                      <CommandGroup>
                        {members.filter(m => m.status === "active").map((m) => (
                          <CommandItem
                            key={m.id}
                            value={`${m.firstName} ${m.lastName}`}
                            onSelect={() => {
                              // Auto-detect renewal: find last real subscription for this member
                              const memberSubs = (subscriptions as any[]).filter(
                                (s: any) => s.memberId === m.id && !s.isTrialSession
                              );
                              const lastSub = memberSubs.reduce((latest: any, sub: any) =>
                                !latest || sub.endDate > latest.endDate ? sub : latest, null);
                              const today = format(new Date(), "yyyy-MM-dd");
                              const startDate = lastSub ? lastSub.endDate : today;
                              const isRenewal = !!lastSub;
                              const pack = packsList.find((p) => p.id === form.packId);
                              const endDate = pack && startDate
                                ? format(calcEndDate(new Date(startDate), pack.durationDays), "yyyy-MM-dd")
                                : form.endDate;
                              setForm({ ...form, memberId: m.id, isRenewal, startDate, endDate });
                              setFormErrors((p) => ({ ...p, memberId: false }));
                              setMemberSearchOpen(false);
                            }}
                            data-testid={`option-member-${m.id}`}
                          >
                            <Check className={cn("mr-2 h-4 w-4", form.memberId === m.id ? "opacity-100" : "opacity-0")} />
                            {m.firstName} {m.lastName}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {!isTrialMode && (
              <>
                <div className="space-y-2">
                  <Label>{t("subscriptions.pack")} *</Label>
                  {packsList.length === 0 ? (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/30">
                      <AlertCircle className="w-4 h-4 text-destructive flex-shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-destructive">Aucun forfait configuré</p>
                        <p className="text-xs text-muted-foreground">Créez d'abord des forfaits dans la section <strong>Forfaits</strong> avant de créer un abonnement.</p>
                      </div>
                    </div>
                  ) : (
                    <Select value={form.packId} onValueChange={(v) => { handlePackChange(v); setFormErrors((p) => ({ ...p, packId: false })); }}>
                      <SelectTrigger data-testid="select-subscription-pack" className={formErrors.packId ? "border-destructive ring-1 ring-destructive" : ""}><SelectValue placeholder={t("subscriptions.selectPack")} /></SelectTrigger>
                      <SelectContent>
                        {[...packsList].sort((a, b) => a.durationDays - b.durationDays).map((p) => (
                          <SelectItem key={p.id} value={p.id}>{p.name} — {p.durationDays} jours — {p.price} MAD</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="flex items-center gap-3 glass-card p-3">
                  <Switch
                    checked={form.isRenewal}
                    onCheckedChange={(checked) => {
                      if (checked && form.memberId) {
                        const memberSubs = (subscriptions as any[]).filter(
                          (s: any) => s.memberId === form.memberId && !s.isTrialSession
                        );
                        const lastSub = memberSubs.reduce((latest: any, sub: any) =>
                          !latest || sub.endDate > latest.endDate ? sub : latest, null);
                        if (lastSub) {
                          const startDate = lastSub.endDate;
                          const pack = packsList.find((p) => p.id === form.packId);
                          const endDate = pack
                            ? format(calcEndDate(new Date(startDate), pack.durationDays), "yyyy-MM-dd")
                            : form.endDate;
                          setForm({ ...form, isRenewal: true, startDate, endDate });
                          return;
                        }
                      }
                      setForm({ ...form, isRenewal: checked });
                    }}
                    data-testid="switch-renewal"
                  />
                  <div>
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t("subscriptions.renewal")}
                    </Label>
                    <p className="text-xs text-muted-foreground">{t("subscriptions.markRenewal")}</p>
                  </div>
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("subscriptions.startDate")} *</Label>
                <Input data-testid="input-subscription-start" type="date" value={form.startDate} onChange={(e) => { handleStartDateChange(e.target.value); setFormErrors((p) => ({ ...p, startDate: false })); }} className={formErrors.startDate ? "border-destructive ring-1 ring-destructive" : ""} required />
              </div>
              <div className="space-y-2">
                <Label>{t("subscriptions.endDate")} *</Label>
                <Input data-testid="input-subscription-end" type="date" value={form.endDate} readOnly />
              </div>
            </div>
            {!isTrialMode && (
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">🎟️ {t("subscriptions.discount")} (MAD)</Label>
                <Input
                  data-testid="input-subscription-discount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.discount}
                  onChange={(e) => handleDiscountChange(e.target.value)}
                  placeholder="0"
                  disabled={!form.packId}
                />
                <p className="text-xs text-muted-foreground">{t("subscriptions.discountHint")}</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("subscriptions.totalAmount")} *</Label>
                <Input
                  data-testid="input-subscription-total"
                  type="number"
                  step="0.01"
                  value={form.totalAmount}
                  readOnly
                  className={`bg-muted/30 cursor-not-allowed ${formErrors.totalAmount ? "border-destructive ring-1 ring-destructive" : ""}`}
                  placeholder={!isTrialMode && !form.packId ? t("subscriptions.selectPackFirst") : "0"}
                />
                {!isTrialMode && form.packId && parseFloat(form.discount || "0") > 0 && (
                  <p className="text-xs text-amber-500">
                    {t("subscriptions.afterDiscount")}: −{parseFloat(form.discount).toFixed(2)} MAD
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("subscriptions.paidAmount")}</Label>
                <Input data-testid="input-subscription-paid" type="number" step="0.01" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  (!isTrialMode && (!form.packId || packsList.length === 0))
                }
                data-testid="button-save-subscription"
              >
                {isTrialMode ? t("subscriptions.recordTrialBtn") : t("subscriptions.createBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Welcome Dialog */}
      <Dialog open={waDialogOpen} onOpenChange={setWaDialogOpen}>
        <DialogContent className="glass-card border max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-green-500" />
              Envoyer via WhatsApp
            </DialogTitle>
            <DialogDescription>
              Envoyez un message de bienvenue avec les détails de l'abonnement.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/30 p-3 max-h-56 overflow-y-auto text-xs whitespace-pre-wrap leading-relaxed font-mono">
            {waDialogData?.message}
          </div>
          <DialogFooter className="gap-2 flex-row">
            <Button variant="outline" onClick={() => setWaDialogOpen(false)} className="flex-1" data-testid="button-wa-skip">
              Ignorer
            </Button>
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700 text-white gap-2"
              onClick={() => {
                if (waDialogData) window.open(buildWhatsAppUrl(waDialogData.phone, waDialogData.message), "_blank");
                setWaDialogOpen(false);
              }}
              data-testid="button-wa-send"
            >
              <MessageCircle className="w-4 h-4" />
              Ouvrir WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

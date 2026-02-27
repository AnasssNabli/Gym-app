import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Expense, FixedExpense } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Receipt, Pencil, Trash2, AlertCircle, DollarSign, Calendar, CalendarDays, Pin, Download, X } from "lucide-react";
import { format } from "date-fns";

const CATEGORIES = ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "wifi", "other"] as const;

export default function ExpensesPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { activeClubId, user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState({
    title: "", category: "other" as typeof CATEGORIES[number],
    amount: "", date: format(new Date(), "yyyy-MM-dd"), description: "",
  });

  const [fixedDialogOpen, setFixedDialogOpen] = useState(false);
  const [editingFixed, setEditingFixed] = useState<FixedExpense | null>(null);
  const [fixedForm, setFixedForm] = useState({
    title: "", category: "rent" as typeof CATEGORIES[number],
    amount: "", description: "",
  });
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: expenses = [], isLoading } = useQuery<Expense[]>({
    queryKey: ["/api/expenses", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/expenses?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const { data: fixedExpenses = [], isLoading: fixedLoading } = useQuery<FixedExpense[]>({
    queryKey: ["/api/fixed-expenses", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/fixed-expenses?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/expenses", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("expenses.added") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const res = await authFetch(`/api/expenses/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("expenses.updated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await authFetch(`/api/expenses/${id}`, { method: "DELETE" }); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      toast({ title: t("expenses.deleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const createFixedMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/fixed-expenses", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fixed-expenses", activeClubId] });
      setFixedDialogOpen(false);
      toast({ title: t("expenses.fixedCreated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const updateFixedMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const res = await authFetch(`/api/fixed-expenses/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fixed-expenses", activeClubId] });
      setFixedDialogOpen(false);
      toast({ title: t("expenses.fixedUpdated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteFixedMutation = useMutation({
    mutationFn: async (id: string) => { await authFetch(`/api/fixed-expenses/${id}`, { method: "DELETE" }); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/fixed-expenses", activeClubId] });
      toast({ title: t("expenses.fixedDeleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const applyFixedMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/fixed-expenses/apply", {
        method: "POST",
        body: JSON.stringify({ clubId: activeClubId, date: format(new Date(), "yyyy-MM-dd") }),
      });
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      setApplyConfirmOpen(false);
      toast({ title: t("expenses.applied"), description: `${data.count} ${t("expenses.appliedCount")}` });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const toggleFixedActive = (fe: FixedExpense) => {
    updateFixedMutation.mutate({ id: fe.id, isActive: !fe.isActive });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ title: "", category: "other", amount: "", date: format(new Date(), "yyyy-MM-dd"), description: "" });
    setDialogOpen(true);
  };

  const openEdit = (exp: Expense) => {
    setEditing(exp);
    setForm({
      title: exp.title, category: exp.category, amount: exp.amount,
      date: exp.date, description: exp.description || "",
    });
    setDialogOpen(true);
  };

  const openFixedCreate = () => {
    setEditingFixed(null);
    setFixedForm({ title: "", category: "rent", amount: "", description: "" });
    setFixedDialogOpen(true);
  };

  const openFixedEdit = (fe: FixedExpense) => {
    setEditingFixed(fe);
    setFixedForm({
      title: fe.title, category: fe.category, amount: fe.amount,
      description: fe.description || "",
    });
    setFixedDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateMutation.mutate({ id: editing.id, clubId: activeClubId, ...form });
    } else {
      createMutation.mutate({ clubId: activeClubId, ...form });
    }
  };

  const handleFixedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingFixed) {
      updateFixedMutation.mutate({ id: editingFixed.id, clubId: activeClubId, ...fixedForm });
    } else {
      createFixedMutation.mutate({ clubId: activeClubId, ...fixedForm });
    }
  };

  const today = format(new Date(), "yyyy-MM-dd");
  const thisMonth = format(new Date(), "yyyy-MM");
  const thisYear = format(new Date(), "yyyy");

  const todayTotal = expenses.filter(e => e.date === today).reduce((s, e) => s + parseFloat(e.amount), 0);
  const monthTotal = expenses.filter(e => e.date.startsWith(thisMonth)).reduce((s, e) => s + parseFloat(e.amount), 0);
  const yearTotal = expenses.filter(e => e.date.startsWith(thisYear)).reduce((s, e) => s + parseFloat(e.amount), 0);

  const activeFixedCount = fixedExpenses.filter(f => f.isActive).length;
  const fixedMonthlyTotal = fixedExpenses.filter(f => f.isActive).reduce((s, f) => s + parseFloat(f.amount), 0);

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
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-expenses-title">{t("expenses.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("expenses.subtitle")}</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-expense">
          <Plus className="w-4 h-4 mr-2" />
          {t("expenses.addExpense")}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-4 stat-gradient-orange">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">{t("common.today")}</p>
              <p className="text-xl font-bold" data-testid="stat-today-expenses">{todayTotal.toFixed(2)} MAD</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-4 stat-gradient-blue">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">{t("common.thisMonth")}</p>
              <p className="text-xl font-bold" data-testid="stat-month-expenses">{monthTotal.toFixed(2)} MAD</p>
            </div>
          </div>
        </div>
        <div className="glass-card p-4 stat-gradient-purple">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">{t("common.thisYear")}</p>
              <p className="text-xl font-bold" data-testid="stat-year-expenses">{yearTotal.toFixed(2)} MAD</p>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Charges Section */}
      {isAdmin && (
        <Card className="glass-card border-0">
          <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Pin className="w-5 h-5 text-muted-foreground" />
              <div>
                <CardTitle className="text-lg">{t("expenses.fixedCharges")}</CardTitle>
                <p className="text-sm text-muted-foreground mt-0.5">{t("expenses.fixedChargesDesc")}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {activeFixedCount > 0 && (
                <Button variant="outline" onClick={() => setApplyConfirmOpen(true)} data-testid="button-apply-fixed">
                  <Download className="w-4 h-4 mr-2" />
                  {t("expenses.applyFixedCharges")}
                </Button>
              )}
              <Button variant="secondary" onClick={openFixedCreate} data-testid="button-add-fixed-charge">
                <Plus className="w-4 h-4 mr-2" />
                {t("expenses.addFixedCharge")}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {fixedLoading ? (
              <Skeleton className="h-24 rounded-xl" />
            ) : fixedExpenses.length === 0 ? (
              <div className="text-center py-8">
                <Pin className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium">{t("expenses.noFixedCharges")}</p>
                <p className="text-xs text-muted-foreground mt-1">{t("expenses.addFixedFirst")}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {fixedExpenses.map((fe) => (
                  <div
                    key={fe.id}
                    className={`flex items-center justify-between gap-4 p-3 rounded-lg border ${fe.isActive ? "bg-background/50" : "bg-muted/30 opacity-60"}`}
                    data-testid={`row-fixed-expense-${fe.id}`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Switch
                        checked={fe.isActive}
                        onCheckedChange={() => toggleFixedActive(fe)}
                        data-testid={`switch-fixed-active-${fe.id}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium truncate">{fe.title}</span>
                          <Badge variant="secondary" className="capitalize text-xs">{fe.category}</Badge>
                        </div>
                        {fe.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">{fe.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-bold text-sm whitespace-nowrap">{parseFloat(fe.amount).toFixed(2)} MAD{t("expenses.perMonth")}</span>
                      <Button size="icon" variant="ghost" onClick={() => openFixedEdit(fe)} data-testid={`button-edit-fixed-${fe.id}`}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => deleteFixedMutation.mutate(fe.id)} data-testid={`button-delete-fixed-${fe.id}`}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
                {activeFixedCount > 0 && (
                  <div className="flex items-center justify-between pt-2 border-t mt-2">
                    <span className="text-sm text-muted-foreground">{t("common.total")} ({activeFixedCount} {t("expenses.activeCharge").toLowerCase()})</span>
                    <span className="font-bold">{fixedMonthlyTotal.toFixed(2)} MAD{t("expenses.perMonth")}</span>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <CalendarDays className="w-4 h-4 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.from")}</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-auto glass-input" data-testid="input-expense-date-from" />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm text-muted-foreground whitespace-nowrap">{t("common.to")}</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-auto glass-input" data-testid="input-expense-date-to" />
        </div>
        {(dateFrom || dateTo) && (
          <Button variant="ghost" size="icon" onClick={() => { setDateFrom(""); setDateTo(""); }} data-testid="button-clear-expense-date">
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {/* Expenses Table */}
      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : expenses.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Receipt className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">{t("expenses.noExpenses")}</h3>
          <p className="text-sm text-muted-foreground">{t("expenses.addFirst")}</p>
        </div>
      ) : (() => {
        const filteredExpenses = expenses.filter(exp => {
          if (dateFrom && exp.date < dateFrom) return false;
          if (dateTo && exp.date > dateTo) return false;
          return true;
        });
        return (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.date")}</TableHead>
                  <TableHead>{t("expenses.titleField")}</TableHead>
                  <TableHead>{t("expenses.category")}</TableHead>
                  <TableHead>{t("common.amount")}</TableHead>
                  <TableHead>{t("common.description")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExpenses.map((exp) => (
                  <TableRow key={exp.id} data-testid={`row-expense-${exp.id}`}>
                    <TableCell className="text-sm">{exp.date}</TableCell>
                    <TableCell className="font-medium">{exp.title}</TableCell>
                    <TableCell><Badge variant="secondary" className="capitalize">{exp.category}</Badge></TableCell>
                    <TableCell className="font-semibold">{exp.amount} MAD</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">{exp.description || "—"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(exp)} data-testid={`button-edit-expense-${exp.id}`}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteMutation.mutate(exp.id)} data-testid={`button-delete-expense-${exp.id}`}>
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
        );
      })()}

      {/* Expense Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? t("expenses.editExpense") : t("expenses.addExpense")}</DialogTitle>
            <DialogDescription>{editing ? t("expenses.updateDetails") : t("expenses.recordNew")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("expenses.titleField")} *</Label>
              <Input data-testid="input-expense-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("expenses.category")}</Label>
                <Select value={form.category} onValueChange={(v: any) => setForm({ ...form, category: v })}>
                  <SelectTrigger data-testid="select-expense-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("expenses.amountMAD")} *</Label>
                <Input data-testid="input-expense-amount" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("common.date")}</Label>
              <Input data-testid="input-expense-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t("common.description")}</Label>
              <Textarea data-testid="input-expense-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="resize-none" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-expense">
                {editing ? t("common.update") : t("expenses.addExpense")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Fixed Charge Dialog */}
      <Dialog open={fixedDialogOpen} onOpenChange={setFixedDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingFixed ? t("expenses.editFixedCharge") : t("expenses.addFixedCharge")}</DialogTitle>
            <DialogDescription>{editingFixed ? t("expenses.updateFixed") : t("expenses.defineFixed")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFixedSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("expenses.titleField")} *</Label>
              <Input data-testid="input-fixed-title" value={fixedForm.title} onChange={(e) => setFixedForm({ ...fixedForm, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("expenses.category")}</Label>
                <Select value={fixedForm.category} onValueChange={(v: any) => setFixedForm({ ...fixedForm, category: v })}>
                  <SelectTrigger data-testid="select-fixed-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("expenses.amountMAD")} *</Label>
                <Input data-testid="input-fixed-amount" type="number" step="0.01" value={fixedForm.amount} onChange={(e) => setFixedForm({ ...fixedForm, amount: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("common.description")}</Label>
              <Textarea data-testid="input-fixed-description" value={fixedForm.description} onChange={(e) => setFixedForm({ ...fixedForm, description: e.target.value })} className="resize-none" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createFixedMutation.isPending || updateFixedMutation.isPending} data-testid="button-save-fixed">
                {editingFixed ? t("common.update") : t("expenses.addFixedCharge")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Apply Fixed Charges Confirmation */}
      <AlertDialog open={applyConfirmOpen} onOpenChange={setApplyConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("expenses.applyFixedCharges")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("expenses.applyForMonth")}
              <br />
              <span className="font-semibold mt-2 block">
                {activeFixedCount} {t("expenses.fixedCharges").toLowerCase()} = {fixedMonthlyTotal.toFixed(2)} MAD
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => applyFixedMutation.mutate()} disabled={applyFixedMutation.isPending} data-testid="button-confirm-apply">
              {t("expenses.applyFixedCharges")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

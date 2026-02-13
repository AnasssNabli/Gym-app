import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import type { Expense } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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
import { Plus, Receipt, Pencil, Trash2, AlertCircle, DollarSign, Calendar, CalendarDays } from "lucide-react";
import { format } from "date-fns";

const CATEGORIES = ["rent", "salary", "electricity", "equipment", "maintenance", "cleaning", "transport", "plumbing", "technician", "supplies", "other"] as const;

export default function ExpensesPage() {
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState({
    title: "", category: "other" as typeof CATEGORIES[number],
    amount: "", date: format(new Date(), "yyyy-MM-dd"), description: "",
  });

  const { data: expenses = [], isLoading } = useQuery<Expense[]>({
    queryKey: ["/api/expenses", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/expenses?clubId=${activeClubId}`);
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
      toast({ title: "Expense added" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const res = await authFetch(`/api/expenses/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      setDialogOpen(false);
      toast({ title: "Expense updated" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await authFetch(`/api/expenses/${id}`, { method: "DELETE" }); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses", activeClubId] });
      toast({ title: "Expense deleted" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateMutation.mutate({ id: editing.id, clubId: activeClubId, ...form });
    } else {
      createMutation.mutate({ clubId: activeClubId, ...form });
    }
  };

  const today = format(new Date(), "yyyy-MM-dd");
  const thisMonth = format(new Date(), "yyyy-MM");
  const thisYear = format(new Date(), "yyyy");

  const todayTotal = expenses.filter(e => e.date === today).reduce((s, e) => s + parseFloat(e.amount), 0);
  const monthTotal = expenses.filter(e => e.date.startsWith(thisMonth)).reduce((s, e) => s + parseFloat(e.amount), 0);
  const yearTotal = expenses.filter(e => e.date.startsWith(thisYear)).reduce((s, e) => s + parseFloat(e.amount), 0);

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">No Club Selected</h2>
          <p className="text-sm text-muted-foreground">Select a club to manage expenses.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-expenses-title">Expenses</h1>
          <p className="text-sm text-muted-foreground mt-1">Track your gym expenses</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-expense">
          <Plus className="w-4 h-4 mr-2" />
          Add Expense
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-4 stat-gradient-orange">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-background/30 flex items-center justify-center flex-shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Today</p>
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
              <p className="text-xs text-muted-foreground uppercase tracking-wider">This Month</p>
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
              <p className="text-xs text-muted-foreground uppercase tracking-wider">This Year</p>
              <p className="text-xl font-bold" data-testid="stat-year-expenses">{yearTotal.toFixed(2)} MAD</p>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : expenses.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Receipt className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No expenses</h3>
          <p className="text-sm text-muted-foreground">Add your first expense</p>
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((exp) => (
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
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Expense" : "Add Expense"}</DialogTitle>
            <DialogDescription>{editing ? "Update expense details" : "Record a new expense"}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Title *</Label>
              <Input data-testid="input-expense-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={form.category} onValueChange={(v: any) => setForm({ ...form, category: v })}>
                  <SelectTrigger data-testid="select-expense-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Amount (MAD) *</Label>
                <Input data-testid="input-expense-amount" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Input data-testid="input-expense-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea data-testid="input-expense-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="resize-none" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-expense">
                {editing ? "Update" : "Add Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import type { Payment, Subscription, Member } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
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
import { Plus, Wallet, AlertCircle } from "lucide-react";
import { format } from "date-fns";

export default function PaymentsPage() {
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    memberId: "", subscriptionId: "", amount: "",
    method: "cash" as "cash" | "card" | "transfer" | "check",
    reference: "", comment: "", date: format(new Date(), "yyyy-MM-dd"),
  });

  const { data: payments = [], isLoading } = useQuery<(Payment & { memberName?: string })[]>({
    queryKey: ["/api/payments", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/payments?clubId=${activeClubId}`);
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

  const { data: subscriptions = [] } = useQuery<(Subscription & { memberName?: string })[]>({
    queryKey: ["/api/subscriptions", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(`/api/subscriptions?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const memberSubs = subscriptions.filter((s) => s.memberId === form.memberId && s.status === "active");

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/payments", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payments", activeClubId] });
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions", activeClubId] });
      setDialogOpen(false);
      toast({ title: "Payment recorded" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({ clubId: activeClubId, ...form });
  };

  const methodColors: Record<string, string> = {
    cash: "default",
    card: "secondary",
    transfer: "secondary",
    check: "secondary",
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">No Club Selected</h2>
          <p className="text-sm text-muted-foreground">Select a club to manage payments.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-payments-title">Payments</h1>
          <p className="text-sm text-muted-foreground mt-1">{payments.length} total payments</p>
        </div>
        <Button onClick={() => { setForm({ memberId: "", subscriptionId: "", amount: "", method: "cash", reference: "", comment: "", date: format(new Date(), "yyyy-MM-dd") }); setDialogOpen(true); }} data-testid="button-add-payment">
          <Plus className="w-4 h-4 mr-2" />
          Record Payment
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : payments.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Wallet className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No payments</h3>
          <p className="text-sm text-muted-foreground">Record your first payment</p>
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Comment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id} data-testid={`row-payment-${p.id}`}>
                    <TableCell className="text-sm">{p.date}</TableCell>
                    <TableCell className="font-medium">{(p as any).memberName || p.memberId}</TableCell>
                    <TableCell className="font-semibold">{p.amount} MAD</TableCell>
                    <TableCell><Badge variant={methodColors[p.method] as any} className="capitalize">{p.method}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.reference || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">{p.comment || "—"}</TableCell>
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
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>Add a payment for a subscription</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Member *</Label>
              <Select value={form.memberId} onValueChange={(v) => setForm({ ...form, memberId: v, subscriptionId: "" })}>
                <SelectTrigger data-testid="select-payment-member"><SelectValue placeholder="Select member" /></SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.firstName} {m.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Subscription *</Label>
              <Select value={form.subscriptionId} onValueChange={(v) => setForm({ ...form, subscriptionId: v })}>
                <SelectTrigger data-testid="select-payment-subscription"><SelectValue placeholder="Select subscription" /></SelectTrigger>
                <SelectContent>
                  {memberSubs.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.type} ({s.startDate} → {s.endDate}) - Credit: {(parseFloat(s.totalAmount) - parseFloat(s.paidAmount)).toFixed(2)} MAD</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (MAD) *</Label>
                <Input data-testid="input-payment-amount" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label>Method</Label>
                <Select value={form.method} onValueChange={(v: any) => setForm({ ...form, method: v })}>
                  <SelectTrigger data-testid="select-payment-method"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="check">Check</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Date</Label>
                <Input data-testid="input-payment-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Reference</Label>
                <Input data-testid="input-payment-reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Comment</Label>
              <Textarea data-testid="input-payment-comment" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} className="resize-none" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending} data-testid="button-save-payment">
                Record Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

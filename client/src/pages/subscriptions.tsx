import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import type { Subscription, Member } from "@shared/schema";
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
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Plus, CreditCard, AlertCircle } from "lucide-react";
import { addMonths, addYears, format } from "date-fns";

const SUB_TYPES = [
  { label: "Monthly", value: "monthly", months: 1 },
  { label: "3 Months", value: "3months", months: 3 },
  { label: "6 Months", value: "6months", months: 6 },
  { label: "Yearly", value: "yearly", months: 12 },
  { label: "Custom", value: "custom", months: 0 },
];

export default function SubscriptionsPage() {
  const { toast } = useToast();
  const { activeClubId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    memberId: "", type: "monthly", startDate: format(new Date(), "yyyy-MM-dd"),
    endDate: "", totalAmount: "", paidAmount: "0",
  });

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

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/subscriptions", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions", activeClubId] });
      setDialogOpen(false);
      toast({ title: "Subscription created" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const handleTypeChange = (type: string) => {
    const subType = SUB_TYPES.find((t) => t.value === type);
    let endDate = form.endDate;
    if (subType && subType.months > 0 && form.startDate) {
      const start = new Date(form.startDate);
      if (subType.months === 12) {
        endDate = format(addYears(start, 1), "yyyy-MM-dd");
      } else {
        endDate = format(addMonths(start, subType.months), "yyyy-MM-dd");
      }
    }
    setForm({ ...form, type, endDate });
  };

  const handleStartDateChange = (startDate: string) => {
    const subType = SUB_TYPES.find((t) => t.value === form.type);
    let endDate = form.endDate;
    if (subType && subType.months > 0 && startDate) {
      const start = new Date(startDate);
      if (subType.months === 12) {
        endDate = format(addYears(start, 1), "yyyy-MM-dd");
      } else {
        endDate = format(addMonths(start, subType.months), "yyyy-MM-dd");
      }
    }
    setForm({ ...form, startDate, endDate });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      clubId: activeClubId,
      memberId: form.memberId,
      type: form.type,
      startDate: form.startDate,
      endDate: form.endDate,
      totalAmount: form.totalAmount,
      paidAmount: form.paidAmount,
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
          <h2 className="text-xl font-semibold mb-2">No Club Selected</h2>
          <p className="text-sm text-muted-foreground">Select a club to manage subscriptions.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-subscriptions-title">Subscriptions</h1>
          <p className="text-sm text-muted-foreground mt-1">{subscriptions.length} total subscriptions</p>
        </div>
        <Button onClick={() => { setForm({ memberId: "", type: "monthly", startDate: format(new Date(), "yyyy-MM-dd"), endDate: format(addMonths(new Date(), 1), "yyyy-MM-dd"), totalAmount: "", paidAmount: "0" }); setDialogOpen(true); }} data-testid="button-add-subscription">
          <Plus className="w-4 h-4 mr-2" />
          Add Subscription
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-md" />)}
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <CreditCard className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No subscriptions</h3>
          <p className="text-sm text-muted-foreground">Create a subscription for a member</p>
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Credit</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((sub) => {
                  const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                  return (
                    <TableRow key={sub.id} data-testid={`row-subscription-${sub.id}`}>
                      <TableCell className="font-medium">{(sub as any).memberName || sub.memberId}</TableCell>
                      <TableCell className="capitalize">{sub.type}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{sub.startDate} → {sub.endDate}</TableCell>
                      <TableCell>{sub.totalAmount} MAD</TableCell>
                      <TableCell>{sub.paidAmount} MAD</TableCell>
                      <TableCell className={credit > 0 ? "text-destructive font-medium" : "text-green-500"}>
                        {credit > 0 ? `${credit.toFixed(2)} MAD` : "Paid"}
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle>New Subscription</DialogTitle>
            <DialogDescription>Create a subscription for a member</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Member *</Label>
              <Select value={form.memberId} onValueChange={(v) => setForm({ ...form, memberId: v })}>
                <SelectTrigger data-testid="select-subscription-member"><SelectValue placeholder="Select member" /></SelectTrigger>
                <SelectContent>
                  {members.filter(m => m.status === "active").map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.firstName} {m.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={handleTypeChange}>
                <SelectTrigger data-testid="select-subscription-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SUB_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date *</Label>
                <Input data-testid="input-subscription-start" type="date" value={form.startDate} onChange={(e) => handleStartDateChange(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>End Date *</Label>
                <Input data-testid="input-subscription-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required readOnly={form.type !== "custom"} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Total Amount (MAD) *</Label>
                <Input data-testid="input-subscription-total" type="number" step="0.01" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label>Paid Amount (MAD)</Label>
                <Input data-testid="input-subscription-paid" type="number" step="0.01" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={createMutation.isPending} data-testid="button-save-subscription">
                Create Subscription
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

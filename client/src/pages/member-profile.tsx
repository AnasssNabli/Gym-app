import { useState } from "react";
import { useAuth, authFetch } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useParams, useLocation } from "wouter";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  User, ArrowLeft, Phone, Calendar, CreditCard, Hash,
  FileText, Clock, Save,
} from "lucide-react";
import type { Member, Subscription, Payment, AccessLog } from "@shared/schema";

interface MemberProfile {
  member: Member;
  subscriptions: Subscription[];
  activeSubscriptions: Subscription[];
  payments: Payment[];
  accessLogs: AccessLog[];
  stats: {
    totalSubscriptions: number;
    totalPaid: number;
    balance: number;
  };
}

const formatMAD = (value: number) =>
  new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD" }).format(value);

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export default function MemberProfilePage() {
  const params = useParams<{ id: string }>();
  const memberId = params.id;
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"subscriptions" | "payments" | "access">("subscriptions");
  const [notes, setNotes] = useState("");
  const [notesLoaded, setNotesLoaded] = useState(false);

  const { data: profile, isLoading } = useQuery<MemberProfile>({
    queryKey: ["/api/members", memberId, "profile"],
    queryFn: async () => {
      const res = await authFetch(`/api/members/${memberId}/profile`);
      const data = await res.json();
      if (!notesLoaded) {
        setNotes(data.member.notes || "");
        setNotesLoaded(true);
      }
      return data;
    },
    enabled: !!memberId,
  });

  const notesMutation = useMutation({
    mutationFn: async (notesValue: string) => {
      const res = await authFetch(`/api/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ notes: notesValue }),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", memberId, "profile"] });
      toast({ title: "Notes saved" });
    },
    onError: (err: any) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-auto">
        <div className="flex items-center gap-4">
          <Skeleton className="h-9 w-9 rounded-md" />
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-96" />
          <Skeleton className="h-96 lg:col-span-2" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <User className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2" data-testid="text-member-not-found">Member Not Found</h2>
          <p className="text-sm text-muted-foreground mb-4">The member you're looking for doesn't exist.</p>
          <Button onClick={() => navigate("/members")} data-testid="button-back-members">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Members
          </Button>
        </div>
      </div>
    );
  }

  const { member, subscriptions, activeSubscriptions, payments, accessLogs, stats } = profile;

  const tabs = [
    { key: "subscriptions" as const, label: "Subscriptions", count: subscriptions.length },
    { key: "payments" as const, label: "Payments", count: payments.length },
    { key: "access" as const, label: "Access Logs", count: accessLogs.length },
  ];

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto" data-testid="page-member-profile">
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="ghost" size="icon" onClick={() => navigate("/members")} data-testid="button-back">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-member-name">
            {member.firstName} {member.lastName}
          </h1>
          <Badge variant={member.status === "active" ? "default" : "secondary"} data-testid="badge-member-status">
            {member.status === "active" ? "Active" : "Inactive"}
          </Badge>
        </div>
        <span className="text-sm text-muted-foreground" data-testid="text-member-id">
          ID: {member.id.slice(0, 8)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <Card className="glass-card border-0">
            <CardContent className="p-6">
              <div className="flex flex-col items-center gap-4">
                <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center">
                  {member.photo ? (
                    <img src={member.photo} alt={`${member.firstName} ${member.lastName}`} className="w-24 h-24 rounded-full object-cover" data-testid="img-member-photo" />
                  ) : (
                    <User className="w-10 h-10 text-muted-foreground" data-testid="icon-member-placeholder" />
                  )}
                </div>
                <div className="text-center">
                  <h2 className="text-lg font-semibold" data-testid="text-member-fullname">
                    {member.firstName} {member.lastName}
                  </h2>
                  <p className="text-sm text-muted-foreground" data-testid="text-access-code">
                    Code: {member.accessCode}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Personal Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-phone">{member.phone || "No phone"}</span>
              </div>
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-birthdate">
                  {member.birthDate
                    ? `${member.birthDate} (${calculateAge(member.birthDate)} years)`
                    : "No birth date"}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <CreditCard className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-cin">{member.cin || "No CIN"}</span>
              </div>
              <div className="flex items-center gap-3">
                <User className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-gender">{member.gender || "Not specified"}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Club Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Registration</span>
                <span className="text-sm font-medium" data-testid="text-registration-date">{member.registrationDate}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Balance</span>
                <span className="text-sm font-medium" data-testid="text-member-balance">{formatMAD(stats.balance)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total Subscriptions</span>
                <span className="text-sm font-medium" data-testid="text-total-subscriptions">{formatMAD(stats.totalSubscriptions)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Total Paid</span>
                <span className="text-sm font-medium" data-testid="text-total-paid">{formatMAD(stats.totalPaid)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <Card className="glass-card border-0">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="text-sm font-medium">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Notes
                </div>
              </CardTitle>
              <Button
                size="sm"
                onClick={() => notesMutation.mutate(notes)}
                disabled={notesMutation.isPending}
                data-testid="button-save-notes"
              >
                <Save className="w-4 h-4 mr-2" />
                Save
              </Button>
            </CardHeader>
            <CardContent>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes about this member..."
                className="min-h-[100px] resize-none"
                data-testid="textarea-notes"
              />
            </CardContent>
          </Card>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4" />
                  Active Subscriptions ({activeSubscriptions.length})
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activeSubscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center" data-testid="text-no-active-subs">
                  No active subscriptions
                </p>
              ) : (
                <div className="space-y-3">
                  {activeSubscriptions.map((sub) => {
                    const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                    return (
                      <div key={sub.id} className="flex items-center justify-between gap-2 p-3 rounded-md bg-muted/50" data-testid={`active-sub-${sub.id}`}>
                        <div>
                          <p className="text-sm font-medium">{sub.type}</p>
                          <p className="text-xs text-muted-foreground">Ends: {sub.endDate}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium" data-testid={`text-sub-credit-${sub.id}`}>
                            {credit > 0 ? formatMAD(credit) : formatMAD(0)}
                          </p>
                          <p className="text-xs text-muted-foreground">credit</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          {tabs.map((tab) => (
            <Button
              key={tab.key}
              variant={activeTab === tab.key ? "default" : "outline"}
              onClick={() => setActiveTab(tab.key)}
              data-testid={`button-tab-${tab.key}`}
            >
              {tab.label}
              <Badge variant="secondary" className="ml-2 no-default-active-elevate">
                {tab.count}
              </Badge>
            </Button>
          ))}
        </div>

        {activeTab === "subscriptions" && (
          <Card className="glass-card border-0" data-testid="panel-subscriptions">
            <CardContent className="p-0">
              {subscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground p-6 text-center">No subscriptions</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Start</TableHead>
                      <TableHead>End</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Paid/Total</TableHead>
                      <TableHead>Credit</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subscriptions.map((sub) => {
                      const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                      return (
                        <TableRow key={sub.id} data-testid={`row-sub-${sub.id}`}>
                          <TableCell className="text-sm">{sub.startDate}</TableCell>
                          <TableCell className="text-sm">{sub.endDate}</TableCell>
                          <TableCell className="text-sm font-medium">{sub.type}</TableCell>
                          <TableCell className="text-sm">
                            {formatMAD(parseFloat(sub.paidAmount))} / {formatMAD(parseFloat(sub.totalAmount))}
                          </TableCell>
                          <TableCell className="text-sm">
                            {credit > 0 ? formatMAD(credit) : formatMAD(0)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={sub.status === "active" ? "default" : "secondary"}
                              data-testid={`badge-sub-status-${sub.id}`}
                            >
                              {sub.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === "payments" && (
          <Card className="glass-card border-0" data-testid="panel-payments">
            <CardContent className="p-0">
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground p-6 text-center">No payments</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((p) => (
                      <TableRow key={p.id} data-testid={`row-payment-${p.id}`}>
                        <TableCell className="text-sm font-medium">{formatMAD(parseFloat(p.amount))}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{p.method}</Badge>
                        </TableCell>
                        <TableCell className="text-sm">{p.reference || "—"}</TableCell>
                        <TableCell className="text-sm">{p.date}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === "access" && (
          <Card className="glass-card border-0" data-testid="panel-access-logs">
            <CardContent className="p-0">
              {accessLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground p-6 text-center">No access logs</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Access Time</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accessLogs.map((log) => (
                      <TableRow key={log.id} data-testid={`row-access-${log.id}`}>
                        <TableCell className="text-sm">
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                            {new Date(log.accessTime).toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={log.status === "granted" ? "default" : "destructive"}
                            data-testid={`badge-access-status-${log.id}`}
                          >
                            {log.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

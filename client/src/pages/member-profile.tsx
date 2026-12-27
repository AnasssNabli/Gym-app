import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth, authFetch } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useParams, useLocation } from "wouter";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  User, ArrowLeft, Phone, Calendar, CreditCard, Hash,
  FileText, Clock, Save, Plus, Zap, Pencil, Trash2, Pause, Play, Fingerprint, ScanFace, AlertCircle, MessageCircle, RefreshCw,
} from "lucide-react";
import { buildWelcomeMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { format, addDays, addMonths } from "date-fns";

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
import type { Member, Subscription, Payment, AccessLog, Pack, HikDevice } from "@shared/schema";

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

function formatDateTime(dateStr: string): string {
  if (!dateStr) return "";
  if (dateStr.includes("T")) {
    const d = new Date(dateStr);
    const date = d.toLocaleDateString("fr-FR", { year: "numeric", month: "2-digit", day: "2-digit" });
    const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return `${date} ${time}`;
  }
  return dateStr;
}

/** "27/12/2026 18:00": the payment's day, and the time it was recorded when that was the same day. */
function paymentWhen(p: Payment): string {
  const day = String(p.date).slice(0, 10);
  const [y, m, d] = day.split("-");
  const label = y && m && d ? `${d}/${m}/${y}` : String(p.date);
  if (!p.createdAt) return label;
  const created = new Date(p.createdAt as any);
  const createdDay = created.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
  if (createdDay !== day) return label;
  return `${label} ${created.toLocaleTimeString("fr-FR", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit" })}`;
}

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

const TRIAL_PRICE = 30;
const TRIAL_DURATION = 1;

export default function MemberProfilePage() {
  const params = useParams<{ id: string }>();
  const memberId = params.id;
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { activeClubId, user } = useAuth();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<"subscriptions" | "payments" | "access">("subscriptions");
  const [notes, setNotes] = useState("");
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);
  const [enrollMode, setEnrollMode] = useState<"face" | "revoke">("face");
  const [selectedDeviceId, setSelectedDeviceId] = useState(""); // camera source for live feed
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<string[]>([]); // all devices to enroll on
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResults, setEnrollResults] = useState<{ deviceName: string; ok: boolean; message: string }[]>([]);
  const [capturedFace, setCapturedFace] = useState<string | null>(null);
  const [enrollStep, setEnrollStep] = useState<"device" | "live" | "confirm">("device");
  const [liveError, setLiveError] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveFrameSrc, setLiveFrameSrc] = useState<string>("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveBlobRef = useRef<string>("");
  const [waDialogOpen, setWaDialogOpen] = useState(false);
  const [waDialogData, setWaDialogData] = useState<{ phone: string; message: string } | null>(null);

  const fetchFrame = useCallback(async (deviceId: string): Promise<{ src: string; ok: boolean; error?: string }> => {
    const token = localStorage.getItem("auth_token");
    try {
      const res = await fetch(`/api/hik/devices/${deviceId}/snapshot`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Snapshot failed" }));
        return { src: "", ok: false, error: err.message || "Caméra non disponible" };
      }
      const blob = await res.blob();
      if (liveBlobRef.current) URL.revokeObjectURL(liveBlobRef.current);
      const src = URL.createObjectURL(blob);
      liveBlobRef.current = src;
      return { src, ok: true };
    } catch (e: any) {
      return { src: "", ok: false, error: e.message };
    }
  }, []);

  const startLiveFeed = useCallback(async (deviceId: string) => {
    setLiveError("");
    setLiveLoading(true);
    if (pollRef.current) clearInterval(pollRef.current);

    const first = await fetchFrame(deviceId);
    if (!first.ok) {
      setLiveError(first.error || "Impossible d'accéder à la caméra du terminal.");
      setLiveLoading(false);
      return;
    }
    setLiveFrameSrc(first.src);
    setLiveLoading(false);

    pollRef.current = setInterval(async () => {
      const frame = await fetchFrame(deviceId);
      if (frame.ok) setLiveFrameSrc(frame.src);
    }, 2500);
  }, [fetchFrame]);

  const stopLiveFeed = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (liveBlobRef.current) { URL.revokeObjectURL(liveBlobRef.current); liveBlobRef.current = ""; }
  }, []);

  const captureDeviceFrame = useCallback(async () => {
    if (!selectedDeviceId) return;
    stopLiveFeed();
    setLiveLoading(true);
    const frame = await fetchFrame(selectedDeviceId);
    if (!frame.ok) {
      setLiveError(frame.error || "Capture échouée");
      setLiveLoading(false);
      startLiveFeed(selectedDeviceId);
      return;
    }
    // Convert blob URL to base64 for sending to server
    const token = localStorage.getItem("auth_token");
    try {
      const res = await fetch(`/api/hik/devices/${selectedDeviceId}/snapshot`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedFace(reader.result as string);
        setEnrollStep("confirm");
        setLiveLoading(false);
      };
      reader.readAsDataURL(blob);
    } catch (e: any) {
      setLiveError(e.message);
      setLiveLoading(false);
      startLiveFeed(selectedDeviceId);
    }
  }, [selectedDeviceId, fetchFrame, startLiveFeed, stopLiveFeed]);

  const resetEnrollDialog = useCallback(() => {
    stopLiveFeed();
    setCapturedFace(null);
    setLiveError("");
    setLiveLoading(false);
    setLiveFrameSrc("");
    setEnrollStep("device");
    setEnrolling(false);
    setEnrollResults([]);
  }, [stopLiveFeed]);

  const closeEnrollDialog = useCallback((open: boolean) => {
    if (!open) resetEnrollDialog();
    setEnrollDialogOpen(open);
  }, [resetEnrollDialog]);

  const { data: hikDevices = [] } = useQuery<HikDevice[]>({
    queryKey: ["/api/hik/devices", activeClubId],
    queryFn: async () => {
      if (!activeClubId || user?.role !== "admin") return [];
      const res = await authFetch(`/api/hik/devices?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId && user?.role === "admin",
  });

  const handleEnroll = async () => {
    if (selectedDeviceIds.length === 0 || !memberId) return;
    setEnrolling(true);
    setEnrollResults([]);
    const results: { deviceName: string; ok: boolean; message: string }[] = [];
    for (const deviceId of selectedDeviceIds) {
      const device = hikDevices.find(d => d.id === deviceId);
      try {
        const res = await authFetch(`/api/hik/members/${memberId}/enroll`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId, facePhoto: capturedFace }),
        });
        const result = await res.json();
        results.push({
          deviceName: device?.name || deviceId,
          ok: res.ok,
          message: res.ok ? (result.faceOk ? "Visage enrôlé" : `Créé — ${result.face}`) : result.message,
        });
      } catch (e: any) {
        results.push({ deviceName: device?.name || deviceId, ok: false, message: e.message });
      }
    }
    setEnrollResults(results);
    const allOk = results.every(r => r.ok);
    const anyOk = results.some(r => r.ok);
    if (allOk) {
      toast({ title: `Enrôlé sur ${results.length} terminal(s)`, description: results.map(r => `✓ ${r.deviceName}`).join(" · ") });
      closeEnrollDialog(false);
    } else if (anyOk) {
      toast({ title: "Enrôlement partiel", description: results.map(r => `${r.ok ? "✓" : "✗"} ${r.deviceName}`).join(" · "), variant: "default" });
    } else {
      toast({ title: "Enrôlement échoué", description: results[0]?.message, variant: "destructive" });
    }
    setEnrolling(false);
  };

  const handleRevoke = async () => {
    if (selectedDeviceIds.length === 0 || !memberId) return;
    setEnrolling(true);
    const results: { deviceName: string; ok: boolean; message: string }[] = [];
    for (const deviceId of selectedDeviceIds) {
      const device = hikDevices.find(d => d.id === deviceId);
      try {
        const res = await authFetch(`/api/hik/members/${memberId}/revoke`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId }),
        });
        const result = await res.json();
        results.push({ deviceName: device?.name || deviceId, ok: result.ok, message: result.message });
      } catch (e: any) {
        results.push({ deviceName: device?.name || deviceId, ok: false, message: e.message });
      }
    }
    const allOk = results.every(r => r.ok);
    if (allOk) {
      toast({ title: `Accès révoqué sur ${results.length} terminal(s)`, description: results.map(r => `✓ ${r.deviceName}`).join(" · ") });
      closeEnrollDialog(false);
    } else {
      toast({ title: "Révocation partielle", description: results.map(r => `${r.ok ? "✓" : "✗"} ${r.deviceName}`).join(" · "), variant: "default" });
    }
    setEnrolling(false);
  };
  const [subDialogOpen, setSubDialogOpen] = useState(false);
  const [isTrialMode, setIsTrialMode] = useState(false);
  const [subForm, setSubForm] = useState({
    packId: "", type: "", startDate: format(new Date(), "yyyy-MM-dd"),
    endDate: "", totalAmount: "", paidAmount: "0", isRenewal: false, isTrialSession: false,
    paymentMethod: "cash", discount: "0",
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

  const [editSubDialogOpen, setEditSubDialogOpen] = useState(false);
  const [editSubForm, setEditSubForm] = useState({ id: "", packId: "", startDate: "", endDate: "", totalAmount: "", paidAmount: "", type: "" });

  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ subscriptionId: "", amount: "", method: "cash", reference: "", comment: "" });

  const addPaymentMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/payments", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", memberId, "profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["/api/closures"] });
      queryClient.invalidateQueries({ queryKey: ["/api/payments"] });
      setPaymentDialogOpen(false);
      toast({ title: t("payments.recorded") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const openPaymentDialog = (subscriptionId?: string, prefillAmount?: string) => {
    setPaymentForm({ subscriptionId: subscriptionId || "", amount: prefillAmount || "", method: "cash", reference: "", comment: "" });
    setPaymentDialogOpen(true);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.subscriptionId || !paymentForm.amount) return;
    addPaymentMutation.mutate({
      clubId: activeClubId,
      memberId,
      subscriptionId: paymentForm.subscriptionId,
      amount: paymentForm.amount,
      method: paymentForm.method,
      reference: paymentForm.reference,
      comment: paymentForm.comment,
      date: new Date().toISOString().split("T")[0],
    });
  };

  const updateSubMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await authFetch(`/api/subscriptions/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", memberId, "profile"] });
      setEditSubDialogOpen(false);
      toast({ title: t("agents.updated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteSubMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/subscriptions/${id}`, { method: "DELETE" });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", memberId, "profile"] });
      toast({ title: t("agents.deleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const togglePauseSub = (sub: Subscription) => {
    const newStatus = sub.status === "paused" ? "active" : "paused";
    updateSubMutation.mutate({ id: sub.id, data: { status: newStatus } });
  };

  const openEditSubDialog = (sub: Subscription) => {
    setEditSubForm({
      id: sub.id,
      packId: (sub as any).packId || "",
      startDate: sub.startDate,
      endDate: sub.endDate,
      totalAmount: sub.totalAmount,
      paidAmount: sub.paidAmount,
      type: sub.type,
    });
    setEditSubDialogOpen(true);
  };

  const handleEditPackChange = (packId: string) => {
    const pack = packsList.find((p) => p.id === packId);
    if (pack && editSubForm.startDate) {
      const start = new Date(editSubForm.startDate);
      const endDate = format(calcEndDate(start, pack.durationDays), "yyyy-MM-dd");
      setEditSubForm({ ...editSubForm, packId, type: pack.name, endDate, totalAmount: pack.price });
    } else {
      setEditSubForm({ ...editSubForm, packId });
    }
  };

  const handleEditStartDateChange = (startDate: string) => {
    const pack = packsList.find((p) => p.id === editSubForm.packId);
    if (pack && startDate) {
      const start = new Date(startDate);
      const endDate = format(calcEndDate(start, pack.durationDays), "yyyy-MM-dd");
      setEditSubForm({ ...editSubForm, startDate, endDate });
    } else {
      setEditSubForm({ ...editSubForm, startDate });
    }
  };

  const handleEditSubSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateSubMutation.mutate({
      id: editSubForm.id,
      data: {
        packId: editSubForm.packId || undefined,
        startDate: editSubForm.startDate,
        endDate: editSubForm.endDate,
        totalAmount: editSubForm.totalAmount,
        type: editSubForm.type,
      },
    });
  };

  const subMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/subscriptions", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", memberId, "profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/subscriptions", activeClubId] });
      setSubDialogOpen(false);
      toast({ title: isTrialMode ? t("subscriptions.trialCreated") : t("subscriptions.created") });
      const prof = profile as any;
      const phone = prof?.member?.phone;
      if (phone && variables.startDate && variables.endDate) {
        const firstName = prof?.member?.firstName || "";
        setWaDialogData({
          phone,
          message: buildWelcomeMessage(firstName, variables.startDate, variables.endDate),
        });
        setWaDialogOpen(true);
      }
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const handlePackChange = (packId: string) => {
    const pack = packsList.find((p) => p.id === packId);
    if (pack && subForm.startDate) {
      const endDate = format(calcEndDate(new Date(subForm.startDate), pack.durationDays), "yyyy-MM-dd");
      const discountVal = parseFloat(subForm.discount || "0") || 0;
      const total = Math.max(0, parseFloat(pack.price) - discountVal);
      setSubForm({ ...subForm, packId, type: pack.name, endDate, totalAmount: total.toFixed(2) });
    } else {
      setSubForm({ ...subForm, packId, type: "", endDate: "", totalAmount: "" });
    }
  };

  const handleSubDiscountChange = (value: string) => {
    const pack = packsList.find((p) => p.id === subForm.packId);
    if (pack) {
      const discountVal = parseFloat(value || "0") || 0;
      const total = Math.max(0, parseFloat(pack.price) - discountVal);
      setSubForm({ ...subForm, discount: value, totalAmount: total.toFixed(2) });
    } else {
      setSubForm({ ...subForm, discount: value });
    }
  };

  const handleSubStartDateChange = (startDate: string) => {
    if (isTrialMode) {
      const endDate = format(addDays(new Date(startDate), TRIAL_DURATION), "yyyy-MM-dd");
      setSubForm({ ...subForm, startDate, endDate });
      return;
    }
    const pack = packsList.find((p) => p.id === subForm.packId);
    if (pack && startDate) {
      const endDate = format(calcEndDate(new Date(startDate), pack.durationDays), "yyyy-MM-dd");
      setSubForm({ ...subForm, startDate, endDate });
    } else {
      setSubForm({ ...subForm, startDate });
    }
  };

  const openSubDialog = (trial = false) => {
    setIsTrialMode(trial);
    const today = format(new Date(), "yyyy-MM-dd");
    if (trial) {
      const endDate = format(addDays(new Date(today), TRIAL_DURATION), "yyyy-MM-dd");
      setSubForm({
        packId: "", type: "Séance Essai", startDate: today,
        endDate, totalAmount: TRIAL_PRICE.toString(), paidAmount: TRIAL_PRICE.toString(),
        isRenewal: false, isTrialSession: true, paymentMethod: "cash", discount: "0",
      });
    } else {
      // Auto-detect renewal: use last subscription's end date as start date
      const allSubs: any[] = (profile as any)?.subscriptions || [];
      const realSubs = allSubs.filter((s: any) => !s.isTrialSession);
      const lastSub = realSubs.reduce((latest: any, sub: any) =>
        !latest || sub.endDate > latest.endDate ? sub : latest, null);
      const defaultStartDate = lastSub ? lastSub.endDate : today;
      const isRenewal = !!lastSub;
      setSubForm({
        packId: "", type: "", startDate: defaultStartDate,
        endDate: "", totalAmount: "", paidAmount: "0",
        isRenewal, isTrialSession: false, paymentMethod: "cash", discount: "0",
      });
    }
    setSubDialogOpen(true);
  };

  const handleSubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    subMutation.mutate({
      clubId: activeClubId,
      memberId,
      packId: subForm.packId || undefined,
      type: subForm.type,
      startDate: subForm.startDate,
      endDate: subForm.endDate,
      totalAmount: subForm.totalAmount,
      paidAmount: subForm.paidAmount,
      isRenewal: subForm.isRenewal,
      isTrialSession: subForm.isTrialSession,
      paymentMethod: subForm.paymentMethod,
      createdAt: new Date().toISOString(),
    });
  };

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
      toast({ title: t("profile.notesSaved") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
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
          <h2 className="text-xl font-semibold mb-2" data-testid="text-member-not-found">{t("profile.notFound")}</h2>
          <p className="text-sm text-muted-foreground mb-4">{t("profile.notFoundMsg")}</p>
          <Button onClick={() => navigate("/members")} data-testid="button-back-members">
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("profile.backToMembers")}
          </Button>
        </div>
      </div>
    );
  }

  const { member, subscriptions, activeSubscriptions, payments, accessLogs, stats } = profile;

  const tabs = [
    { key: "subscriptions" as const, label: t("profile.subscriptions"), count: subscriptions.length },
    { key: "payments" as const, label: t("profile.payments"), count: payments.length },
    { key: "access" as const, label: t("profile.accessLogs"), count: accessLogs.length },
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
          <Badge variant={member.status === "active" ? "default" : "destructive"} className={member.status === "active" ? "bg-green-600 text-white" : ""} data-testid="badge-member-status">
            {member.status === "active" ? t("common.active") : t("common.inactive")}
          </Badge>
        </div>
        <span className="text-sm text-muted-foreground" data-testid="text-member-id">
          ID: {member.id.slice(0, 8)}
        </span>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <Button onClick={() => openSubDialog(false)} data-testid="button-add-subscription">
            <Plus className="w-4 h-4 mr-2" />
            {t("profile.subscription")}
          </Button>
          <Button variant="outline" onClick={() => openSubDialog(true)} data-testid="button-add-trial">
            <Zap className="w-4 h-4 mr-2" />
            {t("profile.trialSession")}
          </Button>
        </div>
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
                    {t("profile.code")}: {member.accessCode}
                  </p>
                </div>
                <div className="w-full mt-2 p-3 rounded-lg border border-primary/30 bg-primary/5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{t("referrals.myCode")}</p>
                      <p className="font-mono font-bold text-primary" data-testid="text-referral-code">REF-{member.memberNumber}</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          navigator.clipboard.writeText(`REF-${member.memberNumber}`);
                          toast({ title: t("referrals.copied") });
                        }}
                        data-testid="button-copy-referral"
                      >
                        {t("common.copy")}
                      </Button>
                      {member.phone && (
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white"
                          onClick={() => window.open(buildWhatsAppUrl(member.phone!, `🎁 Mon code de parrainage à la salle: REF-${member.memberNumber}\nUtilise-le lors de ton inscription: tu auras +7 jours offerts, et moi aussi ! 💪`), "_blank")}
                          data-testid="button-share-referral"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                {user?.role === "admin" && hikDevices.length > 0 && (
                  <div className="flex gap-2 mt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEnrollMode("face");
                        const allIds = hikDevices.map(d => d.id);
                        setSelectedDeviceIds(allIds);
                        setSelectedDeviceId(hikDevices[0]?.id || "");
                        setEnrollDialogOpen(true);
                      }}
                      data-testid="button-profile-enroll-face"
                    >
                      <ScanFace className="w-4 h-4 mr-1.5" />
                      Enrôler (Face)
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        setEnrollMode("revoke");
                        setSelectedDeviceIds(hikDevices.map(d => d.id));
                        setSelectedDeviceId(hikDevices[0]?.id || "");
                        setEnrollDialogOpen(true);
                      }}
                      data-testid="button-profile-revoke-access"
                    >
                      <Fingerprint className="w-4 h-4 mr-1.5" />
                      Révoquer
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{t("profile.personalInfo")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-phone">{member.phone || t("profile.noPhone")}</span>
              </div>
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-birthdate">
                  {member.birthDate
                    ? `${member.birthDate} (${calculateAge(member.birthDate)} ${t("profile.years")})`
                    : t("profile.noBirthDate")}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <CreditCard className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-cin">{member.cin || t("profile.noCin")}</span>
              </div>
              <div className="flex items-center gap-3">
                <User className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm" data-testid="text-member-gender">{member.gender || t("profile.notSpecified")}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card border-0">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{t("profile.clubInfo")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t("profile.registration")}</span>
                <span className="text-sm font-medium" data-testid="text-registration-date">{formatDateTime(member.registrationDate)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t("profile.balance")}</span>
                <span className={`text-sm font-medium ${stats.balance > 0 ? "text-red-500" : "text-green-500"}`} data-testid="text-member-balance">{formatMAD(stats.balance)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t("profile.totalSubscriptions")}</span>
                <span className="text-sm font-medium" data-testid="text-total-subscriptions">{formatMAD(stats.totalSubscriptions)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t("profile.totalPaid")}</span>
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
                  {t("common.notes")}
                </div>
              </CardTitle>
              <Button
                size="sm"
                onClick={() => notesMutation.mutate(notes)}
                disabled={notesMutation.isPending}
                data-testid="button-save-notes"
              >
                <Save className="w-4 h-4 mr-2" />
                {t("common.save")}
              </Button>
            </CardHeader>
            <CardContent>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("profile.addNotes")}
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
                  {t("profile.activeSubscriptions")} ({activeSubscriptions.length})
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activeSubscriptions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center" data-testid="text-no-active-subs">
                  {t("profile.noActiveSubs")}
                </p>
              ) : (
                <div className="space-y-3">
                  {activeSubscriptions.map((sub) => {
                    const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                    return (
                      <div key={sub.id} className="flex items-center justify-between gap-2 p-3 rounded-md bg-muted/50" data-testid={`active-sub-${sub.id}`}>
                        <div>
                          <p className="text-sm font-medium">{sub.type}</p>
                          <p className="text-xs text-muted-foreground">{t("profile.ends")}: {sub.endDate}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <p className={`text-sm font-medium ${credit > 0 ? "text-destructive" : ""}`} data-testid={`text-sub-credit-${sub.id}`}>
                              {credit > 0 ? formatMAD(credit) : formatMAD(0)}
                            </p>
                            <p className="text-xs text-muted-foreground">{t("dashboard.credit")}</p>
                          </div>
                          {credit > 0 && (
                            <Button size="sm" variant="outline" onClick={() => openPaymentDialog(sub.id, credit.toFixed(2))} data-testid={`button-pay-credit-${sub.id}`}>
                              <CreditCard className="w-3 h-3 mr-1" /> {t("profile.pay")}
                            </Button>
                          )}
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
                <p className="text-sm text-muted-foreground p-6 text-center">{t("profile.noSubscriptions")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("profile.start")}</TableHead>
                      <TableHead>{t("profile.end")}</TableHead>
                      <TableHead>{t("profile.activatedAt")}</TableHead>
                      <TableHead>{t("common.type")}</TableHead>
                      <TableHead>{t("profile.payments")} / {t("common.total")}</TableHead>
                      <TableHead>{t("dashboard.credit")}</TableHead>
                      <TableHead>{t("common.status")}</TableHead>
                      <TableHead>{t("common.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subscriptions.map((sub) => {
                      const credit = parseFloat(sub.totalAmount) - parseFloat(sub.paidAmount);
                      return (
                        <TableRow key={sub.id} data-testid={`row-sub-${sub.id}`}>
                          <TableCell className="text-sm">{sub.startDate}</TableCell>
                          <TableCell className="text-sm">{sub.endDate}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{sub.createdAt ? formatDateTime(sub.createdAt) : "—"}</TableCell>
                          <TableCell className="text-sm font-medium">{sub.type}</TableCell>
                          <TableCell className="text-sm">
                            {/* Each payment on its own line with the day it was paid, then the total. */}
                            <div className="space-y-0.5" data-testid={`sub-payments-${sub.id}`}>
                              {payments
                                .filter((p) => p.subscriptionId === sub.id)
                                .sort((a, b) => String(a.createdAt ?? a.date).localeCompare(String(b.createdAt ?? b.date)))
                                .map((p) => (
                                  <div key={p.id} className="flex items-baseline gap-2 whitespace-nowrap">
                                    <span className="font-medium text-green-500">{formatMAD(parseFloat(p.amount))}</span>
                                    <span className="text-xs text-muted-foreground">{paymentWhen(p)}</span>
                                  </div>
                                ))}
                              <div className="text-xs text-muted-foreground pt-0.5 border-t border-border/40 whitespace-nowrap">
                                {formatMAD(parseFloat(sub.paidAmount))} / {formatMAD(parseFloat(sub.totalAmount))}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {credit > 0 ? formatMAD(credit) : formatMAD(0)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={sub.status === "active" ? "default" : sub.status === "paused" ? "secondary" : sub.status === "cancelled" ? "destructive" : "secondary"}
                              data-testid={`badge-sub-status-${sub.id}`}
                            >
                              {sub.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              {credit > 0 && (
                                <Button size="icon" variant="ghost" onClick={() => openPaymentDialog(sub.id, credit.toFixed(2))} data-testid={`button-pay-sub-${sub.id}`}>
                                  <CreditCard className="w-4 h-4 text-green-500" />
                                </Button>
                              )}
                              {user?.role === "admin" && (
                                <>
                                  <Button size="icon" variant="ghost" onClick={() => togglePauseSub(sub)} data-testid={`button-pause-sub-${sub.id}`}>
                                    {sub.status === "paused" ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                                  </Button>
                                  <Button size="icon" variant="ghost" onClick={() => openEditSubDialog(sub)} data-testid={`button-edit-sub-${sub.id}`}>
                                    <Pencil className="w-4 h-4" />
                                  </Button>
                                  <Button size="icon" variant="ghost" onClick={() => { if (confirm("Delete this subscription and its payments?")) deleteSubMutation.mutate(sub.id); }} data-testid={`button-delete-sub-${sub.id}`}>
                                    <Trash2 className="w-4 h-4 text-destructive" />
                                  </Button>
                                </>
                              )}
                            </div>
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
              {subscriptions.length > 0 && (
                <div className="p-4 border-b flex justify-end">
                  <Button size="sm" onClick={() => openPaymentDialog(subscriptions[0]?.id)} data-testid="button-add-payment">
                    <Plus className="w-4 h-4 mr-1" /> {t("payments.recordPayment")}
                  </Button>
                </div>
              )}
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground p-6 text-center">{t("profile.noPayments")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("common.amount")}</TableHead>
                      <TableHead>{t("common.method")}</TableHead>
                      <TableHead>{t("common.reference")}</TableHead>
                      <TableHead>{t("common.date")}</TableHead>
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
                        <TableCell className="text-sm">
                          {p.date.includes("T")
                            ? new Date(p.date).toLocaleString("fr-MA", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" })
                            : p.date}
                        </TableCell>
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
                <p className="text-sm text-muted-foreground p-6 text-center">{t("profile.noAccessLogs")}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Access Time</TableHead>
                      <TableHead>{t("common.status")}</TableHead>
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

      <Dialog open={subDialogOpen} onOpenChange={setSubDialogOpen}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle data-testid="text-sub-dialog-title">
              {isTrialMode ? t("profile.trialSession") : t("subscriptions.newSubscription")}
            </DialogTitle>
            <DialogDescription>
              {isTrialMode
                ? `Add a trial session (${TRIAL_PRICE} MAD) for ${member.firstName} ${member.lastName}`
                : `Add a subscription for ${member.firstName} ${member.lastName}`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubSubmit} className="space-y-4">
            {!isTrialMode && (
              <div className="space-y-2">
                <Label>{t("subscriptions.pack")} *</Label>
                {packsList.length === 0 ? (
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/30">
                    <AlertCircle className="w-4 h-4 text-destructive flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-destructive">Aucun forfait configuré</p>
                      <p className="text-xs text-muted-foreground">Créez d'abord des forfaits dans la section <strong>Forfaits</strong>.</p>
                    </div>
                  </div>
                ) : (
                  <Select value={subForm.packId} onValueChange={handlePackChange}>
                    <SelectTrigger data-testid="select-sub-pack" className={!subForm.packId ? "border-orange-400/60" : ""}><SelectValue placeholder={t("subscriptions.selectPack")} /></SelectTrigger>
                    <SelectContent>
                      {[...packsList].sort((a, b) => a.durationDays - b.durationDays).map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name} — {p.durationDays}j — {p.price} MAD</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
            {!isTrialMode && subForm.isRenewal && (
              <div className="flex items-center gap-2 rounded-lg bg-blue-500/10 border border-blue-500/30 p-3">
                <RefreshCw className="w-4 h-4 text-blue-400 shrink-0" />
                <div className="text-sm">
                  <span className="font-medium text-blue-400">{t("subscriptions.renewal")}</span>
                  <span className="text-muted-foreground ml-2">— Début auto-calculé depuis le dernier abonnement</span>
                </div>
                <Switch
                  checked={subForm.isRenewal}
                  onCheckedChange={(checked) => {
                    const today = format(new Date(), "yyyy-MM-dd");
                    const startDate = checked
                      ? (() => {
                          const allSubs: any[] = (profile as any)?.subscriptions || [];
                          const realSubs = allSubs.filter((s: any) => !s.isTrialSession);
                          const lastSub = realSubs.reduce((latest: any, sub: any) =>
                            !latest || sub.endDate > latest.endDate ? sub : latest, null);
                          return lastSub ? lastSub.endDate : today;
                        })()
                      : today;
                    const pack = packsList.find((p) => p.id === subForm.packId);
                    const endDate = pack && startDate
                      ? format(calcEndDate(new Date(startDate), pack.durationDays), "yyyy-MM-dd")
                      : "";
                    setSubForm({ ...subForm, isRenewal: checked, startDate, endDate });
                  }}
                  className="ml-auto"
                  data-testid="switch-sub-renewal"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("subscriptions.startDate")}</Label>
                <Input type="date" value={subForm.startDate} onChange={(e) => handleSubStartDateChange(e.target.value)} data-testid="input-sub-start" />
              </div>
              <div className="space-y-2">
                <Label>{t("subscriptions.endDate")}</Label>
                <Input type="date" value={subForm.endDate} readOnly className="bg-muted/30 cursor-not-allowed" data-testid="input-sub-end" />
              </div>
            </div>
            {!isTrialMode && (
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">🎟️ {t("subscriptions.discount")} (MAD)</Label>
                <Input
                  data-testid="input-sub-discount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={subForm.discount}
                  onChange={(e) => handleSubDiscountChange(e.target.value)}
                  placeholder="0"
                  disabled={!subForm.packId}
                />
                <p className="text-xs text-muted-foreground">{t("subscriptions.discountHint")}</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("subscriptions.totalAmount")}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={subForm.totalAmount}
                  readOnly
                  placeholder={!isTrialMode && !subForm.packId ? t("subscriptions.selectPackFirst") : "0"}
                  className="bg-muted/30 cursor-not-allowed"
                  data-testid="input-sub-total"
                />
                {!isTrialMode && subForm.packId && parseFloat(subForm.discount || "0") > 0 && (
                  <p className="text-xs text-amber-500">
                    {t("subscriptions.afterDiscount")}: −{parseFloat(subForm.discount).toFixed(2)} MAD
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("subscriptions.paidAmount")}</Label>
                <Input type="number" value={subForm.paidAmount} onChange={(e) => setSubForm({ ...subForm, paidAmount: e.target.value })} data-testid="input-sub-paid" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("common.method")}</Label>
              <Select value={subForm.paymentMethod} onValueChange={(v) => setSubForm({ ...subForm, paymentMethod: v })}>
                <SelectTrigger data-testid="select-payment-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t("common.cash")}</SelectItem>
                  <SelectItem value="card">{t("common.card")}</SelectItem>
                  <SelectItem value="transfer">{t("common.transfer")}</SelectItem>
                  <SelectItem value="check">{t("common.check")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  subMutation.isPending ||
                  (!isTrialMode && (!subForm.packId || packsList.length === 0))
                }
                data-testid="button-submit-subscription"
              >
                {subMutation.isPending ? "Creating..." : isTrialMode ? t("subscriptions.recordTrialBtn") : t("subscriptions.addSubscription")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editSubDialogOpen} onOpenChange={setEditSubDialogOpen}>
        <DialogContent className="glass-card border border-yellow-500/30 max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("common.edit")} {t("profile.subscription")}</DialogTitle>
            <DialogDescription>{t("clubs.updateDetails")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubSubmit} className="space-y-4">
            {packsList.length > 0 && (
              <div className="space-y-2">
                <Label>{t("subscriptions.pack")}</Label>
                <Select value={editSubForm.packId} onValueChange={handleEditPackChange}>
                  <SelectTrigger data-testid="select-edit-sub-pack">
                    <SelectValue placeholder="Changer de forfait (optionnel)" />
                  </SelectTrigger>
                  <SelectContent>
                    {[...packsList].sort((a, b) => a.durationDays - b.durationDays).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} — {p.durationDays}j — {p.price} MAD
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>{t("common.type")}</Label>
              <Input value={editSubForm.type} onChange={(e) => setEditSubForm({ ...editSubForm, type: e.target.value })} data-testid="input-edit-sub-type" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("subscriptions.startDate")}</Label>
                <Input type="date" value={editSubForm.startDate} onChange={(e) => handleEditStartDateChange(e.target.value)} data-testid="input-edit-sub-start" />
              </div>
              <div className="space-y-2">
                <Label>{t("subscriptions.endDate")}</Label>
                <Input type="date" value={editSubForm.endDate} onChange={(e) => setEditSubForm({ ...editSubForm, endDate: e.target.value })} data-testid="input-edit-sub-end" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("subscriptions.totalAmount")} (MAD)</Label>
              <Input type="number" step="0.01" value={editSubForm.totalAmount} onChange={(e) => setEditSubForm({ ...editSubForm, totalAmount: e.target.value })} data-testid="input-edit-sub-total" />
            </div>
            {(() => {
              const newTotal = parseFloat(editSubForm.totalAmount) || 0;
              const alreadyPaid = parseFloat(editSubForm.paidAmount) || 0;
              const additional = newTotal - alreadyPaid;
              if (newTotal > 0 && alreadyPaid >= 0) {
                return (
                  <div className={`flex items-center justify-between p-3 rounded-lg text-sm ${additional > 0 ? "bg-orange-500/10 border border-orange-500/30" : "bg-green-500/10 border border-green-500/30"}`}>
                    <div>
                      <p className="text-muted-foreground text-xs">Déjà payé</p>
                      <p className="font-semibold">{alreadyPaid.toFixed(2)} MAD</p>
                    </div>
                    <div className="text-center">
                      <p className="text-muted-foreground text-xs">Nouveau total</p>
                      <p className="font-semibold">{newTotal.toFixed(2)} MAD</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">{additional > 0 ? "Reste à payer" : "Excédent"}</p>
                      <p className={`font-bold text-base ${additional > 0 ? "text-orange-400" : "text-green-400"}`}>
                        {additional > 0 ? "+" : ""}{additional.toFixed(2)} MAD
                      </p>
                    </div>
                  </div>
                );
              }
              return null;
            })()}
            <DialogFooter>
              <Button type="submit" disabled={updateSubMutation.isPending} data-testid="button-submit-edit-subscription">
                {updateSubMutation.isPending ? "Saving..." : t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("payments.recordPayment")}</DialogTitle>
            <DialogDescription>{t("payments.addPayment")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("profile.subscription")}</Label>
              <Select value={paymentForm.subscriptionId} onValueChange={(v) => setPaymentForm({ ...paymentForm, subscriptionId: v })}>
                <SelectTrigger data-testid="select-payment-subscription">
                  <SelectValue placeholder={t("payments.selectSubscription")} />
                </SelectTrigger>
                <SelectContent>
                  {subscriptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.type} — {formatMAD(parseFloat(s.totalAmount) - parseFloat(s.paidAmount))} remaining
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("payments.amountMAD")}</Label>
                <Input type="number" step="0.01" min="0" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} data-testid="input-payment-amount" />
              </div>
              <div className="space-y-2">
                <Label>{t("common.method")}</Label>
                <Select value={paymentForm.method} onValueChange={(v) => setPaymentForm({ ...paymentForm, method: v })}>
                  <SelectTrigger data-testid="select-payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">{t("common.cash")}</SelectItem>
                    <SelectItem value="card">{t("common.card")}</SelectItem>
                    <SelectItem value="transfer">{t("common.transfer")}</SelectItem>
                    <SelectItem value="check">{t("common.check")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("common.comment")}</Label>
              <Input value={paymentForm.comment} onChange={(e) => setPaymentForm({ ...paymentForm, comment: e.target.value })} data-testid="input-payment-comment" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={addPaymentMutation.isPending} data-testid="button-submit-payment">
                {addPaymentMutation.isPending ? "Saving..." : t("payments.recorded")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={enrollDialogOpen} onOpenChange={closeEnrollDialog}>
        <DialogContent className="glass-card border-0 max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {enrollMode === "face" ? <ScanFace className="w-5 h-5 text-primary" /> : <Fingerprint className="w-5 h-5 text-destructive" />}
              {enrollMode === "face" ? "Enrôlement facial — Caméra du terminal" : "Révoquer l'accès biométrique"}
            </DialogTitle>
            <DialogDescription>
              {enrollMode === "face"
                ? "La caméra intégrée du terminal DS-K1T343MFWX est utilisée — tout se passe depuis GyManager."
                : "Le membre sera supprimé du terminal et son accès sera immédiatement révoqué."}
            </DialogDescription>
          </DialogHeader>

          {enrollMode === "revoke" ? (
            <div className="space-y-4">
              <Label className="text-sm font-medium">Terminaux à révoquer</Label>
              <div className="space-y-2">
                {hikDevices.map((d) => (
                  <label key={d.id} className="flex items-center gap-3 p-3 rounded-lg border border-border/50 cursor-pointer hover:bg-muted/30">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-primary"
                      checked={selectedDeviceIds.includes(d.id)}
                      onChange={(e) => {
                        setSelectedDeviceIds(prev =>
                          e.target.checked ? [...prev, d.id] : prev.filter(id => id !== d.id)
                        );
                      }}
                      data-testid={`check-device-${d.id}`}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{d.name}</p>
                      <p className="text-xs text-muted-foreground">{d.ip}:{d.port ?? 80}</p>
                    </div>
                    <div className={`w-2 h-2 rounded-full ${d.isActive ? "bg-green-500" : "bg-muted-foreground"}`} />
                  </label>
                ))}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => closeEnrollDialog(false)}>Annuler</Button>
                <Button onClick={handleRevoke} disabled={enrolling || selectedDeviceIds.length === 0} variant="destructive" data-testid="button-confirm-enroll">
                  {enrolling ? "Révocation..." : `Révoquer sur ${selectedDeviceIds.length} terminal(s)`}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">

              {/* Step 1 — Select devices + camera source */}
              {enrollStep === "device" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Terminaux cibles — enrôlement simultané</Label>
                    <p className="text-xs text-muted-foreground">La photo est capturée une fois et envoyée à tous les terminaux cochés.</p>
                    <div className="space-y-2 mt-2">
                      {hikDevices.map((d) => (
                        <label key={d.id} className="flex items-center gap-3 p-3 rounded-lg border border-border/50 cursor-pointer hover:bg-muted/30">
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-primary"
                            checked={selectedDeviceIds.includes(d.id)}
                            onChange={(e) => {
                              const newIds = e.target.checked
                                ? [...selectedDeviceIds, d.id]
                                : selectedDeviceIds.filter(id => id !== d.id);
                              setSelectedDeviceIds(newIds);
                              // Auto-pick camera source = first checked device
                              if (newIds.length > 0 && (!selectedDeviceId || !newIds.includes(selectedDeviceId))) {
                                setSelectedDeviceId(newIds[0]);
                              }
                            }}
                            data-testid={`check-device-${d.id}`}
                          />
                          <div className="flex-1">
                            <p className="text-sm font-medium">{d.name}</p>
                            <p className="text-xs text-muted-foreground">{d.ip}:{d.port ?? 80}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {selectedDeviceIds.includes(d.id) && selectedDeviceId === d.id && (
                              <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">Caméra</span>
                            )}
                            {selectedDeviceIds.includes(d.id) && selectedDeviceId !== d.id && (
                              <button
                                className="text-[10px] text-muted-foreground hover:text-primary px-1.5 py-0.5 rounded border border-border/50 hover:border-primary/50"
                                onClick={(e) => { e.preventDefault(); setSelectedDeviceId(d.id); }}
                              >
                                Utiliser caméra
                              </button>
                            )}
                            <div className={`w-2 h-2 rounded-full ${d.isActive ? "bg-green-500" : "bg-muted-foreground"}`} />
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-sm space-y-1">
                    <p className="font-semibold text-foreground flex items-center gap-2">
                      <ScanFace className="w-4 h-4 text-primary" />
                      Flux en direct depuis la caméra du terminal
                    </p>
                    <p className="text-muted-foreground">Le membre se place devant le terminal marqué "Caméra" — vous capturez depuis GyManager, et la photo est envoyée sur tous les terminaux sélectionnés.</p>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => closeEnrollDialog(false)}>Annuler</Button>
                    <Button
                      onClick={() => { setEnrollStep("live"); startLiveFeed(selectedDeviceId); }}
                      disabled={selectedDeviceIds.length === 0 || !selectedDeviceId}
                      className="gap-2"
                      data-testid="button-open-device-camera"
                    >
                      <ScanFace className="w-4 h-4" />
                      Ouvrir la caméra
                    </Button>
                  </DialogFooter>
                </div>
              )}

              {/* Step 2 — Live feed from device camera */}
              {enrollStep === "live" && (
                <div className="space-y-3">
                  <div className="relative bg-black rounded-xl overflow-hidden" style={{ aspectRatio: "4/3" }}>
                    {/* Live image polled from device camera (blob URL with auth) */}
                    {liveFrameSrc ? (
                      <img
                        src={liveFrameSrc}
                        alt="Caméra terminal"
                        className="w-full h-full object-cover"
                        data-testid="img-device-live"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-black/80">
                        <div className="text-center text-white/60 space-y-2">
                          <ScanFace className="w-10 h-10 mx-auto opacity-40" />
                          <p className="text-sm">Connexion à la caméra...</p>
                        </div>
                      </div>
                    )}
                    {/* Face oval guide */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div
                        className="border-[3px] border-white/80 rounded-[50%] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
                        style={{ width: "52%", height: "72%" }}
                      />
                    </div>
                    {/* Status bar */}
                    <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                      <span className="text-[11px] text-white bg-black/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse inline-block" />
                        Caméra {hikDevices.find(d => d.id === selectedDeviceId)?.name}
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-0 right-0 text-center pointer-events-none">
                      <span className="text-white text-sm bg-black/50 px-3 py-1 rounded-full">
                        Demandez au membre de se placer devant le terminal
                      </span>
                    </div>
                    {liveLoading && !liveError && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      </div>
                    )}
                  </div>

                  {liveError && (
                    <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <span>{liveError}</span>
                    </div>
                  )}

                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => { stopLiveFeed(); setLiveError(""); setEnrollStep("device"); }}>
                      Retour
                    </Button>
                    {liveError ? (
                      <Button onClick={() => { setLiveError(""); startLiveFeed(selectedDeviceId); }} className="gap-2">
                        Réessayer
                      </Button>
                    ) : (
                      <Button
                        onClick={captureDeviceFrame}
                        disabled={liveLoading}
                        className="gap-2"
                        data-testid="button-capture-device-frame"
                      >
                        <ScanFace className="w-4 h-4" />
                        {liveLoading ? "Capture en cours..." : "Capturer ce visage"}
                      </Button>
                    )}
                  </DialogFooter>
                </div>
              )}

              {/* Step 3 — Confirm & enroll on all selected devices */}
              {enrollStep === "confirm" && capturedFace && (
                <div className="space-y-4">
                  <div className="flex gap-4 items-start">
                    <div className="relative flex-shrink-0">
                      <img
                        src={capturedFace}
                        alt="Visage capturé"
                        className="w-40 h-40 object-cover rounded-xl border-2 border-primary shadow-lg"
                        data-testid="img-captured-face"
                      />
                      <div className="absolute -top-2 -right-2 w-7 h-7 bg-green-500 rounded-full flex items-center justify-center shadow">
                        <ScanFace className="w-4 h-4 text-white" />
                      </div>
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-sm font-medium">Enrôlement sur {selectedDeviceIds.length} terminal(s)</p>
                      <div className="space-y-1.5">
                        {selectedDeviceIds.map(id => {
                          const d = hikDevices.find(x => x.id === id);
                          const isCameraSource = id === selectedDeviceId;
                          return (
                            <div key={id} className="flex items-center gap-2 text-sm">
                              <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                              <span className="font-medium">{d?.name}</span>
                              {isCameraSource && <span className="text-[10px] text-muted-foreground">(source caméra)</span>}
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        Capturé via caméra DS-K1T343MFWX
                      </p>
                    </div>
                  </div>
                  <DialogFooter className="gap-2">
                    <Button
                      variant="outline"
                      onClick={() => { setCapturedFace(null); setEnrollResults([]); setEnrollStep("live"); startLiveFeed(selectedDeviceId); }}
                    >
                      Reprendre
                    </Button>
                    <Button onClick={handleEnroll} disabled={enrolling} className="gap-2" data-testid="button-confirm-enroll">
                      <ScanFace className="w-4 h-4" />
                      {enrolling ? `Enrôlement en cours...` : `Enrôler sur ${selectedDeviceIds.length} terminal(s)`}
                    </Button>
                  </DialogFooter>
                </div>
              )}

            </div>
          )}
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

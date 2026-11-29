import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { authFetch, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Member } from "@shared/schema";

type MemberWithExpiry = Member & { subscriptionEndDate?: string | null };
import { Card, CardContent } from "@/components/ui/card";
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
import { useToast } from "@/hooks/use-toast";
import { Users, Plus, Search, Grid3X3, List, ArrowUpDown, User, Edit, Trash2, AlertCircle, QrCode, Camera, CalendarClock, Hash, Fingerprint, ScanFace } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";


export default function MembersPage() {
  const { toast } = useToast();
  const { activeClubId, user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [, navigate] = useLocation();
  const { t } = useI18n();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [qrDialog, setQrDialog] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [statusFilter, setStatusFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [form, setForm] = useState({
    firstName: "", lastName: "", phone: "", cin: "",
    birthDate: "", status: "inactive" as "active" | "inactive",
    accessCode: "", gender: "" as string, address: "" as string, notes: "" as string, referralCode: "" as string,
    registrationDate: new Date().toISOString(),
    photo: "" as string,
    isBeginner: false,
  });
  const [uploading, setUploading] = useState(false);

  const [page, setPage] = useState(1);
  const PAGE_SIZE = 24;
  // Debounce search so we don't hit the server on every keystroke
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const id = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => clearTimeout(id);
  }, [search]);
  useEffect(() => { setPage(1); }, [statusFilter, genderFilter, sortBy, activeClubId]);

  const { data: pageData, isLoading } = useQuery<{ members: MemberWithExpiry[]; total: number; page: number; totalPages: number }>({
    queryKey: ["/api/members", activeClubId, page, debouncedSearch, statusFilter, genderFilter, sortBy],
    queryFn: async () => {
      const params = new URLSearchParams({ clubId: activeClubId!, page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (genderFilter !== "all") params.set("gender", genderFilter);
      if (sortBy !== "newest") params.set("sort", sortBy);
      const res = await authFetch(`/api/members?${params.toString()}`);
      return res.json();
    },
    enabled: !!activeClubId,
    placeholderData: (prev) => prev,
  });
  const members = pageData?.members ?? [];
  const totalMembers = pageData?.total ?? 0;
  const totalPages = pageData?.totalPages ?? 1;
  // Clamp page if it's now out of range (e.g. after deleting the last member of the last page)
  useEffect(() => {
    if (pageData && page > pageData.totalPages) setPage(pageData.totalPages);
  }, [pageData, page]);

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await authFetch("/api/members", { method: "POST", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("members.added") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const res = await authFetch(`/api/members/${id}`, { method: "PATCH", body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", activeClubId] });
      setDialogOpen(false);
      toast({ title: t("members.updated") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => { await authFetch(`/api/members/${id}`, { method: "DELETE" }); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/members", activeClubId] });
      toast({ title: t("members.deleted") });
    },
    onError: (err: any) => toast({ title: t("common.error"), description: err.message, variant: "destructive" }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ firstName: "", lastName: "", phone: "", cin: "", birthDate: "", status: "inactive", accessCode: "", gender: "", address: "", notes: "", referralCode: "", registrationDate: new Date().toISOString(), photo: "", isBeginner: false });
    setDialogOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setForm({
      firstName: m.firstName, lastName: m.lastName,
      phone: m.phone || "", cin: m.cin || "", birthDate: m.birthDate || "",
      status: m.status, accessCode: m.accessCode,
      gender: m.gender || "", address: (m as any).address || "", notes: m.notes || "", referralCode: "",
      registrationDate: m.registrationDate || "", photo: m.photo || "",
      isBeginner: !!(m as any).isBeginner,
    });
    setDialogOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const token = localStorage.getItem("gym_token");
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();
      setForm((prev) => ({ ...prev, photo: data.url }));
      toast({ title: t("members.photoUploaded") });
    } catch {
      toast({ title: t("common.error"), description: t("members.photoFailed"), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, memberId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const token = localStorage.getItem("gym_token");
      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (!uploadRes.ok) throw new Error("Upload failed");
      const { url } = await uploadRes.json();
      const patchRes = await authFetch(`/api/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ photo: url }),
      });
      if (!patchRes.ok) throw new Error("Save failed");
      queryClient.invalidateQueries({ queryKey: ["/api/members", activeClubId] });
      toast({ title: t("members.photoUploaded") });
    } catch {
      toast({ title: t("common.error"), description: t("members.photoFailed"), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = { ...form };
    if (!payload.gender) delete payload.gender;
    if (!payload.notes) delete payload.notes;
    if (!payload.photo) delete payload.photo;

    if (editing) {
      updateMutation.mutate({ id: editing.id, clubId: activeClubId, ...payload });
    } else {
      createMutation.mutate({ clubId: activeClubId, ...payload });
    }
  };

  // Filtering is done server-side now; the fetched page is already filtered.
  const filtered = members;

  if (!activeClubId) {
    return (
      <div className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center glass-card p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2" data-testid="text-no-club">{t("common.noClub")}</h2>
          <p className="text-sm text-muted-foreground">{t("common.selectClubMsg")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-4 overflow-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" data-testid="text-members-title">{t("members.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{totalMembers} {t("members.totalMembers")}</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-member">
          <Plus className="w-4 h-4 mr-2" />
          {t("members.addMember")}
        </Button>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            data-testid="input-search-members"
            placeholder={t("members.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 glass-input"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger data-testid="select-filter-status" className="w-[130px]">
            <SelectValue placeholder={t("common.status")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("members.allStatus")}</SelectItem>
            <SelectItem value="active">{t("common.active")}</SelectItem>
            <SelectItem value="inactive">{t("common.inactive")}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={genderFilter} onValueChange={setGenderFilter}>
          <SelectTrigger data-testid="select-filter-gender" className="w-[130px]">
            <SelectValue placeholder={t("members.gender")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("members.allGender")}</SelectItem>
            <SelectItem value="male">{t("members.male")}</SelectItem>
            <SelectItem value="female">{t("members.female")}</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1 ml-auto">
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger data-testid="select-sort-members" className="w-[180px] mr-2" aria-label={t("members.sortBy")}>
              <ArrowUpDown className="w-4 h-4 mr-2 shrink-0 text-muted-foreground" />
              <SelectValue placeholder={t("members.sortBy")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t("members.sortNewest")}</SelectItem>
              <SelectItem value="oldest">{t("members.sortOldest")}</SelectItem>
              <SelectItem value="name_asc">{t("members.sortNameAsc")}</SelectItem>
              <SelectItem value="name_desc">{t("members.sortNameDesc")}</SelectItem>
              <SelectItem value="expiry_asc">{t("members.sortExpirySoon")}</SelectItem>
              <SelectItem value="expiry_desc">{t("members.sortExpiryLate")}</SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="icon"
            variant={viewMode === "grid" ? "default" : "ghost"}
            onClick={() => setViewMode("grid")}
            data-testid="button-view-grid"
            className={viewMode === "grid" ? "" : "toggle-elevate"}
          >
            <Grid3X3 className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant={viewMode === "table" ? "default" : "ghost"}
            onClick={() => setViewMode("table")}
            data-testid="button-view-table"
            className={viewMode === "table" ? "" : "toggle-elevate"}
          >
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-48 rounded-md" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2" data-testid="text-no-members">{t("members.noMembers")}</h3>
          <p className="text-sm text-muted-foreground">{search ? t("members.tryDifferent") : t("members.addFirst")}</p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((m) => (
            <Card
              key={m.id}
              className="glass-card border-0 cursor-pointer hover-elevate overflow-visible"
              onClick={() => navigate(`/members/${m.id}`)}
              data-testid={`card-member-${m.id}`}
            >
              <CardContent className="p-5">
                <div className="flex flex-col items-center text-center gap-3">
                  <p className="text-xs text-primary font-mono font-bold" data-testid={`text-member-code-${m.id}`}>
                    {m.accessCode || `#${m.memberNumber}`}
                  </p>
                  <div className="relative group">
                    <Avatar className="w-16 h-16">
                      {m.photo ? <AvatarImage src={m.photo} alt={`${m.firstName} ${m.lastName}`} /> : null}
                      <AvatarFallback className="text-lg">
                        {m.firstName[0]?.toUpperCase()}{m.lastName[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <label
                      className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                      data-testid={`button-quick-photo-${m.id}`}
                    >
                      <Camera className="w-5 h-5 text-white" />
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleQuickPhotoUpload(e, m.id)} disabled={uploading} />
                    </label>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-base" data-testid={`text-member-name-${m.id}`}>
                      {m.firstName} {m.lastName}
                    </h3>
                    <div className="flex flex-wrap gap-1 justify-center">
                      <Badge
                        variant={m.status === "active" ? "default" : "destructive"}
                        className={m.status === "active" ? "bg-green-600 text-white no-default-hover-elevate" : "no-default-hover-elevate"}
                        data-testid={`badge-member-status-${m.id}`}
                      >
                        {m.status === "active" ? t("common.active") : t("common.inactive")}
                      </Badge>
                      {(m as any).isBeginner && (
                        <Badge className="bg-amber-500 text-white no-default-hover-elevate" data-testid={`badge-member-beginner-${m.id}`}>
                          🔰 {t("members.beginnerBadge")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground" data-testid={`text-member-phone-${m.id}`}>
                    {m.phone || t("profile.noPhone")}
                  </p>
                  {m.subscriptionEndDate ? (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground" data-testid={`text-member-expiry-${m.id}`}>
                      <CalendarClock className="w-3 h-3" />
                      <span>{t("members.exp")}: {m.subscriptionEndDate}</span>
                    </div>
                  ) : (
                    <p className="text-xs text-destructive" data-testid={`text-member-no-sub-${m.id}`}>{t("members.noActiveSub")}</p>
                  )}
                </div>
                <div className="flex justify-end gap-1 mt-3">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={(e) => { e.stopPropagation(); openEdit(m); }}
                    data-testid={`button-edit-member-${m.id}`}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  {isAdmin && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(m.id); }}
                      data-testid={`button-delete-member-${m.id}`}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="glass-card border-0">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.name")}</TableHead>
                  <TableHead>{t("common.phone")}</TableHead>
                  <TableHead>{t("members.cin")}</TableHead>
                  <TableHead>{t("common.status")}</TableHead>
                  <TableHead>{t("members.accessCode")}</TableHead>
                  <TableHead className="text-right">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m) => (
                  <TableRow key={m.id} data-testid={`row-member-${m.id}`}>
                    <TableCell>
                      <span
                        className="font-medium cursor-pointer hover:underline"
                        onClick={() => navigate(`/members/${m.id}`)}
                        data-testid={`link-member-name-${m.id}`}
                      >
                        {m.firstName} {m.lastName}
                      </span>
                    </TableCell>
                    <TableCell>{m.phone || "\u2014"}</TableCell>
                    <TableCell>{m.cin || "\u2014"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={m.status === "active" ? "default" : "destructive"}
                        className={m.status === "active" ? "bg-green-600 text-white no-default-hover-elevate" : "no-default-hover-elevate"}
                        data-testid={`badge-member-status-${m.id}`}
                      >
                        {m.status === "active" ? t("common.active") : t("common.inactive")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <code className="text-xs bg-muted px-2 py-0.5 rounded">{m.accessCode}</code>
                        <Button size="icon" variant="ghost" onClick={() => setQrDialog(m.accessCode)} data-testid={`button-qr-${m.id}`}>
                          <QrCode className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(m)} data-testid={`button-edit-member-${m.id}`}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        {isAdmin && (
                          <Button size="icon" variant="ghost" onClick={() => deleteMutation.mutate(m.id)} data-testid={`button-delete-member-${m.id}`}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage(p => Math.max(1, p - 1))}
            data-testid="button-prev-page"
          >
            {t("common.previous")}
          </Button>
          <span className="text-sm text-muted-foreground px-2" data-testid="text-page-info">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || isLoading}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            data-testid="button-next-page"
          >
            {t("common.next")}
          </Button>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="glass-card border border-primary/30 max-w-lg max-h-[90vh] p-0 overflow-hidden">
          <div className="p-6 space-y-5 overflow-y-auto max-h-[85vh]">
            <DialogHeader className="text-center space-y-1">
              <DialogTitle className="text-xl font-bold">{editing ? t("members.editMember") : t("members.addMember")}</DialogTitle>
              <DialogDescription className="text-sm opacity-70">{editing ? t("members.updateInfo") : t("members.registerMember")}</DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex justify-center">
                <div className="relative">
                  <Avatar className="w-20 h-20 ring-2 ring-primary/40">
                    {form.photo ? (
                      <AvatarImage src={form.photo} alt="Member photo" />
                    ) : null}
                    <AvatarFallback className="text-lg bg-primary/10">
                      {form.firstName?.[0]?.toUpperCase() || ""}{form.lastName?.[0]?.toUpperCase() || ""}
                    </AvatarFallback>
                  </Avatar>
                  <label
                    className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center cursor-pointer"
                    data-testid="button-upload-photo"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.firstName")} *</Label>
                  <Input data-testid="input-member-firstname" className="member-dialog-input" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required placeholder="First name" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.lastName")} *</Label>
                  <Input data-testid="input-member-lastname" className="member-dialog-input" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required placeholder="Last name" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("common.phone")}</Label>
                  <Input data-testid="input-member-phone" className="member-dialog-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+212 6XX XXX XXX" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.cin")}</Label>
                  <Input data-testid="input-member-cin" className="member-dialog-input" value={form.cin} onChange={(e) => setForm({ ...form, cin: e.target.value })} placeholder="CIN number" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.birthDate")}</Label>
                  <Input data-testid="input-member-birthdate" className="member-dialog-input" type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.gender")}</Label>
                  <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                    <SelectTrigger data-testid="select-member-gender" className="member-dialog-input"><SelectValue placeholder={t("members.selectGender")} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">{t("members.male")}</SelectItem>
                      <SelectItem value="female">{t("members.female")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">{t("common.address")}</Label>
                <Input data-testid="input-member-address" className="member-dialog-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Member address" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{editing ? t("members.accessCode") : t("members.accessCodeAuto")}</Label>
                  <Input data-testid="input-member-accesscode" className="member-dialog-input" value={form.accessCode} onChange={(e) => setForm({ ...form, accessCode: e.target.value })} placeholder={t("members.autoGenerated")} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold">{t("members.biometricAccess")}</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={() => toast({ title: t("members.deviceNotConnected"), description: t("members.fingerprintPending") })}
                      data-testid="button-enroll-fingerprint"
                    >
                      <Fingerprint className="w-4 h-4 mr-1.5" />
                      {t("members.fingerprint")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={() => toast({ title: t("members.deviceNotConnected"), description: t("members.facePending") })}
                      data-testid="button-enroll-face"
                    >
                      <ScanFace className="w-4 h-4 mr-1.5" />
                      {t("members.face")}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-semibold">{t("common.notes")}</Label>
                <Textarea
                  data-testid="input-member-notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Additional notes about this member..."
                  className="member-dialog-input resize-none"
                  rows={3}
                />
              </div>

              {!editing && (
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    🎁 {t("members.referralCode")}
                  </Label>
                  <Input
                    data-testid="input-member-referral"
                    value={form.referralCode}
                    onChange={(e) => setForm({ ...form, referralCode: e.target.value })}
                    placeholder="REF-123"
                    className="member-dialog-input"
                  />
                  <p className="text-xs text-muted-foreground">{t("members.referralCodeHint")}</p>
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="space-y-0.5">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <span>🔰</span> {t("members.beginner")}
                  </Label>
                  <p className="text-xs text-muted-foreground">{t("members.beginnerHint")}</p>
                </div>
                <Switch
                  checked={form.isBeginner}
                  onCheckedChange={(v) => setForm({ ...form, isBeginner: v })}
                  data-testid="switch-member-beginner"
                />
              </div>

              <div className="pt-2">
                <Button type="submit" className="w-full" disabled={createMutation.isPending || updateMutation.isPending || uploading} data-testid="button-save-member">
                  {uploading ? "Uploading..." : editing ? t("members.editMember") : t("members.addMember")}
                </Button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!qrDialog} onOpenChange={() => setQrDialog(null)}>
        <DialogContent className="glass-card border-0 max-w-xs">
          <DialogHeader>
            <DialogTitle>QR Code</DialogTitle>
            <DialogDescription>Access code: {qrDialog}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center p-4">
            {qrDialog && <img src={`/api/members/qr/${qrDialog}`} alt="QR Code" className="w-48 h-48" data-testid="img-qr-code" />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

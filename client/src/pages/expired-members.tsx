import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { AlertCircle, Clock, UserX, Phone } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { useWaApiStats, WaApiBadge } from "@/components/wa-api-badge";

interface ExpiredMember {
  id: string;
  firstName: string;
  lastName: string;
  photo: string | null;
  phone: string | null;
  endDate: string;
  type: string;
  waSentCount: number;
}

export default function ExpiredMembersPage() {
  const { t, language } = useI18n();
  const { activeClubId } = useAuth();
  const { data: apiStats } = useWaApiStats(activeClubId);
  const [, navigate] = useLocation();

  const [localCounts, setLocalCounts] = useState<Record<string, number>>({});

  const formatPhone = (phone: string) => {
    let clean = phone.replace(/[\s\-\(\)]/g, "").replace(/^\+/, "");
    if (clean.startsWith("0")) clean = "212" + clean.substring(1);
    return clean;
  };

  const buildWhatsAppUrl = (phone: string, message: string) =>
    `https://wa.me/${formatPhone(phone)}?text=${encodeURIComponent(message)}`;

  const getExpiredMessage = (name: string, date: string) => {
    if (language === "ar") {
      return `مرحبا ${name}، اشتراكك في نادي اللياقة انتهى بتاريخ ${date}. يرجى تجديد اشتراكك. شكراً.`;
    }
    return `Bonjour ${name}, votre abonnement au Fitness Center a expiré le ${date}. Merci de renouveler votre abonnement. Cordialement.`;
  };

  const getSoonExpiringMessage = (name: string, date: string) => {
    if (language === "ar") {
      return `مرحبا ${name}، اشتراكك في نادي اللياقة سينتهي بتاريخ ${date}. يرجى تجديد اشتراكك قبل انتهاء المدة. شكراً.`;
    }
    return `Bonjour ${name}, votre abonnement au Fitness Center expire le ${date}. Merci de renouveler votre abonnement avant l'expiration. Cordialement.`;
  };

  const { data, isLoading } = useQuery<{ expired: ExpiredMember[]; soonExpiring: ExpiredMember[] }>({
    queryKey: ["/api/members/expired", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return { expired: [], soonExpiring: [] };
      const res = await authFetch(`/api/members/expired?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  const expired = data?.expired || [];
  const soonExpiring = data?.soonExpiring || [];

  const getWaCount = (id: string, base: number) =>
    localCounts[id] !== undefined ? localCounts[id] : base;

  const handleWaClick = async (
    e: React.MouseEvent,
    memberId: string,
    currentCount: number,
    waUrl: string
  ) => {
    e.stopPropagation();
    const newCount = currentCount + 1;
    setLocalCounts((prev) => ({ ...prev, [memberId]: newCount }));
    window.open(waUrl, "_blank");
    try {
      await authFetch(`/api/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waSentCount: newCount }),
      });
    } catch (_) {}
  };

  if (!activeClubId) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">{t("nav.selectClubFirst")}</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-auto">
        <Skeleton className="h-8 w-64 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const formatDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  const renderMemberCard = (m: ExpiredMember, type: "expired" | "soon") => {
    const endDateMs = new Date(m.endDate + "T00:00:00").getTime();
    const todayMs = new Date(new Date().toISOString().split("T")[0] + "T00:00:00").getTime();
    const diffDays = Math.round((endDateMs - todayMs) / (1000 * 60 * 60 * 24));
    const daysAgo = Math.abs(diffDays);
    const daysLeft = diffDays;
    const count = getWaCount(m.id, m.waSentCount);

    const waUrl = m.phone
      ? buildWhatsAppUrl(
          m.phone,
          type === "expired"
            ? getExpiredMessage(`${m.firstName} ${m.lastName}`, formatDate(m.endDate))
            : getSoonExpiringMessage(`${m.firstName} ${m.lastName}`, formatDate(m.endDate))
        )
      : "";

    return (
      <Card
        key={m.id}
        className="glass-card border-0 cursor-pointer"
        onClick={() => navigate(`/members/${m.id}`)}
        data-testid={`card-${type}-member-${m.id}`}
      >
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <Avatar className="w-12 h-12 flex-shrink-0">
              {m.photo ? (
                <AvatarImage src={m.photo} alt={`${m.firstName} ${m.lastName}`} />
              ) : null}
              <AvatarFallback className="text-sm font-medium">
                {m.firstName[0]}{m.lastName[0]}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate" data-testid={`text-name-${m.id}`}>
                {m.firstName} {m.lastName}
              </p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <Badge
                  variant={type === "expired" ? "destructive" : "secondary"}
                  className="text-[10px] no-default-hover-elevate"
                  data-testid={`badge-type-${m.id}`}
                >
                  {m.type}
                </Badge>
                <span className="text-xs text-muted-foreground" data-testid={`text-date-${m.id}`}>
                  {formatDate(m.endDate)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between mt-1.5 gap-x-2 gap-y-1.5">
                <span className={`text-xs font-medium whitespace-nowrap ${type === "expired" ? "text-destructive" : "text-yellow-500"}`}>
                  {type === "expired"
                    ? `${t("expired.expiredAgo")} ${daysAgo} ${t("expired.days")}`
                    : `${daysLeft} ${t("expired.daysLeft")}`
                  }
                </span>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {m.phone && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1 whitespace-nowrap">
                      <Phone className="w-3 h-3" />
                      {m.phone}
                    </span>
                  )}
                  {m.phone && (
                    <button
                      onClick={(e) => handleWaClick(e, m.id, count, waUrl)}
                      className="inline-flex items-center gap-1 text-green-500 hover:text-green-400 transition-colors bg-green-500/10 rounded-full px-2 py-0.5"
                      data-testid={`btn-wa-${m.id}`}
                    >
                      <SiWhatsapp className="w-3.5 h-3.5" />
                      {count > 0 && (
                        <span
                          className="text-[9px] font-bold leading-none"
                          data-testid={`badge-wa-count-${m.id}`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  )}
                  <WaApiBadge stat={apiStats?.[m.id]} memberId={m.id} />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight" data-testid="text-expired-title">{t("expired.title")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("expired.subtitle")}</p>
      </div>

      <Card className="glass-card border-0" data-testid="card-soon-expiring-section">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Clock className="w-5 h-5 text-yellow-500" />
            {t("expired.soonExpiring")}
            <Badge variant="secondary" className="no-default-active-elevate" data-testid="badge-soon-count">{soonExpiring.length}</Badge>
            {soonExpiring.filter((m) => m.phone).length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="text-green-500 gap-1 ml-auto"
                data-testid="btn-send-all-soon"
                onClick={() => {
                  soonExpiring.filter((m) => m.phone).forEach((m, i) => {
                    setTimeout(() => {
                      window.open(
                        buildWhatsAppUrl(m.phone!, getSoonExpiringMessage(`${m.firstName} ${m.lastName}`, formatDate(m.endDate))),
                        "_blank"
                      );
                    }, i * 800);
                  });
                }}
              >
                <SiWhatsapp className="w-3.5 h-3.5" />
                {t("common.sendAll")}
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {soonExpiring.length === 0 ? (
            <div className="text-center py-8">
              <Clock className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm font-medium">{t("expired.noSoonExpiring")}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {soonExpiring.map((m) => renderMemberCard(m, "soon"))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card border-0" data-testid="card-expired-section">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserX className="w-5 h-5 text-destructive" />
            {t("expired.expiredMembers")}
            <Badge variant="destructive" className="no-default-active-elevate" data-testid="badge-expired-count">{expired.length}</Badge>
            {expired.filter((m) => m.phone).length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="text-green-500 gap-1 ml-auto"
                data-testid="btn-send-all-expired"
                onClick={() => {
                  expired.filter((m) => m.phone).forEach((m, i) => {
                    setTimeout(() => {
                      window.open(
                        buildWhatsAppUrl(m.phone!, getExpiredMessage(`${m.firstName} ${m.lastName}`, formatDate(m.endDate))),
                        "_blank"
                      );
                    }, i * 800);
                  });
                }}
              >
                <SiWhatsapp className="w-3.5 h-3.5" />
                {t("common.sendAll")}
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {expired.length === 0 ? (
            <div className="text-center py-8">
              <UserX className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm font-medium">{t("expired.noExpired")}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {expired.map((m) => renderMemberCard(m, "expired"))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useWaApiStats, WaApiBadge, type WaApiStat } from "@/components/wa-api-badge";
import { queryClient } from "@/lib/queryClient";
import { useI18n } from "@/lib/i18n";
import type { Member } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageCircle, Cake, User, Phone, Send } from "lucide-react";
import { buildBirthdayMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import { format, differenceInYears, parseISO } from "date-fns";
import { fr } from "date-fns/locale";

type Filter = "today" | "week" | "month";

function getAge(birthDate: string): number {
  try {
    return differenceInYears(new Date(), parseISO(birthDate));
  } catch {
    return 0;
  }
}

function getDaysUntilBirthday(birthDate: string): number {
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [, mm, dd] = birthDate.split("-").map(Number);
  let next = new Date(today.getFullYear(), mm - 1, dd);
  if (next < todayMidnight) next = new Date(today.getFullYear() + 1, mm - 1, dd);
  return Math.floor((next.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
}

function formatBirthDate(birthDate: string): string {
  try {
    return format(parseISO(birthDate), "d MMMM", { locale: fr });
  } catch {
    return birthDate;
  }
}

function MemberBirthdayCard({
  member,
  filter,
  onSent,
  apiStat,
}: {
  member: Member;
  filter: Filter;
  onSent: (id: string, newCount: number) => void;
  apiStat?: WaApiStat;
}) {
  const age = getAge(member.birthDate!);
  const daysUntil = getDaysUntilBirthday(member.birthDate!);
  const isToday = daysUntil === 0;
  const message = buildBirthdayMessage(member.firstName);

  const handleSendWa = () => {
    if (!member.phone) return;
    // Must open WhatsApp directly in the click handler (browser security requirement)
    window.open(buildWhatsAppUrl(member.phone, message), "_blank");
    // Update waSentCount in background (fire and forget)
    const newCount = (member.waSentCount || 0) + 1;
    authFetch(`/api/members/${member.id}`, {
      method: "PATCH",
      body: JSON.stringify({ waSentCount: newCount }),
    }).then(() => {
      queryClient.invalidateQueries({ queryKey: ["/api/members/birthdays"] });
    }).catch(() => {});
  };

  return (
    <Card
      className={`glass-card border transition-all ${
        isToday
          ? "border-yellow-400/60 bg-yellow-500/5 shadow-yellow-500/10 shadow-md"
          : "border-border/40"
      }`}
      data-testid={`card-birthday-${member.id}`}
    >
      <CardContent className="p-4">
        <div className="flex items-center gap-4">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center overflow-hidden">
              {member.photo ? (
                <img
                  src={member.photo}
                  alt={`${member.firstName} ${member.lastName}`}
                  className="w-14 h-14 rounded-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-muted-foreground" />
              )}
            </div>
            {isToday && (
              <span className="absolute -top-1 -right-1 text-lg">🎂</span>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-base" data-testid={`text-birthday-name-${member.id}`}>
                {member.firstName} {member.lastName}
              </span>
              <Badge
                variant={isToday ? "default" : "secondary"}
                className={isToday ? "bg-yellow-500 text-black border-0" : ""}
                data-testid={`badge-birthday-age-${member.id}`}
              >
                🎂 {age} ans{!isToday && ` — dans ${daysUntil}j`}
              </Badge>
            </div>
            <div className="text-sm text-muted-foreground mt-0.5">
              📅 {formatBirthDate(member.birthDate!)}
              {isToday && (
                <span className="ml-2 font-medium text-yellow-400">Aujourd'hui ! 🥳</span>
              )}
            </div>
            {member.phone ? (
              <div className="flex items-center gap-1 text-sm text-muted-foreground mt-0.5">
                <Phone className="w-3 h-3" />
                {member.phone}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground italic mt-0.5">Pas de téléphone</span>
            )}
          </div>

          {/* Automatic messages sent through the API, then the manual WA button */}
          <WaApiBadge stat={apiStat} memberId={member.id} />
          {member.phone && (
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700 text-white gap-2 shrink-0"
              onClick={handleSendWa}
              data-testid={`button-birthday-wa-${member.id}`}
            >
              <MessageCircle className="w-4 h-4" />
              <span className="hidden sm:inline">WhatsApp</span>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function BirthdaysPage() {
  const { activeClubId } = useAuth();
  const { data: apiStats } = useWaApiStats(activeClubId);
  const { t } = useI18n();
  const [filter, setFilter] = useState<Filter>("today");

  const { data: members = [], isLoading } = useQuery<Member[]>({
    queryKey: ["/api/members/birthdays", activeClubId, filter],
    queryFn: async () => {
      if (!activeClubId) return [];
      const res = await authFetch(
        `/api/members/birthdays?clubId=${activeClubId}&filter=${filter}`
      );
      return res.json();
    },
    enabled: !!activeClubId,
  });

  // Sort: today's birthdays first, then by days until birthday
  const sorted = [...members].sort((a, b) => {
    const da = getDaysUntilBirthday(a.birthDate!);
    const db = getDaysUntilBirthday(b.birthDate!);
    return da - db;
  });

  const todayMembers = sorted.filter((m) => getDaysUntilBirthday(m.birthDate!) === 0);
  const withPhone = todayMembers.filter((m) => m.phone);

  const sendAllToday = () => {
    withPhone.forEach((m, i) => {
      setTimeout(() => {
        const msg = buildBirthdayMessage(m.firstName);
        window.open(buildWhatsAppUrl(m.phone!, msg), "_blank");
      }, i * 800);
    });
  };

  const handleSent = () => {};

  const filterTabs: { key: Filter; label: string; emoji: string }[] = [
    { key: "today", label: "Aujourd'hui", emoji: "🎂" },
    { key: "week", label: "Cette semaine", emoji: "📅" },
    { key: "month", label: "Ce mois", emoji: "🗓️" },
  ];

  return (
    <div className="flex-1 p-6 space-y-6 overflow-auto" data-testid="page-birthdays">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2" data-testid="text-birthdays-title">
            <Cake className="w-6 h-6 text-yellow-400" />
            Anniversaires
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Envoyez des messages de vœux à vos membres 🎉
          </p>
        </div>

        {filter === "today" && withPhone.length > 0 && (
          <Button
            onClick={sendAllToday}
            className="bg-green-600 hover:bg-green-700 text-white gap-2"
            data-testid="button-send-all-today"
          >
            <Send className="w-4 h-4" />
            Envoyer à tous ({withPhone.length})
          </Button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {filterTabs.map((tab) => (
          <Button
            key={tab.key}
            variant={filter === tab.key ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(tab.key)}
            className="gap-1.5"
            data-testid={`button-filter-${tab.key}`}
          >
            <span>{tab.emoji}</span>
            {tab.label}
          </Button>
        ))}
      </div>

      {/* Content */}
      {!activeClubId ? (
        <Card className="glass-card border-0">
          <CardContent className="py-12 text-center text-muted-foreground">
            Sélectionnez un club pour voir les anniversaires.
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="glass-card border-0">
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="w-14 h-14 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-9 w-28" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <Card className="glass-card border-0">
          <CardContent className="py-16 flex flex-col items-center gap-4 text-center">
            <div className="text-6xl">🎂</div>
            <div>
              <p className="text-lg font-medium">Aucun anniversaire</p>
              <p className="text-sm text-muted-foreground mt-1">
                {filter === "today"
                  ? "Pas d'anniversaire aujourd'hui."
                  : filter === "week"
                  ? "Aucun anniversaire dans les 7 prochains jours."
                  : "Aucun anniversaire ce mois-ci."}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filter === "today" && todayMembers.length > 0 && (
            <div className="flex items-center gap-2 mb-2">
              <div className="h-px flex-1 bg-yellow-400/30" />
              <span className="text-sm font-medium text-yellow-400 flex items-center gap-1">
                🎂 {todayMembers.length} anniversaire{todayMembers.length > 1 ? "s" : ""} aujourd'hui
              </span>
              <div className="h-px flex-1 bg-yellow-400/30" />
            </div>
          )}
          {sorted.map((m) => (
            <MemberBirthdayCard
              key={m.id}
              member={m}
              filter={filter}
              onSent={handleSent}
              apiStat={apiStats?.[m.id]}
            />
          ))}
        </div>
      )}
    </div>
  );
}

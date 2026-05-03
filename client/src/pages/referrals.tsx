import { useQuery } from "@tanstack/react-query";
import { authFetch, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Gift, Crown, MessageCircle, Trophy } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

export default function ReferralsPage() {
  const { activeClubId } = useAuth();
  const { t } = useI18n();

  const { data, isLoading } = useQuery<{ list: any[]; leaderboard: any[] }>({
    queryKey: ["/api/referrals", activeClubId],
    queryFn: async () => {
      if (!activeClubId) return { list: [], leaderboard: [] };
      const res = await authFetch(`/api/referrals?clubId=${activeClubId}`);
      return res.json();
    },
    enabled: !!activeClubId,
  });

  if (!activeClubId) return <div className="p-6 text-muted-foreground">{t("nav.selectClubFirst")}</div>;
  if (isLoading || !data) return <div className="p-6 space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;

  const totalReferrals = data.list.length;
  const totalRewarded = data.list.filter(r => r.rewardApplied).length;
  const topReferrer = data.leaderboard[0];

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
          <Gift className="w-7 h-7 text-primary" />
          {t("referrals.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("referrals.subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="glass-card border-primary/30">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase">{t("referrals.totalReferrals")}</p>
            <p className="text-3xl font-bold mt-1">{totalReferrals}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-green-500/30">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase">{t("referrals.totalRewarded")}</p>
            <p className="text-3xl font-bold text-green-500 mt-1">{totalRewarded}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-yellow-500/30">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground uppercase">{t("referrals.topReferrer")}</p>
            <p className="text-lg font-semibold mt-1 truncate">{topReferrer?.memberName || "—"}</p>
            {topReferrer && <p className="text-xs text-muted-foreground">{topReferrer.totalReferrals} {t("referrals.referrals")}</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="glass-card border-amber-500/20 bg-amber-500/5">
        <CardContent className="p-4 text-sm">
          <p className="font-semibold mb-1 flex items-center gap-2"><Gift className="w-4 h-4" /> {t("referrals.howItWorks")}</p>
          <p className="text-muted-foreground">{t("referrals.rules")}</p>
        </CardContent>
      </Card>

      <Card className="glass-card border">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Trophy className="w-5 h-5 text-yellow-500" />{t("referrals.leaderboard")}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="text-left py-2">#</th>
                <th className="text-left">{t("common.member")}</th>
                <th className="text-right">{t("referrals.code")}</th>
                <th className="text-right">{t("referrals.totalReferrals")}</th>
                <th className="text-right">{t("referrals.rewarded")}</th>
                <th className="text-right print:hidden">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {data.leaderboard.map((r, i) => (
                <tr key={r.id} className="border-t border-border/30" data-testid={`row-leader-${r.id}`}>
                  <td className="py-2">
                    {i === 0 ? <Crown className="w-4 h-4 text-yellow-500" /> : i + 1}
                  </td>
                  <td className="font-medium">{r.memberName}</td>
                  <td className="text-right font-mono text-xs">REF-{r.memberNumber}</td>
                  <td className="text-right font-semibold text-primary">{r.totalReferrals}</td>
                  <td className="text-right text-green-500">{r.rewardedReferrals}</td>
                  <td className="text-right print:hidden">
                    {r.phone && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-green-600"
                        onClick={() => window.open(buildWhatsAppUrl(r.phone, `Bonjour ${r.memberName.split(" ")[0]}, merci pour vos parrainages 🎉 Continuez avec votre code: REF-${r.memberNumber}`), "_blank")}
                        data-testid={`button-thank-${r.id}`}
                      >
                        <MessageCircle className="w-4 h-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {data.leaderboard.length === 0 && (
                <tr><td colSpan={6} className="text-center py-6 text-muted-foreground">{t("referrals.noneYet")}</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card className="glass-card border">
        <CardHeader><CardTitle className="text-base">{t("referrals.recentList")}</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="text-left py-2">{t("referrals.referredMember")}</th>
                <th className="text-left">{t("referrals.referredBy")}</th>
                <th className="text-right">{t("referrals.status")}</th>
              </tr>
            </thead>
            <tbody>
              {data.list.map(r => (
                <tr key={r.id} className="border-t border-border/30" data-testid={`row-referral-${r.id}`}>
                  <td className="py-2">{r.referredName} <span className="text-muted-foreground text-xs">#{r.referredNumber}</span></td>
                  <td>{r.referrerName} <span className="text-muted-foreground text-xs">#{r.referrerNumber}</span></td>
                  <td className="text-right">
                    {r.rewardApplied ? (
                      <Badge className="bg-green-500/15 text-green-600 border-green-500/30">{t("referrals.rewardApplied")}</Badge>
                    ) : (
                      <Badge variant="outline" className="text-amber-500 border-amber-500/40">{t("referrals.pending")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
              {data.list.length === 0 && (
                <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">{t("referrals.noneYet")}</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

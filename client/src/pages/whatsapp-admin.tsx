// The WhatsApp admin from mcpunified-whatsapp (chats, templates, AI agent, campaigns, limits), talking to
// /api/wa/* on our server. Loaded lazily so its stylesheet only arrives when the WhatsApp page is opened.
import { useEffect, useMemo } from "react";
import { WhatsAppAdmin, type WaUiConfig } from "mcpunified-whatsapp/ui";
// The library's stylesheet is prebuilt with Tailwind v4; the app runs Tailwind v3 in PostCSS, which can't process
// it. Imported as raw text (skips the CSS pipeline) and injected only while this page is open.
import waCss from "mcpunified-whatsapp/styles.css?raw";
import { useI18n } from "@/lib/i18n";

function useWaStyles() {
  useEffect(() => {
    const el = document.createElement("style");
    el.dataset.wa = "mcpunified-whatsapp";
    el.textContent = waCss;
    document.head.appendChild(el);
    return () => el.remove();
  }, []);
}

// Authenticated like the rest of the app: the JWT from localStorage.
const authedFetch: typeof fetch = (input, init = {}) => {
  const headers = new Headers(init.headers);
  const token = localStorage.getItem("gym_token");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
};

// Words that read wrong for a gym ("credits" here are what a member still owes).
const GYM_WORDS: Record<string, string> = {
  "Credits and billing": "Amount owed",
  "Has credits now": "Owes money",
  "No credits left": "Owes nothing",
  "Credits": "Amount owed",
};

/** chatsOnly: for agents (permission "whatsapp") — the chats, without templates, AI agent, campaigns and limits. */
export default function WhatsAppAdminPanel({ chatsOnly = false }: { chatsOnly?: boolean }) {
  useWaStyles();
  const { language } = useI18n();
  const config = useMemo<WaUiConfig>(() => ({
    basePath: "/api/wa",
    // The library bundles English and Arabic; French users get English.
    locale: language === "ar" ? "ar" : "en",
    dictionary: { en: GYM_WORDS },
    timezone: "Africa/Casablanca",
    brand: { name: "Fitness Center", color: "#EAB308", contactWord: "member" },
    flagUrl: (code: string) => `https://cdn.jsdelivr.net/npm/country-flag-icons@1.5.13/3x2/${code.toUpperCase()}.svg`,
    // Gym members have no stores, products or orders: keep the filters and triggers that mean something here.
    audienceFields: ["country", "language", "signup", "seen", "billing", "chatted", "quiet", "source", "team"],
    triggers: ["signup", "inactive", "unanswered", "date"],
    alerts: true,
    storageKey: "gym_wa",
    fetch: authedFetch,
    ...(chatsOnly ? { sections: ["chats"] as WaUiConfig["sections"] } : {}),
  }), [language, chatsOnly]);

  return (
    <div style={{ height: "calc(100dvh - 150px)", minHeight: 520 }} className="rounded-lg overflow-hidden border border-border/50">
      <WhatsAppAdmin config={config} />
    </div>
  );
}

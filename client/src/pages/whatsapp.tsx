import { lazy, Suspense, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import WhatsAppReminders from "./whatsapp-reminders";

const WhatsAppAdminPanel = lazy(() => import("./whatsapp-admin"));

type Tab = "chats" | "reminders";

export default function WhatsAppPage() {
  const [tab, setTab] = useState<Tab>(() => {
    try { return (localStorage.getItem("gym_wa_tab") as Tab) || "chats"; } catch { return "chats"; }
  });
  const choose = (t: Tab) => { setTab(t); try { localStorage.setItem("gym_wa_tab", t); } catch { /* private mode */ } };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
          <MessageCircle className="w-7 h-7 text-green-500" /> WhatsApp
        </h1>
        <div className="inline-flex rounded-lg border border-border/60 p-1 bg-background/40" role="tablist">
          {([["chats", "Discussions"], ["reminders", "Rappels automatiques"]] as [Tab, string][]).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} data-testid={`tab-wa-${k}`}
              onClick={() => choose(k)}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "chats" ? (
        <Suspense fallback={<Skeleton className="h-[70vh]" />}>
          <WhatsAppAdminPanel />
        </Suspense>
      ) : (
        <WhatsAppReminders />
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Bell, X } from "lucide-react";
import { pushSupported, subscribeToPush } from "@/lib/push-client";
import { trackEvent } from "@/lib/analytics";

const DISMISS_KEY = "mystrip-push-dismissed-at";
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export default function PushNotificationPrompt() {
  const { status } = useSession();
  const pathname = usePathname() ?? "";
  const [visible, setVisible] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (status !== "authenticated" || !pushSupported()) return;

    if (Notification.permission === "granted") {
      subscribeToPush().catch(() => {});
      return;
    }
    if (Notification.permission === "denied") return;

    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    if (dismissedAt && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS) return;

    const timer = setTimeout(() => {
      setVisible(true);
      trackEvent("push_prompt_shown");
    }, 6000);
    return () => clearTimeout(timer);
  }, [status]);

  // Not over the game: it would cover the question and steal a tap from the timer.
  if (!visible || pathname.startsWith("/play") || pathname.startsWith("/himalayan-trek")) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    trackEvent("push_prompt_dismissed");
    setVisible(false);
  };

  const enable = async () => {
    setAsking(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await subscribeToPush();
        trackEvent("push_prompt_accepted");
        setVisible(false);
      } else {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
        trackEvent("push_prompt_denied");
        setVisible(false);
      }
    } finally {
      setAsking(false);
    }
  };

  return (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:w-80 z-[65] rounded-2xl shadow-2xl overflow-hidden"
      style={{ background: "#0B1210", border: "1px solid rgba(255,255,255,0.1)", animation: "pushPromptIn 0.35s cubic-bezier(0.16,1,0.3,1)" }}
    >
      <div className="p-4 flex gap-3">
        <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "rgba(255,96,22,0.15)" }}>
          <Bell size={16} style={{ color: "#FF6016" }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-white">Don&apos;t miss the next drop</p>
          <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.55)" }}>
            Turn on notifications — new trips, treks, and spots opening up land straight on your phone. That trip you&apos;ll wish you knew about first.
          </p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={enable}
              disabled={asking}
              className="flex-1 py-2 rounded-lg text-xs font-bold text-white transition-all hover:opacity-90 disabled:opacity-60"
              style={{ background: "#FF6016" }}
            >
              {asking ? "One sec..." : "Turn On"}
            </button>
            <button
              onClick={dismiss}
              className="flex-1 py-2 rounded-lg text-xs font-semibold transition-colors"
              style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.6)" }}
            >
              Maybe Later
            </button>
          </div>
        </div>
        <button onClick={dismiss} aria-label="Close" className="flex-shrink-0 text-white/30 hover:text-white/60 transition-colors">
          <X size={14} />
        </button>
      </div>
      <style>{`
        @keyframes pushPromptIn {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

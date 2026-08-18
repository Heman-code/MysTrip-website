"use client";

import { useEffect, useState } from "react";
import { Bell, Send } from "lucide-react";

export default function NotificationsPanel() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number; total: number } | string | null>(null);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    fetch("/api/admin/push/send")
      .then((r) => r.json())
      .then((data) => {
        setSubscriberCount(data.subscriberCount ?? 0);
        setConfigured(data.configured !== false);
      })
      .catch(() => {});
  }, []);

  const send = async () => {
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, url: url.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setResult(data.error ?? "Something went wrong."); return; }
      setResult({ sent: data.sent, failed: data.failed, total: data.total });
      setTitle("");
      setBody("");
      setUrl("");
    } catch {
      setResult("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-gray-900" style={{ fontFamily: "'Clash Display', sans-serif" }}>
          Push Notifications
        </h2>
        <span className="text-xs text-gray-400">
          {subscriberCount === null ? "…" : `${subscriberCount} subscriber${subscriberCount === 1 ? "" : "s"}`}
        </span>
      </div>

      {!configured && (
        <div className="rounded-xl p-3.5 text-sm" style={{ background: "rgba(239,68,68,0.08)", color: "#b91c1c", border: "1px solid rgba(239,68,68,0.2)" }}>
          VAPID keys aren&apos;t set in this environment, so sends will fail here. Add <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code>, and <code>VAPID_SUBJECT</code> to this environment&apos;s env vars.
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. New trek just dropped 🏔️"
            maxLength={100}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border border-gray-200 focus:border-gray-400"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Message</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Spots are already filling up — go grab yours."
            maxLength={200}
            rows={3}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border border-gray-200 focus:border-gray-400 resize-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1.5">Link (optional)</label>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="/trips/hatni-kund-trek"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border border-gray-200 focus:border-gray-400"
          />
        </div>

        {result && (
          <div
            className="text-sm rounded-xl px-3.5 py-2.5"
            style={
              typeof result === "string"
                ? { background: "rgba(239,68,68,0.08)", color: "#b91c1c" }
                : { background: "rgba(16,185,129,0.08)", color: "#047857" }
            }
          >
            {typeof result === "string" ? result : `Sent to ${result.sent} of ${result.total} subscribers${result.failed ? ` (${result.failed} failed)` : ""}.`}
          </div>
        )}

        <button
          onClick={send}
          disabled={sending || !title.trim() || !body.trim()}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
          style={{ background: "#FF6016" }}
        >
          {sending ? (
            <>
              <Bell size={14} className="animate-pulse" /> Sending...
            </>
          ) : (
            <>
              <Send size={14} /> Send to All Subscribers
            </>
          )}
        </button>
      </div>
    </div>
  );
}

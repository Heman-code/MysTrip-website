"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CloudOff } from "lucide-react";

// Catches server/render errors below the root layout (e.g. the database
// being unreachable) so visitors keep the navbar/footer and get a way
// forward instead of the bare framework error screen.
export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4 py-24" style={{ background: "#F9F7F4" }}>
      <div className="rounded-full p-4 mb-5" style={{ background: "rgba(255,96,22,0.1)" }}>
        <CloudOff size={32} style={{ color: "#FF6016" }} />
      </div>
      <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: "#FF6016" }}>
        Hit a detour
      </p>
      <h1
        className="text-3xl sm:text-4xl font-bold text-gray-900 mb-3"
        style={{ fontFamily: "'Clash Display', sans-serif" }}
      >
        Something went wrong on our end.
      </h1>
      <p className="text-sm sm:text-base text-gray-500 max-w-md mb-8">
        We couldn&apos;t load this page right now. Give it another try in a moment — if it keeps happening, ping us on WhatsApp.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={() => unstable_retry()}
          className="px-6 py-3 rounded-full font-bold text-white text-sm transition-all hover:opacity-90"
          style={{ background: "#FF6016" }}
        >
          Try Again
        </button>
        <Link
          href="/"
          className="px-6 py-3 rounded-full font-bold text-sm transition-all hover:bg-gray-100"
          style={{ border: "1.5px solid #e5e7eb", color: "#374151" }}
        >
          Back to Home
        </Link>
      </div>
      {error.digest && <p className="mt-8 text-xs text-gray-400 font-mono">Ref: {error.digest}</p>}
    </div>
  );
}

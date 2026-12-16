"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicReview } from "@/lib/db/reviews";

// Real reviews only: approved reviews from travellers with a booking
// (lib/db/reviews.ts). The section hides itself until there's at least one.
function ReviewCard({ name, college, text, rating, trip, batch, delay }: PublicReview & { delay: number }) {
  const initial = name.charAt(0).toUpperCase();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0.2 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="flex flex-col shrink-0 w-[82%] xs:w-[74%] snap-center md:w-auto md:shrink rounded-2xl p-5 sm:p-7 transition-all duration-700"
      style={{
        background: "rgba(255,255,255,0.06)",
        border: "1px solid rgba(255,255,255,0.08)",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(40px)",
        transitionDelay: `${delay}ms`,
      }}
    >
      {/* Stars */}
      <div className="flex gap-1 mb-3 sm:mb-5">
        {Array.from({ length: rating }).map((_, i) => (
          <span key={i} className="text-base sm:text-lg" style={{ color: "#FFB001" }}>★</span>
        ))}
      </div>

      <p className="text-white/80 text-sm sm:text-base leading-relaxed flex-1">
        &ldquo;{text}&rdquo;
      </p>

      <div className="mt-4 sm:mt-6 pt-4 sm:pt-5 border-t" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
        <div className="flex items-center gap-3">
          {/* Avatar */}
          <div
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
            style={{ background: "#FF6016" }}
          >
            {initial}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-white text-sm truncate">{name}</p>
            <p className="text-xs mt-0.5 truncate" style={{ color: "rgba(255,255,255,0.55)" }}>{college}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
          <span className="text-xs font-semibold truncate" style={{ color: "#FFB001" }}>{trip}</span>
          <span className="text-xs flex-shrink-0" style={{ color: "rgba(255,255,255,0.55)" }}>{batch}</span>
        </div>
      </div>
    </div>
  );
}

export default function TestimonialsSection({ reviews }: { reviews: PublicReview[] }) {
  const headingRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0.2 }
    );
    if (headingRef.current) observer.observe(headingRef.current);
    return () => observer.disconnect();
  }, []);

  if (reviews.length === 0) return null;
  return (
    <section className="py-12 sm:py-20 lg:py-24" style={{ background: "#01180F" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        <div
          ref={headingRef}
          className="mb-6 sm:mb-14 transition-all duration-700"
          style={{ opacity: visible ? 1 : 0, transform: visible ? "translateY(0)" : "translateY(24px)" }}
        >
          <div className="flex items-center gap-2 mb-3 sm:mb-4 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full"
              style={{ background: "rgba(255,176,1,0.12)", color: "#FFB001", border: "1px solid rgba(255,176,1,0.3)" }}
            >
              0 Fake Reviews
            </span>
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest" style={{ color: "rgba(255,176,1,0.6)" }}>
              Verified travellers only
            </span>
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end gap-3 lg:gap-16">
            <h2
              className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white leading-tight"
              style={{ fontFamily: "'Clash Display', sans-serif" }}
            >
              Some people collect things.
              <br />
              <span style={{ color: "#FF6016" }}>We collect these.</span>
            </h2>
            <p className="text-white/40 max-w-sm text-sm sm:text-base leading-relaxed lg:mb-1">
              Only registered travellers who actually completed a trip with us can post a review —
              checked against real bookings. No exceptions, no paid posts.
            </p>
          </div>
        </div>

        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-3 scrollbar-none md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:mx-0 md:px-0 md:pb-0">
          {reviews.slice(0, 3).map((t, i) => (
            <ReviewCard key={t.id} {...t} delay={i * 120} />
          ))}
        </div>

      </div>
    </section>
  );
}

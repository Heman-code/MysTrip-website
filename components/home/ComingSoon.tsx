import Image from "next/image";
import { Bus, CalendarDays, Mountain } from "lucide-react";

// Teasers for announcements that don't have a bookable trip yet. Shown on the
// homepage and the /trips page. Remove a card once its trip goes live.
export default function ComingSoon({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";

  return (
    <section className={dark ? "py-10 sm:py-14" : "py-10 sm:py-16 bg-[#FFF8F1]"}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-xs sm:text-sm font-bold uppercase tracking-widest mb-2 sm:mb-3" style={{ color: "#FF6016" }}>
          Coming soon
        </p>
        <h2
          className={`text-2xl sm:text-4xl font-bold leading-tight mb-6 sm:mb-10 ${dark ? "text-white" : "text-gray-900"}`}
          style={{ fontFamily: "'Clash Display', sans-serif" }}
        >
          The even semester is loading.
        </h2>

        <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
          {/* Annual Himalayan trek: Kuari Pass + Pangarchulla Peak */}
          <div className="relative rounded-2xl overflow-hidden min-h-[240px] sm:min-h-[300px] flex items-end">
            <Image
              src="/trips/gallery-kedarkantha-peaks-2.webp"
              alt="Snow-covered Himalayan peaks"
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
            <div className="relative p-5 sm:p-7">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full text-white mb-3" style={{ background: "#01574A" }}>
                <Mountain size={13} /> REGISTRATIONS OPENING SOON
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white leading-tight" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                Annual Himalayan Trek: Kuari Pass + Pangarchulla Peak
              </h3>
              <p className="text-sm text-white/70 mt-1.5 sm:mt-2 leading-relaxed">
                Snow, summits and the whole tribe in the Garhwal Himalaya. Dates and details dropping soon.
              </p>
            </div>
          </div>

          {/* Post-midterm trip: Manali */}
          <div
            className="relative rounded-2xl overflow-hidden p-5 sm:p-7 flex flex-col justify-end min-h-[240px] sm:min-h-[300px]"
            style={{ background: "linear-gradient(160deg, #0B1210 0%, #01574A 100%)" }}
          >
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 flex items-center justify-center mb-auto">
              <Bus className="text-white" size={24} />
            </div>
            <span className="self-start text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full bg-white/15 text-white mt-6 mb-3">
              POST-MIDTERM TRIP
            </span>
            <h3 className="text-xl sm:text-2xl font-bold text-white" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              Manali
            </h3>
            <p className="text-sm text-white/75 mt-1.5 sm:mt-2 leading-relaxed">
              Mid-terms end, the bus leaves for the mountains. Dates and details coming soon.
            </p>
          </div>

          {/* Even semester calendar */}
          <div
            className="rounded-2xl p-5 sm:p-7 flex flex-col justify-end min-h-[240px] sm:min-h-[300px]"
            style={{ background: "linear-gradient(135deg, #FF6016 0%, #FFB001 100%)" }}
          >
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/20 flex items-center justify-center mb-auto">
              <CalendarDays className="text-white" size={24} />
            </div>
            <span className="self-start text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full bg-white/25 text-white mt-6 mb-3">
              JANUARY – MAY 2027
            </span>
            <h3 className="text-xl sm:text-2xl font-bold text-white" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              Even Semester Calendar
            </h3>
            <p className="text-sm text-white/85 mt-1.5 sm:mt-2 leading-relaxed">
              Treks and weekend escapes, all planned around your semester. Full calendar coming soon.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

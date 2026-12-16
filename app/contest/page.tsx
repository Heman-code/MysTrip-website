import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, Flame, Gamepad2, MoonStar, Trophy, Users } from "lucide-react";
import ContestSection from "@/components/contest/ContestSection";
import ContestClosed from "@/components/contest/ContestClosed";

export const metadata: Metadata = {
  title: "Last Trip Standing · Win a free Udaipur trip",
  description:
    "MysTrip's New Year contest: a 10-minute zombie survival game you play with 2–4 friends. Free to play, 14–31 December. Win a free Udaipur Kite Festival trip. Not everyone makes it to 2027.",
  alternates: { canonical: "https://www.mystrip.in/contest" },
  openGraph: {
    title: "Win a free Udaipur trip · Last Trip Standing",
    description: "10 minutes. Bring your squad. Not everyone makes it to 2027.",
    url: "https://www.mystrip.in/contest",
    images: [{ url: "/og/contest.png", width: 1200, height: 630, alt: "Win a free trip to Udaipur. Last Trip Standing, MysTrip's New Year contest." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Win a free Udaipur trip · Last Trip Standing",
    description: "10 minutes. Bring your squad. Not everyone makes it to 2027.",
    images: ["/og/contest.png"],
  },
};

const STEPS = [
  { icon: Gamepad2, title: "Try it now", body: "Play the first scene on your phone. No sign-up, 30 seconds." },
  { icon: Users, title: "Make your squad", body: "Sign in, create a squad and send the code to 1–3 friends on WhatsApp." },
  { icon: MoonStar, title: "Survive the night", body: "Seven chapters, three hearts, 15 seconds per decision. Everyone plays on their own phone, on their own time." },
  { icon: Flame, title: "The Campfire Council", body: "One of you might have been bitten and kept quiet. At sunrise your squad decides who to trust." },
  { icon: Trophy, title: "The draw", body: "On 1 January we pick the winners live on Instagram." },
];

const PRIZES = [
  { who: "1st squad drawn", top: "Free Udaipur Kite Festival trip", topNote: "for one member, picked from chits", rest: "₹1,000 off for everyone else in the squad who's still in the draw" },
  { who: "2nd squad drawn", top: "50% off the Udaipur trip", topNote: "for one member", rest: "₹1,000 off for everyone else" },
  { who: "3rd squad drawn", top: "₹1,000 off", topNote: "for one member", rest: "₹200 off for everyone else" },
  { who: "Everyone who finishes", top: "₹100 off", topNote: "your next MysTrip, automatically", rest: "" },
];

const FAQ = [
  { q: "Who can play?", a: "Anyone. Prizes are for MUJ students: add your registration number before you play, and winners show their college ID." },
  { q: "Does it cost anything?", a: "No. The game is free, and so are the prizes." },
  { q: "How long does it take?", a: "About 10 minutes. You play on your own time, any time until 31 December, 11:59 PM." },
  { q: "Does my whole squad need to be online together?", a: "No. Once the squad starts, everyone plays on their own phone whenever they like. The Council waits for everyone." },
  { q: "What if I die in the story?", a: "You still finish, and you stay in the draw. Being voted out at the Council, or getting caught lying, is what takes you out." },
  { q: "Can I play more than once?", a: "Yes, with different squads. Your first 5 finished squads count for the draw." },
  { q: "How do I get more chances?", a: "Each finished squad gets 1 entry, plus 1 for every member who shares the squad card on their Instagram story and tags @mystrip.in (up to +4)." },
];

export default function ContestPage() {
  return (
    <>
      <ContestClosed />
      <div className="pt-16" style={{ background: "#03070A" }}>
        <ContestSection place="contest" heading="h1" />
      </div>

      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "#FF6016" }}>How it works</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900" style={{ fontFamily: "'Clash Display', sans-serif" }}>From 2:13 AM to sunrise.</h2>
          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="p-5 rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="flex items-center justify-between">
                  <Icon size={20} style={{ color: "#FF6016" }} />
                  <span className="text-xs font-bold text-gray-300">0{i + 1}</span>
                </div>
                <p className="mt-4 font-bold text-gray-900">{title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-500">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-20 px-4 sm:px-6 lg:px-8" style={{ background: "#0B1210" }}>
        <div className="max-w-5xl mx-auto text-white">
          <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "#FF6016" }}>What you can win</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>Three squads get drawn. Everyone who finishes wins something.</h2>
          <div className="mt-10 grid sm:grid-cols-2 gap-4">
            {PRIZES.map((p, i) => (
              <div key={p.who} className="p-6 rounded-2xl" style={{
                background: i === 0 ? "linear-gradient(135deg, rgba(255,96,22,0.18), rgba(255,96,22,0.04))" : "rgba(255,255,255,0.04)",
                border: `1px solid ${i === 0 ? "rgba(255,96,22,0.4)" : "rgba(255,255,255,0.08)"}`,
              }}>
                <p className="text-xs font-bold uppercase tracking-widest text-white/45">{p.who}</p>
                <p className="mt-3 text-xl font-bold">{p.top}</p>
                <p className="text-sm text-white/55">{p.topNote}</p>
                {p.rest && <p className="mt-3 pt-3 text-sm text-white/70 border-t border-white/10">{p.rest}</p>}
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-white/50 flex items-start gap-2">
            <Camera size={16} className="shrink-0 mt-0.5" />
            Share your squad card on your Instagram story and tag @mystrip.in for an extra entry. One prize per person; coupons can&apos;t be combined.
          </p>
          <p className="mt-2 text-sm text-white/50">
            Full contest rules: <Link href="/terms#contest" className="underline underline-offset-2 text-white/80 hover:text-white">Terms, section 12</Link>.
          </p>
        </div>
      </section>

      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "#FF6016" }}>Questions</p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-gray-900" style={{ fontFamily: "'Clash Display', sans-serif" }}>Before you wake up at 2:13 AM.</h2>
          <div className="mt-8 divide-y divide-gray-100 border-y border-gray-100">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex items-center justify-between cursor-pointer list-none font-semibold text-gray-900">
                  {f.q}
                  <span className="ml-4 text-xl text-gray-300 group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-gray-500">{f.a}</p>
              </details>
            ))}
          </div>

          <div className="mt-14 p-8 rounded-3xl text-center text-white" style={{ background: "#0B1210" }}>
            <p className="text-2xl sm:text-3xl font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>Not everyone makes it to 2027.</p>
            <p className="mt-2 text-white/55">Will your squad?</p>
            <Link href="/play" className="mt-6 inline-flex items-center gap-2 px-7 py-4 rounded-full font-bold text-white" style={{ background: "#FF6016" }}>
              Play now, it&apos;s free <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

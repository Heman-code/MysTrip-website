import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How MysTrip collects, uses, and protects your information.",
  alternates: { canonical: "https://www.mystrip.in/privacy" },
};

const sections = [
  {
    title: "1. What we collect",
    body: [
      "When you create an account: your name, college email, phone number, and college (optional).",
      "When you register for a trip: your WhatsApp number, a guardian's contact number, your college registration number, a screenshot of your UPI payment, and a referral or coupon code if you have one.",
      "When you register for the Annual Himalayan Trek, also: your year and course, date of birth, gender, blood group, your parent or guardian's name, your trekking experience and fitness, any medical conditions, medicines or allergies you tell us about, and the gear you'd like us to arrange.",
      "If you sign in with Google: your name, email address and profile photo from your Google account. We don't get your Google password or anything else in your Google account. If you already have a MysTrip account with the same email, Google signs you into that account.",
      "If you play Last Trip Standing (our New Year contest): your WhatsApp number, and, if you're an MUJ student, your year, branch and college registration number. Your answers and squad results are stored so the game works and the prize draw can be checked. If you claim the Instagram share bonus, the Instagram handle you give us.",
      "If you turn on notifications: a push subscription from your browser (a technical address your browser gives us), so we can send you trip updates. You can turn it off any time in your browser settings.",
      "If you arrive through a MysTrip ambassador's link: which ambassador sent you, so they get credit if you book.",
      "Automatically: basic technical data like IP address and browser type, used only for security (e.g. rate-limiting login attempts) and not for tracking or advertising.",
    ],
  },
  {
    title: "2. How we use it",
    body: [
      "To create and secure your account, and to confirm your seat on a trip.",
      "Your guardian's number is collected specifically for emergency contact purposes during treks and multi-day trips — we don't use it for anything else.",
      "Himalayan trek health details are used only to decide whether the trek is safe for you and to look after you on it. MysTrip's admins see them, and we share what's needed with your trek leaders and, in an emergency, with medical staff. The rest is used for permits, stays, tents and gear.",
      "Your WhatsApp number is used to add you to the trip group and send logistics updates (departure times, meeting points, changes).",
      "Last Trip Standing: your squad sees your name and how you played. They never see your WhatsApp number or registration number. Your WhatsApp number is used only to contact you if you win. Your registration number is used only to check that a prize winner is an MUJ student (winners show their college ID), and to make sure each student has one account. If you claim the Instagram share bonus, a MysTrip admin checks the handle you give us.",
      "Payment screenshots are used only to manually verify that a UPI transfer was completed, by a MysTrip admin, before confirming your seat.",
    ],
  },
  {
    title: "3. Payment information",
    body: [
      "MysTrip does not process card or bank details directly. Payments are made via UPI to our published UPI ID, and you upload a screenshot as proof — that's it. We never ask for your UPI PIN, OTP, or banking password, and you should never share these with anyone claiming to be from MysTrip.",
    ],
  },
  {
    title: "4. Who we share it with",
    body: [
      "We don't sell your data. It's shared only where necessary to run the service: our hosting provider (Cloudflare), our database provider (Neon), a rate-limiting service that briefly counts requests to stop abuse (Upstash), our email provider (to send account and password-reset emails), and, if you turn on notifications, your browser's own push service, which delivers them.",
      "Trip photos/reels shot by our crew during trips may be used on MysTrip's or Sundarone Tribe's Instagram and marketing. If you'd rather not be featured, just tell a crew lead on the day.",
    ],
  },
  {
    title: "5. Data security",
    body: [
      "Passwords are hashed (never stored in plain text). Password reset links are single-use and expire after one hour. Access to admin tools (user lists, payment screenshots) is restricted to MysTrip's own team.",
    ],
  },
  {
    title: "6. Your rights",
    body: [
      "You can ask us to show you what data we hold on you, correct it, or delete your account entirely, by emailing us at team@mystrip.in. We'll respond within a reasonable time.",
    ],
  },
  {
    title: "7. Cookies",
    body: [
      "An essential cookie keeps you logged in.",
      "If you arrive through an ambassador's link, a referral cookie (mystrip_ref) remembers who sent you for 30 days.",
      "Your browser also stores a few small preferences on your device, like whether you closed a pop-up or turned the game's sound on. They never leave your device.",
      "We don't use advertising or third-party tracking cookies.",
    ],
  },
  {
    title: "8. Changes to this policy",
    body: [
      "If this policy changes in a meaningful way, we'll update this page and, where appropriate, let you know directly.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div style={{ background: "#F9F7F4" }} className="min-h-screen">
      <section className="pt-24 pb-14 sm:pt-28 sm:pb-16" style={{ background: "#0B1210" }}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: "#FF6016" }}>
            Legal
          </p>
          <h1
            className="text-3xl sm:text-5xl font-bold text-white leading-tight"
            style={{ fontFamily: "'Clash Display', sans-serif", letterSpacing: "-0.02em" }}
          >
            Privacy Policy
          </h1>
          <p className="mt-3 text-sm sm:text-base text-white/50 max-w-lg">
            Last updated December 2026. Plain-language version — if anything&apos;s unclear, just ask.
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        {sections.map((s) => (
          <div key={s.title} className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              {s.title}
            </h2>
            <div className="space-y-3">
              {s.body.map((p) => (
                <p key={p} className="text-sm sm:text-base text-gray-600 leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
          </div>
        ))}

        <div className="rounded-2xl p-6 sm:p-8 text-center" style={{ background: "#01574A" }}>
          <p className="text-white font-bold mb-1" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Questions about your data?
          </p>
          <p className="text-white/60 text-sm mb-5">We&apos;re a small team — email goes straight to us.</p>
          <a
            href="mailto:team@mystrip.in"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all hover:opacity-90"
            style={{ background: "#FF6016", color: "#fff" }}
          >
            team@mystrip.in
          </a>
        </div>

        <p className="text-center text-sm text-gray-400">
          <Link href="/terms" className="font-semibold hover:underline" style={{ color: "#FF6016" }}>
            Read our Terms →
          </Link>
        </p>
      </div>
    </div>
  );
}

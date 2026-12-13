import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms that cover booking and joining a MysTrip trip.",
  alternates: { canonical: "https://www.mystrip.in/terms" },
};

const sections = [
  {
    title: "1. Who this covers",
    body: [
      "These terms apply to anyone who creates a MysTrip account or registers for a MysTrip or Sundarone Tribe trip. Sundarone Tribe is a project run by MysTrip, exclusively for Sundarone Hostel residents — same rules, same team behind it.",
    ],
  },
  {
    title: "2. Your account",
    body: [
      "You need an account to register for any trip. Keep your login details to yourself, and give us accurate information — especially your WhatsApp number and guardian's number, since that's how we reach you and your emergency contact if something comes up on a trip.",
    ],
  },
  {
    title: "3. Booking & payment",
    body: [
      "Trips are paid for via UPI. After paying, you upload a screenshot as proof, and our team manually verifies it and confirms your seat — usually within 24 hours. Your seat isn't guaranteed until you get that confirmation, and spots are limited on every trip.",
    ],
  },
  {
    title: "4. Cancellation & refunds",
    body: [
      "All treks and trips are non-refundable. Once we've locked in vehicles, stays, guides, and permits, that money's already out working for the trip — so there's no cash back, on anything, for any reason.",
      "Miss a trek or can't make it? You're still one of us. Just pay a ₹150 confirmation fee and you're straight onto the next batch — everything you already paid carries over as payment for that trip. No extra charges, no re-verification headache. It just can't be refunded, purely because of how trek logistics are booked.",
      "Can't make a trip or event? Hand your spot to a friend — no fee, no fuss. Message us on WhatsApp with their details and we'll make the swap.",
      "The one time you get 100% of your money back: if MysTrip is the one cancelling or rescheduling the trip or event. That's on us, so it's on us to make it right.",
    ],
  },
  {
    title: "5. On the trip",
    body: [
      "A few non-negotiables so everyone has a great day:",
      "Zero tolerance for smoking, alcohol, or any drugs — before, during, or after group activities, anywhere on the trip. No exceptions, no warnings. Caught doing any of the above and you're off the trip on the spot, getting home at your own cost, with no refund. This one's non-negotiable because everyone else's safety rides on it.",
      "Carry a valid student/college ID. If a monument counter won't accept it, you cover any price difference yourself, on the spot.",
      "Stick with the group and your crew lead at every stop — buses and vehicles leave on schedule, with or without stragglers.",
      "Don't wander off solo. Tell a crew lead before you step away from the group.",
      "Respect monument rules and dress codes, especially at temples — we're guests there.",
      "Your belongings — phone, wallet, everything — are your own responsibility.",
      "Cameras roll on every trip — see our Photos, content & media rights section below for how that works.",
      "Repeated rule-breaking on anything else gets you sent home from the trip, with no refund. We'd rather that never happen, so let's not get there.",
    ],
  },
  {
    title: "6. Zero tolerance: harassment & safety",
    body: [
      "MysTrip is a zero-tolerance zone for harassment — sexual, physical, or mental. No comments, jokes, touching, or behavior that makes anyone uncomfortable. Full stop.",
      "Women's safety isn't a checkbox for us — it's something we build every trip around, from who leads the crew to how groups are structured.",
      "Anyone found harassing another participant, a crew member, or anyone we work with is removed from the trip immediately, at their own cost, with no refund — and isn't welcome on a future MysTrip trip.",
      "See or experience something that's not okay? Tell a crew lead on the spot, or message us directly on WhatsApp — during the trip or after. We take every report seriously and act on it fast.",
    ],
  },
  {
    title: "7. Treks & physical activity",
    body: [
      "Treks involve early starts, uneven terrain, and real physical effort. Let us know about any medical condition that could affect your safety before you register, and carry enough water and basic essentials as listed on the trip page.",
      "Outdoor adventure carries real risk — weather, terrain, wildlife, water bodies, the occasional stubborn boulder. By registering, you're telling us you're fit for the trip's difficulty level and taking that risk on knowingly. We plan every trek carefully and train our crew for it, but we can't promise a risk-free mountain — that's kind of the point of going.",
      "MysTrip and its crew aren't liable for injury, loss, or damage on a trip, except where it's caused by our own negligence.",
    ],
  },
  {
    title: "8. Photos, content & media rights",
    body: [
      "By joining a MysTrip or Sundarone Tribe trip, you're giving us permission to shoot photos and videos of you and use them across our content — Instagram, website, documentaries, whatever we're building next. That's part of how future trips get planned and found.",
      "Not feeling the camera on a given day? Tell a crew lead and we'll leave you out of the frame where we can.",
      "Anything you personally shoot on your own phone — photos, reels, footage — is yours to keep and share with friends and family. It's not yours to sell. You can't license, sell, or hand it off to another travel agency, brand, or commercial project without our written okay.",
      "Joining as a content creator or media partner? Same rule, no exceptions: content shot on a MysTrip trip stays out of other travel agencies' hands and off commercial deals unless we've agreed to it with you in writing first.",
    ],
  },
  {
    title: "9. Changes on our end",
    body: [
      "Occasionally a trip may be postponed or, rarely, cancelled — due to weather, low registrations, or circumstances outside our control. If that happens, it's 100% on us: full refund, no questions asked, or move to another batch if you'd rather keep the plan than the money.",
    ],
  },
  {
    title: "10. Governing law",
    body: [
      "These terms are governed by the laws of India. Any dispute is subject to the jurisdiction of the courts in Jaipur, Rajasthan.",
    ],
  },
  {
    title: "11. Changes to these terms",
    body: [
      "We may update these terms as MysTrip grows. Meaningful changes will be reflected here with an updated date.",
    ],
  },
];

export default function TermsPage() {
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
            Terms
          </h1>
          <p className="mt-3 text-sm sm:text-base text-white/50 max-w-lg">
            Last updated July 2026. The rules that keep every trip running smoothly.
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        {sections.map((s) => (
          <div key={s.title} className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4" style={{ fontFamily: "'Clash Display', sans-serif" }}>
              {s.title}
            </h2>
            <div className="space-y-2.5">
              {s.body.map((p) => (
                <p key={p} className="text-sm sm:text-base text-gray-600 leading-relaxed flex items-start gap-2.5">
                  <span className="mt-2 w-1 h-1 rounded-full flex-shrink-0" style={{ background: "#FF6016" }} />
                  {p}
                </p>
              ))}
            </div>
          </div>
        ))}

        <div className="rounded-2xl p-6 sm:p-8 text-center" style={{ background: "#01574A" }}>
          <p className="text-white font-bold mb-1" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Questions before you book?
          </p>
          <p className="text-white/60 text-sm mb-5">Talk to a host before you apply.</p>
          <a
            href="https://wa.me/918822068322"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all hover:opacity-90"
            style={{ background: "#25D366", color: "#fff" }}
          >
            WhatsApp Us
          </a>
        </div>

        <p className="text-center text-sm text-gray-400">
          <Link href="/privacy" className="font-semibold hover:underline" style={{ color: "#FF6016" }}>
            Read our Privacy Policy →
          </Link>
        </p>
      </div>
    </div>
  );
}

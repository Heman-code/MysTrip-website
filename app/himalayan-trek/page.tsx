import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, Check, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { TREK, WHATSAPP_URL } from "@/lib/trek/trek";
import Route from "./Route";
import TrekRegister from "./TrekRegister";

// Link-only: shared with the 15 selected trekkers, so it's kept out of search,
// the sitemap and the navigation. The page itself is pre-built; everything
// personal loads from /api/trek after sign-in.
export const metadata: Metadata = {
  title: "Annual Himalayan Trek: Kuari Pass + Pangarchulla Peak",
  description: "Registration for the selected 15. 22 to 28 January 2027, from Manipal University Jaipur.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "You're in. 15 people, one summit, one 2 AM alarm.",
    description: "MysTrip Annual Himalayan Trek: Kuari Pass + Pangarchulla Peak, 22 to 28 January 2027. Lock your spot.",
    url: `https://www.mystrip.in${TREK.path}`,
    images: [{ url: "/trips/hero-kedarkantha-blizzard-2.webp", width: 1920, height: 1440, alt: "A MysTrip trekker in a red jacket facing a snowstorm" }],
  },
};

const FACTS: [string, string][] = [
  ["22–28 January", "7 days, 6 nights"],
  ["About 15,000 ft", "Pangarchulla summit"],
  ["Moderate to difficult", "Winter trek, snow likely"],
  [formatCurrency(TREK.price), "Per person, from MUJ"],
];

const DAYS: { date: string; title: string; stats: string[]; body: string; night: string; summit?: boolean }[] = [
  {
    date: "Fri 22 Jan", title: "Jaipur to Rishikesh", stats: ["By road"],
    body: "We leave Manipal University Jaipur early in the morning, half asleep, with one person already fighting for the aux. By night we're in Rishikesh. Eat well, sleep early.",
    night: "Rishikesh",
  },
  {
    date: "Sat 23 Jan", title: "Rishikesh to Karchi village", stats: ["255 km drive", "About 11 hours"],
    body: "Another early start, and the hills turn into actual mountains. At Karchi we take a slow walk around the village so our bodies get used to the height. Phones down, chai up.",
    night: "homestay in Karchi",
  },
  {
    date: "Sun 24 Jan", title: "Karchi to Khullara base camp", stats: ["5–6 km", "5–6 hours"],
    body: "Boots on. We climb through pine, golden oak and hazelnut forest and open meadows, with a packed lunch on the trail. Look out for Dronagiri (7,066 m), Hathi–Ghodi and Kamet.",
    night: "tents at Khullara",
  },
  {
    date: "Mon 25 Jan", title: "Kuari Pass and back", stats: ["7 km round trip", "12,516 ft"],
    body: "An early push to Kuari Pass on the old Curzon Trail, then back to Khullara for lunch. After that, your only job is to rest, because the alarm goes off at 1 AM. Yes, AM.",
    night: "tents at Khullara",
  },
  {
    date: "Tue 26 Jan", title: "Summit day: Pangarchulla Peak", stats: ["2 AM start", "About 13 km round trip", "7–8 hours"], summit: true,
    body: "This is the one you'll be telling people about. Republic Day, headlamps on, climbing in the dark towards a 360° view of the Greater Himalaya, then come back down to Khullara for lunch and a very well-earned rest. It's the hardest day of the trip, and we won't pretend otherwise.",
    night: "tents at Khullara",
  },
  {
    date: "Wed 27 Jan", title: "Khullara back to Karchi", stats: ["5–6 km", "5–6 hours"],
    body: "One last walk through the meadows and pine forest, downhill this time. Then a real roof, warm food and an evening of retelling the summit story.",
    night: "homestay in Karchi",
  },
  {
    date: "Thu 28 Jan", title: "Karchi to Jaipur", stats: ["About 20 hours by road"],
    body: "The long drive home to Manipal University Jaipur, with sore legs and a group chat that won't shut up. We leave Karchi early and should reach campus in the early hours of Friday 29 January, depending on the roads. Keep that morning free.",
    night: "on the road",
  },
];

const INCLUDED = [
  "Travel from MUJ to Karchi and back, as a group",
  "All 6 nights: 1 in Rishikesh, 2 at a homestay in Karchi, 3 in tents at Khullara",
  "All vegetarian meals from evening tea on 23 January to dinner on 27 January (menu below)",
  "Local trek guide and trek leader",
  "Trekking and forest permits",
  "Microspikes and gaiters for the snow",
];
const NOT_INCLUDED = [
  "Rental gear: shoes, poles, jacket, trek pants and so on",
  "Meals on the road and in Rishikesh, and anything extra you order",
  "Room heaters at the stays (paid directly to the host)",
  "Travel insurance, porters, tips and personal expenses",
  "Extra costs forced by snow, landslides, roadblocks or other events outside our control, such as a 4x4 or snow-chain vehicle or an extra night",
];

// From the trek guide's menu; their Day 1 is the evening we reach Karchi.
const MEALS = ["Breakfast", "Lunch", "Snacks", "Dinner"];
const MENU: { date: string; place: string; meals: (string | null)[] }[] = [
  { date: "Sat 23 Jan", place: "Karchi", meals: [null, null, "Tea and biscuits", "Roti, paneer sabzi, dal tadka, rice, custard"] },
  { date: "Sun 24 Jan", place: "Trek to Khullara", meals: ["Aloo paratha, achar, chai", "Kadhi chawal, papad", "Chips, soup, chai", "Mixed veg, dal, roti, rice, sewaiyan"] },
  { date: "Mon 25 Jan", place: "Kuari Pass", meals: ["Upma, daliya, tea or black tea", "Veg pulao, papad, achar", "Chowmein or Maggi, soup, tea", "Roti, baingan bharta, dal, rice, rasgulla"] },
  { date: "Tue 26 Jan", place: "Summit day", meals: ["Poha, daliya, tea", "Rajma chawal, papad, achar, salad", "Samosa or pakode, tea", "Roti, aloo matar or badi, dal, rice, kheer"] },
  { date: "Wed 27 Jan", place: "Back to Karchi", meals: ["Aloo jhol, puri, tea", "Lobia dal, rice, papad, achar", "Popcorn, chai", "Roti, bhindi sabzi, dal, rice, phirni"] },
];

const PACK: [string, string[]][] = [
  ["Head", ["Sun cap", "Balaclava", "Fleece or woollen cap", "Sunglasses (snow glare is harsh)"]],
  ["Upper body", ["Thermals", "Full-sleeve trek T-shirts", "Woollen sweater and fleece", "Padded jacket, windproof and waterproof", "Waterproof gloves"]],
  ["Legs and feet", ["Thermals and trek pants", "Waterproof trekking shoes, already broken in", "Regular socks and heavy woollen socks"]],
  ["Don't forget", ["Original government photo ID and college ID", "Your own medicines", "Headlamp or torch with spare batteries", "Water bottle, sunscreen and lip balm"]],
];

const TERMS: [string, string[]][] = [
  ["Payment", [
    `The trek costs ${formatCurrency(TREK.price)} per person. Discounts, coupons and referral codes don't apply.`,
    `Pay in full, or pay ${formatCurrency(TREK.deposit)} to book your spot and the remaining ${formatCurrency(TREK.balance)} before 17 January 2027.`,
    "Your spot is confirmed only when our team has checked your payment. If the balance isn't in on time, we may offer your spot to someone else.",
  ]],
  ["Cancellation", [
    "Payments are non-refundable, because vehicles, stays, guides and permits are booked ahead in your name.",
    "Can't make it? You can hand your spot to a friend. They'll need to be approved by us and complete this same form.",
    "If MysTrip cancels or reschedules the trek, you get 100% back.",
    "If we've set off and weather, health or safety means turning back or missing the summit, that isn't a cancellation and there's no refund.",
  ]],
  ["Health and fitness", [
    "You must tell us about every medical condition, recent injury, allergy and medicine. Hiding one puts the whole group at risk, and we may take you off the trek without a refund.",
    "If your health changes after registering, tell us before we leave.",
    "The trek leader can stop you from climbing higher, or send you down, if you're unwell. The cost of an evacuation or hospital treatment is yours, so we recommend insurance that covers high-altitude trekking.",
  ]],
  ["On the mountain", [
    "The trek leader's word is final on route, pace, timing and turning back. The summit depends on snow, weather and the group, and is never guaranteed.",
    "No smoking, alcohol or drugs before, during or after any activity. Breaking this ends your trip on the spot, at your own cost.",
    "Stay with the group. Never step away without telling a crew lead.",
    "Zero tolerance for harassment of any kind.",
    "Carry your waste back. Look after your own belongings, and return rented gear in the condition you got it.",
  ]],
  ["Risk", [
    "High-altitude winter trekking can cause altitude sickness, frostbite, injury and, rarely, death. By registering, you accept those risks.",
    "MysTrip and its crew aren't liable for injury, loss or damage, except where it's caused by our own negligence.",
  ]],
];

const h2 = "text-3xl sm:text-4xl font-bold leading-tight";

export default function HimalayanTrekPage() {
  return (
    <div style={{ background: "#0B1210" }} className="text-white">
      {/* Hero */}
      <section className="relative min-h-[92svh] flex items-end overflow-hidden">
        <Image src="/trips/hero-kedarkantha-blizzard-2.webp" alt="A MysTrip trekker in a red jacket facing a snowstorm on the Kedarkantha trek" fill priority sizes="100vw" className="object-cover object-[50%_30%]" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(to top, #0B1210 4%, rgba(11,18,16,0.78) 38%, rgba(11,18,16,0.25) 75%, rgba(11,18,16,0.55) 100%)" }} />
        <div className="relative w-full max-w-5xl mx-auto px-4 sm:px-6 pt-32 pb-12 sm:pb-16">
          <p className="text-sm font-semibold mb-4" style={{ color: "#FFB001" }}>MysTrip Annual Himalayan Trek 2027</p>
          <h1 className="text-5xl sm:text-7xl font-bold leading-[0.98]" style={{ letterSpacing: "-0.03em" }}>
            15 strangers.<br />One summit.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-white/80 max-w-xl leading-relaxed">
            Okay, we found your people. You&apos;re one of the 15 going up Kuari Pass, then Pangarchulla Peak at 2 AM on Republic Day. We did the planning. You do the showing up.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#register" className="inline-flex items-center gap-2 px-7 py-4 rounded-full font-bold text-sm transition-opacity hover:opacity-90" style={{ background: "#FF6016" }}>
              I&apos;m in, lock my spot <ArrowDown size={16} />
            </a>
            <a href="#route" className="inline-flex items-center px-7 py-4 rounded-full font-semibold text-sm border border-white/30 hover:bg-white/10 transition-colors">Show me the plan</a>
          </div>
          <dl className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5 pt-6 border-t border-white/15">
            {FACTS.map(([big, small]) => (
              <div key={big} className="flex flex-col-reverse justify-end">
                <dt className="text-xs sm:text-sm text-white/60 mt-0.5">{small}</dt>
                <dd className="text-base sm:text-lg font-bold" style={{ fontFamily: "'Clash Display', sans-serif" }}>{big}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* About + route */}
      <section id="route" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-16">
        <h2 className={`${h2} max-w-2xl`}>You start at the MUJ gate. You end up at 15,000 feet.</h2>
        <p className="mt-4 text-white/70 max-w-2xl leading-relaxed">
          Pangarchulla stands above Joshimath in Chamoli, Uttarakhand, in Nanda Devi country. The trail climbs from a small village through oak forest and snow meadows
          to Kuari Pass, then up a steep, rocky ridge to the peak. It&apos;s hard. It&apos;s cold. Your legs will have opinions. And if the weather&apos;s kind, you&apos;ll watch the sun come up over the Himalaya with 14 people who get it.
        </p>
        <Route />
        <ol className="mt-4 sm:mt-8">
          {DAYS.map((d, i) => (
            <li key={d.date} className="grid sm:grid-cols-[150px_1fr] gap-x-8 gap-y-2 py-7 border-t border-white/10">
              <div className="flex sm:block items-baseline gap-3">
                <p className="text-lg font-bold" style={{ fontFamily: "'Clash Display', sans-serif", color: d.summit ? "#FFB001" : "#FF6016" }}>Day {i + 1}</p>
                <p className="text-sm text-white/60">{d.date}</p>
              </div>
              <div>
                <h3 className="text-xl font-bold">{d.title}</h3>
                <p className="mt-1.5 text-sm font-semibold text-white/80">{d.stats.join("  ·  ")}</p>
                <p className="mt-2 text-white/70 leading-relaxed max-w-2xl">{d.body}</p>
                <p className="mt-2.5 text-sm text-white/55">Night: {d.night}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-sm text-white/55 border-t border-white/10 pt-5">Distances and timings are approximate. The plan can change with snow, weather and road conditions.</p>
      </section>

      {/* Included */}
      <section style={{ background: "#FFEFDD" }} className="text-gray-900">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <h2 className={h2}>What your {formatCurrency(TREK.price)} gets you</h2>
          <div className="mt-8 grid md:grid-cols-2 gap-10">
            <div>
              <h3 className="font-bold mb-4" style={{ color: "#01574A" }}>Included</h3>
              <ul className="space-y-3">{INCLUDED.map((t) => <li key={t} className="flex gap-3 text-gray-700 leading-relaxed"><Check size={18} className="mt-1 flex-shrink-0" style={{ color: "#01574A" }} />{t}</li>)}</ul>
            </div>
            <div>
              <h3 className="font-bold mb-4 text-gray-600">Not included</h3>
              <ul className="space-y-3">{NOT_INCLUDED.map((t) => <li key={t} className="flex gap-3 text-gray-700 leading-relaxed"><X size={18} className="mt-1 flex-shrink-0 text-gray-400" />{t}</li>)}</ul>
            </div>
          </div>
          <div className="mt-10 rounded-2xl p-6 sm:p-8 text-white" style={{ background: "#01574A" }}>
            <h3 className="text-xl font-bold">No gear? No stress.</h3>
            <p className="mt-2 text-white/85 leading-relaxed max-w-2xl">
              Rent it on the spot, or tick what you need in the form below and we&apos;ll arrange it. Either way, the rent is separate from the trek cost.
            </p>
          </div>

          <h2 className={`${h2} mt-16`}>Yes, there&apos;s dessert at base camp</h2>
          <p className="mt-3 text-gray-700 leading-relaxed max-w-2xl">Hot, vegetarian and made for hungry trekkers. The menu can change a little with weather and supplies.</p>
          <table className="mt-8 w-full text-left text-sm text-gray-700 block md:table">
            <thead className="hidden md:table-header-group">
              <tr>{["Day", ...MEALS].map((m) => <th key={m} scope="col" className="pb-3 pr-5 font-bold text-gray-900">{m}</th>)}</tr>
            </thead>
            <tbody className="block md:table-row-group">
              {MENU.map((d) => (
                <tr key={d.date} className="block md:table-row border-t border-[#0B1210]/15 py-5 md:py-0">
                  <th scope="row" className="block md:table-cell md:py-4 md:pr-5 md:w-[17%] align-top font-normal">
                    <span className="font-bold text-base md:text-sm text-gray-900">{d.date}</span>
                    <span className="ml-2 md:ml-0 md:block">{d.place}</span>
                  </th>
                  {d.meals.map((m, i) => (
                    <td key={MEALS[i]} className={`${m ? "grid" : "hidden"} grid-cols-[84px_1fr] md:table-cell mt-2 md:mt-0 md:py-4 md:pr-5 align-top leading-relaxed`}>
                      <span className="md:hidden font-semibold text-gray-900">{MEALS[i]}</span>
                      <span>{m ?? "On the road"}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className={`${h2} mt-16`}>What goes in the bag</h2>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {PACK.map(([title, items]) => (
              <div key={title}>
                <h3 className="font-bold pb-3 mb-3 border-b border-gray-300">{title}</h3>
                <ul className="space-y-2 text-sm text-gray-700 leading-relaxed">{items.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Terms */}
      <section id="terms" className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 scroll-mt-16">
        <h2 className={h2}>Okay, serious bit. Read this one properly.</h2>
        <p className="mt-4 text-white/70 max-w-2xl leading-relaxed">
          We&apos;re fun, but the mountain isn&apos;t playing. These terms are for this trek, on top of <Link href="/terms" className="underline underline-offset-4 hover:text-white">MysTrip&apos;s Terms</Link>.
        </p>
        <div className="mt-6">
          {TERMS.map(([title, items]) => (
            <div key={title} className="grid sm:grid-cols-[180px_1fr] gap-x-8 gap-y-3 py-7 border-t border-white/10">
              <h3 className="text-lg font-bold">{title}</h3>
              <ul className="space-y-2.5 text-white/75 leading-relaxed max-w-2xl list-disc pl-4 marker:text-[#FF6016]">{items.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      {/* Register */}
      <section id="register" className="scroll-mt-16" style={{ background: "#101A17" }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <TrekRegister />
          <p className="mt-10 text-center text-sm text-white/60">
            Stuck, or have a question? <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4 text-white">Message us on WhatsApp</a>
          </p>
        </div>
      </section>
    </div>
  );
}

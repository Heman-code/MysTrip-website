// The trek drawn as one climbing line. Heights are to feel, not to scale.
interface Stop { x: number; y: number; name: string; day: string; anchor?: "start" | "end"; below?: boolean; summit?: boolean }

const WIDE: Stop[] = [
  { x: 24, y: 262, name: "MUJ", day: "Day 1", anchor: "start" },
  { x: 170, y: 268, name: "Rishikesh", day: "Night 1" },
  { x: 330, y: 214, name: "Karchi", day: "Nights 2, 6" },
  { x: 470, y: 160, name: "Khullara camp", day: "Nights 3 to 5" },
  { x: 630, y: 106, name: "Kuari Pass", day: "25 Jan" },
  { x: 830, y: 48, name: "Pangarchulla", day: "26 Jan, 2 AM", summit: true },
];
// Phones get just the part on foot, at a readable size.
const NARROW: Stop[] = [
  { x: 12, y: 252, name: "Karchi", day: "Nights 2, 6", anchor: "start", below: true },
  { x: 112, y: 192, name: "Khullara camp", day: "Nights 3 to 5", anchor: "start", below: true },
  { x: 214, y: 126, name: "Kuari Pass", day: "25 Jan", anchor: "start", below: true },
  { x: 318, y: 50, name: "Pangarchulla", day: "26 Jan, 2 AM", anchor: "end", summit: true },
];

function Labels({ stops }: { stops: Stop[] }) {
  return stops.map((s) => (
    <g key={s.name} textAnchor={s.anchor ?? "middle"}>
      <circle cx={s.x} cy={s.y} r={s.summit ? 8 : 5.5} fill={s.summit ? "#FFB001" : "#0B1210"} stroke={s.summit ? "#FFB001" : "#FF6016"} strokeWidth="3" />
      <text x={s.x} y={s.y + (s.below ? 30 : -32)} fill="#fff" fontSize="16" fontWeight="700">{s.name}</text>
      <text x={s.x} y={s.y + (s.below ? 47 : -15)} fill="rgba(255,255,255,.65)" fontSize="13">{s.day}</text>
    </g>
  ));
}

const line = { fill: "none", stroke: "#FF6016", strokeWidth: 3.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;

export default function Route() {
  return (
    <figure className="mt-8 sm:mt-10">
      <svg viewBox="0 0 340 310" className="w-full sm:hidden" role="img" aria-label="On foot: Karchi, Khullara camp, Kuari Pass, then the Pangarchulla summit">
        <path d="M0 256 L12 252 L60 222 L112 192 L160 164 L214 126 L240 138 L276 92 L318 50 L340 76 L340 310 L0 310Z" fill="rgba(255,96,22,.13)" />
        <path d="M12 252 L60 222 L112 192 L160 164 L214 126 L240 138 L276 92 L318 50" {...line} />
        <Labels stops={NARROW} />
      </svg>
      <svg viewBox="0 0 940 320" className="hidden sm:block w-full" role="img" aria-label="Route: MUJ, Rishikesh, Karchi, Khullara camp, Kuari Pass, then the Pangarchulla summit">
        <path d="M0 262 L24 262 L100 272 L170 268 L250 236 L330 214 L400 196 L470 160 L550 140 L630 106 L680 124 L740 92 L830 48 L880 104 L940 150 L940 320 L0 320Z" fill="rgba(255,96,22,.13)" />
        <path d="M24 262 L100 272 L170 268 L250 236 L330 214" {...line} strokeDasharray="3 8" />
        <path d="M330 214 L400 196 L470 160 L550 140 L630 106 L680 124 L740 92 L830 48" {...line} />
        <Labels stops={WIDE} />
      </svg>
      <figcaption className="mt-3 text-sm text-white/55"><span className="hidden sm:inline">Dashed: by road. Solid: on foot. </span><span className="sm:hidden">The part on foot. </span>Not to scale.</figcaption>
    </figure>
  );
}

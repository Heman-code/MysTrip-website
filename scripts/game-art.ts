// Draws the Last Trip Standing scene art: one moonlit silhouette skyline per
// location, written as small static SVGs to public/play/art/ (served as
// assets, so they cost nothing in the Worker bundle).
//
//   npx tsx scripts/game-art.ts
//
// Style: three depth layers of near-black silhouettes, a few warm lit windows,
// no colour beyond that. Sky, moon, weather and fog are drawn by the page
// (components in app/play/scene/), so the same art works from 2 AM to sunrise.
// Everything is seeded, so re-running gives the same pictures.
import fs from "node:fs";
import path from "node:path";

const W = 1200;
const H = 700;
const FAR = "#1A2830";
const MID = "#111C21";
const NEAR = "#080E11";
const LIT = "#F08A45";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => Math.round(n * 10) / 10;

/** A natural ridge line closed to the bottom of the picture. */
function ridge(seed: number, base: number, amp: number, opts: { step?: number; sharp?: number; waves?: number } = {}) {
  const r = rng(seed);
  const step = opts.step ?? 24;
  const waves = opts.waves ?? 3;
  const ph = [r() * 6, r() * 6, r() * 6];
  let d = `M-20 ${H}`;
  for (let x = -20; x <= W + 20; x += step) {
    const u = x / W;
    let y = base
      - amp * 0.55 * Math.sin(u * Math.PI * waves * 0.5 + ph[0])
      - amp * 0.3 * Math.sin(u * Math.PI * waves * 1.3 + ph[1])
      - amp * 0.15 * Math.sin(u * Math.PI * waves * 3.1 + ph[2]);
    y += (r() - 0.5) * amp * (opts.sharp ?? 0.12);
    d += ` L${f(x)} ${f(y)}`;
  }
  return `${d} L${W + 20} ${H} Z`;
}

/** Jagged peaks (Himalaya / Ladakh), with optional snow caps. */
function peaks(seed: number, base: number, heights: number[], snow?: string) {
  const r = rng(seed);
  let d = `M-20 ${H} L-20 ${base}`;
  const caps: string[] = [];
  const n = heights.length;
  for (let i = 0; i < n; i++) {
    const cx = -20 + ((i + 0.5) / n) * (W + 40) + (r() - 0.5) * 60;
    const top = base - heights[i];
    const half = (W / n) * (0.55 + r() * 0.25);
    d += ` L${f(cx - half)} ${f(base - heights[i] * 0.15)} L${f(cx - half * 0.35)} ${f(top + heights[i] * 0.3)} L${f(cx - half * 0.12)} ${f(top + 12)} L${f(cx)} ${f(top)} L${f(cx + half * 0.2)} ${f(top + 18)} L${f(cx + half * 0.45)} ${f(top + heights[i] * 0.38)} L${f(cx + half)} ${f(base - heights[i] * 0.1)}`;
    if (snow) {
      const s = heights[i] * 0.22;
      caps.push(`<path fill="${snow}" d="M${f(cx - half * 0.12 - s * 0.35)} ${f(top + s)} L${f(cx - half * 0.12)} ${f(top + 12)} L${f(cx)} ${f(top)} L${f(cx + half * 0.2)} ${f(top + 18)} L${f(cx + half * 0.2 + s * 0.3)} ${f(top + s * 1.05)} L${f(cx + 6)} ${f(top + s * 0.7)} L${f(cx - 10)} ${f(top + s * 1.1)} Z"/>`);
    }
  }
  d += ` L${W + 20} ${base} L${W + 20} ${H} Z`;
  return { d, caps: caps.join("") };
}

function pine(x: number, y: number, h: number) {
  const w = h * 0.42;
  let d = `M${f(x - 2)} ${f(y)} L${f(x - 2)} ${f(y - h * 0.12)} L${f(x + 2)} ${f(y - h * 0.12)} L${f(x + 2)} ${f(y)} Z`;
  for (let k = 0; k < 4; k++) {
    const by = y - h * 0.1 - k * h * 0.2;
    const bw = w * (1 - k * 0.2);
    d += ` M${f(x - bw / 2)} ${f(by)} L${f(x)} ${f(by - h * 0.34)} L${f(x + bw / 2)} ${f(by)} Z`;
  }
  return d;
}

function forest(seed: number, y0: number, y1: number, count: number, hMin: number, hMax: number, xFrom = -20, xTo = W + 20) {
  const r = rng(seed);
  let d = "";
  for (let i = 0; i < count; i++) {
    const x = xFrom + r() * (xTo - xFrom);
    d += pine(x, y0 + r() * (y1 - y0), hMin + r() * (hMax - hMin));
  }
  return d;
}

function palm(x: number, y: number, h: number, lean: number) {
  const tx = x + lean;
  const ty = y - h;
  let d = `M${f(x - 5)} ${f(y)} Q${f(x + lean * 0.3 - 4)} ${f(y - h * 0.6)} ${f(tx - 2)} ${f(ty)} L${f(tx + 2)} ${f(ty)} Q${f(x + lean * 0.3 + 4)} ${f(y - h * 0.6)} ${f(x + 5)} ${f(y)} Z`;
  const fronds = [-150, -115, -70, -30, 10, 45];
  for (const a of fronds) {
    const rad = (a * Math.PI) / 180;
    const len = h * (0.42 + Math.abs(Math.sin(rad)) * 0.1);
    const ex = tx + Math.cos(rad) * len;
    const ey = ty + Math.sin(rad) * len * 0.55 + len * 0.28;
    const mx = tx + Math.cos(rad) * len * 0.5;
    const my = ty + Math.sin(rad) * len * 0.5 - 10;
    d += ` M${f(tx)} ${f(ty)} Q${f(mx)} ${f(my - 8)} ${f(ex)} ${f(ey)} Q${f(mx)} ${f(my + 6)} ${f(tx)} ${f(ty + 4)} Z`;
  }
  return d;
}

function rect(x: number, y: number, w: number, h: number) {
  return `M${f(x)} ${f(y)} h${f(w)} v${f(h)} h${f(-w)} Z`;
}

/** Crenellated wall top from x to x+w at height y (merlons go up). */
function battlement(x: number, y: number, w: number, m = 12) {
  let d = `M${f(x)} ${H}`;
  d += ` L${f(x)} ${f(y)}`;
  for (let i = 0; x + i * m * 2 < x + w; i++) {
    const a = x + i * m * 2;
    d += ` L${f(a)} ${f(y - m * 0.8)} L${f(Math.min(a + m, x + w))} ${f(y - m * 0.8)} L${f(Math.min(a + m, x + w))} ${f(y)} L${f(Math.min(a + m * 2, x + w))} ${f(y)}`;
  }
  return `${d} L${f(x + w)} ${H} Z`;
}

function dome(cx: number, y: number, r: number, finial = true) {
  let d = `M${f(cx - r)} ${f(y)} Q${f(cx - r)} ${f(y - r * 1.25)} ${f(cx)} ${f(y - r * 1.45)} Q${f(cx + r)} ${f(y - r * 1.25)} ${f(cx + r)} ${f(y)} Z`;
  if (finial) d += rect(cx - 1.5, y - r * 1.45 - r * 0.5, 3, r * 0.5);
  return d;
}

/** A Rajasthani chhatri: platform, four thin pillars, a small dome. */
function chhatri(cx: number, y: number, s: number) {
  let d = rect(cx - s, y - s * 0.12, s * 2, s * 0.12);
  for (const k of [-0.85, -0.3, 0.25, 0.8]) d += rect(cx + k * s - s * 0.05, y - s * 0.9, s * 0.1, s * 0.8);
  d += rect(cx - s * 1.1, y - s * 1.0, s * 2.2, s * 0.12);
  return d + dome(cx, y - s, s * 0.75);
}

/** Lit window squares: few, warm, scattered. */
function windows(seed: number, x: number, y: number, w: number, h: number, cols: number, rows: number, chance: number, size = 7) {
  const r = rng(seed);
  let d = "";
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (r() > chance) continue;
      d += rect(x + (i + 0.5) * (w / cols) - size / 2, y + (j + 0.5) * (h / rows) - size * 0.65, size, size * 1.3);
    }
  }
  return d;
}

function gable(x: number, y: number, w: number, h: number, roof: number) {
  return `M${f(x)} ${f(y)} L${f(x)} ${f(y - h)} L${f(x + w / 2)} ${f(y - h - roof)} L${f(x + w)} ${f(y - h)} L${f(x + w)} ${f(y)} Z`;
}

function water(y: number, seed: number, fill = MID) {
  const r = rng(seed);
  let lines = "";
  for (let i = 0; i < 26; i++) {
    const ly = y + 8 + r() * (H - y - 20);
    const lx = r() * W;
    const lw = 30 + r() * 120;
    lines += `M${f(lx)} ${f(ly)} h${f(lw)}`;
  }
  return `<path fill="${fill}" d="${rect(-20, y, W + 40, H - y)}"/><path stroke="#FFFFFF" stroke-opacity=".06" stroke-width="2" d="${lines}"/>`;
}

/** A reflection of warm lights in water: short dashed vertical streaks. */
function reflections(xs: number[], y: number) {
  return `<path stroke="${LIT}" stroke-opacity=".22" stroke-width="3" stroke-dasharray="6 7" d="${xs.map((x) => `M${f(x)} ${f(y + 6)} v60`).join("")}"/>`;
}

const flicker = (dur: number, begin = 0) =>
  `<animate attributeName="opacity" values="1;.45;1;1;.7;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`;

function svg(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">${body}</svg>\n`;
}
const P = (fill: string, d: string, extra = "") => `<path fill="${fill}" d="${d}"${extra}/>`;

// ── Locations ─────────────────────────────────────────────────────────────

const scenes: Record<string, () => string> = {
  manali() {
    const far = peaks(11, 430, [230, 300, 260, 320, 240], "#2B3A42");
    const house = gable(520, 640, 160, 70, 60) + rect(640, 540, 14, 40);
    return svg(
      P(FAR, far.d) + far.caps +
      P(MID, ridge(12, 520, 60) + forest(13, 470, 540, 70, 40, 80)) +
      P(NEAR, ridge(14, 650, 20) + forest(15, 600, 690, 18, 110, 190, -20, 470) + forest(16, 600, 690, 16, 110, 190, 730, W + 20) + house) +
      P(LIT, rect(548, 598, 18, 22) + rect(634, 598, 18, 22), ` opacity=".9"`) +
      `<path fill="${LIT}" opacity=".9" d="${rect(590, 600, 20, 30)}">${flicker(7)}</path>`,
    );
  },
  goa() {
    const fortX = 610;
    const fort = ridge(21, 500, 50) + battlement(fortX, 430, 230, 10) + rect(fortX - 20, 440, 40, 200) + rect(fortX + 220, 445, 36, 200);
    let shack = rect(390, 610, 140, 55) + `M380 610 L460 575 L540 610 Z`;
    const bulbs = Array.from({ length: 11 }, (_, i) => `M${392 + i * 13} ${616 + Math.sin(i / 10 * Math.PI) * 9} m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0`).join("");
    shack += rect(396, 640, 6, 25);
    return svg(
      P(FAR, ridge(20, 440, 40, { waves: 2 })) +
      P(MID, fort) +
      water(560, 22, "#0D171B") +
      reflections([640, 720, 820], 560) +
      P(NEAR, ridge(23, 680, 8) + palm(345, 690, 230, 30) + palm(880, 690, 260, -45) + palm(90, 690, 200, -30) + palm(1120, 690, 210, 20) + shack) +
      P(LIT, windows(24, fortX + 10, 450, 210, 40, 8, 1, 0.45, 6), ` opacity=".8"`) +
      `<path fill="${LIT}" d="${bulbs}">${flicker(3.3)}</path>`,
    );
  },
  jaisalmer() {
    const fx = 380;
    let fort = `M${fx - 80} ${H} L${fx - 40} 470 L${fx + 520} 470 L${fx + 580} ${H} Z` + battlement(fx - 20, 420, 520, 11);
    for (const bx of [fx - 30, fx + 80, fx + 200, fx + 330, fx + 470]) fort += rect(bx, 380, 52, 120) + `M${bx} 380 Q${bx + 26} 350 ${bx + 52} 380 Z`;
    fort += chhatri(fx + 260, 375, 26) + rect(fx + 230, 330, 60, 48);
    const camel = `M840 640 q30 -40 70 -20 q20 -30 40 0 q20 0 26 -30 q6 -20 22 -14 l4 12 q-14 2 -16 18 q-6 40 -30 44 l0 40 l-8 0 l-2 -36 l-40 0 l-4 36 l-8 0 l0 -40 q-30 -4 -54 -10 Z`;
    let tents = "";
    for (const [x, w] of [[300, 110], [830, 120], [100, 120]] as const) tents += `M${x} 670 L${x + w / 2} 600 L${x + w} 670 Z`;
    return svg(
      P(FAR, fort) +
      P(MID, ridge(31, 610, 40, { waves: 2, sharp: 0.02 })) +
      P(NEAR, ridge(32, 675, 25, { waves: 1.5, sharp: 0.01 }) + tents) + `<path fill="${NEAR}" transform="translate(-200 0)" d="${camel}"/>` +
      P(LIT, windows(33, fx - 10, 470, 500, 90, 16, 3, 0.18, 6), ` opacity=".85"`) +
      `<path fill="${LIT}" opacity=".3" d="M335 670 L355 632 L375 670 Z">${flicker(5)}</path>`,
    );
  },
  kashmir() {
    const far = peaks(41, 470, [210, 270, 230, 290, 200], "#26363E");
    let boats = "";
    const lit: number[] = [];
    for (const [x, w] of [[300, 190], [520, 230], [780, 170]] as const) {
      boats += rect(x, 545, w, 18) + `M${x - 10} 545 L${x + w + 10} 545 L${x + w} 560 L${x} 560 Z` + rect(x + 10, 505, w - 20, 40) + `M${x} 505 L${x + w / 2} 480 L${x + w} 505 Z`;
      lit.push(x + w * 0.3, x + w * 0.62);
    }
    const shikara = `M330 640 Q420 668 520 640 L512 652 Q420 672 338 652 Z M370 640 L374 612 L470 612 L474 640 L468 640 L466 618 L378 618 L376 640 Z`;
    return svg(
      P(FAR, far.d) + far.caps +
      P(MID, ridge(42, 540, 30) + forest(43, 520, 545, 40, 20, 40)) +
      water(560, 44, "#0D171B") +
      P(MID, boats) +
      reflections(lit, 560) +
      P(LIT, lit.map((x) => rect(x - 6, 515, 12, 16)).join(""), ` opacity=".85"`) +
      P(NEAR, shikara + ridge(45, 690, 6)),
    );
  },
  meghalaya() {
    let homestay = gable(560, 600, 170, 70, 45) + rect(700, 520, 10, 40);
    const poles = [140, 420, 900, 1130];
    let wires = "";
    for (let i = 0; i < poles.length - 1; i++) wires += `M${poles[i]} 470 Q${(poles[i] + poles[i + 1]) / 2} 500 ${poles[i + 1]} 470`;
    homestay += poles.map((x) => rect(x - 3, 465, 6, 230) + rect(x - 20, 468, 40, 5)).join("");
    let ferns = "";
    const r = rng(54);
    for (let i = 0; i < 14; i++) {
      const x = r() * W;
      if (x > 480 && x < 780) continue;
      const h = 80 + r() * 90;
      for (const a of [-60, -30, 0, 30, 60]) ferns += `M${f(x)} 700 Q${f(x + a * 0.6)} ${f(700 - h * 0.6)} ${f(x + a * 1.3)} ${f(700 - h + Math.abs(a))} Q${f(x + a * 0.5)} ${f(700 - h * 0.5)} ${f(x + 4)} 700 Z`;
    }
    return svg(
      P("#1C2B31", ridge(50, 380, 50, { waves: 4, sharp: 0.02 })) +
      P(FAR, ridge(51, 450, 60, { waves: 5, sharp: 0.02 })) +
      P(MID, ridge(52, 560, 50, { waves: 3, sharp: 0.03 }) + forest(53, 520, 570, 30, 40, 70)) +
      P(NEAR, ridge(55, 640, 20) + homestay + ferns) +
      `<path fill="none" stroke="${NEAR}" stroke-width="2" d="${wires}"/>` +
      P(LIT, rect(585, 560, 20, 22) + rect(690, 560, 20, 22), ` opacity=".85"`),
    );
  },
  rishikesh() {
    const lx = 400;
    const rx = 800;
    const deckY = 520;
    const tower = (x: number) => rect(x - 22, 380, 44, 210) + rect(x - 30, 372, 60, 14) + chhatri(x, 372, 22) + rect(x - 34, 470, 68, 10);
    let bridge = tower(lx) + tower(rx) + rect(lx - 200, deckY, rx - lx + 400, 7);
    let hangers = "";
    for (let x = lx + 18; x < rx; x += 18) {
      const t = (x - lx) / (rx - lx);
      const cy = 390 + 4 * 120 * t * (1 - t);
      hangers += `M${x} ${f(cy)} L${x} ${deckY}`;
    }
    bridge += `M${lx} 390 Q${(lx + rx) / 2} ${390 + 240} ${rx} 390 L${rx} 394 Q${(lx + rx) / 2} ${394 + 240} ${lx} 394 Z`;
    bridge += `M${lx - 200} 470 L${lx} 390 L${lx} 394 L${lx - 196} 474 Z M${rx + 200} 470 L${rx} 390 L${rx} 394 L${rx + 196} 474 Z`;
    const steps = Array.from({ length: 6 }, (_, i) => rect(300 + i * 10, 616 + i * 14, 200 - i * 20, 14)).join("");
    return svg(
      P(FAR, ridge(60, 420, 70, { waves: 3 }) + forest(61, 400, 470, 50, 18, 34)) +
      P(MID, ridge(62, 500, 30, { waves: 2 })) +
      water(575, 63, "#0D171B") +
      P(MID, bridge) +
      `<path stroke="${MID}" stroke-width="1.5" d="${hangers}"/>` +
      reflections([lx, rx], 575) +
      P(LIT, rect(lx - 6, 440, 12, 16) + rect(rx - 6, 440, 12, 16), ` opacity=".9"`) +
      P(NEAR, steps + ridge(64, 692, 6) + `M${W - 260} 700 Q${W - 200} 600 ${W - 80} 640 Q${W} 620 ${W + 20} 650 L${W + 20} 700 Z`),
    );
  },
  udaipur() {
    const px = 260;
    let palace = rect(px, 430, 640, 160);
    for (const [x, w, h] of [[px + 40, 120, 60], [px + 230, 180, 90], [px + 470, 130, 50]] as const) palace += rect(x, 430 - h, w, h);
    for (const x of [px + 30, px + 100, px + 180, px + 250, px + 320, px + 400, px + 470, px + 540, px + 610]) palace += chhatri(x, x > px + 220 && x < px + 420 ? 340 : x < px + 170 ? 370 : x > px + 460 && x < px + 610 ? 380 : 430, 15);
    palace += dome(px + 320, 340, 34);
    const rail = rect(-20, 640, W + 40, 10) + Array.from({ length: 30 }, (_, i) => rect(i * 42, 650, 8, 60)).join("");
    const wires = "M-20 470 Q300 520 640 480 Q950 445 1220 500 M-20 520 Q500 560 1220 540";
    const kite = (x: number, y: number, s: number) => `M${x} ${y - s} L${x + s * 0.7} ${y} L${x} ${y + s} L${x - s * 0.7} ${y} Z M${x} ${y + s} l-4 18 l6 -6 l-2 14`;
    return svg(
      P(FAR, ridge(70, 420, 60, { waves: 3 })) +
      P(MID, palace) +
      water(590, 71, "#0D171B") +
      reflections([px + 90, px + 300, px + 520], 590) +
      P(LIT, windows(72, px + 10, 440, 620, 140, 22, 4, 0.16, 6), ` opacity=".85"`) +
      `<path fill="none" stroke="${NEAR}" stroke-width="2" d="${wires}"/>` +
      `<g fill="${NEAR}">${["380 497", "830 466", "1080 515"].map((c, i) => `<path d="${[kite(380, 497, 14), kite(830, 466, 12), kite(1080, 515, 16)][i]}"><animateTransform attributeName="transform" type="rotate" values="-4 ${c};5 ${c};-4 ${c}" dur="${4 + i}s" repeatCount="indefinite"/></path>`).join("")}</g>` +
      P(NEAR, rail),
    );
  },
  ladakh() {
    const far = peaks(81, 470, [260, 330, 290, 350, 280], "#2B3A42");
    const sx = 600;
    let stupa = ridge(82, 560, 40, { waves: 2 }) + rect(sx - 110, 450, 220, 40) + rect(sx - 80, 430, 160, 22) + dome(sx, 430, 62, false) + rect(sx - 14, 330, 28, 30) + rect(sx - 4, 300, 8, 32);
    stupa += `M${sx - 26} 336 L${sx} 318 L${sx + 26} 336 Z`;
    let flags = "";
    const r = rng(83);
    for (const [x0, x1, y] of [[320, 520, 560], [680, 880, 555]] as const) {
      for (let x = x0 + 10; x < x1; x += 22) {
        const t = (x - x0) / (x1 - x0);
        const y2 = y + 4 * 30 * t * (1 - t);
        flags += rect(x, y2 + 1, 12, 14 + r() * 4);
      }
    }
    const houses = rect(320, 615, 140, 90) + rect(335, 605, 110, 12) + rect(770, 625, 150, 80) + rect(785, 615, 120, 12);
    return svg(
      P(FAR, far.d) + far.caps +
      P(MID, stupa) +
      `<path fill="none" stroke="${MID}" stroke-width="2" d="M320 560 Q420 620 520 560 M680 555 Q780 615 880 555"/>` +
      P("#18252B", flags) +
      P(NEAR, ridge(84, 680, 15) + houses) +
      P(LIT, rect(360, 640, 16, 20) + rect(830, 650, 16, 20), ` opacity=".85"`),
    );
  },
  mumbai() {
    let towers = "";
    const r = rng(91);
    let x = -20;
    const towerBoxes: [number, number, number][] = [];
    while (x < W + 20) {
      const w = 40 + r() * 70;
      const h = 90 + r() * 190;
      towers += rect(x, 520 - h, w, h + 200);
      towerBoxes.push([x, 520 - h, w]);
      x += w + 6;
    }
    const gx = 470;
    let gateway = rect(gx, 420, 260, 170) + rect(gx - 30, 470, 30, 120) + rect(gx + 260, 470, 30, 120);
    for (const t of [gx + 10, gx + 70, gx + 170, gx + 230]) gateway += rect(t - 12, 380, 24, 40) + dome(t, 380, 12);
    gateway += rect(gx + 80, 400, 100, 22);
    const arch = `M${gx + 95} 590 L${gx + 95} 500 Q${gx + 130} 440 ${gx + 165} 500 L${gx + 165} 590 Z`;
    let lamps = "";
    for (const lx of [340, 860, 80, 1120]) lamps += rect(lx - 3, 560, 6, 140) + `M${lx - 3} 560 q0 -16 22 -16 l0 6 q-16 0 -16 10 Z`;
    return svg(
      P(FAR, towers) +
      P(LIT, towerBoxes.flatMap(([tx, ty, tw], i) => windows(92 + i, tx, ty + 10, tw, 300, 3, 9, 0.11, 5)).join(""), ` opacity=".6"`) +
      P(MID, gateway) +
      `<path fill="#0F1A1F" d="${arch}"/>` +
      water(600, 93, "#0D171B") +
      reflections([gx + 130, 340, 860], 600) +
      P(NEAR, rect(-20, 660, W + 40, 50) + rect(-20, 648, W + 40, 8) + lamps) +
      P(LIT, [340, 860, 80, 1120].map((lx) => rect(lx + 14, 548, 10, 6)).join(""), ` opacity=".95"`),
    );
  },
  kerala() {
    let rows = "";
    for (let i = 0; i < 9; i++) {
      const y = 460 + i * 22;
      rows += `M-20 ${y} Q300 ${y - 30 + i * 3} 600 ${y - 6} T1220 ${y - 18}`;
    }
    const cx = 520;
    const church = gable(cx, 520, 130, 60, 45) + rect(cx + 130, 410, 40, 110) + `M${cx + 126} 410 L${cx + 150} 370 L${cx + 174} 410 Z` + rect(cx + 148, 345, 4, 26) + rect(cx + 141, 353, 18, 4);
    let oaks = "";
    const r = rng(104);
    for (const ox of [335, 870, 80, 190, 1130]) {
      const h = 230 + r() * 120;
      oaks += rect(ox - 3, 700 - h, 6, h);
      for (let k = 0; k < 7; k++) oaks += `M${ox} ${f(700 - h + k * h * 0.09)} m-${f(18 + r() * 16)} 0 a${f(20 + r() * 10)} ${f(10 + r() * 6)} 0 1 0 ${f(40 + r() * 20)} 0 a20 10 0 1 0 -${f(40)} 0`;
    }
    return svg(
      P(FAR, ridge(100, 430, 40, { waves: 2, sharp: 0.01 })) +
      P(MID, ridge(101, 520, 30, { waves: 2, sharp: 0.01 }) + church) +
      `<path fill="none" stroke="#18252B" stroke-width="9" stroke-linecap="round" d="${rows}"/>` +
      P(LIT, rect(cx + 40, 480, 14, 20), ` opacity=".7"`) +
      P(NEAR, ridge(103, 670, 15, { waves: 2 }) + oaks),
    );
  },
  "muj-ghs"() {
    let blocks = "";
    const boxes: [number, number, number, number][] = [[320, 370, 190, 340], [530, 330, 210, 380], [140, 400, 160, 310]];
    for (const [x, y, w, h] of boxes) blocks += rect(x, y, w, h) + rect(x + 10, y - 10, w - 20, 12);
    blocks += rect(600, 270, 70, 50) + rect(605, 320, 6, 10) + rect(659, 320, 6, 10);
    const gx = 770;
    const gate = rect(gx, 480, 26, 220) + rect(gx + 220, 480, 26, 220) + rect(gx - 10, 470, 266, 30) + rect(gx + 40, 440, 166, 30);
    const lamps = [330, 750, 1100].map((x) => rect(x - 3, 560, 6, 140) + `M${x - 3} 560 q0 -16 24 -16 l0 6 q-18 0 -18 10 Z`).join("");
    return svg(
      P(FAR, ridge(110, 430, 70, { waves: 3 })) +
      P(MID, blocks + gate) +
      P(LIT, boxes.map(([x, y, w, h], i) => windows(111 + i, x + 6, y + 10, w - 12, h - 80, 6, 9, 0.12, 7)).join(""), ` opacity=".8"`) +
      P(NEAR, rect(-20, 650, W + 40, 60) + rect(-20, 620, 760, 30) + lamps) +
      P(LIT, rect(347, 548, 10, 6) + rect(1117, 548, 10, 6), ` opacity=".95"`) +
      `<path fill="${LIT}" d="${rect(767, 548, 10, 6)}">${flicker(2.3, 1)}</path>`,
    );
  },
  road() {
    const road = `M560 520 Q520 560 470 600 Q380 660 240 710 L760 710 Q660 650 640 600 Q620 560 590 520 Z`;
    const bus = rect(340, 590, 190, 70) + `M340 590 Q340 570 360 570 L510 570 Q530 570 530 590 Z` + `M365 660 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 M470 660 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0`;
    return svg(
      P(FAR, ridge(120, 440, 70, { waves: 3 })) +
      P(MID, ridge(121, 530, 40) + forest(122, 500, 545, 40, 24, 50)) +
      P("#0E171B", road) +
      `<defs><linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="${LIT}" stop-opacity=".22"/><stop offset="1" stop-color="${LIT}" stop-opacity="0"/></linearGradient></defs>` +
      `<path fill="url(#b)" d="M530 640 L880 600 L880 690 Z"/>` +
      P(NEAR, ridge(123, 690, 10) + bus + forest(124, 640, 700, 12, 120, 200, -20, 320) + forest(125, 640, 700, 12, 120, 200, 800, W + 20)) +
      P(LIT, rect(524, 630, 8, 12) + rect(360, 600, 150, 22), ` opacity=".75"`),
    );
  },
};

/** A shuffling figure for the horizon (Chapter 4–5): hunched, arms out, no detail. */
const walker = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 80"><path fill="${NEAR}" d="M20 4 a7 7 0 1 1 0.1 0 Z M14 18 Q22 14 28 20 L30 44 L26 46 L27 76 L22 76 L20 52 L17 76 L12 76 L14 46 L11 44 Z M26 22 L39 30 L38 34 L26 29 Z M15 22 L33 34 L31 37 L14 28 Z"/></svg>\n`;

const out = path.join(process.cwd(), "public/play/art");
fs.mkdirSync(out, { recursive: true });
let total = 0;
for (const [name, draw] of Object.entries(scenes)) {
  const s = draw();
  fs.writeFileSync(path.join(out, `${name}.svg`), s);
  total += s.length;
  console.log(`${name}.svg ${(s.length / 1024).toFixed(1)} KB`);
}
fs.writeFileSync(path.join(out, "walker.svg"), walker);
console.log(`total ${(total / 1024).toFixed(0)} KB`);

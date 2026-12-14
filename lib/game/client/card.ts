"use client";
// The 1080×1920 squad card (an Instagram story), drawn in the browser:
// no server work, no image hosting. First names only: the card is public.

import type { RevealResponse } from "./api";

const W = 1080;
const H = 1920;
const DISPLAY = '"Clash Display", Inter, system-ui, sans-serif';
const BODY = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0]?.slice(0, 16) ?? "";
}

export function fateStatus(f: RevealResponse["fates"][number]): string {
  if (!f.finished) return "Never made it to the fire";
  if (!f.alive) return `Died in Chapter ${f.diedInChapter}`;
  if (f.stays) return f.hearts === 1 ? "Survived · 1 heart" : `Survived · ${f.hearts} hearts`;
  return "Didn't make the trucks";
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = w; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export async function drawCard(r: RevealResponse): Promise<Blob> {
  // The display font must be ready, or the canvas silently falls back.
  try {
    await Promise.all(["600 64px", "700 120px"].map((f) => document.fonts.load(`${f} "Clash Display"`)));
  } catch { /* fallback font is fine */ }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Night sky to sunrise.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#070C0B");
  sky.addColorStop(0.55, "#0B1210");
  sky.addColorStop(1, "#2A1408");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const sun = ctx.createRadialGradient(W / 2, H + 120, 40, W / 2, H + 120, 900);
  sun.addColorStop(0, "rgba(255,96,22,0.55)");
  sun.addColorStop(1, "rgba(255,96,22,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  const X = 96;
  const maxW = W - X * 2;
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#FF6016";
  ctx.font = `600 30px ${BODY}`;
  ctx.letterSpacing = "8px";
  // Instagram covers roughly the top and bottom 250 px of a story with its own
  // bars, so everything sits between y = 300 and y = 1680.
  ctx.fillText("MYSTRIP · NEW YEAR 2027", X, 310);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillText("LAST TRIP STANDING", X, 360);
  ctx.letterSpacing = "0px";

  let y = 470;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `600 ${fit(ctx, r.squadName, maxW, [56, 46, 38], 1, DISPLAY)}px ${DISPLAY}`;
  ctx.fillText(wrap(ctx, r.squadName, maxW)[0] ?? "", X, y);

  y += 150;
  ctx.fillStyle = "#FF6016";
  const size = fit(ctx, r.title, maxW, [124, 104, 88], 2, DISPLAY);
  ctx.font = `700 ${size}px ${DISPLAY}`;
  for (const l of wrap(ctx, r.title, maxW).slice(0, 2)) { ctx.fillText(l, X, y); y += size + 4; }

  y += 30;
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 44px ${BODY}`;
  ctx.fillText(`${r.survivalRate}% made it to 2027`, X, y);
  if (r.location) {
    y += 58;
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = `400 36px ${BODY}`;
    ctx.fillText(`Somewhere in ${r.location}, 31 December`, X, y);
  }

  // The squad.
  y = Math.max(y + 120, 1000); // worst case (2-line title, 4 rows): last row ends at y = 1516
  for (const f of r.fates) {
    const ok = f.finished && f.alive && f.stays;
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    roundRect(ctx, X, y - 64, maxW, 112, 28);
    ctx.fill();
    ctx.fillStyle = ok ? "#4ADE80" : f.alive && f.finished ? "#FFB001" : "#E5484D";
    ctx.beginPath();
    ctx.arc(X + 48, y - 8, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `600 44px ${BODY}`;
    ctx.fillText(firstName(f.name), X + 88, y + 6);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `400 32px ${BODY}`;
    const status = fateStatus(f);
    ctx.textAlign = "right";
    ctx.fillText(status, X + maxW - 36, y + 4);
    ctx.textAlign = "left";
    y += 128;
  }

  // Footer.
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `400 38px ${BODY}`;
  ctx.fillText("Would your squad make it?", X, 1580);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 72px ${DISPLAY}`;
  ctx.fillText("mystrip.in/play", X, 1665);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/png"));
}

/** The largest size at which the text fits in maxLines. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, sizes: number[], maxLines: number, family: string): number {
  for (const s of sizes) {
    ctx.font = `700 ${s}px ${family}`;
    if (wrap(ctx, text, maxW).length <= maxLines) return s;
  }
  return sizes[sizes.length - 1];
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Share sheet with the image where the phone supports it (Instagram story is one tap away), else a download. */
export async function shareCard(blob: Blob, squadName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const slug = squadName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "squad";
  const file = new File([blob], `last-trip-standing-${slug}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: "Would your squad make it? mystrip.in/play" });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      // Some browsers refuse files at the last moment: fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}

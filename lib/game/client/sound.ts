"use client";
// Every sound is synthesised in the browser with WebAudio: nothing to download,
// nothing to cache, works on slow networks. Off until the player chooses
// "Play with sound"; the choice is remembered on this device.

type Cue = "scream" | "footsteps" | "handle" | "car-alarm" | "heartbeat" | "fire" | "helicopter" | "hit" | "fatal" | "safe" | "tick" | "tap";

const KEY = "lts:sound";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let drone: { stop(): void } | null = null;

export function soundPreference(): "on" | "off" | null {
  if (typeof localStorage === "undefined") return null;
  const v = localStorage.getItem(KEY);
  return v === "on" || v === "off" ? v : null;
}

export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  try {
    if (on) {
      ensure();
      void ctx?.resume();
      startDrone();
    } else {
      drone?.stop();
      drone = null;
    }
  } catch {
    /* no audio on this device */
  }
}

/** Must be called from a tap (browsers only allow audio after a user gesture). */
function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  // After a refresh the context starts suspended; browsers let it resume on the next tap.
  const wake = () => { if (ctx?.state === "suspended") void ctx.resume(); };
  document.addEventListener("pointerdown", wake, { passive: true });
  return ctx;
}

const on = () => soundPreference() === "on" && ensure() != null;

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Exponential ramps reject 0, so every level is kept above silence.
const level = (v: number) => Math.max(0.001, v);

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.3, endFreq?: number) {
  const c = ctx!;
  vol = level(vol);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master!);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start: number, dur: number, freq: number, q = 1, vol = 0.3, endFreq?: number, type: BiquadFilterType = "bandpass") {
  const c = ctx!;
  vol = level(vol);
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur + 0.1);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, start);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(start);
  src.stop(start + dur + 0.1);
}

function startDrone() {
  if (drone || !on()) return;
  const c = ctx!;
  const g = c.createGain();
  g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 3);
  g.connect(master!);
  const oscs = [55, 55.7, 82.4].map((f) => {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 180;
    o.connect(lp).connect(g);
    o.start();
    return o;
  });
  drone = {
    stop() {
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.8);
      oscs.forEach((o) => o.stop(c.currentTime + 1));
    },
  };
}

/** Sound is decoration: whatever goes wrong in it, the game carries on. */
export function play(cue: string) {
  try {
    playCue(cue);
  } catch {
    /* an audio quirk on some phone: stay silent */
  }
}

function playCue(cue: string) {
  if (!on()) return;
  startDrone();
  const t = ctx!.currentTime + 0.02;
  switch (cue as Cue) {
    case "scream": noise(t, 1.4, 2400, 6, 0.35, 700); tone(900, t, 1.2, "sawtooth", 0.06, 420); break;
    case "footsteps": for (let i = 0; i < 5; i++) { noise(t + i * 0.55, 0.14, 160, 1.5, 0.5, 90, "lowpass"); } break;
    case "handle": [0, 0.18, 0.31, 0.9, 1.05].forEach((d) => { noise(t + d, 0.06, 3800, 8, 0.25); tone(1900, t + d, 0.08, "square", 0.04); }); break;
    case "car-alarm": for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 660, t + i * 0.32, 0.3, "square", 0.07); break;
    case "heartbeat": for (let i = 0; i < 4; i++) { tone(62, t + i * 0.9, 0.18, "sine", 0.6, 45); tone(58, t + i * 0.9 + 0.24, 0.2, "sine", 0.45, 42); } break;
    case "fire": for (let i = 0; i < 26; i++) noise(t + Math.random() * 2.2, 0.03 + Math.random() * 0.05, 1500 + Math.random() * 2500, 4, 0.15); noise(t, 2.4, 400, 0.6, 0.05, undefined, "lowpass"); break;
    case "helicopter": for (let i = 0; i < 14; i++) noise(t + i * 0.16, 0.12, 120, 1, 0.45 * (i / 14), 80, "lowpass"); break;
    case "hit": tone(110, t, 0.45, "sawtooth", 0.25, 40); noise(t, 0.25, 300, 1, 0.4, 80, "lowpass"); break;
    case "fatal": tone(220, t, 2.4, "sawtooth", 0.18, 30); noise(t, 1.8, 1200, 2, 0.2, 100); break;
    case "safe": tone(392, t, 0.25, "sine", 0.12); tone(523, t + 0.12, 0.35, "sine", 0.1); break;
    case "tick": tone(1200, t, 0.05, "square", 0.05); break;
    case "tap": tone(600, t, 0.04, "sine", 0.06); break;
  }
}

/** Short vibration on phones that support it (Android). No-op elsewhere. */
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS Safari has no vibrate */
  }
}

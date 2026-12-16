"use client";
// Every sound is synthesised in the browser with WebAudio: nothing to download,
// nothing to cache, works on slow networks. Off until the player chooses
// "Play with sound"; the choice is remembered on this device.
//
// Two layers: one-shot cues (the Bible's chapter sounds, hits, the timer) and
// an ambient bed that follows the scene (wind, rain, water, crickets, the
// campfire, dawn birds), crossfading when the place or the hour changes.

type Cue = "scream" | "footsteps" | "handle" | "car-alarm" | "heartbeat" | "fire" | "helicopter" | "hit" | "fatal" | "safe" | "tick" | "tap"
  | "notify" | "pulse" | "boom" | "sting" | "flip";
export type Ambience = "none" | "wind" | "rain" | "water" | "river" | "sea" | "night" | "fire" | "dawn";

const KEY = "lts:sound";
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let amb: { kind: string; stop(): void } | null = null;
let wantAmb = "night";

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
      setAmbience(wantAmb);
    } else {
      amb?.stop();
      amb = null;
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

/** Looping filtered noise: the raw material of wind, rain and water. */
function loopNoise(bus: AudioNode, type: BiquadFilterType, freq: number, q: number, vol: number) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 3);
  src.loop = true;
  const fl = c.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = freq;
  fl.Q.value = q;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(fl).connect(g).connect(bus);
  src.start();
  return { src, fl, g };
}

/** A slow wobble on a parameter (gusts, swells). */
function lfo(param: AudioParam, rate: number, depth: number) {
  const c = ctx!;
  const o = c.createOscillator();
  o.frequency.value = rate;
  const g = c.createGain();
  g.gain.value = depth;
  o.connect(g).connect(param);
  o.start();
  return o;
}

function startAmbience(kind: string): { kind: string; stop(): void } | null {
  const c = ctx!;
  const bus = c.createGain();
  bus.gain.value = 0.0001;
  bus.gain.exponentialRampToValueAtTime(1, c.currentTime + 2.5);
  bus.connect(master!);
  const sources: AudioScheduledSourceNode[] = [];
  let alive = true;
  /** Random events (drips, crackles, chirps) on a timer while this bed plays. */
  const every = (min: number, max: number, fire: (t: number) => void) => {
    const loop = () => {
      if (!alive) return;
      if (document.visibilityState === "visible") { try { fire(c.currentTime + 0.05); } catch { /* ignore */ } }
      setTimeout(loop, min + Math.random() * (max - min));
    };
    setTimeout(loop, min);
  };
  const busTone = (freq: number, start: number, dur: number, vol: number, endFreq?: number, type: OscillatorType = "sine") => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(level(vol), start + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(bus);
    o.start(start);
    o.stop(start + dur + 0.05);
  };
  const burst = (start: number, dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = "bandpass") => {
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, dur + 0.05);
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = freq;
    fl.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(level(vol), start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(fl).connect(g).connect(bus);
    src.start(start);
    src.stop(start + dur + 0.05);
  };

  // A very low pad under everything: the dread.
  for (const f of [55, 55.6, 82.4]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 160;
    const g = c.createGain();
    g.gain.value = kind === "dawn" ? 0.012 : 0.03;
    o.connect(lp).connect(g).connect(bus);
    o.start();
    sources.push(o);
  }

  switch (kind as Ambience) {
    case "wind": {
      const w = loopNoise(bus, "bandpass", 480, 0.8, 0.11);
      sources.push(w.src, lfo(w.fl.frequency, 0.07, 260), lfo(w.g.gain, 0.11, 0.06));
      const hi = loopNoise(bus, "highpass", 2500, 0.5, 0.012);
      sources.push(hi.src);
      break;
    }
    case "rain": {
      sources.push(loopNoise(bus, "highpass", 1300, 0.4, 0.06).src, loopNoise(bus, "lowpass", 300, 0.6, 0.05).src);
      every(90, 260, (t) => busTone(2200 + Math.random() * 2400, t, 0.03, 0.02, 1400));
      break;
    }
    case "water": {
      const w = loopNoise(bus, "lowpass", 420, 0.6, 0.05);
      sources.push(w.src, lfo(w.g.gain, 0.09, 0.03));
      every(1800, 4200, (t) => burst(t, 0.35, 650, 1.2, 0.06, "lowpass"));
      break;
    }
    case "river": {
      sources.push(loopNoise(bus, "bandpass", 900, 0.5, 0.07).src, loopNoise(bus, "highpass", 3000, 0.4, 0.012).src);
      break;
    }
    case "sea": {
      const w = loopNoise(bus, "lowpass", 620, 0.5, 0.05);
      sources.push(w.src, lfo(w.g.gain, 0.075, 0.045), lfo(w.fl.frequency, 0.075, 220));
      break;
    }
    case "night": {
      sources.push(loopNoise(bus, "lowpass", 250, 0.5, 0.015).src);
      every(900, 1700, (t) => { for (let i = 0; i < 3; i++) busTone(4300 + Math.random() * 120, t + i * 0.06, 0.035, 0.012); });
      break;
    }
    case "fire": {
      sources.push(loopNoise(bus, "lowpass", 330, 0.7, 0.06).src);
      every(60, 260, (t) => burst(t, 0.02 + Math.random() * 0.04, 1800 + Math.random() * 2800, 3, 0.05 + Math.random() * 0.08));
      break;
    }
    case "dawn": {
      sources.push(loopNoise(bus, "lowpass", 500, 0.5, 0.012).src);
      every(1300, 3200, (t) => {
        const n = 2 + Math.floor(Math.random() * 3);
        const f = 2400 + Math.random() * 1400;
        for (let i = 0; i < n; i++) busTone(f, t + i * 0.11, 0.08, 0.025, f * 1.35);
      });
      break;
    }
  }

  return {
    kind,
    stop() {
      alive = false;
      const t = c.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      sources.forEach((src) => { try { src.stop(t + 1.3); } catch { /* already stopped */ } });
      setTimeout(() => bus.disconnect(), 1500);
    },
  };
}

/** Switch the ambient bed (crossfades). Remembered while sound is off. */
export function setAmbience(kind: string) {
  wantAmb = kind;
  try {
    if (!on()) return;
    if (amb?.kind === kind) return;
    amb?.stop();
    amb = kind === "none" ? null : startAmbience(kind);
  } catch {
    /* an audio quirk on some phone: stay silent */
  }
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
  if (!amb && wantAmb !== "none") setAmbience(wantAmb);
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
    case "notify": tone(988, t, 0.12, "sine", 0.14); tone(1319, t + 0.14, 0.22, "sine", 0.12); break;
    case "pulse": tone(62, t, 0.16, "sine", 0.7, 44); tone(56, t + 0.22, 0.18, "sine", 0.5, 40); break;
    case "boom": tone(72, t, 1.1, "sine", 0.45, 34); noise(t, 0.6, 180, 0.8, 0.25, 60, "lowpass"); break;
    case "sting": [196, 233.1, 293.7, 392].forEach((fq, i) => tone(fq, t + i * 0.05, 1.6, "triangle", 0.05)); break;
    case "flip": noise(t, 0.07, 2600, 1.5, 0.12, 1200); break;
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

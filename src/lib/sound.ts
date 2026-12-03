/* Original chiptune, made live with the Web Audio API. No audio files.
   Background music is generated from a fixed seed per time of day, so it is
   our own tune and stays the same every time. Starts only after a tap (iOS). */
import { prefs } from "./prefs";
import type { Phase } from "../../shared/time";

type Wave = OscillatorType;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode;
let unlocked = false;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? 0.05 : 0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sound ? 0.11 : 0; sfxBus.connect(master);
  return ctx;
}

function note(bus: GainNode, wave: Wave, midi: number, t: number, dur: number, vol = 1, slideTo?: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(hz(midi), t);
  if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(hz(slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}

/* ---------------- Sound effects ---------------- */
export type Sfx = "tap" | "check" | "undo" | "coin" | "cash" | "sparkle" | "stinky" | "fanfare";

export function sfx(name: Sfx) {
  if (!prefs.sound || !ensure() || !unlocked) return;
  const t = ctx!.currentTime + 0.01;
  const S = sfxBus;
  switch (name) {
    case "tap": note(S, "square", 84, t, 0.05, 0.5); break;
    case "check": [72, 76, 79, 84].forEach((m, i) => note(S, "square", m, t + i * 0.055, 0.09, 0.6)); break;
    case "undo": [79, 72].forEach((m, i) => note(S, "square", m, t + i * 0.07, 0.09, 0.5)); break;
    case "coin": note(S, "square", 81, t, 0.06, 0.6); note(S, "triangle", 88, t + 0.06, 0.22, 0.9); note(S, "square", 93, t + 0.09, 0.18, 0.35); break;
    case "cash":
      // A short register clack followed by a bright, ringing two-note ching.
      note(S, "square", 55, t, 0.035, 0.45, 43);
      note(S, "triangle", 84, t + 0.055, 0.13, 0.8);
      note(S, "triangle", 96, t + 0.12, 0.42, 0.85);
      note(S, "sine", 103, t + 0.12, 0.3, 0.3);
      break;
    case "sparkle": [91, 96, 100, 103, 98, 103].forEach((m, i) => note(S, "triangle", m, t + i * 0.04, 0.08, 0.7)); break;
    case "stinky": note(S, "sawtooth", 40, t, 0.35, 0.5, 36); note(S, "square", 41, t + 0.05, 0.3, 0.25, 37); break;
    case "fanfare":
      [67, 72, 76].forEach((m, i) => note(S, "square", m, t + i * 0.12, 0.12, 0.6));
      note(S, "square", 79, t + 0.36, 0.5, 0.6); note(S, "triangle", 48, t, 0.86, 0.9);
      note(S, "triangle", 84, t + 0.36, 0.5, 0.3);
      break;
  }
}

/* ---------------- Background music ---------------- */
interface Style { bpm: number; root: number; chords: number[][]; lead: Wave; arp: boolean; density: number; seed: number; minor?: boolean }
// Chords are semitone offsets from the root. Each style is its own little piece.
const STYLES: Record<Phase, Style> = {
  sunrise: { bpm: 78, root: 62, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [7, 11, 14]], lead: "triangle", arp: true, density: 0.45, seed: 11 },
  day: { bpm: 92, root: 60, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: "square", arp: true, density: 0.55, seed: 23 },
  afternoon: { bpm: 84, root: 65, chords: [[0, 4, 7], [2, 5, 9], [-1, 2, 7], [0, 4, 9]], lead: "triangle", arp: true, density: 0.5, seed: 37 },
  night: { bpm: 64, root: 57, chords: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-5, -1, 2]], lead: "triangle", arp: false, density: 0.32, seed: 53, minor: true },
};

function rng(seed: number) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

interface Step { lead?: number; bass?: number; arp?: number }
function compose(st: Style): Step[] {
  const r = rng(st.seed), steps: Step[] = [];
  const penta = [0, 2, 4, 7, 9, 12, 14, 16];
  const scale = st.minor ? [0, 3, 5, 7, 10, 12, 15, 17] : penta;
  let last = 4;
  for (let bar = 0; bar < 8; bar++) {
    const ch = st.chords[bar % 4];
    for (let s = 0; s < 8; s++) {
      const step: Step = {};
      if (s === 0 || s === 4) step.bass = st.root - 24 + ch[0];
      if (st.arp) step.arp = st.root + ch[s % 3] + (s % 6 < 3 ? 0 : 12);
      const rest = bar % 4 === 3 && s > 4;
      if (!rest && r() < st.density) {
        last = Math.max(0, Math.min(penta.length - 1, last + Math.round((r() - 0.5) * 3)));
        step.lead = st.root + 12 + scale[last];
      }
      steps.push(step);
    }
  }
  return steps;
}

let phaseNow: Phase = "day";
let timer: number | null = null, stepIdx = 0, nextTime = 0, pattern: Step[] = [], style = STYLES.day;

function schedule() {
  if (!ctx) return;
  const stepDur = 60 / style.bpm / 2;
  while (nextTime < ctx.currentTime + 0.4) {
    const s = pattern[stepIdx % pattern.length];
    if (s.bass !== undefined) note(musicBus, "triangle", s.bass, nextTime, stepDur * 3.5, 0.9);
    if (s.arp !== undefined) note(musicBus, "square", s.arp, nextTime, stepDur * 0.7, 0.18);
    if (s.lead !== undefined) note(musicBus, style.lead, s.lead, nextTime, stepDur * 1.6, style.lead === "square" ? 0.32 : 0.6);
    nextTime += stepDur; stepIdx++;
  }
}

function startMusic() {
  if (!ensure() || !unlocked || timer !== null) return;
  style = STYLES[phaseNow]; pattern = compose(style); stepIdx = 0;
  nextTime = ctx!.currentTime + 0.1;
  timer = window.setInterval(schedule, 120);
}
function stopMusic() { if (timer !== null) { clearInterval(timer); timer = null; } }

export function setMusicPhase(p: Phase) {
  if (p === phaseNow) return;
  phaseNow = p;
  if (timer !== null) { stopMusic(); startMusic(); }
}

export function setMusicOn(on: boolean) {
  prefs.music = on;
  if (ctx) musicBus.gain.value = on ? 0.05 : 0;
  if (on) startMusic(); else stopMusic();
}
export function setSoundOn(on: boolean) {
  prefs.sound = on;
  if (ctx) sfxBus.gain.value = on ? 0.11 : 0;
}

/** Call from the first user gesture. Safe to call many times. */
export function unlockAudio() {
  if (unlocked) return;
  if (!ensure()) return;
  ctx!.resume().catch(() => {});
  unlocked = true;
  if (prefs.music) startMusic();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { stopMusic(); ctx.suspend().catch(() => {}); }
    else { ctx.resume().catch(() => {}); if (prefs.music && unlocked) startMusic(); }
  });
}

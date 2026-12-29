// The chaos edit's score: the supplied song, with an angry band built underneath it from nothing.
// Same key, tuning and beat grid as the song (B minor, +45 cents, 101.19 BPM); impacts come from the picture's cue sheet.
//   node --import tsx scripts/chaos-audio.ts [song file]   → public/audio/chaos-score.wav
// Needs ffmpeg on the PATH. The song itself is not in the repo.
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BEAT, CHAOS_FRAMES, CHAOS_SCORE, CUT, HITS, beat} from '../src/chaos/cues';
import {rng} from '../src/film/mesh';
import {SR, TAU, type Bus, clamp, fft, filter, midi, saw as blep, writeWav} from './synth';

const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const song = path.resolve(process.argv[2] ?? path.join(PUB, 'audio/chaos-song.m4a'));
const N = (SR * CHAOS_FRAMES) / 60;
const rand = rng(666);
const noise = () => rand() * 2 - 1;
const TUNE = 2 ** (45 / 1200); // the song is mastered 45 cents sharp
const hz = (n: number) => midi(n) * TUNE;
const saw = (f: number) => blep(f, rand());
const S16 = BEAT / 4;

const bus = (): Bus => [new Float32Array(N), new Float32Array(N)];
const drums = bus();
const low = bus(); // everything below ~120 Hz that must stay clean and mono
const band = bus();
const fx = bus();
const send = bus();

type Opt = {gain?: number; pan?: number; hall?: number};
const put = (b: Bus, at: number, len: number, f: (t: number) => number, {gain = 1, pan = 0, hall = 0}: Opt = {}) => {
  const s = Math.round(at * SR);
  const l = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain;
  const r = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2 * gain;
  for (let i = Math.max(0, -s); i < len * SR && s + i < N; i++) {
    const v = f(i / SR);
    b[0][s + i] += v * l;
    b[1][s + i] += v * r;
    if (hall) (send[0][s + i] += v * l * hall), (send[1][s + i] += v * r * hall);
  }
};

// One chord per beat, eight-beat cycle, read off the song: Em A D G C#dim F# Bm Bm
const ROOT = [28, 33, 26, 31, 25, 30, 35, 23]; // bass, octave 1
const GTR = [40, 33, 38, 31, 37, 30, 35, 35];
/** how the band plays, by beat */
type Mode = 'open' | 'gallop' | 'fall' | 'stomp' | 'blast' | 'hush' | 'end';
const mode = (b: number): Mode => (b < 4 ? 'open' : b < 12 ? 'gallop' : b < 16 ? 'fall' : b < 20 ? 'stomp' : b < 24 ? 'blast' : b < 27 ? 'hush' : b < 28 ? 'gallop' : b < 29 ? 'hush' : 'end');

// ----------------------------------------------------------------- drums
const kicks: number[] = [];
const kick = (at: number, g = 1) => {
  kicks.push(at);
  let ph = 0;
  put(low, at, 0.3, (t) => {
    ph += (47 + 165 * Math.exp(-t * 42)) / SR;
    return Math.tanh(Math.sin(TAU * ph) * 2.6 * Math.exp(-t * 7)) * Math.min(1, t * 2000) * Math.min(1, (0.3 - t) * 40);
  }, {gain: 0.62 * g});
  const bp = filter('bp', 0.8);
  put(drums, at, 0.05, (t) => bp(noise(), 3400) * Math.exp(-t * 130) * 2.2 + Math.sin(TAU * 1900 * t) * Math.exp(-t * 300), {gain: 0.34 * g});
};
const snare = (at: number, g = 1) => {
  for (const pan of [-0.35, 0.35]) {
    const hp = filter('hp', 0.8);
    const bp = filter('bp', 0.7);
    put(drums, at, 0.34, (t) => {
      const n = noise();
      return Math.tanh((hp(n, 1700) * 0.8 * Math.exp(-t * 15) + bp(n, 900) * Math.exp(-t * 24) * 1.2 + (Math.sin(TAU * 196 * t) * 0.9 + Math.sin(TAU * 331 * t) * 0.5) * Math.exp(-t * 26)) * 2.4) * Math.min(1, t * 3000);
    }, {gain: 0.40 * g, pan, hall: 0.35});
  }
};
const hat = (at: number, g: number, decay = 60, pan = 0.3) => {
  const hp = filter('hp', 0.9);
  put(drums, at, 5 / decay, (t) => Math.tanh(hp(noise(), 7200) * 2) * Math.exp(-t * decay), {gain: 0.17 * g, pan});
};
const crash = (at: number, g = 1, decay = 2.2) => {
  for (const pan of [-0.8, 0.8]) {
    const hp = filter('hp', 0.7);
    const ring = [3170, 4210, 5330, 6790, 8230].map((f) => f * (1 + 0.02 * noise()));
    put(drums, at, 1.8, (t) => Math.tanh((hp(noise(), 3800) + ring.reduce((a, f) => a + Math.sin(TAU * f * t) * 0.10, 0)) * 1.6) * Math.exp(-t * decay) * Math.min(1, t * 1200), {gain: 0.20 * g, pan, hall: 0.2});
  }
};

// ------------------------------------------------------------------ bass
/** 808 through a dying amp: clean sub + clipped harmonics so it still hits on a phone */
const eight = (at: number, len: number, note: number, g = 1, from = note + 7) => {
  let ph = 0;
  const lp = filter('lp', 0.8);
  const hp = filter('hp', 0.7);
  const env = (t: number) => Math.min(1, t * 400) * Math.min(1, (len - t) * 60) * (0.62 + 0.38 * Math.exp(-t * 5));
  const osc: number[] = [];
  put(low, at, len, (t) => {
    ph += (hz(note) + (hz(from) - hz(note)) * Math.exp(-t * 30)) / SR;
    osc.push(ph);
    return Math.tanh(Math.sin(TAU * ph) * 1.7) * env(t);
  }, {gain: 0.56 * g});
  let i = 0;
  put(band, at, len, (t) => {
    const p = osc[i++] ?? 0;
    const x = Math.sin(TAU * p) + 0.35 * Math.sin(TAU * 2 * p + 0.6);
    return hp(lp(Math.tanh(x * 9 + 0.35) + 0.35 * Math.tanh(Math.sin(TAU * 3 * p) * 5), 1500 + 1800 * Math.exp(-t * 9)), 95) * env(t);
  }, {gain: 0.40 * g});
};
/** the growl: two folded saws through a talking formant */
const growl = (at: number, len: number, note: number, rate: number, g = 1) => {
  for (const pan of [-0.6, 0.6]) {
    const a = saw(hz(note) * (1 + pan * 0.006));
    const b = saw(hz(note + 12) * (1 - pan * 0.007));
    const f1 = filter('bp', 4);
    const f2 = filter('bp', 5);
    const lp = filter('lp', 1.4);
    put(band, at, len, (t) => {
      const w = 0.5 - 0.5 * Math.cos(TAU * rate * t);
      const x = Math.tanh((a() + b() * 0.7) * 3 + Math.sin(TAU * hz(note) * t) * 2);
      return Math.tanh((lp(x, 180 + 2600 * w) * 0.7 + f1(x, 320 + 620 * w) * 1.1 + f2(x, 900 + 1700 * w) * 0.8) * 2.2) * Math.min(1, t * 300) * Math.min(1, (len - t) * 80);
    }, {gain: 0.17 * g, pan});
  }
};

// --------------------------------------------------------------- guitars
// Plucked strings (Karplus–Strong) are written dry, then the whole take goes through one amp, as it would be played.
const di = bus();
const pluck = (ch: 0 | 1, at: number, len: number, note: number, g: number, mute: number) => {
  const period = SR / (hz(note) * (1 + (ch ? 0.0014 : -0.0014)));
  const M = Math.floor(period);
  const fr = period - M;
  const line = new Float32Array(M + 1);
  let s = 0;
  for (let i = 0; i <= M; i++) line[i] = s = s * 0.45 + noise() * 0.55;
  const keep = mute ? 0.93 : 0.9972;
  const dark = mute ? 0.42 : 0.18;
  let z = 0;
  let i = 0;
  const o = Math.round((at + rand() * 0.004) * SR);
  for (let n = 0; n < len * SR && o + n < N; n++) {
    const a = line[i];
    const b = line[(i + 1) % (M + 1)];
    const v = a + (b - a) * fr;
    z = v * (1 - dark) + z * dark;
    line[i] = z * keep;
    i = (i + 1) % (M + 1);
    if (o + n >= 0) di[ch][o + n] += v * g * Math.min(1, (len - n / SR) * 200);
  }
};
const chord = (at: number, len: number, note: number, g = 1, mute = 0) => {
  for (const ch of [0, 1] as const) for (const [k, a] of [[0, 1], [7, 0.85], [12, 0.6]]) pluck(ch, at + k * 0.0004, len, note + k, 0.5 * g * a, mute);
};
const amp = (b: Bus) => {
  for (const ch of [0, 1]) {
    const tight = filter('hp', 0.7);
    const mid = filter('bp', 0.6);
    const dc = filter('hp', 0.7);
    const cabLo = filter('hp', 0.9);
    const cabHi = filter('lp', 0.9);
    const cabHi2 = filter('lp', 0.7);
    const pres = filter('bp', 1.1);
    const thump = filter('bp', 1.3);
    for (let i = 0; i < N; i++) {
      let x = tight(b[ch][i], 140);
      x = Math.tanh((x + mid(x, 780) * 0.9) * 26 + 0.12);
      x = Math.tanh(dc(x, 60) * 5);
      const y = cabHi2(cabHi(cabLo(x, 88), 4700), 6200);
      band[ch][i] += (y + pres(y, 2500) * 0.55 + thump(x, 118) * 0.45) * 0.20;
    }
  }
};
const lead = (at: number, len: number, note: number, g: number, pan = 0) => {
  const v = [-0.12, 0, 0.13].map((d) => saw(hz(note + d)));
  const lp = filter('lp', 1.1);
  const bp = filter('bp', 1.2);
  const ph = saw(hz(note + 12));
  put(band, at, len, (t) => {
    const x = Math.tanh((v[0]() + v[1]() + v[2]() + ph() * 0.4) * 2.2);
    return (lp(x, 3600) * 0.6 + bp(x, 1900) * 0.6) * Math.min(1, t * 250) * Math.min(1, (len - t) * 90) * (0.72 + 0.28 * Math.sin(TAU * t * 26));
  }, {gain: 0.10 * g, pan, hall: 0.28});
};

// ----------------------------------------------------------- destruction
const explosion = (at: number, g: number) => {
  let ph = 0;
  put(low, at, 1.5, (t) => {
    ph += (27 + 78 * Math.exp(-t * 7)) / SR;
    return Math.tanh(Math.sin(TAU * ph) * 2) * Math.exp(-t * 2.6) * Math.min(1, t * 700);
  }, {gain: 0.62 * g});
  for (const pan of [-0.7, 0.7]) {
    const lp = filter('lp', 0.8);
    const lp2 = filter('lp', 0.7);
    let r = 0;
    put(fx, at, 1.9, (t) => {
      r = r * 0.985 + noise() * 0.17; // rumble with grit falling out of it
      const crackle = rand() < 0.0016 * Math.exp(-t * 1.4) ? noise() * 5 : 0;
      return Math.tanh((lp2(lp(noise() * 1.2 + r * 1.6 + crackle, 260 + 6800 * Math.exp(-t * 7)), 9000) * 2.4) * Math.exp(-t * 2.3)) * Math.min(1, t * 1500);
    }, {gain: 0.42 * g, pan, hall: 0.35});
  }
};
/** glass: a slap, then hundreds of pieces landing */
const glass = (at: number, g: number, n = 90, len = 0.9) => {
  for (const pan of [-0.6, 0.6]) {
    const hp = filter('hp', 0.8);
    put(fx, at, 0.16, (t) => hp(noise(), 3000) * Math.exp(-t * 34) * Math.min(1, t * 4000), {gain: 0.5 * g, pan, hall: 0.3});
  }
  for (let i = 0; i < n; i++) {
    const t0 = at + len * rand() ** 2.4;
    const f = 2200 + 8200 * rand();
    const d = 26 + 70 * rand();
    const f2 = f * (1.4 + rand() * 0.5);
    put(fx, t0, 6 / d, (t) => (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f2 * t)) * Math.exp(-t * d) * Math.min(1, t * 3000), {gain: 0.05 * g * (0.3 + rand()), pan: noise() * 0.9, hall: 0.3});
  }
};
const crack = (at: number, g: number) => {
  for (let i = 0; i < 9; i++) {
    const hp = filter('bp', 1.2);
    const f = 1500 + 3600 * rand();
    put(fx, at + (i ? 0.075 * rand() : 0), 0.05, (t) => hp(noise(), f) * Math.exp(-t * 120) * 3, {gain: g * (i ? 0.22 : 0.6), pan: noise() * 0.6, hall: 0.2});
  }
};
const whoosh = (at: number, pre: number, g: number) => {
  for (const pan of [-0.8, 0.8]) {
    const bp = filter('bp', 0.9);
    put(fx, at - pre, pre + 0.06, (t) => bp(noise(), 200 + 5200 * (t / pre) ** 2.4) * Math.min(1, t / pre) ** 3 * Math.min(1, (pre + 0.06 - t) * 25), {gain: 0.55 * g, pan, hall: 0.1});
  }
};
const roar = (at: number, len: number, base: number, g: number) => {
  for (const pan of [-0.5, 0.5]) {
    const s = saw(base * (1 + pan * 0.02));
    const s2 = saw(base * 0.503);
    const F = [filter('bp', 5), filter('bp', 6), filter('bp', 5)];
    let j = 0;
    put(fx, at, len, (t) => {
      j = j * 0.996 + noise() * 0.06;
      const u = t / len;
      const x = Math.tanh((s() + s2() + noise() * 0.8) * (1.5 + j) * 2.4);
      const open = Math.sin(Math.PI * u ** 0.6);
      return Math.tanh((F[0](x, 300 + 420 * open) * 1.5 + F[1](x, 850 + 500 * open) * 1.2 + F[2](x, 2500) * 0.6) * 2) * Math.min(1, t * 30) * (1 - u) ** 0.7;
    }, {gain: 0.36 * g, pan, hall: 0.45});
  }
};
const riser = (at: number, len: number, g: number) => {
  for (const pan of [-0.7, 0.7]) {
    const bp = filter('bp', 1.5);
    const lp = filter('lp', 1);
    let p = rand();
    put(fx, at, len, (t) => {
      const u = t / len;
      p += (hz(35) * 2 ** (u * u * 3)) / SR;
      return Math.tanh((bp(noise(), 300 * 26 ** u) + lp(2 * (p % 1) - 1, 400 + 5000 * u * u) * 0.8) * 1.8) * u ** 1.8 * Math.min(1, (len - t) * 90);
    }, {gain: 0.36 * g, pan, hall: 0.15});
  }
};
const siren = (from: number, to: number, g: number) => {
  let p = 0;
  const bp = filter('bp', 1.1);
  put(fx, from, to - from, (t) => {
    p += (720 + 260 * Math.sign(Math.sin(TAU * t / (2 * BEAT * 0.5)))) / SR;
    return bp(Math.tanh(Math.sin(TAU * p) * 4), 1300) * Math.min(1, t * 40) * Math.min(1, (to - from - t) * 30);
  }, {gain: 0.13 * g, hall: 0.35});
};

// ------------------------------------------------------------ arrangement
const LEAD = [[71, 76, 79, 76], [73, 76, 81, 76], [74, 78, 81, 78], [74, 79, 83, 79], [73, 76, 79, 76], [73, 78, 82, 78], [74, 78, 83, 78], [71, 74, 78, 82]];
for (let b = 0; b < CUT.end; b++) {
  const t = beat(b);
  const k = b % 8;
  const m = mode(b);
  const at = (s: number) => t + s * S16;
  if (m === 'open') {
    eight(t, BEAT * 0.98, ROOT[k], 0.95);
    if (b % 2 === 0) kick(t), kick(at(3), 0.8);
    else snare(t);
    chord(t, BEAT * 0.96, GTR[k], 0.9);
    if (b === 3) for (const s of [1, 2, 2.5, 3, 3.5]) snare(at(s), 0.55 + s * 0.12);
    for (const s of [0, 2]) hat(at(s), 0.8);
  }
  if (m === 'gallop') {
    eight(t, S16 * 2.9, ROOT[k], 1);
    eight(at(3), S16 * 0.95, ROOT[k], 0.8, ROOT[k] + 12);
    kick(t);
    if (b % 2 === 0) kick(at(2), 0.8), kick(at(3), 0.9);
    else snare(t), kick(at(3), 0.85);
    chord(t, b % 4 === 0 ? BEAT * 0.5 : S16 * 1.6, GTR[k], 1, b % 4 === 0 ? 0 : 1);
    chord(at(2), S16 * 0.92, GTR[k], 0.95, 1);
    chord(at(3), S16 * 0.92, GTR[k], 0.95, 1);
    for (let s = 0; s < 4; s++) hat(at(s), s % 2 ? 0.55 : 1, s === 2 ? 22 : 60, s % 2 ? -0.4 : 0.4);
    if (b >= 8) LEAD[k].forEach((n, s) => lead(at(s), S16 * 0.95, n, 0.75, s % 2 ? 0.5 : -0.5));
    if (b % 4 === 3) growl(at(2), S16 * 2, ROOT[k] + 12, 1 / (S16 * 1), 1.1);
  }
  if (m === 'fall') {
    // every beat he goes through a floor; everything slides down with him
    eight(t, BEAT * 0.98, ROOT[k], 1.1, ROOT[k] + 24);
    kick(t, 1.1);
    kick(at(1.5), 0.7);
    if (b % 2) snare(t, 1.1);
    chord(t, BEAT * 0.9, GTR[k], 1);
    for (let s = 0; s < 8; s++) lead(t + s * S16 * 0.5, S16 * 0.48, [...LEAD[k], ...LEAD[k].map((n) => n - 12)].sort((x, y) => y - x)[s], 0.8, s % 2 ? 0.7 : -0.7);
    for (let s = 0; s < 4; s++) hat(at(s), 0.7);
  }
  if (m === 'stomp') {
    // half-time: the giant walks
    if (b % 2 === 0) kick(t, 1.2), kick(at(0.5), 0.8);
    else snare(t, 1.25);
    eight(t, BEAT * 0.98, ROOT[k], 1.15, ROOT[k] + 12);
    growl(t, BEAT * 0.96, ROOT[k] + 12, [1, 2, 3, 4][b % 4] / BEAT, 1.35);
    chord(t, S16 * 1.3, GTR[k], 1.1, 1);
    if (b % 2) chord(at(2.5), S16 * 1.2, GTR[k] + 6, 1, 1); // a tritone where the ear wants the root
    if (b === 19) for (let s = 0; s < 8; s++) snare(t + s * S16 * 0.5, 0.5 + s * 0.07);
  }
  if (m === 'blast' || m === 'end') {
    for (let s = 0; s < 4; s++) {
      kick(at(s), s ? 0.72 : 1.05);
      if (s % 2 === 0) snare(at(s), s ? 0.62 : 1.05);
      hat(at(s), 1, 40, s % 2 ? -0.5 : 0.5);
      chord(at(s), S16 * 0.97, GTR[k], s ? 0.85 : 1.05, s ? 1 : 0);
      lead(at(s), S16 * 0.96, LEAD[k][s] + (m === 'end' ? 12 : 0), 0.95, s % 2 ? 0.5 : -0.5);
    }
    eight(t, BEAT * 0.98, m === 'end' ? [30, 25, 23][b - 29] ?? 23 : ROOT[k], 1.2, ROOT[k] + 12);
    if (m === 'end') growl(t, BEAT * 0.96, ROOT[k] + 12, 2 / BEAT, 1.1);
  }
  if (m === 'hush' && b < 27) {
    // heartbeat under a muffled song
    for (const [s, g] of [[0, 0.55], [1.2, 0.38]] as const) {
      let ph = 0;
      put(low, at(s), 0.3, (x) => {
        ph += (44 + 30 * Math.exp(-x * 30)) / SR;
        return Math.sin(TAU * ph) * Math.exp(-x * 11) * Math.min(1, x * 300);
      }, {gain: g});
    }
  }
}
for (const c of [0, 4, 6, 8, 10, 12, 14, 16, 18, 20, 21, 22, 23, 27, 29, 30]) crash(beat(c), c % 4 === 0 ? 1.1 : 0.85);
amp(di);

// every break on screen is heard: cracks, glass and explosions scaled by the cue sheet
const BOOM = new Set([0, 1, 5, 5.5, 7, 11, 14, 18, 19, 23, 27, 29, 30, 31]);
const GLASS = new Set([1, 4, 7, 10, 11, 13, 14, 15, 18, 27, 30, 31]);
const CRACK = new Set([3, 3.5, 9, 9.5, 15, 22, 25, 26]);
for (const [n, s] of HITS) {
  if (BOOM.has(n)) explosion(beat(n), 0.45 + 0.6 * s);
  if (GLASS.has(n)) glass(beat(n), 0.6 + 0.6 * s, n >= 30 ? 170 : 90, n >= 30 ? 0.42 : 0.9);
  if (CRACK.has(n)) crack(beat(n), 0.5 + s);
}
for (const c of [2, 4, 6, 8, 10, 12, 13, 14, 15, 16, 20]) whoosh(beat(c), 0.26, 0.8);
for (const c of [20, 21, 22, 23]) explosion(beat(c), 0.42); // four words land
siren(beat(0), beat(2), 1);
siren(beat(28.95), beat(31), 0.8);
roar(beat(18.95), BEAT * 1.9, 88, 1);
roar(beat(28.98), BEAT * 2, 74, 0.9);
riser(beat(8), BEAT * 2, 0.55); // fans spinning up
riser(beat(25), BEAT * 2, 0.9);
riser(beat(28.1), BEAT * 0.88, 0.8);
{
  // rope creak as the portrait slips
  for (const c of [25, 26]) {
    const s = saw(61);
    const bp = filter('bp', 9);
    put(fx, beat(c) + 0.05, 0.5, (t) => bp(s() * (0.4 + rand()), 620 + 420 * Math.sin(t * 9)) * Math.sin((Math.PI * t) / 0.5), {gain: 0.5, hall: 0.5});
  }
  // the big one: two octaves of floor disappearing
  let ph = 0;
  put(low, beat(29), BEAT * 2, (t) => {
    ph += (29 + 88 * Math.exp(-t * 3.2)) / SR;
    return Math.tanh(Math.sin(TAU * ph) * 3) * Math.exp(-t * 0.8) * Math.min(1, t * 500) * Math.min(1, (BEAT * 2 - t) * 30);
  }, {gain: 0.55});
}

// -------------------------------------------------------------- the song
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', song, '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], {maxBuffer: 1 << 28});
const pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
if (pcm.length < N * 2 * 0.98) throw new Error(`${song} is shorter than the edit`);
const vox = bus();
{
  let head = 0; // read position, so the end can grind to a halt like a cut-power turntable
  const hp = [0, 1].map(() => [filter('hp', 0.55), filter('hp', 1.3)]);
  const lp = [0, 1].map(() => [filter('lp', 0.75), filter('lp', 0.75)]);
  const air = [0, 1].map(() => filter('hp', 0.7));
  for (let i = 0; i < N; i++) {
    const n = (i / SR - beat(0)) / BEAT;
    head += n < CUT.end ? 1 : Math.max(0, 1 - (n - CUT.end) / 0.7);
    const j = Math.floor(head);
    const f = head - j;
    const hush = clamp((n - 23.95) / 0.1, 0, 1) * clamp((27 - n) / 0.05, 0, 1);
    const cut = 18000 * (1 - hush) + hush * (1500 + 1800 * clamp((n - 25) / 2, 0, 1) ** 2);
    for (const ch of [0, 1]) {
      const v = (pcm[j * 2 + ch] ?? 0) * (1 - f) + (pcm[j * 2 + 2 + ch] ?? 0) * f;
      let x = hp[ch][1](hp[ch][0](v, 165), 165); // its low end makes way for ours
      x = lp[ch][1](lp[ch][0](x, cut), cut);
      vox[ch][i] = (x + air[ch](x, 3000) * 0.5 * (1 - hush)) * (1 - 0.3 * hush);
    }
  }
}

// ------------------------------------------------------------------ hall
const size = 1 << Math.ceil(Math.log2(N + SR * 2));
const hall = bus();
for (const ch of [0, 1]) {
  const ir = new Float64Array(size);
  const im = new Float64Array(size);
  const lp = filter('lp', 0.7);
  const hp = filter('hp', 0.7);
  for (let i = 0; i < SR * 1.5; i++) {
    const t = i / SR;
    ir[i] = hp(lp(noise(), 1200 + 7000 * Math.exp(-t * 3)), 240) * Math.exp(-t * 4.2) * Math.min(1, t * 90) * 0.028;
  }
  const x = new Float64Array(size);
  const xi = new Float64Array(size);
  x.set(send[ch]);
  fft(ir, im);
  fft(x, xi);
  for (let i = 0; i < size; i++) {
    const r = x[i] * ir[i] - xi[i] * im[i];
    xi[i] = x[i] * im[i] + xi[i] * ir[i];
    x[i] = r;
  }
  fft(x, xi, true);
  for (let i = 0; i < N; i++) hall[ch][i] = x[i];
}

// ---------------------------------------------------------------- master
kicks.sort((a, b) => a - b);
const G = {vox: 1.15, drums: 0.95, low: 0.95, band: 0.78, fx: 0.72, hall: 0.6};
const out = bus();
for (const ch of [0, 1]) {
  const subLp = [filter('lp', 0.7), filter('lp', 0.7)];
  const infra = filter('hp', 0.7);
  const bandHp = filter('hp', 0.7);
  const lid = [filter('lp', 0.54), filter('lp', 1.3)]; // clipped fizz above 15 kHz makes AAC encoders overshoot
  let k = -1;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    while (k + 1 < kicks.length && t >= kicks[k + 1]) k++;
    const d = k < 0 ? 0 : Math.exp(-(t - kicks[k]) * 16) * Math.min(1, (t - kicks[k]) * 600);
    const n = (t - beat(0)) / BEAT;
    const gap = n > 27.98 && n < 28.98; // the held breath before the bomb
    const quiet = gap ? 0.45 : 1 - 0.45 * clamp((n - 24.6) / 0.6, 0, 1) * clamp((27 - n) / 0.02, 0, 1);
    const lowMono = subLp[1](subLp[0](low[0][i] + low[1][i], 190), 190) * 0.5;
    const bass = Math.tanh(infra(lowMono, 24) * 4.2 * G.low); // clipped on its own so it never smears the voice
    const top = vox[ch][i] * G.vox * (1 - 0.30 * d) + drums[ch][i] * G.drums + bandHp(band[ch][i], 100) * G.band * (1 - 0.35 * d) * (gap ? 0.15 : 1) + fx[ch][i] * G.fx + hall[ch][i] * G.hall;
    // two clippers in a row: loud and ugly on purpose, with the voice riding on a flat-topped sub
    out[ch][i] = lid[1](lid[0](Math.tanh((bass + Math.tanh(top * 1.6) * 0.8) * 1.25), 15000), 15000) * quiet;
  }
}
// look-ahead limiter, then a hard stop with the picture
const AHEAD = Math.round(SR * 0.0025);
const CEIL = 0.72;
const DRIVE = 0.86;
let g = 1;
const need = new Float32Array(N);
for (let i = 0; i < N; i++) need[i] = Math.min(1, CEIL / Math.max(1e-6, Math.abs(out[0][i] * DRIVE), Math.abs(out[1][i] * DRIVE)));
const hold = new Float32Array(N);
for (let i = 0; i < N; i++) {
  let m = 1;
  for (let j = i; j < Math.min(N, i + AHEAD); j++) m = Math.min(m, need[j]);
  hold[i] = m;
}
let peak = 0;
for (let i = 0; i < N; i++) {
  g = hold[i] < g ? g + (hold[i] - g) * 0.06 : g + (hold[i] - g) * 0.0012;
  const t = i / SR;
  const fade = Math.min(1, t * 200) * clamp((N / SR - 0.02 - t) / 0.12, 0, 1);
  for (const ch of [0, 1]) {
    out[ch][i] = clamp(out[ch][i] * DRIVE * g, -CEIL, CEIL) * fade;
    peak = Math.max(peak, Math.abs(out[ch][i]));
  }
}
if (!Number.isFinite(peak) || peak < 0.1) throw new Error(`Score rendered badly (peak ${peak})`);
const file = path.join(PUB, CHAOS_SCORE);
writeWav(file, out, 1, rand);
console.log(`score → ${file}  (peak ${peak.toFixed(3)})`);

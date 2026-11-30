// Gemini 4 Neon: a 30 s silent kinetic-typography explainer (1080×1920, 60 fps).
// The type is the video: every beat is a few giant words that slam, slide, rise or count in, hard-cut to the next.
// Every number on screen was checked on 2026-11-30 against:
//   Google Cloud docs (models/gemini/4-neon + developer guide), artificialanalysis.ai/articles/gemini-4-neon-intelligence-gain,
//   9to5google.com/2026/11/18/gemini-4-neon-announcement, datacamp.com/blog/gemini-4-neon.
// Benchmark scores are Google-reported (model card table). Unofficial fan explainer, no Google logos used.
import React, {useEffect, useState, type CSSProperties} from 'react';
import {AbsoluteFill, Easing, Sequence, cancelRender, continueRender, delayRender, interpolate, random, spring, staticFile, useCurrentFrame} from 'remotion';
import {ensureFonts} from '../engine/assets';

export const NEON_ID = 'GeminiNeon30s';
export const NEON_FRAMES = 1800;
const FPS = 60;
const W = 1080;
const H = 1920;
const TEXT_W = 930; // width giant lines are fitted to

const C = {
  cyan: '#22F3FF',
  mag: '#FF2BD6',
  vio: '#8B5CFF',
  lime: '#C6FF3D',
  white: '#F7F8FF',
  dim: 'rgba(214,222,255,0.55)',
  faint: 'rgba(214,222,255,0.30)',
  ink: '#07020F',
};
const DISPLAY = '"Montserrat", sans-serif';
const MONO = '"Geist Mono", monospace';

// ---------------------------------------------------------------- helpers
// expo-like ease-out that lands exactly on 1 (Easing.out(Easing.exp) stops at 0.999, so count-ups ended one short)
const EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const k = (f: number, a: number, b: number, from = 0, to = 1, easing = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});
const glow = (c: string, s = 1) => `0 0 ${5 * s}px ${c}, 0 0 ${16 * s}px ${c}, 0 0 ${42 * s}px ${c}`;

// neon-tube power-on: two soft stutters (≤ 3 dips/s, never fully dark — photosensitivity-safe), then a gentle hum
const FLICK = [0.45, 1, 1, 0.5, 1, 1, 1, 1];
const flicker = (f: number, start: number) => {
  const a = f - start;
  if (a < 0) return 0;
  const i = Math.floor(a / 6);
  return i < FLICK.length ? FLICK[i] : 0.94 + 0.06 * Math.sin(f * 0.7);
};

let extraFonts: Promise<unknown> | null = null;
const loadExtraFonts = () =>
  (extraFonts ??= Promise.all(
    (['normal', 'italic'] as const).map(async (style) => {
      const face = new FontFace('Montserrat', `url("${staticFile(`fonts/montserrat-latin-900-${style}.woff2`)}") format("woff2")`, {weight: '900', style});
      await face.load();
      document.fonts.add(face);
    }),
  ));

// text width at 100 px, measured only after the fonts are loaded (content renders only then)
const widths = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
const width100 = (text: string) => {
  let w = widths.get(text);
  if (w === undefined) {
    measureCtx ??= document.createElement('canvas').getContext('2d')!;
    measureCtx.font = 'italic 900 100px "Montserrat"';
    w = measureCtx.measureText(text).width;
    widths.set(text, w);
  }
  return w;
};

// ---------------------------------------------------------------- the script
type Col = 'W' | 'C' | 'M' | 'L' | 'D' | 'K';
type Anim = 'slam' | 'zoom' | 'up' | 'down' | 'left' | 'right' | 'letters' | 'flick' | 'type' | 'none';
type Line = {
  t: string;
  r?: string; // right-hand column (leaderboard rows)
  a?: Anim;
  c?: Col;
  d?: number; // delay in frames
  s?: number; // share of the text width to fill (giant lines)
  max?: number; // px cap for giant lines
  mono?: boolean; // small mono kicker instead of giant type
  px?: number; // mono size
  count?: {to: number; dp?: number; pre?: string; post?: string; sep?: boolean};
  strike?: number; // frame the strike-through draws in
  dimAt?: number;
  neon?: boolean;
};
type Beat = {dur: number; lines: Line[]; rot?: number; bg?: Col; align?: 'left'; foot?: boolean};

const COL: Record<Col, string> = {W: C.white, C: C.cyan, M: C.mag, L: C.lime, D: C.dim, K: C.ink};
const GLOW: Record<Col, string | null> = {W: C.vio, C: C.cyan, M: C.mag, L: C.lime, D: null, K: null};

const kick = (t: string, c: Col = 'C', d = 0): Line => ({t, mono: true, a: 'type', c, d});

const SECTIONS: Array<{label: string; beats: Beat[]}> = [
  {
    label: 'INTRO',
    beats: [
      {dur: 14, lines: [{t: 'NEW', a: 'slam'}]},
      {dur: 14, lines: [{t: 'MODEL', a: 'slam', c: 'C'}]},
      {dur: 16, rot: -6, lines: [{t: 'DROP', a: 'slam', c: 'M'}]},
      {dur: 30, lines: [{t: 'GEMINI 4', a: 'letters'}]},
      {dur: 50, lines: [{t: 'GEMINI 4', a: 'none', s: 0.62}, {t: 'NEON', a: 'flick', neon: true}]},
      {dur: 26, lines: [kick('LIVE SINCE'), {t: '18.11.2026', a: 'up', c: 'C'}]},
    ],
  },
  {
    label: 'SPEED',
    beats: [
      {dur: 36, lines: [{t: 'CARBON-LEVEL', a: 'left'}, {t: 'BRAINS.', a: 'right', d: 6, c: 'M'}]},
      {dur: 36, lines: [{t: 'FLASH-LEVEL', a: 'left'}, {t: 'SPEED.', a: 'right', d: 6, c: 'C'}]},
      {dur: 50, lines: [kick('OUTPUT SPEED'), {t: '~110', a: 'slam', c: 'C', count: {to: 110, pre: '~'}}, {t: 'TOKENS / SEC', a: 'up', d: 10, s: 0.8}]},
      {dur: 30, rot: 4, lines: [{t: 'CARBON', a: 'down', c: 'D', s: 0.7}, {t: '~57', a: 'slam', c: 'D', d: 4}]},
      {dur: 58, bg: 'L', lines: [{t: 'NEARLY', a: 'up', c: 'K'}, {t: '2×', a: 'slam', c: 'K', d: 6, max: 460}, {t: 'FASTER', a: 'up', c: 'K', d: 12}]},
    ],
  },
  {
    label: 'LEADERBOARD',
    beats: [
      {dur: 12, lines: [{t: 'THE', a: 'slam'}]},
      {dur: 16, lines: [{t: 'LEADER', a: 'slam', c: 'C'}]},
      {dur: 20, rot: -5, lines: [{t: 'BOARD', a: 'slam', c: 'M'}]},
      {dur: 30, lines: [kick('ARTIFICIAL ANALYSIS'), {t: 'CODING', a: 'up'}, {t: 'AGENT INDEX', a: 'up', d: 5, c: 'C'}]},
      {
        dur: 110,
        align: 'left',
        lines: [
          kick('AA CODING AGENT INDEX'),
          {t: '#1 NEON', r: '59', a: 'right', d: 54, neon: true, max: 150},
          {t: '#2 FABLE 5.2', r: '58', a: 'right', d: 36, max: 84, dimAt: 80},
          {t: '#2 OPUS 5.5', r: '58', a: 'right', d: 18, max: 84, dimAt: 80},
          {t: '#4 CARBON', r: '55', a: 'right', d: 0, max: 84, dimAt: 80},
        ],
      },
      {dur: 40, lines: [kick('NEON COST PER TASK'), {t: '$6.86', a: 'slam', c: 'L'}, {t: 'PER TASK', a: 'up', d: 6, s: 0.7}]},
      {dur: 30, rot: -3, lines: [kick('FABLE 5.2 + CLAUDE CODE', 'D'), {t: '$15.47', a: 'slam', c: 'D', strike: 8}]},
      {dur: 40, lines: [kick('AA INTELLIGENCE INDEX'), {t: '61', a: 'zoom', count: {to: 61}, max: 460}]},
      {dur: 30, rot: -4, lines: [{t: '#3', a: 'slam', c: 'M', max: 400}, {t: 'OVERALL', a: 'up', d: 5}]},
      {dur: 32, lines: [kick('AGENT ARENA · 1336'), {t: '#2', a: 'slam', c: 'C', max: 400}, {t: 'GLOBAL', a: 'up', d: 5}]},
    ],
  },
  {
    label: 'BENCHMARKS',
    beats: [
      {dur: 30, lines: [{t: 'BENCH', a: 'left'}, {t: 'MARKS', a: 'right', c: 'C', d: 4}]},
      {dur: 40, lines: [kick('GOOGLE-REPORTED'), {t: 'VS OPUS 5.5', a: 'up'}, {t: '& GPT-6.2 SOL', a: 'up', d: 5, c: 'D'}]},
      {dur: 70, lines: [kick('GRAPHWALKS · 1M CONTEXT'), {t: '95.2%', a: 'slam', c: 'C', count: {to: 95.2, dp: 1, post: '%'}}, kick('SOL 80.1 · OPUS 66.8', 'D', 20)]},
      {dur: 70, bg: 'C', lines: [kick('AUTOMATIONBENCH', 'K'), {t: '#1', a: 'slam', c: 'K', max: 400}, {t: '56.3%', a: 'up', c: 'K', d: 8, count: {to: 56.3, dp: 1, post: '%'}, s: 0.8}]},
      {dur: 50, rot: -4, lines: [kick('HLE-DIAMOND'), {t: '71.3%', a: 'zoom', count: {to: 71.3, dp: 1, post: '%'}}, kick('OPUS 67.9 · SOL 64.0', 'D', 16)]},
      {dur: 50, lines: [kick('RIEMANNBENCH · MATH'), {t: '84.0%', a: 'slam', c: 'M', count: {to: 84, dp: 1, post: '%'}}, kick('OPUS 80.0 · SOL 80.0', 'D', 16)]},
      {dur: 50, rot: 3, lines: [kick('VENDING-BENCH 2'), {t: '#1', a: 'slam', c: 'L', max: 400}, {t: '$16,843', a: 'up', d: 6, s: 0.8}]},
    ],
  },
  {
    label: 'SPECS',
    beats: [
      {dur: 50, lines: [kick('CONTEXT WINDOW'), {t: '1M', a: 'slam', max: 460}, {t: '1,048,576 TOKENS', mono: true, a: 'none', c: 'C', d: 8, count: {to: 1048576, sep: true, post: ' TOKENS'}}]},
      {dur: 40, lines: [{t: '65K', a: 'zoom', c: 'C', max: 400}, {t: 'OUTPUT / RESPONSE', a: 'up', d: 6}]},
      {dur: 30, lines: [{t: '4', a: 'slam', c: 'M', max: 460}, {t: 'THINKING LEVELS', a: 'up', d: 5}]},
      {dur: 10, lines: [kick('THINKING'), {t: 'LOW', a: 'slam'}]},
      {dur: 10, lines: [kick('THINKING'), {t: 'MED', a: 'slam'}]},
      {dur: 10, lines: [kick('THINKING'), {t: 'HIGH', a: 'slam', c: 'C'}]},
      {dur: 14, rot: -5, lines: [kick('THINKING'), {t: 'XHIGH', a: 'slam', c: 'M'}]},
      {dur: 9, lines: [kick('INPUT'), {t: 'TEXT', a: 'slam'}]},
      {dur: 9, lines: [kick('INPUT'), {t: 'IMAGE', a: 'slam', c: 'C'}]},
      {dur: 9, lines: [kick('INPUT'), {t: 'AUDIO', a: 'slam'}]},
      {dur: 9, lines: [kick('INPUT'), {t: 'VIDEO', a: 'slam', c: 'M'}]},
      {dur: 9, lines: [kick('INPUT'), {t: 'PDF', a: 'slam'}]},
      {dur: 15, lines: [kick('OUTPUT'), {t: '→ TEXT', a: 'slam', c: 'C'}]},
      {
        dur: 46,
        lines: [
          {t: 'FUNCTION CALLING', a: 'right'},
          {t: 'CODE EXECUTION', a: 'left', d: 6, c: 'C'},
          {t: 'SEARCH GROUNDING', a: 'right', d: 12},
          {t: 'COMPUTER USE', a: 'left', d: 18, c: 'M'},
        ],
      },
      {dur: 30, lines: [{t: 'NEON PLANS.', a: 'left', c: 'M'}, {t: 'HYDROGEN', a: 'right', d: 5}, {t: 'EXECUTES.', a: 'right', d: 9, c: 'C'}]},
    ],
  },
  {
    label: 'PRICE',
    beats: [
      {dur: 20, rot: -5, lines: [{t: 'PRICE?', a: 'slam', c: 'L'}]},
      {dur: 30, lines: [kick('PER 1M TOKENS'), {t: '$3', a: 'slam', c: 'C', max: 460}, {t: 'INPUT', a: 'up', d: 5, s: 0.6}]},
      {dur: 30, lines: [kick('PER 1M TOKENS'), {t: '$15', a: 'slam', c: 'M', max: 460}, {t: 'OUTPUT', a: 'up', d: 5, s: 0.6}]},
      {dur: 20, lines: [{t: 'BATCH & FLEX', a: 'up'}, {t: 'HALF OFF', a: 'up', d: 3, c: 'C'}]},
      {dur: 30, lines: [kick('BATCH / FLEX'), {t: '$1.50', a: 'left'}, {t: '$7.50', a: 'right', d: 4, c: 'L'}]},
      {dur: 40, bg: 'L', lines: [kick('COST PER TASK VS CARBON', 'K'), {t: '−17%', a: 'slam', c: 'K'}, kick('$6.44 VS $7.76', 'K', 10)]},
      {dur: 40, rot: 4, lines: [{t: '~40%', a: 'zoom', c: 'C'}, {t: 'FASTER', a: 'up', d: 5}, kick('~21 VS ~36 MIN PER TASK', 'D', 10)]},
    ],
  },
  {
    label: 'GET IT',
    beats: [
      {dur: 16, lines: [kick('GET IT ON'), {t: 'GEMINI APP', a: 'slam'}, kick('AI PRO & ULTRA', 'D')]},
      {dur: 16, rot: -4, lines: [kick('GET IT ON'), {t: 'ANTIGRAVITY', a: 'slam', c: 'C'}, kick('AI PRO & ULTRA', 'D')]},
      {dur: 16, lines: [kick('GET IT ON'), {t: 'GEMINI API', a: 'slam'}, kick('PAID TIER', 'D')]},
      {dur: 16, rot: 4, lines: [kick('GET IT ON'), {t: 'AI STUDIO', a: 'slam', c: 'M'}, kick('GOOGLE AI STUDIO', 'D')]},
      {dur: 16, lines: [kick('GET IT ON'), {t: 'ENTERPRISE', a: 'slam', c: 'C'}, kick('GEMINI ENTERPRISE', 'D')]},
      {dur: 30, bg: 'C', lines: [{t: 'LIVE', a: 'slam', c: 'K'}, {t: 'NOW.', a: 'up', c: 'K', d: 5}]},
      {
        dur: 100,
        foot: true,
        lines: [
          {t: 'GEMINI 4', a: 'letters', s: 0.72},
          {t: 'NEON', a: 'flick', neon: true, d: 10},
          kick('CARBON BRAINS · FLASH SPEED', 'C', 34),
          kick('model: gemini-4-neon', 'W', 48),
        ],
      },
    ],
  },
];

// timeline: absolute start of every beat + section starts for the HUD / cut flashes
const BEATS: Array<Beat & {from: number}> = [];
const SECTION_STARTS: Array<{from: number; label: string}> = [];
{
  let t = 0;
  for (const s of SECTIONS) {
    SECTION_STARTS.push({from: t, label: s.label});
    for (const b of s.beats) {
      BEATS.push({...b, from: t});
      t += b.dur;
    }
  }
  if (t !== NEON_FRAMES) throw new Error(`Gemini Neon script is ${t} frames, expected ${NEON_FRAMES}`);
}

// ---------------------------------------------------------------- type rendering
/** RGB-split glitch: cyan + magenta copies offset by `amt` */
const Glitch: React.FC<{f: number; amt: number; style: CSSProperties; children: React.ReactNode}> = ({f, amt, style, children}) => {
  const on = amt > 0.03;
  const j = on ? (random(`g${f}`) - 0.5) * 2 : 0;
  const dx = amt * 18;
  const ghost: CSSProperties = {...style, position: 'absolute', inset: 0, textShadow: 'none', mixBlendMode: 'screen', opacity: 0.9};
  return (
    <div style={{position: 'relative', display: 'inline-block'}}>
      {on && <div style={{...ghost, color: C.cyan, transform: `translate(${-dx + j * 8}px, ${j * 4}px)`}}>{children}</div>}
      {on && <div style={{...ghost, color: C.mag, transform: `translate(${dx - j * 8}px, ${-j * 4}px)`}}>{children}</div>}
      <div style={{...style, position: 'relative'}}>{children}</div>
    </div>
  );
};

const lineSize = (l: Line) => {
  if (l.mono) return l.px ?? 34;
  const w = width100(l.r ? `${l.t}  ${l.r}` : l.t) * 1.06; // italic overhang
  return Math.min(l.max ?? 400, (100 * TEXT_W * (l.s ?? 1)) / w);
};

const fmt = (l: Line, p: number) => {
  if (!l.count) return l.t;
  const {to, dp = 0, pre = '', post = '', sep} = l.count;
  const v = to * p;
  return pre + (sep ? Math.round(v).toLocaleString('en-US') : v.toFixed(dp)) + post;
};

const LineView: React.FC<{l: Line; lf: number; f: number}> = ({l, lf, f}) => {
  const t = lf - (l.d ?? 0);
  const size = lineSize(l);
  const col = l.c ?? 'W';
  const p = spring({frame: t, fps: FPS, config: {damping: 14, stiffness: 230, mass: 0.6}});
  const a = l.a ?? 'none';
  const hidden = t < 0 && a !== 'none';
  const animating = t < 22;

  let text = fmt(l, k(t, 0, 28, 0, 1, EXPO));
  if (a === 'type') text = text.slice(0, Math.max(0, Math.floor(t * 1.8)));

  let transform = '';
  let opacity = hidden ? 0 : 1;
  if (a === 'slam') {
    transform = `scale(${2.4 - 1.4 * p})`;
    opacity *= Math.min(1, 0.4 + p * 2); // visible from its first frame: words cut into each other, no black strobe frame
  } else if (a === 'zoom') transform = `scale(${0.25 + 0.75 * p}) rotate(${(1 - p) * -12}deg)`;
  else if (a === 'left') transform = `translateX(${-(1 - p) * 1200}px) skewX(${(1 - p) * 25}deg)`;
  else if (a === 'right') transform = `translateX(${(1 - p) * 1200}px) skewX(${-(1 - p) * 25}deg)`;
  else if (a === 'up' || a === 'down') transform = `translateY(${(a === 'up' ? 1 : -1) * (1 - p) * 110}%)`;
  else if (a === 'flick') opacity *= flicker(lf, l.d ?? 0);
  if (l.dimAt) opacity *= 1 - 0.65 * k(lf, l.dimAt, l.dimAt + 10);

  const neonStyle = l.neon ? {color: '#FFF0FC', textShadow: `0 0 8px #fff, 0 0 26px ${C.mag}, 0 0 64px ${C.mag}, 0 0 130px ${C.vio}`} : null;
  const g = GLOW[col];
  const style: CSSProperties = l.mono
    ? {fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: 6, lineHeight: 1.5, color: COL[col], whiteSpace: 'pre', textShadow: g ? glow(g, 0.35) : 'none'}
    : {fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: size, lineHeight: 0.98, letterSpacing: -1, color: COL[col], whiteSpace: 'pre', textShadow: g ? glow(g, 0.7) : 'none', ...neonStyle};
  // fresh line → short RGB split, the beat's "hit"
  const hit = t >= 0 && !l.mono ? Math.exp(-t / 2.5) : 0;

  let body: React.ReactNode;
  if (a === 'letters') {
    body = (
      <div style={{...style, display: 'flex'}}>
        {text.split('').map((ch, i) => {
          const q = spring({frame: t - i * 2, fps: FPS, config: {damping: 13, stiffness: 240, mass: 0.6}});
          return (
            <span key={i} style={{display: 'inline-block', overflow: animating ? 'hidden' : 'visible'}}>
              <span style={{display: 'inline-block', transform: `translateY(${(1 - q) * 110}%) rotate(${(1 - q) * 18}deg)`}}>{ch === ' ' ? ' ' : ch}</span>
            </span>
          );
        })}
      </div>
    );
  } else if (l.r) {
    body = (
      <div style={{display: 'flex', width: TEXT_W, justifyContent: 'space-between', alignItems: 'baseline'}}>
        <Glitch f={f} amt={hit} style={style}>{text}</Glitch>
        <Glitch f={f} amt={hit} style={style}>{l.r}</Glitch>
      </div>
    );
  } else body = <Glitch f={f} amt={hit} style={style}>{text || ' '}</Glitch>;

  const masked = (a === 'up' || a === 'down') && animating;
  return (
    <div style={{position: 'relative', overflow: masked ? 'hidden' : 'visible', opacity, marginTop: l.mono ? 6 : 0}}>
      <div style={{transform}}>{body}</div>
      {l.strike !== undefined && (
        <div style={{position: 'absolute', left: 0, top: '48%', height: size * 0.08, width: `${k(lf, l.strike, l.strike + 8) * 100}%`, background: C.mag, boxShadow: glow(C.mag, 0.6), transform: 'rotate(-4deg)'}} />
      )}
    </div>
  );
};

const BeatView: React.FC<{b: Beat; f: number}> = ({b, f}) => {
  const lf = useCurrentFrame();
  const punch = 1 + 0.08 * Math.exp(-lf / 5);
  const push = 1 + 0.045 * (lf / b.dur);
  const sh = 12 * Math.exp(-lf / 5);
  const dx = (random(`sx${f}`) - 0.5) * sh;
  const dy = (random(`sy${f}`) - 0.5) * sh;
  return (
    <AbsoluteFill>
      {b.bg && <AbsoluteFill style={{background: COL[b.bg], clipPath: `inset(0 ${100 * (1 - k(lf, 0, 6))}% 0 0)`}} />}
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', transform: `translate(${dx}px,${dy}px) scale(${punch * push}) rotate(${b.rot ?? 0}deg)`}}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: b.align === 'left' ? 'flex-start' : 'center', width: TEXT_W, gap: 4}}>
          {b.lines.map((l, i) => (
            <LineView key={i} l={l} lf={lf} f={f} />
          ))}
        </div>
      </AbsoluteFill>
      {b.foot && (
        <div style={{position: 'absolute', top: 1560, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 19, letterSpacing: 2, lineHeight: 1.7, color: C.faint, opacity: k(lf, 60, 72)}}>
          DATA: GOOGLE · ARTIFICIAL ANALYSIS · 9TO5GOOGLE · DATACAMP (NOV 2026)
          <br />
          UNOFFICIAL FAN EXPLAINER · NOT AFFILIATED WITH GOOGLE
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- global layers
const Background: React.FC<{f: number}> = ({f}) => (
  <AbsoluteFill style={{background: 'radial-gradient(130% 80% at 50% 30%, #1d0740 0%, #0b0322 48%, #030109 100%)', overflow: 'hidden'}}>
    <div style={{position: 'absolute', width: 1000, height: 1000, borderRadius: '50%', left: -380 + 90 * Math.sin(f / 90), top: -260 + 70 * Math.cos(f / 70), background: `radial-gradient(circle, ${C.mag}55, transparent 65%)`}} />
    <div style={{position: 'absolute', width: 1100, height: 1100, borderRadius: '50%', left: 420 + 80 * Math.cos(f / 80), top: 520 + 90 * Math.sin(f / 100), background: `radial-gradient(circle, ${C.cyan}2e, transparent 65%)`}} />
    {/* synthwave floor */}
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 1310,
        bottom: 0,
        perspective: 420,
        perspectiveOrigin: '50% 0%',
        overflow: 'hidden',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 40%)',
        maskImage: 'linear-gradient(to bottom, transparent, black 40%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: -1500,
          width: 4080,
          top: 0,
          height: 2600,
          transformOrigin: '50% 0%',
          transform: 'rotateX(72deg)',
          backgroundImage: `linear-gradient(${C.mag} 3px, transparent 3px), linear-gradient(90deg, ${C.mag} 3px, transparent 3px)`,
          backgroundSize: '140px 140px',
          backgroundPosition: `0px ${(f * 5) % 140}px`,
          opacity: 0.35,
        }}
      />
    </div>
    <div style={{position: 'absolute', left: 0, right: 0, top: 1308, height: 4, background: `linear-gradient(90deg, transparent, ${C.mag}, ${C.cyan}, ${C.mag}, transparent)`, boxShadow: glow(C.mag, 1.2), opacity: 0.55}} />
    {Array.from({length: 36}, (_, i) => {
      const s = 2 + random(`pz${i}`) * 4;
      const y = (((random(`py${i}`) * H - f * (1 + random(`ps${i}`) * 3)) % H) + H) % H;
      const c = i % 3 === 0 ? C.mag : C.cyan;
      return <div key={i} style={{position: 'absolute', left: random(`px${i}`) * W, top: y, width: s, height: s, borderRadius: '50%', background: c, boxShadow: `0 0 ${s * 3}px ${c}`, opacity: 0.7}} />;
    })}
  </AbsoluteFill>
);

/** white flash + light streak on each section change only (≤ 1 per 2.5 s, capped at 32 %: photosensitivity-safe) */
const CutFX: React.FC<{f: number}> = ({f}) => {
  let age = Infinity;
  for (const s of SECTION_STARTS) if (s.from > 0 && f >= s.from) age = f - s.from;
  if (age > 20) return null;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: '#fff', opacity: 0.32 * Math.exp(-age / 2.5), mixBlendMode: 'screen'}} />
      <div
        style={{
          position: 'absolute',
          left: W / 2 - 900 + k(age, 0, 14, -1600, 1600, Easing.inOut(Easing.cubic)),
          top: H / 2 - 60,
          width: 1800,
          height: 120,
          transform: 'rotate(-24deg)',
          background: `linear-gradient(90deg, transparent, ${C.cyan}, #fff, ${C.mag}, transparent)`,
          opacity: 0.55 * (1 - age / 20),
          filter: 'blur(6px)',
        }}
      />
    </AbsoluteFill>
  );
};

const Overlay: React.FC<{f: number}> = ({f}) => {
  let i = 0;
  SECTION_STARTS.forEach((s, j) => f >= s.from && (i = j));
  const brackets: Array<[number, number, number]> = [
    [60, 60, 0],
    [W - 60, 60, 90],
    [W - 60, H - 60, 180],
    [60, H - 60, 270],
  ];
  const hud: CSSProperties = {position: 'absolute', top: 92, fontFamily: MONO, fontSize: 24, letterSpacing: 4, color: C.cyan, textShadow: glow(C.cyan, 0.35)};
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0 2px, transparent 2px 5px)'}} />
      <AbsoluteFill style={{background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,0.75) 100%)'}} />
      {brackets.map(([x, y, r], j) => (
        <div key={j} style={{position: 'absolute', left: x, top: y, width: 54, height: 54, borderLeft: `4px solid ${C.cyan}`, borderTop: `4px solid ${C.cyan}`, transform: `rotate(${r}deg)`, transformOrigin: '0 0', opacity: 0.75}} />
      ))}
      <div style={{...hud, left: 140}}>◆ GEMINI 4 NEON</div>
      <div style={{...hud, right: 140, color: C.mag, textShadow: glow(C.mag, 0.35)}}>{`0${i + 1}/0${SECTION_STARTS.length} ${SECTION_STARTS[i].label}`}</div>
      <div style={{position: 'absolute', left: 140, right: 140, top: H - 112, height: 6, display: 'flex', gap: 8}}>
        {SECTION_STARTS.map((s, j) => {
          const end = SECTION_STARTS[j + 1]?.from ?? NEON_FRAMES;
          return (
            <div key={j} style={{flex: end - s.from, background: 'rgba(214,222,255,0.14)', borderRadius: 3, overflow: 'hidden'}}>
              <div style={{height: '100%', width: `${k(f, s.from, end, 0, 100, Easing.linear)}%`, background: `linear-gradient(90deg, ${C.mag}, ${C.cyan})`, boxShadow: glow(C.cyan, 0.5)}} />
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', right: 140, top: H - 160, fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: C.faint}}>{`00:${(f / FPS).toFixed(2).padStart(5, '0')}`}</div>
    </AbsoluteFill>
  );
};

export const GeminiNeon: React.FC = () => {
  const f = useCurrentFrame();
  const [handle] = useState(() => delayRender('Loading Gemini Neon fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([ensureFonts(staticFile), loadExtraFonts()])
      .then(() => setReady(true))
      .catch((e) => cancelRender(e));
  }, []);
  // release the frame only after the type has been laid out with the real fonts
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return (
    <AbsoluteFill style={{background: '#030109', overflow: 'hidden'}}>
      <Background f={f} />
      {ready &&
        BEATS.map((b, i) => (
          <Sequence key={i} from={b.from} durationInFrames={b.dur}>
            <BeatView b={b} f={f} />
          </Sequence>
        ))}
      <CutFX f={f} />
      <Overlay f={f} />
    </AbsoluteFill>
  );
};

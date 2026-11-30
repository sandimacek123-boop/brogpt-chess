// Gemini 4 Neon: a 30 s silent kinetic-typography explainer (1080×1920, 60 fps) in the Gemini visual language:
// Gemini-app dark (#131314), the blue→purple→pink Gemini gradient, Google Sans Flex (OFL), sentence-case copy,
// and smooth blur-rise motion with Material's emphasized easing. No Google/Gemini logos, and the end card says it's unofficial.
// Every number on screen was checked on 2026-11-30 against:
//   Google Cloud docs (models/gemini/4-neon + developer guide), artificialanalysis.ai/articles/gemini-4-neon-intelligence-gain,
//   9to5google.com/2026/11/18/gemini-4-neon-announcement, datacamp.com/blog/gemini-4-neon.
// Benchmark scores are Google-reported (model card table).
import React, {useEffect, useState, type CSSProperties} from 'react';
import {AbsoluteFill, Easing, Sequence, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame} from 'remotion';

export const NEON_ID = 'GeminiNeon30s';
export const NEON_FRAMES = 1800;
const FPS = 60;
const W = 1080;
const H = 1920;
const TEXT_W = 930; // width giant lines are fitted to

const C = {
  bg: '#131314',
  text: '#E3E3E3',
  white: '#FFFFFF',
  grey: '#9AA0A6',
  blue: '#4285F4',
  blueLight: '#8AB4F8',
  purple: '#9B72CB',
  pink: '#D96570',
};
const GEMINI_GRADIENT = `linear-gradient(90deg, ${C.blue}, ${C.purple}, ${C.pink}, ${C.purple}, ${C.blue})`;
const SANS = '"Google Sans Flex", sans-serif';

// ---------------------------------------------------------------- helpers
const EMPHASIZED = Easing.bezier(0.05, 0.7, 0.1, 1); // Material 3 emphasized-decelerate
const EXPO = Easing.bezier(0.16, 1, 0.3, 1); // lands exactly on 1, so count-ups finish on the real number
const k = (f: number, a: number, b: number, from = 0, to = 1, easing = EMPHASIZED) =>
  interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});

let fonts: Promise<unknown> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all(
    ['400', '500'].map(async (weight) => {
      const face = new FontFace('Google Sans Flex', `url("${staticFile(`fonts/google-sans-flex-latin-${weight}-normal.woff2`)}") format("woff2")`, {weight});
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
    measureCtx.font = '500 100px "Google Sans Flex"';
    w = measureCtx.measureText(text).width;
    widths.set(text, w);
  }
  return w;
};

// ---------------------------------------------------------------- the script
type Col = 'W' | 'G' | 'B' | 'D';
type Line = {
  t: string;
  r?: string; // right-hand column (leaderboard rows)
  c?: Col; // G = animated Gemini gradient
  d?: number; // delay in frames
  s?: number; // share of the text width to fill (giant lines)
  max?: number; // px cap for giant lines
  kick?: boolean; // small label instead of giant type
  pop?: boolean; // scale-in instead of the word-by-word rise (numbers)
  count?: {to: number; dp?: number; pre?: string; post?: string; sep?: boolean};
  bars?: Array<[string, number]>; // [label, value %], first one is Neon
};
type Beat = {dur: number; lines: Line[]; bg?: boolean; align?: 'left'; foot?: boolean};

const kick = (t: string, c: Col = 'D', d = 0): Line => ({t, kick: true, c, d});
const VS = (neon: number, opus: number, sol: number): Array<[string, number]> => [
  ['Gemini 4 Neon', neon],
  ['Claude Opus 5.5', opus],
  ['GPT-6.2 Sol', sol],
];

const SECTIONS: Array<{label: string; beats: Beat[]}> = [
  {
    label: 'Introducing',
    beats: [
      {dur: 16, lines: [{t: 'Introducing', s: 0.8}]},
      {dur: 44, lines: [{t: 'Gemini 4', s: 0.7}, {t: 'Neon', c: 'G', d: 8, max: 420}]},
      {dur: 30, lines: [kick('Gemini 4 family'), {t: "Google's newest", s: 0.9}, {t: 'model.', d: 5, c: 'G', s: 0.5}]},
      {dur: 30, lines: [kick('Released'), {t: 'Nov 18, 2026', c: 'B'}]},
      {dur: 30, lines: [{t: 'Frontier-level', s: 0.95}, {t: 'intelligence.', c: 'G', d: 5}]},
    ],
  },
  {
    label: 'Speed',
    beats: [
      {dur: 30, lines: [{t: 'Carbon-level'}, {t: 'quality.', c: 'G', d: 5, s: 0.7}]},
      {dur: 30, lines: [{t: 'Flash-level'}, {t: 'speed.', c: 'G', d: 5, s: 0.6}]},
      {dur: 56, lines: [kick('Output speed'), {t: '~110', pop: true, c: 'G', count: {to: 110, pre: '~'}, max: 400}, {t: 'tokens per second', d: 10, s: 0.8}]},
      {dur: 36, lines: [kick('Gemini 4 Carbon'), {t: '~57', pop: true, c: 'D', max: 400}, {t: 'tokens per second', c: 'D', d: 6, s: 0.8}]},
      {dur: 58, bg: true, lines: [{t: 'Nearly', s: 0.6}, {t: '2×', pop: true, d: 6, max: 460}, {t: 'faster.', d: 12, s: 0.6}]},
    ],
  },
  {
    label: 'Leaderboard',
    beats: [
      {dur: 30, lines: [{t: 'Top of the'}, {t: 'leaderboard.', c: 'G', d: 6}]},
      {dur: 30, lines: [kick('Artificial Analysis'), {t: 'Coding Agent'}, {t: 'Index', c: 'G', d: 5, s: 0.45}]},
      {
        dur: 130,
        align: 'left',
        lines: [
          kick('Coding Agent Index · Artificial Analysis'),
          {t: '1   Gemini 4 Neon', r: '59', c: 'G', d: 54, max: 96},
          {t: '2   Claude Fable 5.2', r: '58', d: 36, max: 66},
          {t: '2   Claude Opus 5.5', r: '58', d: 18, max: 66},
          {t: '4   Gemini 4 Carbon', r: '55', c: 'D', d: 0, max: 66},
        ],
      },
      {dur: 50, lines: [kick('Cost per task'), {t: '$6.86', pop: true, c: 'G', max: 400}, kick('vs $15.47 for Claude Code + Fable 5.2', 'D', 14)]},
      {dur: 40, lines: [kick('Artificial Analysis Intelligence Index'), {t: '61', pop: true, count: {to: 61}, max: 440}, {t: '#3 overall', c: 'B', d: 10, s: 0.6}]},
      {dur: 40, lines: [kick('Agent Arena'), {t: '1,336', pop: true, c: 'G', count: {to: 1336, sep: true}, max: 400}, {t: '#2 globally', c: 'B', d: 10, s: 0.6}]},
    ],
  },
  {
    label: 'Benchmarks',
    beats: [
      {dur: 30, lines: [{t: 'Benchmarks.', c: 'G'}]},
      {dur: 34, lines: [kick('Google-reported'), {t: 'vs Claude Opus 5.5'}, {t: 'and GPT-6.2 Sol', c: 'D', d: 5}]},
      {dur: 76, lines: [kick('GraphWalks · 256K–1M context'), {t: '95.2%', pop: true, c: 'G', count: {to: 95.2, dp: 1, post: '%'}, max: 300}, {t: '', bars: VS(95.2, 66.8, 80.1), d: 10}]},
      {dur: 76, lines: [kick('AutomationBench · #1 overall'), {t: '56.3%', pop: true, c: 'G', count: {to: 56.3, dp: 1, post: '%'}, max: 300}, {t: '', bars: VS(56.3, 42.5, 41.3), d: 10}]},
      {dur: 66, lines: [kick('HLE-Diamond'), {t: '71.3%', pop: true, c: 'G', count: {to: 71.3, dp: 1, post: '%'}, max: 300}, {t: '', bars: VS(71.3, 67.9, 64.0), d: 10}]},
      {dur: 66, lines: [kick('RiemannBench · math'), {t: '84.0%', pop: true, c: 'G', count: {to: 84, dp: 1, post: '%'}, max: 300}, {t: '', bars: VS(84.0, 80.0, 80.0), d: 10}]},
      {dur: 52, bg: true, lines: [kick('Vending-Bench 2', 'W'), {t: '#1', pop: true, max: 420}, {t: '$16,843', d: 8, s: 0.6}]},
    ],
  },
  {
    label: 'Specs',
    beats: [
      {dur: 50, lines: [kick('Context window'), {t: '1M', pop: true, c: 'G', max: 440}, {t: '1,048,576 tokens', kick: true, c: 'B', d: 8, count: {to: 1048576, sep: true, post: ' tokens'}}]},
      {dur: 40, lines: [kick('Output per response'), {t: '65K', pop: true, c: 'G', max: 400}, kick('tokens · up to 1M with long decode', 'D', 8)]},
      {dur: 30, lines: [{t: '4', pop: true, c: 'G', max: 440}, {t: 'thinking levels', d: 5, s: 0.8}]},
      {dur: 10, lines: [kick('Thinking level'), {t: 'Low', s: 0.5}]},
      {dur: 10, lines: [kick('Thinking level'), {t: 'Medium', s: 0.6}]},
      {dur: 10, lines: [kick('Thinking level'), {t: 'High', c: 'B', s: 0.5}]},
      {dur: 14, lines: [kick('Thinking level'), {t: 'Extra high', c: 'G', s: 0.8}]},
      {dur: 9, lines: [kick('Understands'), {t: 'Text', s: 0.5}]},
      {dur: 9, lines: [kick('Understands'), {t: 'Images', s: 0.6}]},
      {dur: 9, lines: [kick('Understands'), {t: 'Audio', s: 0.55}]},
      {dur: 9, lines: [kick('Understands'), {t: 'Video', s: 0.55}]},
      {dur: 9, lines: [kick('Understands'), {t: 'PDFs', c: 'B', s: 0.5}]},
      {dur: 15, lines: [kick('Responds in'), {t: 'Text', c: 'G', s: 0.5}]},
      {dur: 46, lines: [{t: 'Function calling'}, {t: 'Code execution', c: 'G', d: 5}, {t: 'Search grounding', d: 10}, {t: 'Computer use', c: 'G', d: 15}]},
      {dur: 30, lines: [{t: 'Neon plans.', c: 'G'}, {t: 'Hydrogen', d: 5, s: 0.85}, {t: 'executes.', d: 8, s: 0.85}]},
    ],
  },
  {
    label: 'Pricing',
    beats: [
      {dur: 20, lines: [{t: 'Pricing.', c: 'G', s: 0.8}]},
      {dur: 30, lines: [kick('Input · per 1M tokens'), {t: '$3', pop: true, c: 'G', max: 440}]},
      {dur: 30, lines: [kick('Output · per 1M tokens'), {t: '$15', pop: true, c: 'G', max: 440}]},
      {dur: 20, lines: [{t: 'Batch & Flex'}, {t: 'half price.', c: 'G', d: 4}]},
      {dur: 30, lines: [kick('Batch / Flex · per 1M tokens'), {t: '$1.50 in', s: 0.8}, {t: '$7.50 out', c: 'G', d: 5, s: 0.85}]},
      {dur: 40, bg: true, lines: [kick('Cost per task vs Gemini 4 Carbon', 'W'), {t: '−17%', pop: true, max: 400}, kick('$6.44 vs $7.76', 'W', 10)]},
      {dur: 40, lines: [{t: '~40%', pop: true, c: 'G', max: 380}, {t: 'faster per task.', d: 6, s: 0.85}, kick('~21 vs ~36 minutes', 'D', 12)]},
    ],
  },
  {
    label: 'Availability',
    beats: [
      {dur: 16, lines: [kick('Available in'), {t: 'Gemini app'}, kick('AI Pro & Ultra')]},
      {dur: 16, lines: [kick('Available in'), {t: 'Antigravity', c: 'G'}, kick('AI Pro & Ultra')]},
      {dur: 16, lines: [kick('Available in'), {t: 'Gemini API'}, kick('Paid tier')]},
      {dur: 16, lines: [kick('Available in'), {t: 'Google AI Studio', c: 'G'}, kick('For developers')]},
      {dur: 16, lines: [kick('Available in'), {t: 'Gemini Enterprise'}, kick('For business')]},
      {dur: 30, bg: true, lines: [{t: 'Available', s: 0.8}, {t: 'now.', d: 5, s: 0.5}]},
      {
        dur: 100,
        foot: true,
        lines: [{t: 'Gemini 4', s: 0.62}, {t: 'Neon', c: 'G', d: 8, max: 400}, kick('Carbon-level quality. Flash-level speed.', 'W', 30), kick('gemini-4-neon', 'B', 42)],
      },
    ],
  },
];

// timeline: absolute start of every beat + section starts for the HUD / transitions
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
const gradientText = (f: number): CSSProperties => ({
  backgroundImage: GEMINI_GRADIENT,
  backgroundSize: '300% 100%',
  backgroundPosition: `${(f * 0.6) % 300}% 0`,
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
});
const COLOR: Record<Exclude<Col, 'G'>, string> = {W: C.white, B: C.blueLight, D: C.grey};

const lineSize = (l: Line) => {
  if (l.kick) return 38;
  const w = width100(l.r ? `${l.t}   ${l.r}` : l.t) * 1.04;
  return Math.min(l.max ?? 360, (100 * TEXT_W * (l.s ?? 1)) / w);
};

const fmt = (l: Line, p: number) => {
  if (!l.count) return l.t;
  const {to, dp = 0, pre = '', post = '', sep} = l.count;
  const v = to * p;
  return pre + (sep ? Math.round(v).toLocaleString('en-US') : v.toFixed(dp)) + post;
};

/** blur + rise + fade in, the house reveal */
const reveal = (t: number, len = 16, rise = 0.35): CSSProperties => {
  const p = k(t, 0, len);
  return {opacity: p, transform: `translateY(${(1 - p) * rise}em)`, filter: p < 1 ? `blur(${(1 - p) * 14}px)` : undefined};
};

const Bars: React.FC<{bars: Array<[string, number]>; t: number; f: number}> = ({bars, t, f}) => (
  <div style={{width: TEXT_W, marginTop: 34, display: 'flex', flexDirection: 'column', gap: 22}}>
    {bars.map(([label, v], i) => {
      const g = k(t, i * 5, i * 5 + 34, 0, 1, EXPO);
      const hero = i === 0;
      return (
        <div key={label} style={{...reveal(t - i * 5, 12, 0.6), display: 'flex', alignItems: 'center', gap: 22, fontFamily: SANS, fontWeight: 500, fontSize: 30}}>
          <span style={{width: 250, color: hero ? C.white : C.grey}}>{label}</span>
          <div style={{flex: 1, height: 18, borderRadius: 9, background: 'rgba(255,255,255,0.08)'}}>
            <div style={{height: '100%', width: `${v * g}%`, borderRadius: 9, background: hero ? GEMINI_GRADIENT : '#5F6368', backgroundSize: '300% 100%', backgroundPosition: `${(f * 0.6) % 300}% 0`}} />
          </div>
          <span style={{width: 90, textAlign: 'right', color: hero ? C.white : C.grey}}>{(v * g).toFixed(1)}</span>
        </div>
      );
    })}
  </div>
);

const LineView: React.FC<{l: Line; lf: number; f: number}> = ({l, lf, f}) => {
  const t = lf - (l.d ?? 0);
  if (l.bars) return <Bars bars={l.bars} t={t} f={f} />;
  const size = lineSize(l);
  const col = l.c ?? 'W';
  const paint: CSSProperties = col === 'G' ? gradientText(f) : {color: COLOR[col]};
  const style: CSSProperties = {
    fontFamily: SANS,
    fontWeight: l.kick ? 400 : 500,
    fontSize: size,
    lineHeight: l.kick ? 1.6 : 1.05,
    letterSpacing: l.kick ? 0 : '-0.03em',
    whiteSpace: 'pre',
    // gradient words get a soft Gemini glow
    filter: col === 'G' && !l.kick ? 'drop-shadow(0 0 28px rgba(155,114,203,0.45))' : undefined,
  };
  const text = fmt(l, k(t, 0, 30, 0, 1, EXPO));

  let body: React.ReactNode;
  if (l.r) {
    body = (
      <div style={{...reveal(t), display: 'flex', width: TEXT_W, justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 14, borderBottom: '2px solid rgba(255,255,255,0.1)'}}>
        <span style={{...style, ...paint}}>{text}</span>
        <span style={{...style, ...paint}}>{l.r}</span>
      </div>
    );
  } else if (l.pop || l.kick) {
    const p = k(t, 0, 18);
    body = (
      <div style={{...style, ...paint, opacity: p, transform: l.pop ? `scale(${0.82 + 0.18 * p})` : `translateY(${(1 - p) * 0.5}em)`, filter: [style.filter, p < 1 ? `blur(${(1 - p) * 18}px)` : ''].join(' ').trim() || undefined}}>
        {text || ' '}
      </div>
    );
  } else {
    // word-by-word blur-rise, 3 frames apart
    body = (
      <div style={{display: 'flex', gap: '0.24em', fontSize: size}}>
        {text.split(' ').map((w, i) => (
          <span key={i} style={{display: 'inline-block', ...style, ...paint, ...reveal(t - i * 3), filter: [style.filter, reveal(t - i * 3).filter].filter(Boolean).join(' ') || undefined}}>
            {w}
          </span>
        ))}
      </div>
    );
  }
  return <div style={{marginTop: l.kick ? 8 : 0}}>{body}</div>;
};

const BeatView: React.FC<{b: Beat; f: number}> = ({b, f}) => {
  const lf = useCurrentFrame();
  const exitLen = Math.min(6, Math.floor(b.dur * 0.3));
  // the end card holds; every other beat blurs out into the next
  const x = b.foot ? 0 : k(lf, b.dur - exitLen, b.dur, 0, 1, Easing.in(Easing.quad));
  const push = 1 + 0.03 * (lf / b.dur);
  return (
    <AbsoluteFill>
      {b.bg && (
        <AbsoluteFill
          style={{
            background: `linear-gradient(135deg, ${C.blue} 0%, ${C.purple} 50%, ${C.pink} 100%)`,
            clipPath: `circle(${k(lf, 0, 14) * 120}% at 50% 50%)`,
            opacity: 1 - x,
          }}
        />
      )}
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: 1 - x, filter: x > 0 ? `blur(${x * 12}px)` : undefined, transform: `translateY(${-x * 30}px) scale(${push})`}}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: b.align === 'left' ? 'flex-start' : 'center', width: TEXT_W, gap: b.align === 'left' ? 18 : 2}}>
          {b.lines.map((l, i) => (
            <LineView key={i} l={l} lf={lf} f={f} />
          ))}
        </div>
      </AbsoluteFill>
      {b.foot && (
        <div style={{position: 'absolute', top: 1600, left: 0, right: 0, textAlign: 'center', fontFamily: SANS, fontSize: 22, lineHeight: 1.6, color: '#5F6368', opacity: k(lf, 56, 70)}}>
          Unofficial explainer · Data: Google, Artificial Analysis, 9to5Google, DataCamp · Nov 2026
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- global layers
const Blob: React.FC<{color: string; size: number; x: number; y: number; a: number}> = ({color, size, x, y, a}) => (
  <div style={{position: 'absolute', width: size, height: size, left: x - size / 2, top: y - size / 2, borderRadius: '50%', background: `radial-gradient(circle, ${color} 0%, transparent 65%)`, opacity: a}} />
);

const Background: React.FC<{f: number}> = ({f}) => {
  let age = Infinity;
  for (const s of SECTION_STARTS) if (s.from > 0 && f >= s.from) age = f - s.from;
  const pulse = age < 40 ? 0.25 * Math.exp(-age / 14) : 0;
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      <Blob color={C.blue} size={1300} x={180 + 120 * Math.sin(f / 110)} y={300 + 90 * Math.cos(f / 95)} a={0.28 + pulse} />
      <Blob color={C.purple} size={1200} x={900 + 110 * Math.cos(f / 120)} y={1000 + 120 * Math.sin(f / 100)} a={0.22 + pulse} />
      <Blob color={C.pink} size={1100} x={300 + 100 * Math.sin(f / 90)} y={1700 + 80 * Math.cos(f / 130)} a={0.2 + pulse} />
      {/* soft gradient horizon glow, like the Gemini app's input bar */}
      <div style={{position: 'absolute', left: -100, right: -100, bottom: -260, height: 520, background: `radial-gradient(50% 50% at 50% 50%, ${C.purple}55, transparent 70%)`}} />
    </AbsoluteFill>
  );
};

/** section change: a wide Gemini-gradient light band sweeps across (no white flash) */
const Sweep: React.FC<{f: number}> = ({f}) => {
  let age = Infinity;
  for (const s of SECTION_STARTS) if (s.from > 0 && f >= s.from) age = f - s.from;
  if (age > 28) return null;
  const x = k(age, 0, 28, -1400, 1400, Easing.inOut(Easing.cubic));
  return (
    <AbsoluteFill style={{mixBlendMode: 'screen', pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          left: W / 2 - 700 + x,
          top: -300,
          width: 1400,
          height: H + 600,
          transform: 'rotate(18deg)',
          background: `linear-gradient(90deg, transparent, ${C.blue}66, ${C.purple}88, ${C.pink}66, transparent)`,
          opacity: 0.9 * Math.sin((Math.PI * age) / 28),
        }}
      />
    </AbsoluteFill>
  );
};

const Overlay: React.FC<{f: number}> = ({f}) => {
  let i = 0;
  SECTION_STARTS.forEach((s, j) => f >= s.from && (i = j));
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 90, top: 96, fontFamily: SANS, fontWeight: 500, fontSize: 30, color: C.text}}>
        Gemini <span style={gradientText(f)}>4 Neon</span>
      </div>
      <div style={{position: 'absolute', right: 90, top: 88, fontFamily: SANS, fontWeight: 500, fontSize: 24, color: C.grey, padding: '10px 24px', borderRadius: 999, border: '2px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.04)'}}>
        {SECTION_STARTS[i].label}
      </div>
      <div style={{position: 'absolute', left: 90, right: 90, top: H - 100, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', overflow: 'hidden'}}>
        <div style={{height: '100%', width: `${(f / (NEON_FRAMES - 1)) * 100}%`, background: GEMINI_GRADIENT, backgroundSize: '300% 100%'}} />
      </div>
    </AbsoluteFill>
  );
};

export const GeminiNeon: React.FC = () => {
  const f = useCurrentFrame();
  const [handle] = useState(() => delayRender('Loading Google Sans Flex'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadFonts()
      .then(() => setReady(true))
      .catch((e) => cancelRender(e));
  }, []);
  // release the frame only after the type has been laid out with the real font
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      <Background f={f} />
      {ready &&
        BEATS.map((b, i) => (
          <Sequence key={i} from={b.from} durationInFrames={b.dur}>
            <BeatView b={b} f={f} />
          </Sequence>
        ))}
      <Sweep f={f} />
      <Overlay f={f} />
    </AbsoluteFill>
  );
};

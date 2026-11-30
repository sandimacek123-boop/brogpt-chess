// Gemini 4 Neon: a 30 s silent kinetic-typography + motion-graphics explainer (1080×1920, 60 fps)
// in the Gemini visual language: Gemini-app dark (#131314), the blue→purple→pink Gemini gradient,
// Google Sans Flex (OFL) and Material emphasized easing. No Google/Gemini logos; the end card says it's unofficial.
// Every number on screen was checked on 2026-11-30 against:
//   benchlm.ai leaderboard (last verified 2026-11-27), Google Cloud docs (models/gemini/4-neon + developer guide),
//   artificialanalysis.ai/articles/gemini-4-neon-intelligence-gain, 9to5google.com/2026/11/18/gemini-4-neon-announcement,
//   datacamp.com/blog/gemini-4-neon. RiemannBench / Terminal-Bench Science / LVBench are Google-reported.
import React, {useEffect, useState, type CSSProperties} from 'react';
import {AbsoluteFill, Easing, Sequence, cancelRender, continueRender, delayRender, interpolate, random, spring, staticFile, useCurrentFrame} from 'remotion';

export const NEON_ID = 'GeminiNeon30s';
export const NEON_FRAMES = 1800;
const FPS = 60;
const W = 1080;
const H = 1920;
const CX = W / 2;

const C = {
  bg: '#131314',
  card: '#1E1F20',
  text: '#E3E3E3',
  white: '#FFFFFF',
  grey: '#9AA0A6',
  greyDark: '#5F6368',
  blue: '#4285F4',
  blueLight: '#8AB4F8',
  purple: '#9B72CB',
  purpleLight: '#C58AF9',
  pink: '#D96570',
  pinkLight: '#F28B82',
  green: '#81C995',
};
const GRAD = `linear-gradient(90deg, ${C.blue}, ${C.purple}, ${C.pink}, ${C.purple}, ${C.blue})`;
const GRAD3 = `linear-gradient(135deg, ${C.blue}, ${C.purple}, ${C.pink})`;
const SANS = '"Google Sans Flex", "DejaVu Sans", sans-serif';
const MONO = '"Geist Mono", monospace';

// ---------------------------------------------------------------- motion helpers
const EMPH = Easing.bezier(0.05, 0.7, 0.1, 1); // Material 3 emphasized-decelerate
const EXPO = Easing.bezier(0.16, 1, 0.3, 1); // lands exactly on 1, so count-ups finish on the real number
const INOUT = Easing.inOut(Easing.cubic);
const IN = Easing.in(Easing.cubic);
const clampX = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const k = (f: number, a: number, b: number, from = 0, to = 1, easing = EMPH) => interpolate(f, [a, b], [from, to], {...clampX, easing});
/** keyframe track: [[frame, value], …], eased per segment */
const tr = (f: number, keys: Array<[number, number]>, easing = INOUT) =>
  interpolate(
    f,
    keys.map((x) => x[0]),
    keys.map((x) => x[1]),
    {...clampX, easing},
  );
const sp = (f: number, at: number, damping = 11) => spring({frame: f - at, fps: FPS, config: {damping, stiffness: 170, mass: 0.8}});
const count = (f: number, at: number, to: number, dp = 0, sep = false, len = 36) => {
  const v = k(f, at, at + len, 0, to, EXPO);
  return sep ? Math.round(v).toLocaleString('en-US') : v.toFixed(dp);
};
const blur = (px: number) => (px > 0.3 ? `blur(${px}px)` : undefined);

let fonts: Promise<unknown> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all(
    (
      [
        ['Google Sans Flex', 'google-sans-flex-latin-400-normal', '400'],
        ['Google Sans Flex', 'google-sans-flex-latin-500-normal', '500'],
        ['Geist Mono', 'geist-mono-latin-400-normal', '400'],
      ] as const
    ).map(async ([family, file, weight]) => {
      const face = new FontFace(family, `url("${staticFile(`fonts/${file}.woff2`)}") format("woff2")`, {weight});
      await face.load();
      document.fonts.add(face);
    }),
  ));

// text width at 100 px, measured only after the fonts are loaded (scenes render only then)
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
const fit = (text: string, max: number, w = 930) => Math.min(max, (100 * w) / (width100(text) * 1.05));

const gradText = (f: number): CSSProperties => ({
  backgroundImage: GRAD,
  backgroundSize: '300% 100%',
  backgroundPosition: `${(f * 0.6) % 300}% 0`,
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
});
/** slice i of n of one continuous gradient, so per-letter/word spans still read as one gradient line */
const gradSlice = (i: number, n: number): CSSProperties => ({
  backgroundImage: GRAD3,
  backgroundSize: `${n * 100}% 100%`,
  backgroundPosition: `${n > 1 ? (i / (n - 1)) * 100 : 0}% 0`,
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
});
const GLOW = 'drop-shadow(0 0 30px rgba(155,114,203,0.5))';

// ---------------------------------------------------------------- kinetic type
type From = 'up' | 'down' | 'left' | 'right' | 'zoom' | 'drop' | 'scatter' | 'spin';
type To = 'up' | 'down' | 'left' | 'right' | 'zoom';
const Words: React.FC<{
  text: string;
  f: number;
  at: number;
  size: number;
  from?: From;
  stagger?: number;
  letters?: boolean;
  g?: boolean;
  color?: string;
  out?: number;
  to?: To;
  wave?: boolean;
  weight?: number;
}> = ({text, f, at, size, from = 'up', stagger = 3, letters, g, color = C.white, out, to = 'up', wave, weight = 500}) => {
  const units = letters ? text.split('') : text.split(' ');
  const n = units.length;
  return (
    <div style={{display: 'flex', gap: letters ? 0 : '0.24em', fontFamily: SANS, fontWeight: weight, fontSize: size, lineHeight: 1.08, letterSpacing: '-0.03em', whiteSpace: 'pre', filter: g ? GLOW : undefined}}>
      {units.map((u, i) => {
        const t0 = at + i * stagger;
        const p = from === 'drop' ? sp(f, t0, 9) : k(f, t0, t0 + 22);
        const o0 = Math.min(1, Math.max(0, (f - t0) / 6));
        const os = out === undefined ? 0 : out + i * Math.ceil(stagger / 2);
        const q = out === undefined ? 0 : k(f, os, os + 14, 0, 1, IN);
        const r = (s: string) => random(`${text}${i}${s}`) - 0.5;
        const m = 1 - p;
        let tf = {
          up: `translateY(${m * 0.9}em)`,
          down: `translateY(${-m * 0.9}em)`,
          left: `translateX(${-m * 700}px) skewX(${m * 20}deg)`,
          right: `translateX(${m * 700}px) skewX(${-m * 20}deg)`,
          zoom: `scale(${1 + m * 3})`,
          drop: `translateY(${-m * 600}px)`,
          spin: `rotate(${m * -110}deg)`,
          scatter: `translate(${m * r('x') * 1500}px, ${m * r('y') * 1700}px) rotate(${m * r('r') * 420}deg) scale(${1 - m * 0.6})`,
        }[from];
        if (q > 0) tf += {up: ` translateY(${-q * 1.3}em)`, down: ` translateY(${q * 1.3}em)`, left: ` translateX(${-q * 1000}px)`, right: ` translateX(${q * 1000}px)`, zoom: ` scale(${1 + q * 3})`}[to];
        if (wave) tf += ` translateY(${Math.sin(f / 9 + i * 0.9) * 0.025}em)`;
        const b = (from === 'drop' ? 0 : Math.max(0, m) * 16) + q * 16;
        return (
          <span key={i} style={{display: 'inline-block', transform: tf, transformOrigin: from === 'spin' ? '0% 100%' : '50% 60%', opacity: o0 * (1 - q), filter: blur(b), ...(g ? gradSlice(i, n) : {color})}}>
            {u === ' ' ? ' ' : u}
          </span>
        );
      })}
    </div>
  );
};

/** absolutely placed, horizontally centred row */
const At: React.FC<{y: number; children: React.ReactNode; style?: CSSProperties}> = ({y, children, style}) => (
  <div style={{position: 'absolute', top: y, left: 0, right: 0, display: 'flex', justifyContent: 'center', ...style}}>{children}</div>
);

const Kick: React.FC<{f: number; at: number; y: number; text: string; color?: string; size?: number; out?: number}> = ({f, at, y, text, color = C.grey, size = 38, out}) => {
  const p = k(f, at, at + 16);
  const q = out === undefined ? 0 : k(f, out, out + 10, 0, 1, IN);
  return (
    <At y={y}>
      <div style={{fontFamily: SANS, fontWeight: 400, fontSize: size, color, opacity: p * (1 - q), transform: `translateY(${(1 - p) * 24 - q * 24}px)`, filter: blur((1 - p) * 10 + q * 10), whiteSpace: 'pre'}}>{text}</div>
    </At>
  );
};

const Pill: React.FC<{f: number; at: number; x: number; y: number; text: string; seed: number}> = ({f, at, x, y, text, seed}) => {
  const p = sp(f, at, 12);
  return (
    <div
      style={{
        position: 'absolute',
        left: x + Math.sin(f / 40 + seed) * 18,
        top: y + Math.cos(f / 35 + seed) * 14,
        transform: `scale(${p})`,
        opacity: Math.min(1, p),
        fontFamily: SANS,
        fontSize: 34,
        color: C.text,
        padding: '16px 30px',
        borderRadius: 999,
        background: 'rgba(30,31,32,0.85)',
        border: '2px solid rgba(138,180,248,0.35)',
        boxShadow: '0 10px 40px rgba(0,0,0,0.4)',
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </div>
  );
};

// ---------------------------------------------------------------- 01 intro (150)
const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const zoom = tr(f, [[112, 1], [150, 11]], Easing.in(Easing.quad)); // fly through the word into the next scene
  const lineW = tr(f, [[0, 0], [16, 980], [34, 980], [46, 0]]);
  return (
    <AbsoluteFill style={{transform: `scale(${zoom})`, filter: blur(k(f, 128, 150, 0, 24, IN))}}>
      <div style={{position: 'absolute', top: 1010, left: CX - lineW / 2, width: lineW, height: 5, borderRadius: 3, background: GRAD3, boxShadow: `0 0 30px ${C.purple}`}} />
      <At y={870}>
        <Words text="Introducing" letters f={f} at={2} stagger={1.5} from="scatter" size={fit('Introducing', 150)} out={38} to="up" />
      </At>
      <At y={600}>
        <Words text="Gemini 4" f={f} at={46} from="up" size={160} stagger={6} />
      </At>
      <At y={770}>
        <Words text="Neon" letters g f={f} at={54} from="zoom" stagger={4} size={fit('Neon', 400)} wave />
      </At>
      <Pill f={f} at={82} x={110} y={1290} text="Nov 18, 2026" seed={1} />
      <Pill f={f} at={90} x={470} y={1400} text="Google's newest model" seed={2} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 02 speed (180)
const Speed: React.FC = () => {
  const f = useCurrentFrame();
  const race = k(f, 92, 140, 0, 1, Easing.inOut(Easing.quad));
  const raceIn = k(f, 84, 100);
  const raceOut = k(f, 138, 150, 0, 1, IN);
  const lanes = [
    {name: 'Gemini 4 Neon', v: 110, hero: true},
    {name: 'Gemini 4 Carbon', v: 57, hero: false},
  ];
  const takeover = k(f, 140, 158, 0, 2400, Easing.in(Easing.quad));
  return (
    <AbsoluteFill>
      {/* speed lines */}
      {f > 36 &&
        Array.from({length: 18}, (_, i) => {
          const len = 200 + random(`sl${i}`) * 400;
          const x = ((f * (26 + random(`ss${i}`) * 30) + random(`sx${i}`) * 2400) % 2400) - 700;
          return <div key={i} style={{position: 'absolute', top: 150 + random(`sy${i}`) * 1650, left: x, width: len, height: 3, borderRadius: 2, background: `linear-gradient(90deg, transparent, ${i % 2 ? C.blue : C.pink})`, opacity: 0.35 * k(f, 36, 50)}} />;
        })}
      <At y={700}>
        <Words text="Carbon-level" f={f} at={2} from="left" size={fit('Carbon-level', 170)} stagger={4} out={36} to="left" />
      </At>
      <At y={880}>
        <Words text="quality." g f={f} at={8} from="right" size={170} out={36} to="right" />
      </At>
      <At y={700}>
        <Words text="Flash-level" f={f} at={42} from="right" size={fit('Flash-level', 170)} stagger={4} out={80} to="left" />
      </At>
      {[9, 6, 3, 0].map((lag) => (
        <At key={lag} y={880} style={{opacity: lag ? 0.22 : 1}}>
          <Words text="speed." g f={f} at={46 + lag} from="left" size={170} out={80 + lag} to="right" />
        </At>
      ))}
      {/* race */}
      <div style={{position: 'absolute', inset: 0, opacity: raceIn * (1 - raceOut), transform: `translateY(${(1 - raceIn) * 120}px) scale(${1 - raceOut * 0.1})`}}>
        <Kick f={f} at={86} y={430} text="Output speed" />
        <At y={490}>
          <div style={{fontFamily: SANS, fontWeight: 500, fontSize: 280, lineHeight: 1, letterSpacing: '-0.04em', ...gradText(f), filter: GLOW}}>~{count(f, 92, 110, 0, false, 48)}</div>
        </At>
        <At y={790}>
          <div style={{fontFamily: SANS, fontSize: 56, color: C.white}}>tokens per second</div>
        </At>
        {lanes.map((l, i) => {
          const x = 90 + 880 * (l.v / 115) * race;
          const y = 1010 + i * 190;
          return (
            <div key={l.name}>
              <div style={{position: 'absolute', left: 90, top: y - 64, fontFamily: SANS, fontSize: 36, color: l.hero ? C.white : C.grey}}>{l.name}</div>
              <div style={{position: 'absolute', left: 90, top: y, width: 900, height: 10, borderRadius: 5, background: 'rgba(255,255,255,0.08)'}} />
              <div style={{position: 'absolute', left: 90, top: y, width: x - 90, height: 10, borderRadius: 5, background: l.hero ? GRAD3 : C.greyDark}} />
              <div style={{position: 'absolute', left: x - 22, top: y - 17, width: 44, height: 44, borderRadius: 22, background: l.hero ? C.white : C.grey, boxShadow: l.hero ? `0 0 30px ${C.purple}, 0 0 60px ${C.blue}` : 'none'}} />
              <div style={{position: 'absolute', left: Math.min(x - 40, 880), top: y + 40, fontFamily: SANS, fontSize: 40, color: l.hero ? C.white : C.grey}}>~{count(f, 92, l.v, 0, false, 48)}</div>
            </div>
          );
        })}
      </div>
      {/* gradient takeover grows out of Neon's runner */}
      <AbsoluteFill style={{background: GRAD3, clipPath: `circle(${takeover}px at ${90 + 880 * (110 / 115)}px 1015px)`}}>
        <At y={640}>
          <Words text="Nearly" f={f} at={148} from="up" size={130} />
        </At>
        <At y={780}>
          <Words text="2×" f={f} at={152} from="zoom" size={440} />
        </At>
        <At y={1270}>
          <Words text="faster." f={f} at={158} from="up" size={130} />
        </At>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 03 what it can do (720)
const CODE = ['def solve(task):', '    plan = neon.think(task, level="xhigh")', '    for step in plan:', '        run(step)', '    return verify(plan)'];
const TOKEN = /("[^"]*"?)|\b(def|for|in|return)\b|(\w+)(?=\()|(\w+)|(\s+)|(.)/g;
const CodeLine: React.FC<{text: string}> = ({text}) => {
  const parts: React.ReactNode[] = [];
  let m: RegExpExecArray | null;
  let i = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(text))) {
    const color = m[1] ? C.pinkLight : m[2] ? C.purpleLight : m[3] ? C.blueLight : C.text;
    parts.push(
      <span key={i++} style={{color}}>
        {m[0]}
      </span>,
    );
  }
  return <div style={{height: 52, whiteSpace: 'pre'}}>{parts}</div>;
};

const CodeGfx: React.FC<{v: number}> = ({v}) => {
  let left = Math.max(0, Math.floor((v - 34) * 2.4));
  const a = k(v, 26, 44);
  return (
    <div style={{position: 'absolute', left: 90, top: 600, width: 900, height: 470, perspective: 1400}}>
      <div style={{width: '100%', height: '100%', borderRadius: 28, background: C.card, border: '2px solid rgba(255,255,255,0.08)', boxShadow: '0 30px 80px rgba(0,0,0,0.5)', opacity: a, transform: `rotateX(${(1 - a) * 30}deg) translateY(${Math.sin(v / 20) * 8}px)`, padding: '28px 36px', boxSizing: 'border-box'}}>
        <div style={{display: 'flex', gap: 12, alignItems: 'center', marginBottom: 28}}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{width: 18, height: 18, borderRadius: 9, background: C.greyDark}} />
          ))}
          <span style={{fontFamily: SANS, fontSize: 26, color: C.grey, marginLeft: 16}}>agent.py</span>
        </div>
        <div style={{fontFamily: MONO, fontSize: 30}}>
          {CODE.map((line, i) => {
            const shown = line.slice(0, Math.max(0, left));
            left -= line.length;
            const cursor = left < 0 && left > -line.length - 1 && Math.floor(v / 12) % 2 === 0;
            return (
              <div key={i} style={{display: 'flex'}}>
                <CodeLine text={shown} />
                {cursor && <span style={{color: C.blueLight}}>▍</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const SlidesGfx: React.FC<{v: number}> = ({v}) => (
  <div style={{position: 'absolute', left: 0, right: 0, top: 640, height: 600, perspective: 1600}}>
    {[0, 2, 1].map((i) => {
      const p = sp(v, 28 + i * 5, 12);
      const s = i - 1;
      return (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: CX - 300 + s * 230 * p,
            top: 60 + Math.abs(s) * 50 * p + Math.sin(v / 18 + i) * 8,
            width: 600,
            height: 338,
            borderRadius: 22,
            background: C.card,
            border: `2px solid ${i === 1 ? 'rgba(138,180,248,0.5)' : 'rgba(255,255,255,0.08)'}`,
            boxShadow: '0 30px 70px rgba(0,0,0,0.55)',
            transform: `rotate(${s * 12 * p}deg) rotateY(${s * -18 * p}deg) scale(${0.6 + 0.4 * Math.min(1, p)})`,
            opacity: Math.min(1, p * 2),
            padding: 30,
            boxSizing: 'border-box',
          }}
        >
          <div style={{width: '62%', height: 24, borderRadius: 12, background: GRAD3}} />
          {i === 1 ? (
            <div style={{display: 'flex', alignItems: 'flex-end', gap: 18, height: 200, marginTop: 40}}>
              {[0.45, 0.7, 0.55, 0.9, 0.75].map((h, j) => (
                <div key={j} style={{flex: 1, height: `${h * 100 * k(v, 46 + j * 4, 70 + j * 4, 0, 1, EXPO)}%`, borderRadius: 8, background: j === 3 ? GRAD3 : 'rgba(138,180,248,0.35)'}} />
              ))}
            </div>
          ) : (
            [0.9, 0.75, 0.82].map((w, j) => <div key={j} style={{width: `${w * 100}%`, height: 16, borderRadius: 8, background: 'rgba(255,255,255,0.12)', marginTop: j ? 22 : 44}} />)
          )}
        </div>
      );
    })}
  </div>
);

const MathGfx: React.FC<{v: number}> = ({v}) => {
  const pieces: Array<[string, CSSProperties]> = [
    ['∫', {fontSize: 190, fontFamily: '"DejaVu Serif", serif', marginRight: 4}],
    ['e', {fontSize: 120, fontStyle: 'italic'}],
    ['−x²', {fontSize: 60, alignSelf: 'flex-start', marginTop: 30}],
    ['dx', {fontSize: 120, fontStyle: 'italic', marginLeft: 20}],
    ['=', {fontSize: 120, margin: '0 26px'}],
    ['√π', {fontSize: 120, fontFamily: '"DejaVu Sans", sans-serif'}],
  ];
  const d = k(v, 44, 84, 0, 1, Easing.inOut(Easing.quad));
  const pts = Array.from({length: 61}, (_, i) => {
    const x = -3 + i * 0.1;
    return `${430 + x * 140},${320 - Math.exp(-x * x) * 280}`;
  });
  const dx = -3 + 6 * d;
  return (
    <>
      <At y={600}>
        <div style={{display: 'flex', alignItems: 'center', fontFamily: SANS, color: C.white, height: 240}}>
          {pieces.map(([t, st], i) => {
            const p = sp(v, 28 + i * 4, 10);
            return (
              <span key={i} style={{display: 'inline-block', ...st, transform: `scale(${p}) rotate(${(1 - Math.min(1, p)) * 30}deg)`, opacity: Math.min(1, p), ...(i === 0 || i === 5 ? gradSlice(i === 0 ? 0 : 1, 2) : {})}}>
                {t}
              </span>
            );
          })}
        </div>
      </At>
      <svg width={860} height={360} style={{position: 'absolute', left: 110, top: 900, overflow: 'visible'}}>
        <defs>
          <linearGradient id="mg" x1="0" x2="1">
            <stop offset="0" stopColor={C.blue} />
            <stop offset="0.5" stopColor={C.purple} />
            <stop offset="1" stopColor={C.pink} />
          </linearGradient>
        </defs>
        <line x1={0} y1={320} x2={860} y2={320} stroke="rgba(255,255,255,0.2)" strokeWidth={3} />
        <polygon points={`10,320 ${pts.join(' ')} 850,320`} fill="url(#mg)" opacity={0.18 * d} />
        <polyline points={pts.join(' ')} fill="none" stroke="url(#mg)" strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - d} />
        {d > 0 && <circle cx={430 + dx * 140} cy={320 - Math.exp(-dx * dx) * 280} r={14} fill={C.white} style={{filter: `drop-shadow(0 0 12px ${C.purple})`}} />}
      </svg>
    </>
  );
};

const PhysicsGfx: React.FC<{v: number}> = ({v}) => {
  const a = k(v, 26, 46);
  const cols = [C.blue, C.purple, C.pink];
  return (
    <>
      <svg width={W} height={760} style={{position: 'absolute', left: 0, top: 560, overflow: 'visible', opacity: a, transform: `scale(${0.6 + 0.4 * a})`}}>
        <g transform={`translate(${CX} 380) rotate(${v * 0.25})`}>
          {cols.map((c, i) => {
            const rot = i * 60;
            const th = v * 0.09 * (1 + i * 0.18) + i * 2;
            const ex = 340 * Math.cos(th);
            const ey = 115 * Math.sin(th);
            const rad = (rot * Math.PI) / 180;
            return (
              <g key={i}>
                <ellipse rx={340} ry={115} transform={`rotate(${rot})`} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={3} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k(v, 28 + i * 4, 52 + i * 4)} />
                <circle cx={ex * Math.cos(rad) - ey * Math.sin(rad)} cy={ex * Math.sin(rad) + ey * Math.cos(rad)} r={16} fill={c} style={{filter: `drop-shadow(0 0 14px ${c})`}} />
              </g>
            );
          })}
          <circle r={62 + 5 * Math.sin(v / 6)} fill="url(#nuc)" style={{filter: `drop-shadow(0 0 30px ${C.purple})`}} />
        </g>
        <defs>
          <radialGradient id="nuc">
            <stop offset="0" stopColor={C.white} />
            <stop offset="0.5" stopColor={C.purple} />
            <stop offset="1" stopColor={C.blue} />
          </radialGradient>
        </defs>
      </svg>
      {(
        [
          ['E = mc²', 110, 600, 0],
          ['F = ma', 760, 650, 1],
          ['p = mv', 140, 1210, 2],
          ['v = λf', 740, 1250, 3],
        ] as const
      ).map(([t, x, y, i]) => (
        <div key={t} style={{position: 'absolute', left: x + Math.sin(v / 25 + i) * 20, top: y + Math.cos(v / 22 + i) * 16, fontFamily: SANS, fontSize: 46, fontStyle: 'italic', color: C.blueLight, opacity: k(v, 40 + i * 5, 54 + i * 5) * 0.85}}>
          {t}
        </div>
      ))}
    </>
  );
};

const VideoGfx: React.FC<{v: number}> = ({v}) => {
  const a = k(v, 26, 42);
  const off = (v * 7) % 280;
  const secs = Math.floor(k(v, 34, 94, 0, 45 * 60, Easing.linear));
  const ph = k(v, 34, 94, 0, 1, Easing.linear);
  return (
    <div style={{position: 'absolute', inset: 0, opacity: a, transform: `translateY(${(1 - a) * 80}px)`}}>
      <div style={{position: 'absolute', left: -60, top: 640, width: W + 120, height: 330, background: C.card, transform: 'rotate(-4deg)', overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,0.5)'}}>
        {Array.from({length: 9}, (_, i) => (
          <React.Fragment key={i}>
            {[14, 290].map((y) => (
              <div key={y} style={{position: 'absolute', left: i * 140 - (v * 7) % 140 + 40, top: y, width: 60, height: 26, borderRadius: 6, background: 'rgba(255,255,255,0.12)'}} />
            ))}
          </React.Fragment>
        ))}
        {Array.from({length: 6}, (_, i) => (
          <div key={i} style={{position: 'absolute', left: i * 280 - off, top: 58, width: 250, height: 214, borderRadius: 14, background: [GRAD3, `linear-gradient(135deg, ${C.pink}, ${C.purple})`, `linear-gradient(135deg, ${C.blue}, #1E3A6E)`][i % 3], opacity: 0.85}}>
            <div style={{position: 'absolute', left: 95, top: 77, width: 0, height: 0, borderTop: '30px solid transparent', borderBottom: '30px solid transparent', borderLeft: '50px solid rgba(255,255,255,0.85)'}} />
          </div>
        ))}
      </div>
      <div style={{position: 'absolute', left: 90, top: 1090, width: 900, height: 12, borderRadius: 6, background: 'rgba(255,255,255,0.1)'}} />
      <div style={{position: 'absolute', left: 90, top: 1090, width: 900 * ph, height: 12, borderRadius: 6, background: GRAD3}} />
      <div style={{position: 'absolute', left: 90 + 900 * ph - 16, top: 1080, width: 32, height: 32, borderRadius: 16, background: C.white, boxShadow: `0 0 20px ${C.purple}`}} />
      <div style={{position: 'absolute', left: 90, top: 1130, fontFamily: MONO, fontSize: 32, color: C.text}}>{`${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`}</div>
      <div style={{position: 'absolute', right: 90, top: 1130, fontFamily: MONO, fontSize: 32, color: C.grey}}>45:00</div>
    </div>
  );
};

const SheetGfx: React.FC<{v: number}> = ({v}) => {
  const cols = ['A', 'B', 'C', 'D', 'E'];
  const vals = (r: number, c: number) => Math.round(120 + random(`cell${r}${c}`) * 880);
  const total = [1, 2, 3, 4, 5].reduce((s, r) => s + vals(r, 2), 0);
  const cell = (r: number, c: number) => 30 + (r * 5 + c) * 1.3;
  const cur = Math.min(29, Math.max(0, Math.floor((v - 30) / 1.3)));
  const a = k(v, 24, 40);
  return (
    <div style={{position: 'absolute', left: 105, top: 560, width: 870, opacity: a, transform: `translateY(${(1 - a) * 80}px)`, fontFamily: SANS}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 20, height: 70, padding: '0 24px', borderRadius: 16, background: C.card, marginBottom: 20, fontSize: 32}}>
        <span style={{color: C.grey, fontStyle: 'italic'}}>fx</span>
        <span style={{fontFamily: MONO, color: C.text}}>{'=SUM(C2:C6)'.slice(0, Math.max(0, Math.floor((v - 70) * 1.2)))}</span>
      </div>
      <div style={{borderRadius: 16, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.08)'}}>
        {[0, 1, 2, 3, 4, 5, 6].map((r) => (
          <div key={r} style={{display: 'flex', height: 74, background: r === 0 ? '#28292A' : C.card, borderTop: r ? '1px solid rgba(255,255,255,0.06)' : 'none'}}>
            <div style={{width: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.grey, fontSize: 26}}>{r || ''}</div>
            {cols.map((cl, c) => {
              const isTotal = r === 6 && c === 2;
              const show = r === 0 || (r < 6 ? v >= cell(r - 1, c) : isTotal && v >= 84);
              const selected = r > 0 && r < 6 && (r - 1) * 5 + c === cur && v < 76;
              const txt = r === 0 ? cl : r === 6 ? (c === 0 ? 'Total' : isTotal ? total.toLocaleString('en-US') : '') : c === 0 ? `Q${r}` : vals(r, c).toLocaleString('en-US');
              return (
                <div
                  key={c}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: r === 0 ? 'center' : 'flex-end',
                    padding: '0 18px',
                    fontSize: 30,
                    color: r === 0 ? C.grey : isTotal ? C.white : c === 2 ? C.blueLight : C.text,
                    background: c === 2 && r > 0 ? 'rgba(138,180,248,0.08)' : undefined,
                    outline: selected || (isTotal && v >= 84) ? `3px solid ${C.blueLight}` : undefined,
                    outlineOffset: -3,
                    opacity: show || (r === 6 && c === 0 && v >= 80) ? 1 : 0,
                    transform: `scale(${show && r > 0 ? Math.min(1, sp(v, cell(r - 1, c), 12) * 0.3 + 0.7) : 1})`,
                  }}
                >
                  {txt}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

const AgentsGfx: React.FC<{v: number}> = ({v}) => {
  const hub = {x: CX, y: 760};
  const kids = [
    {x: 210, y: 1180},
    {x: CX, y: 1250},
    {x: 870, y: 1180},
  ];
  const hp = sp(v, 26, 10);
  return (
    <>
      <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
        {kids.map((c, i) => (
          <line key={i} x1={hub.x} y1={hub.y} x2={c.x} y2={c.y} stroke="rgba(138,180,248,0.45)" strokeWidth={4} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k(v, 34 + i * 3, 52 + i * 3)} />
        ))}
        {v > 52 &&
          kids.map((c, i) =>
            [0, 0.5].map((o) => {
              const t = ((v - 52) / 26 + o + i * 0.2) % 1;
              return <circle key={`${i}${o}`} cx={hub.x + (c.x - hub.x) * t} cy={hub.y + (c.y - hub.y) * t} r={9} fill={C.white} style={{filter: `drop-shadow(0 0 10px ${C.purple})`}} />;
            }),
          )}
      </svg>
      <div style={{position: 'absolute', left: hub.x - 120, top: hub.y - 120, width: 240, height: 240, borderRadius: 120, background: GRAD3, boxShadow: `0 0 60px ${C.purple}`, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${hp * (1 + 0.03 * Math.sin(v / 6))})`, fontFamily: SANS, fontSize: 56, fontWeight: 500, color: C.white}}>
        Neon
      </div>
      {kids.map((c, i) => {
        const p = sp(v, 44 + i * 4, 11);
        const done = k(v, 72 + i * 5, 80 + i * 5);
        return (
          <div key={i} style={{position: 'absolute', left: c.x - 105, top: c.y - 70, width: 210, height: 140, borderRadius: 28, background: C.card, border: `3px solid ${done > 0.5 ? C.green : 'rgba(138,180,248,0.5)'}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${p})`, fontFamily: SANS}}>
            <div style={{fontSize: 34, color: C.white}}>Hydrogen</div>
            <div style={{fontSize: 24, color: done > 0.5 ? C.green : C.grey}}>{done > 0.5 ? 'done ✓' : 'subagent'}</div>
          </div>
        );
      })}
    </>
  );
};

type Cap = {head: string; kicker: string; stat: string; num?: {to: number; dp?: number; post?: string}; label: string; G: React.FC<{v: number}>};
const CAPS: Cap[] = [
  {head: 'Code.', kicker: 'Complex software engineering', stat: '#1', label: 'Artificial Analysis Coding Agent Index · 59', G: CodeGfx},
  {head: 'Slides.', kicker: 'Decks & presentations', stat: '1771', num: {to: 1771}, label: 'Elo · #1 presentation quality · AA-Briefcase', G: SlidesGfx},
  {head: 'Math.', kicker: 'Advanced mathematics', stat: '84.0%', num: {to: 84, dp: 1, post: '%'}, label: 'RiemannBench · Google-reported', G: MathGfx},
  {head: 'Physics.', kicker: 'Science workflows', stat: '70.5%', num: {to: 70.5, dp: 1, post: '%'}, label: 'Terminal-Bench Science · Google-reported', G: PhysicsGfx},
  {head: 'Video.', kicker: '~45 min of video per prompt', stat: '89.0%', num: {to: 89, dp: 1, post: '%'}, label: 'LVBench long video · Google-reported', G: VideoGfx},
  {head: 'Spreadsheets.', kicker: 'Finance & modeling', stat: '#1', label: 'on most finance & spreadsheet evals · Surge AI', G: SheetGfx},
  {head: 'Agents.', kicker: 'Neon plans · Hydrogen executes', stat: '#1', label: 'AutomationBench · 56.3%', G: AgentsGfx},
];
const CAP_TITLE = 40;
const CAP_LEN = 93;
const PUSH = 12; // vignettes overlap by this much so each one pushes the last off screen
const CAPS_DUR = 690;

const Vignette: React.FC<{cap: Cap; dur: number; last: boolean}> = ({cap, dur, last}) => {
  const v = useCurrentFrame();
  const enter = k(v, 0, PUSH + 2);
  const exit = last ? 0 : k(v, dur, dur + PUSH, 0, 1, IN);
  const hp = tr(v, [[20, 0], [34, 1]], EMPH); // big header word → label at the top
  const hs = fit(cap.head, 230);
  const G = cap.G;
  return (
    // slow camera push so nothing ever sits still
    <AbsoluteFill style={{transform: `translateX(${(1 - enter) * W - exit * W}px) scale(${1 + 0.07 * (v / dur)}) rotate(${0.8 * Math.sin(v / 30)}deg)`}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 820 - hs / 2, display: 'flex', justifyContent: 'center', transform: `translateY(${-(820 - hs / 2 - 200) * hp}px) scale(${1 - (1 - 110 / hs) * hp})`, transformOrigin: '50% 0%'}}>
        <Words text={cap.head} letters g f={v} at={2} stagger={2} from="right" size={hs} />
      </div>
      <Kick f={v} at={30} y={350} text={cap.kicker} color={C.text} size={40} />
      <G v={v} />
      <At y={1370}>
        <div style={{fontFamily: SANS, fontWeight: 500, fontSize: 190, lineHeight: 1, letterSpacing: '-0.04em', ...gradText(v), filter: GLOW, opacity: k(v, 48, 56), transform: `translateY(${(1 - k(v, 48, 66)) * 80}px) scale(${0.8 + 0.2 * k(v, 48, 66)})`}}>
          {cap.num ? `${count(v, 48, cap.num.to, cap.num.dp ?? 0, false, 30)}${cap.num.post ?? ''}` : cap.stat}
        </div>
      </At>
      <Kick f={v} at={56} y={1585} text={cap.label} size={34} />
    </AbsoluteFill>
  );
};

const Capabilities: React.FC = () => {
  const f = useCurrentFrame();
  const wipe = k(f, 0, 16, 0, 100, Easing.inOut(Easing.quad));
  return (
    <AbsoluteFill>
      {/* the speed scene's gradient takeover wipes away upward */}
      <AbsoluteFill style={{background: GRAD3, clipPath: `inset(0 0 ${wipe}% 0)`}} />
      <At y={700}>
        <Words text="What it" f={f} at={6} from="drop" size={180} stagger={5} out={30} to="left" />
      </At>
      <At y={900}>
        <Words text="can do." g f={f} at={12} from="drop" size={180} stagger={5} out={32} to="left" />
      </At>
      {CAPS.map((cap, i) => {
        const last = i === CAPS.length - 1;
        const dur = last ? CAPS_DUR - CAP_TITLE - CAP_LEN * i : CAP_LEN;
        return (
          <Sequence key={cap.head} from={CAP_TITLE + CAP_LEN * i} durationInFrames={dur + (last ? 0 : PUSH)}>
            <Vignette cap={cap} dur={dur} last={last} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 04 leaderboard (360)
// benchlm.ai "Overall rankings", top 15 verbatim (last verified 2026-11-27); "Not listed" cells shown as —
const BOARD: Array<[string, string, string, number, string, number]> = [
  ['Claude Fable 5.2', 'Anthropic', '1M', 93.2, '$40.00', 36],
  ['GPT-6.2 Astra', 'OpenAI', '1.05M', 91.7, '$40.00', 27],
  ['Gemini 4 Neon', 'Google', '1M', 91.2, '$15.00', 30],
  ['Gemini 4 Carbon', 'Google', '1M', 88.6, '$10.00', 40],
  ['GPT-6 Astra', 'OpenAI', '1.05M', 83.7, '$50.00', 66],
  ['GPT-6.2 Sol', 'OpenAI', '1.05M', 82.7, '$10.00', 18],
  ['Claude Opus 5.5', 'Anthropic', '1M', 82.6, '$20.00', 61],
  ['GPT-6.1 Sol', 'OpenAI', '1.05M', 81.1, '$10.00', 52],
  ['GPT-6.1 Terra', 'OpenAI', '1.05M', 80.8, '$5.00', 31],
  ['Gemini 4 Argon', 'Google', '1M', 79, '$10.00', 57],
  ['Gemini 4 Hydrogen', 'Google', '1M', 78.7, '$7.50', 34],
  ['Claude Fable 5.1', 'Anthropic', '1M', 78.7, '$50.00', 48],
  ['Claude Sonnet 5.5', 'Anthropic', '1M', 77.7, '$10.00', 52],
  ['Muse Wonder Full', 'Meta', '1M', 77.3, '—', 9],
  ['Claude Opus 5', 'Anthropic', '—', 75.1, '$25.00', 65],
];
const NEON_ROW = 2;
const COLS: Array<[string, number, 'left' | 'right']> = [
  ['#', 56, 'left'],
  ['Model', 330, 'left'],
  ['Provider', 150, 'left'],
  ['Type', 132, 'left'],
  ['Context', 92, 'left'],
  ['Score', 92, 'right'],
  ['Output / 1M', 108, 'right'],
];
const ROW_Y = 540;
const ROW_H = 72;
const TABLE_X = 60;
// Gemini 4 Neon's own benchmark entries on its BenchLM model page
const NEON_BENCH: Array<[string, string, number, string]> = [
  ['Math', 'FrontierMath v2 · Tier 4', 97.561, '%'],
  ['Math', 'FrontierMath v2 · Tiers 1–3', 91.228, '%'],
  ['Coding', 'VulcanBench Frontier v4', 87.9, '%'],
  ['Agentic', 'Gert Labs', 83.66, '%'],
  ['Multimodal', 'ParseBench-2', 81.69, '%'],
  ['Agentic', 'CWE-bench', 70.7, '%'],
  ['Coding', 'CursorBench 4.1', 65.4, '%'],
  ['Coding', 'FrontierSWE v2', 62.4, '%'],
];

const Leaderboard: React.FC = () => {
  const f = useCurrentFrame();
  const m = tr(f, [[36, 0], [50, 1]], EMPH); // title crash → shrink to the top
  const shake = f > 14 && f < 40 ? 16 * Math.exp(-(f - 14) / 6) : 0;
  const tIn = k(f, 40, 60);
  const tOut = k(f, 240, 254, 0, 1, IN);
  const scanRow = tr(f, [[112, 0], [124, 1], [136, 2]]);
  const focus = k(f, 136, 148);
  const lift = 1 + 0.08 * k(f, 136, 150) * (1 - k(f, 216, 232)); // Neon's row pops forward
  const neonY = ROW_Y + NEON_ROW * ROW_H;
  const chips: Array<[string, number, number]> = [
    ['#3 of 216 ranked models', neonY + ROW_H + 30, 150],
    ['30 source families · 1M context', neonY + ROW_H + 115, 160],
    ['$15 / 1M output · less than half of #1 and #2 ($40)', neonY + ROW_H + 200, 170],
  ];
  return (
    <AbsoluteFill style={{transform: `translate(${(random(`lx${f}`) - 0.5) * shake}px, ${(random(`ly${f}`) - 0.5) * shake}px)`}}>
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${-470 * m}px) scale(${1 - 0.62 * m})`, transformOrigin: '50% 30%', opacity: 1 - tOut}}>
        <At y={720}>
          <Words text="Leader" f={f} at={2} from="drop" size={230} />
        </At>
        <At y={950}>
          <Words text="board." g f={f} at={10} from="up" size={230} />
        </At>
      </div>
      {/* the full table */}
      <div style={{position: 'absolute', inset: 0, opacity: tIn * (1 - tOut), transform: `translateY(${(1 - tIn) * 300}px) scale(${1 - 0.1 * tOut})`, transformOrigin: `${CX}px ${neonY + ROW_H / 2}px`, filter: blur(tOut * 14)}}>
        <Kick f={f} at={44} y={398} text="BenchLM.ai · Overall rankings · verified Nov 27, 2026" size={30} />
        <div style={{position: 'absolute', left: TABLE_X - 20, top: ROW_Y - 78, width: 1000, height: 15 * ROW_H + 100, borderRadius: 28, background: 'rgba(30,31,32,0.72)', border: '2px solid rgba(255,255,255,0.07)'}} />
        <div style={{position: 'absolute', left: TABLE_X, top: ROW_Y - 54, display: 'flex', fontFamily: SANS, fontSize: 21, color: C.grey}}>
          {COLS.map(([h, w, al]) => (
            <div key={h} style={{width: w, textAlign: al}}>
              {h}
            </div>
          ))}
        </div>
        {/* scanning highlight that walks down to Neon */}
        {f >= 110 && (
          <div style={{position: 'absolute', left: TABLE_X - 12, top: ROW_Y + scanRow * ROW_H, width: 984, height: ROW_H, transform: `scale(${lift})`, borderRadius: 16, background: 'rgba(155,114,203,0.18)', border: `3px solid ${C.purple}`, boxShadow: `0 0 ${30 + 20 * focus * (1 + Math.sin(f / 5))}px rgba(155,114,203,0.6)`, opacity: k(f, 110, 116)}} />
        )}
        {BOARD.map(([name, org, ctx, score, price, ev], i) => {
          const at = 52 + i * 4;
          const p = k(f, at, at + 18);
          const hero = i === NEON_ROW;
          const cells: React.ReactNode[] = [
            <span style={{fontSize: 28, ...(hero ? gradText(f) : {color: i < 3 ? C.text : C.greyDark})}}>{i + 1}</span>,
            <div>
              <div style={{fontSize: 28, color: hero ? C.white : C.text, whiteSpace: 'nowrap'}}>{name}</div>
              <div style={{fontSize: 16, color: C.greyDark}}>{ev} source families</div>
            </div>,
            <span style={{fontSize: 24, color: C.grey}}>{org}</span>,
            <span style={{fontSize: 21, color: C.greyDark}}>Proprietary</span>,
            <span style={{fontSize: 24, color: C.grey}}>{ctx}</span>,
            <span style={{fontSize: 32, fontWeight: 500, ...(hero ? gradText(f) : {color: C.white})}}>{count(f, at, score, 1, false, 30)}</span>,
            <span style={{fontSize: 24, color: hero ? C.blueLight : C.grey}}>{price}</span>,
          ];
          return (
            <div key={name} style={{position: 'absolute', left: TABLE_X, top: ROW_Y + i * ROW_H, height: ROW_H, display: 'flex', alignItems: 'center', fontFamily: SANS, borderBottom: '1px solid rgba(255,255,255,0.06)', opacity: p * (hero ? 1 : 1 - 0.55 * focus * (f < 236 ? 1 : 0)), transform: `translateX(${(1 - p) * 260}px) scale(${hero ? lift : 1})`, transformOrigin: '480px 50%', filter: blur((1 - p) * 10)}}>
              {cells.map((c, j) => (
                <div key={j} style={{width: COLS[j][1], textAlign: COLS[j][2]}}>
                  {c}
                </div>
              ))}
            </div>
          );
        })}
        <Kick f={f} at={100} y={ROW_Y + 15 * ROW_H + 40} text="216 ranked · 1,037 models tracked" size={26} />
      </div>
      {/* detail chips while zoomed in on Neon's row */}
      {chips.map(([t, y, at]) => {
        const p = sp(f, at, 12);
        const q = k(f, 214, 224, 0, 1, IN);
        if (f < at) return null;
        return (
          <At key={t} y={y}>
            <div style={{fontFamily: SANS, fontSize: 32, color: C.white, background: 'rgba(19,19,20,0.92)', border: `2px solid ${C.purple}`, padding: '12px 28px', borderRadius: 999, boxShadow: `0 0 30px rgba(155,114,203,0.5)`, transform: `scale(${p})`, opacity: 1 - q}}>{t}</div>
          </At>
        );
      })}
      {/* Neon's own BenchLM benchmark wall */}
      {f >= 244 && (
        <AbsoluteFill style={{transform: `scale(${1 + 0.05 * k(f, 250, 360, 0, 1, Easing.linear)})`}}>
          <Kick f={f} at={246} y={330} text="Gemini 4 Neon on BenchLM.ai" color={C.text} size={42} />
          {NEON_BENCH.map(([cat, name, v, unit], i) => {
            const at = 252 + i * 5;
            const p = sp(f, at, 13);
            return (
              <div key={name} style={{position: 'absolute', left: 70 + (i % 2) * 490, top: 420 + Math.floor(i / 2) * 290, width: 450, height: 260, perspective: 1200}}>
                <div style={{width: '100%', height: '100%', borderRadius: 28, background: C.card, border: `2px solid ${i < 2 ? C.purple : 'rgba(255,255,255,0.08)'}`, boxShadow: i < 2 ? `0 0 40px rgba(155,114,203,0.35)` : '0 20px 50px rgba(0,0,0,0.4)', padding: '30px 34px', boxSizing: 'border-box', fontFamily: SANS, transform: `rotateX(${(1 - Math.min(1, p)) * 90}deg) scale(${0.85 + 0.15 * Math.min(1, p)})`, opacity: Math.min(1, p * 1.5)}}>
                  <div style={{fontSize: 24, color: C.blueLight}}>{cat}</div>
                  <div style={{fontSize: 30, color: C.white, marginTop: 6, whiteSpace: 'nowrap'}}>{name}</div>
                  <div style={{fontSize: 100, fontWeight: 500, lineHeight: 1.15, letterSpacing: '-0.03em', ...gradText(f)}}>
                    {count(f, at, v, 1, false, 30)}
                    {unit}
                  </div>
                </div>
              </div>
            );
          })}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 05 specs (180)
const LEVELS = ['Low', 'Medium', 'High', 'Extra high'];
const INPUTS = ['Text', 'Images', 'Audio', 'Video', 'PDFs'];
const Specs: React.FC = () => {
  const f = useCurrentFrame();
  const aOut = k(f, 44, 54, 0, 1, IN);
  const bIn = k(f, 50, 62);
  const bOut = k(f, 96, 106, 0, 1, IN);
  const cIn = k(f, 102, 118);
  const reel = [0, 1, 2].reduce((s, j) => s + Math.min(1, sp(f, 62 + j * 10, 13)), 0);
  return (
    <AbsoluteFill>
      {/* A: 1M context, a stream of tokens */}
      <div style={{position: 'absolute', inset: 0, opacity: 1 - aOut, transform: `scale(${1 + aOut * 0.4})`, filter: blur(aOut * 16)}}>
        <Kick f={f} at={2} y={480} text="Context window" color={C.text} size={42} />
        <At y={560}>
          <Words text="1M" g f={f} at={4} from="zoom" size={400} />
        </At>
        {Array.from({length: 26}, (_, i) => {
          const x = 1200 + i * 70 - f * 22;
          return <div key={i} style={{position: 'absolute', left: x, top: 1080 + Math.sin(i + f / 8) * 20, width: 44, height: 44, borderRadius: 12, background: [C.blue, C.purple, C.pink][i % 3], opacity: 0.8, transform: `rotate(${f * 3 + i * 20}deg)`}} />;
        })}
        <At y={1190}>
          <div style={{fontFamily: SANS, fontSize: 64, color: C.white}}>{count(f, 6, 1048576, 0, true, 40)} tokens</div>
        </At>
      </div>
      {/* B: thinking-level slot reel */}
      {f >= 48 && (
        <div style={{position: 'absolute', inset: 0, opacity: bIn * (1 - bOut), transform: `translateY(${(1 - bIn) * 200}px) scale(${1 - bOut * 0.2})`}}>
          <Kick f={f} at={50} y={560} text="Thinking levels" color={C.text} size={42} />
          <div style={{position: 'absolute', left: 0, right: 0, top: 640, height: 600, overflow: 'hidden', WebkitMaskImage: 'linear-gradient(transparent, black 30%, black 70%, transparent)', maskImage: 'linear-gradient(transparent, black 30%, black 70%, transparent)'}}>
            {LEVELS.map((l, i) => (
              <div key={l} style={{position: 'absolute', left: 0, right: 0, top: 200 + (i - reel) * 200, height: 200, display: 'flex', justifyContent: 'center', alignItems: 'center', fontFamily: SANS, fontWeight: 500, fontSize: 170, letterSpacing: '-0.03em', ...(i === 3 ? gradText(f) : {color: C.white}), opacity: 1 - Math.min(1, Math.abs(i - reel)) * 0.7}}>
                {l}
              </div>
            ))}
          </div>
          <Kick f={f} at={56} y={1290} text="low → medium → high → extra high" size={34} />
        </div>
      )}
      {/* C: inputs orbiting Neon */}
      {f >= 100 && (
        <div style={{position: 'absolute', inset: 0, opacity: cIn}}>
          <Kick f={f} at={102} y={560} text="Understands" color={C.text} size={42} />
          <div style={{position: 'absolute', left: CX - 130, top: 830, width: 260, height: 260, borderRadius: 130, background: GRAD3, boxShadow: `0 0 70px ${C.purple}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SANS, fontSize: 64, fontWeight: 500, color: C.white, transform: `scale(${sp(f, 102, 11)})`}}>
            Neon
          </div>
          {INPUTS.map((t, i) => {
            const th = (f - 102) * 0.045 + (i * 2 * Math.PI) / INPUTS.length;
            const depth = (Math.sin(th) + 1) / 2;
            return (
              <div key={t} style={{position: 'absolute', left: CX + Math.cos(th) * 380 * cIn, top: 960 + Math.sin(th) * 260 * cIn, transform: `translate(-50%, -50%) scale(${0.7 + 0.5 * depth})`, zIndex: Math.round(depth * 10), fontFamily: SANS, fontSize: 64, fontWeight: 500, color: i % 2 ? C.blueLight : C.white, opacity: 0.45 + 0.55 * depth}}>
                {t}
              </div>
            );
          })}
          <Kick f={f} at={112} y={1330} text="→ responds in text" color={C.blueLight} size={42} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 06 pricing (120)
const Tag: React.FC<{f: number; at: number; x: number; price: string; label: string}> = ({f, at, x, price, label}) => {
  const t = f - at;
  const drop = sp(f, at, 9);
  const swing = t > 0 ? 16 * Math.exp(-t / 22) * Math.sin(t / 4.5) : 0; // damped pendulum
  return (
    <div style={{position: 'absolute', left: x, top: 260, transformOrigin: '50% 0%', transform: `translateY(${(1 - drop) * -900}px) rotate(${swing}deg)`}}>
      <div style={{width: 4, height: 230, margin: '0 auto', background: 'rgba(255,255,255,0.3)'}} />
      <div style={{width: 380, height: 270, borderRadius: 32, background: C.card, border: `3px solid ${C.purple}`, boxShadow: `0 20px 60px rgba(0,0,0,0.5), 0 0 40px rgba(155,114,203,0.3)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: SANS}}>
        <div style={{width: 26, height: 26, borderRadius: 13, background: C.bg, border: '3px solid rgba(255,255,255,0.3)', marginBottom: 6}} />
        <div style={{fontSize: 130, fontWeight: 500, lineHeight: 1, ...gradText(f)}}>{price}</div>
        <div style={{fontSize: 34, color: C.grey, marginTop: 8}}>{label}</div>
      </div>
    </div>
  );
};

const Pricing: React.FC = () => {
  const f = useCurrentFrame();
  const m = tr(f, [[16, 0], [28, 1]], EMPH);
  const out = k(f, 110, 120, 0, 1, IN);
  return (
    <AbsoluteFill style={{transform: `translateY(${-out * 400}px)`, opacity: 1 - out}}>
      <div style={{position: 'absolute', inset: 0, transform: `translateY(${-560 * m}px) scale(${1 - 0.55 * m})`, transformOrigin: '50% 40%'}}>
        <At y={790}>
          <Words text="Pricing." letters g f={f} at={0} stagger={2} from="drop" size={220} />
        </At>
      </div>
      <Tag f={f} at={22} x={110} price="$3" label="input / 1M tokens" />
      <Tag f={f} at={30} x={590} price="$15" label="output / 1M tokens" />
      <div style={{position: 'absolute', left: 0, right: 0, top: 1100, display: 'flex', justifyContent: 'center', transform: `translateX(${(1 - k(f, 58, 76)) * -1100}px)`}}>
        <div style={{fontFamily: SANS, fontSize: 48, color: C.white, padding: '20px 40px', borderRadius: 999, border: `3px solid ${C.blueLight}`}}>Batch & Flex · half price</div>
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: 1250, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 30, transform: `translateX(${(1 - k(f, 70, 88)) * 1100}px)`, fontFamily: SANS}}>
        <div style={{fontSize: 150, fontWeight: 500, letterSpacing: '-0.04em', ...gradText(f), filter: GLOW}}>−{count(f, 72, 17, 0, false, 24)}%</div>
        <div style={{fontSize: 40, color: C.text, lineHeight: 1.3}}>
          cost per task
          <br />
          vs Gemini 4 Carbon
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 07 availability + end card (150)
const ROWS = ['Gemini app  ·  Antigravity  ·  Gemini API  ·  ', 'Google AI Studio  ·  Gemini Enterprise  ·  AI Pro & Ultra  ·  '];
const End: React.FC = () => {
  const f = useCurrentFrame();
  const fly = k(f, 50, 64, 0, 1, IN);
  return (
    <AbsoluteFill>
      <Kick f={f} at={0} y={560} text="Available now in" color={C.text} size={42} out={50} />
      {ROWS.map((row, i) => {
        const size = 110;
        const copyW = (width100(row) * size) / 100;
        const dir = i ? 1 : -1;
        const x = dir * ((f * 10) % copyW) - (i ? copyW : 0) + dir * fly * 1600;
        return (
          <div key={i} style={{position: 'absolute', top: 660 + i * 170, left: x, whiteSpace: 'pre', fontFamily: SANS, fontWeight: 500, fontSize: size, letterSpacing: '-0.02em', opacity: k(f, 2 + i * 4, 14 + i * 4) * (1 - fly), filter: blur(fly * 20), ...(i ? gradText(f) : {color: C.white})}}>
            {row.repeat(4)}
          </div>
        );
      })}
      <At y={1060}>
        <Words text="Live now." f={f} at={14} from="up" size={120} out={48} to="zoom" />
      </At>
      {f >= 58 && (
        <AbsoluteFill style={{transform: `scale(${1 + 0.08 * k(f, 58, 150, 0, 1, Easing.linear)}) translateY(${Math.sin(f / 20) * 10}px)`}}>
          <At y={640}>
            <Words text="Gemini 4" f={f} at={60} from="up" size={150} stagger={6} />
          </At>
          <At y={800}>
            <Words text="Neon" letters g f={f} at={62} stagger={3} from="scatter" size={fit('Neon', 400)} wave />
          </At>
          <Kick f={f} at={96} y={1240} text="Carbon-level quality. Flash-level speed." color={C.white} size={44} />
          <At y={1320}>
            <div style={{fontFamily: MONO, fontSize: 34, color: C.blueLight, padding: '14px 30px', borderRadius: 999, border: '2px solid rgba(138,180,248,0.4)', opacity: k(f, 106, 120), transform: `scale(${0.8 + 0.2 * k(f, 106, 120)})`}}>gemini-4-neon</div>
          </At>
          <At y={1620}>
            <div style={{fontFamily: SANS, fontSize: 22, color: C.greyDark, opacity: k(f, 112, 126)}}>Unofficial explainer · Data: BenchLM.ai, Google, Artificial Analysis, 9to5Google, DataCamp · Nov 2026</div>
          </At>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- timeline + global layers
const SCENES: Array<{label: string; dur: number; View: React.FC}> = [
  {label: 'Intro', dur: 150, View: Intro},
  {label: 'Speed', dur: 180, View: Speed},
  {label: 'What it can do', dur: CAPS_DUR, View: Capabilities},
  {label: 'Leaderboard', dur: 360, View: Leaderboard},
  {label: 'Specs', dur: 150, View: Specs},
  {label: 'Pricing', dur: 120, View: Pricing},
  {label: 'Availability', dur: 150, View: End},
];
const STARTS = SCENES.reduce<number[]>((a, s, i) => [...a, i ? a[i - 1] + SCENES[i - 1].dur : 0], []);
if (STARTS[STARTS.length - 1] + SCENES[SCENES.length - 1].dur !== NEON_FRAMES) throw new Error('Gemini Neon scenes must add up to 1800 frames');
if (CAP_TITLE + CAP_LEN * (CAPS.length - 1) >= CAPS_DUR) throw new Error('capability vignettes overflow their scene');

const sectionAge = (f: number) => {
  let age = Infinity;
  for (const s of STARTS) if (s > 0 && f >= s) age = f - s;
  return age;
};

const Blob: React.FC<{color: string; size: number; x: number; y: number; a: number}> = ({color, size, x, y, a}) => (
  <div style={{position: 'absolute', width: size, height: size, left: x - size / 2, top: y - size / 2, borderRadius: '50%', background: `radial-gradient(circle, ${color} 0%, transparent 65%)`, opacity: a}} />
);

const Background: React.FC<{f: number}> = ({f}) => {
  const age = sectionAge(f);
  const pulse = age < 40 ? 0.25 * Math.exp(-age / 14) : 0;
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      <Blob color={C.blue} size={1300} x={180 + 220 * Math.sin(f / 80)} y={300 + 160 * Math.cos(f / 70)} a={0.28 + pulse} />
      <Blob color={C.purple} size={1200} x={900 + 200 * Math.cos(f / 90)} y={1000 + 220 * Math.sin(f / 75)} a={0.22 + pulse} />
      <Blob color={C.pink} size={1100} x={300 + 180 * Math.sin(f / 65)} y={1700 + 140 * Math.cos(f / 95)} a={0.2 + pulse} />
      <div style={{position: 'absolute', left: -100, right: -100, bottom: -260, height: 520, background: `radial-gradient(50% 50% at 50% 50%, ${C.purple}55, transparent 70%)`}} />
    </AbsoluteFill>
  );
};

/** section change: a wide Gemini-gradient light band sweeps across (no white flash) */
const Sweep: React.FC<{f: number}> = ({f}) => {
  const age = sectionAge(f);
  if (age > 28) return null;
  return (
    <AbsoluteFill style={{mixBlendMode: 'screen', pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          left: CX - 700 + k(age, 0, 28, -1400, 1400, INOUT),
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
  STARTS.forEach((s, j) => f >= s && (i = j));
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: 90, top: 96, fontFamily: SANS, fontWeight: 500, fontSize: 30, color: C.text}}>
        Gemini <span style={gradText(f)}>4 Neon</span>
      </div>
      <div style={{position: 'absolute', right: 90, top: 88, fontFamily: SANS, fontWeight: 500, fontSize: 24, color: C.grey, padding: '10px 24px', borderRadius: 999, border: '2px solid rgba(255,255,255,0.14)', background: 'rgba(19,19,20,0.6)'}}>{SCENES[i].label}</div>
      <div style={{position: 'absolute', left: 90, right: 90, top: H - 100, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', overflow: 'hidden'}}>
        <div style={{height: '100%', width: `${(f / (NEON_FRAMES - 1)) * 100}%`, background: GRAD3}} />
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
        SCENES.map(({label, dur, View}, i) => (
          <Sequence key={label} from={STARTS[i]} durationInFrames={dur}>
            <View />
          </Sequence>
        ))}
      <Sweep f={f} />
      <Overlay f={f} />
    </AbsoluteFill>
  );
};

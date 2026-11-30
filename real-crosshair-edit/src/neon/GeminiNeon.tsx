// Gemini 4 Neon: a 30 s silent motion-graphics explainer (1080×1920, 60 fps).
// Every number on screen was checked on 2026-11-30 against:
//   Google Cloud docs (models/gemini/4-neon + developer guide), artificialanalysis.ai/articles/gemini-4-neon-intelligence-gain,
//   9to5google.com/2026/11/18/gemini-4-neon-announcement, datacamp.com/blog/gemini-4-neon.
// Benchmark bars are Google-reported (model card table). Unofficial fan explainer, no Google logos used.
import React, {useEffect, useState, type CSSProperties} from 'react';
import {AbsoluteFill, Easing, Sequence, cancelRender, continueRender, delayRender, interpolate, random, spring, staticFile, useCurrentFrame} from 'remotion';
import {ensureFonts} from '../engine/assets';

export const NEON_ID = 'GeminiNeon30s';
export const NEON_FRAMES = 1800;
const FPS = 60;
const W = 1080;
const H = 1920;

const C = {
  cyan: '#22F3FF',
  mag: '#FF2BD6',
  vio: '#8B5CFF',
  lime: '#C6FF3D',
  white: '#F7F8FF',
  dim: 'rgba(214,222,255,0.66)',
  faint: 'rgba(214,222,255,0.30)',
  card: 'rgba(12,6,32,0.80)',
};
const DISPLAY = '"Montserrat", sans-serif';
const MONO = '"Geist Mono", monospace';

const SCENES = [
  {from: 0, dur: 150, label: 'INTRO'},
  {from: 150, dur: 210, label: 'SPEED'},
  {from: 360, dur: 360, label: 'LEADERBOARD'},
  {from: 720, dur: 360, label: 'BENCHMARKS'},
  {from: 1080, dur: 300, label: 'SPECS'},
  {from: 1380, dur: 210, label: 'PRICE'},
  {from: 1590, dur: 210, label: 'GET IT'},
];

// ---------------------------------------------------------------- helpers
// expo-like ease-out that lands exactly on 1 (Easing.out(Easing.exp) stops at 0.999, so count-ups ended one short)
const EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const k = (f: number, a: number, b: number, from = 0, to = 1, easing = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing});
const pop = (f: number, start: number, damping = 13) => spring({frame: f - start, fps: FPS, config: {damping, stiffness: 210, mass: 0.7}});
const glow = (c: string, s = 1) => `0 0 ${5 * s}px ${c}, 0 0 ${16 * s}px ${c}, 0 0 ${42 * s}px ${c}`;
const countUp = (f: number, a: number, to: number, dp = 0, len = 40) => k(f, a, a + len, 0, to, EXPO).toFixed(dp);
const typed = (text: string, f: number, start: number, perFrame = 1.6) => text.slice(0, Math.max(0, Math.floor((f - start) * perFrame)));

// neon-tube power-on: a few stutters, then a gentle hum
const FLICK = [1, 0, 0, 1, 0, 1, 1, 0, 0.3, 1, 1, 1, 0, 1, 1, 1];
const flicker = (f: number, start: number) => {
  const a = f - start;
  if (a < 0) return 0;
  const i = Math.floor(a / 3);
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

// ---------------------------------------------------------------- building blocks
/** RGB-split glitch text: cyan + magenta copies offset by `amt` */
const Glitch: React.FC<{text: string; f: number; amt: number; style: CSSProperties}> = ({text, f, amt, style}) => {
  const on = amt > 0.03;
  const j = on ? (random(`g${f}`) - 0.5) * 2 : 0;
  const dx = amt * 16;
  const base: CSSProperties = {...style, whiteSpace: 'pre'};
  const ghost: CSSProperties = {...base, position: 'absolute', inset: 0, textShadow: 'none', mixBlendMode: 'screen', opacity: 0.9};
  return (
    <div style={{position: 'relative', display: 'inline-block'}}>
      {on && <div style={{...ghost, color: C.cyan, transform: `translate(${-dx + j * 8}px, ${j * 4}px)`}}>{text}</div>}
      {on && <div style={{...ghost, color: C.mag, transform: `translate(${dx - j * 8}px, ${-j * 4}px)`}}>{text}</div>}
      <div style={{...base, position: 'relative', transform: `translateX(${j * amt * 10}px)`}}>{text}</div>
    </div>
  );
};

/** scene wrapper: punch-in + shake on entry, whip-zoom blur on exit */
const Shell: React.FC<{f: number; dur: number; last?: boolean; children: React.ReactNode}> = ({f, dur, last, children}) => {
  const inP = spring({frame: f, fps: FPS, config: {damping: 20, stiffness: 240}});
  const out = last ? 0 : k(f, dur - 8, dur, 0, 1, Easing.in(Easing.quad));
  const sh = 18 * Math.exp(-f / 7);
  const dx = (random(`sx${f}`) - 0.5) * sh;
  const dy = (random(`sy${f}`) - 0.5) * sh;
  return (
    <AbsoluteFill
      style={{
        transform: `translate(${dx}px,${dy}px) scale(${1.16 - 0.16 * inP + 0.3 * out})`,
        opacity: 1 - 0.9 * out,
        filter: out > 0.01 ? `blur(${out * 16}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Title: React.FC<{f: number; kicker: string; text: string; sub: string; size?: number}> = ({f, kicker, text, sub, size = 140}) => {
  const p = pop(f, 2);
  const g = Math.exp(-f / 7) + (f >= 44 && f < 49 ? 0.7 : 0);
  return (
    <div style={{position: 'absolute', top: 200, left: 0, right: 0, textAlign: 'center'}}>
      <div style={{fontFamily: MONO, fontSize: 28, letterSpacing: 8, color: C.cyan, opacity: k(f, 3, 12), textShadow: glow(C.cyan, 0.4)}}>{kicker}</div>
      <div style={{transform: `scale(${0.6 + 0.4 * p}) skewX(${-10 * (1 - p)}deg)`, marginTop: 6}}>
        <Glitch
          f={f}
          amt={g}
          text={text}
          style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: size, lineHeight: 1.05, letterSpacing: -2, color: C.white, textShadow: glow(C.vio, 0.8)}}
        />
      </div>
      <div style={{fontFamily: MONO, fontSize: 26, letterSpacing: 3, color: C.dim, marginTop: 14, height: 34}}>{typed(sub, f, 10)}</div>
    </div>
  );
};

const Tag: React.FC<{f: number; at: number; text: string; color: string; top: number; rot?: number; size?: number}> = ({f, at, text, color, top, rot = -4, size = 60}) => {
  const p = pop(f, at, 10);
  if (f < at) return null;
  return (
    <div style={{position: 'absolute', top, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 900,
          fontStyle: 'italic',
          fontSize: size,
          color: '#07020F',
          background: color,
          padding: '10px 30px',
          borderRadius: 10,
          boxShadow: glow(color, 0.9),
          transform: `rotate(${rot}deg) scale(${p})`,
          whiteSpace: 'nowrap',
        }}
      >
        {text}
      </div>
    </div>
  );
};

const Card: React.FC<{style: CSSProperties; hero?: boolean; children: React.ReactNode}> = ({style, hero, children}) => (
  <div
    style={{
      position: 'absolute',
      borderRadius: 24,
      background: hero ? 'linear-gradient(100deg, rgba(255,43,214,0.30), rgba(34,243,255,0.16))' : C.card,
      border: `3px solid ${hero ? C.cyan : 'rgba(214,222,255,0.16)'}`,
      boxShadow: hero ? glow(C.mag, 0.9) : '0 20px 60px rgba(0,0,0,0.5)',
      overflow: 'hidden',
      ...style,
    }}
  >
    {children}
  </div>
);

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
          opacity: 0.5,
        }}
      />
    </div>
    <div style={{position: 'absolute', left: 0, right: 0, top: 1308, height: 4, background: `linear-gradient(90deg, transparent, ${C.mag}, ${C.cyan}, ${C.mag}, transparent)`, boxShadow: glow(C.mag, 1.2), opacity: 0.7}} />
    {Array.from({length: 36}, (_, i) => {
      const s = 2 + random(`pz${i}`) * 4;
      const y = (((random(`py${i}`) * H - f * (1 + random(`ps${i}`) * 3)) % H) + H) % H;
      const c = i % 3 === 0 ? C.mag : C.cyan;
      return <div key={i} style={{position: 'absolute', left: random(`px${i}`) * W, top: y, width: s, height: s, borderRadius: '50%', background: c, boxShadow: `0 0 ${s * 3}px ${c}`, opacity: 0.7}} />;
    })}
  </AbsoluteFill>
);

/** white flash + light streak on every cut (≤ 1 flash per 2.5 s, capped at 32 % — photosensitivity-safe) */
const CutFX: React.FC<{f: number}> = ({f}) => {
  let age = Infinity;
  for (const s of SCENES) if (s.from > 0 && f >= s.from) age = f - s.from;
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
  SCENES.forEach((s, j) => f >= s.from && (i = j));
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
      <div style={{...hud, right: 140, color: C.mag, textShadow: glow(C.mag, 0.35)}}>{`0${i + 1}/07 ${SCENES[i].label}`}</div>
      <div style={{position: 'absolute', left: 140, right: 140, top: H - 112, height: 6, display: 'flex', gap: 8}}>
        {SCENES.map((s, j) => (
          <div key={j} style={{flex: s.dur, background: 'rgba(214,222,255,0.14)', borderRadius: 3, overflow: 'hidden'}}>
            <div style={{height: '100%', width: `${k(f, s.from, s.from + s.dur, 0, 100, Easing.linear)}%`, background: `linear-gradient(90deg, ${C.mag}, ${C.cyan})`, boxShadow: glow(C.cyan, 0.5)}} />
          </div>
        ))}
      </div>
      <div style={{position: 'absolute', right: 140, top: H - 160, fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: C.faint}}>{`00:${(f / FPS).toFixed(2).padStart(5, '0')}`}</div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- scenes
const Intro: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const line = k(f, 0, 16, 0, 1, EXPO);
  const g = f < 26 ? 0.8 : Math.exp(-(f - 26) / 8) + (f >= 72 && f < 77 ? 0.8 : 0);
  const tiers = ['HYDROGEN', 'NEON', 'CARBON'];
  return (
    <Shell f={f} dur={dur}>
      <div style={{position: 'absolute', top: 560, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 28, letterSpacing: 8, color: C.cyan, textShadow: glow(C.cyan, 0.4), height: 36}}>
        {typed('NEW MODEL DROP · 18.11.2026', f, 4)}
      </div>
      <div style={{position: 'absolute', top: 622, left: 540 - 450 * line, width: 900 * line, height: 4, background: `linear-gradient(90deg, ${C.mag}, ${C.cyan})`, boxShadow: glow(C.cyan, 0.6)}} />
      <div style={{position: 'absolute', top: 650, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
        {'GEMINI 4'.split('').map((ch, i) => {
          const p = pop(f, 8 + i * 3, 11);
          return (
            <span key={i} style={{display: 'inline-block', fontFamily: DISPLAY, fontWeight: 900, fontSize: 150, color: C.white, letterSpacing: 6, transform: `translateY(${(1 - p) * -140}px) scale(${2.4 - 1.4 * p})`, opacity: Math.min(1, p * 1.5), textShadow: glow(C.vio, 0.7)}}>
              {ch === ' ' ? ' ' : ch}
            </span>
          );
        })}
      </div>
      <div style={{position: 'absolute', top: 800, left: 0, right: 0, textAlign: 'center', opacity: flicker(f, 26)}}>
        <Glitch
          f={f}
          amt={g}
          text="NEON"
          style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 330, lineHeight: 1.1, letterSpacing: -6, color: '#FFF0FC', textShadow: `0 0 8px #fff, 0 0 26px ${C.mag}, 0 0 64px ${C.mag}, 0 0 130px ${C.vio}`}}
        />
      </div>
      <div style={{position: 'absolute', top: 1200, left: 0, right: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 22}}>
        {tiers.map((t, i) => {
          const hero = t === 'NEON';
          return (
            <div key={t} style={{fontFamily: MONO, fontSize: hero ? 36 : 28, padding: '14px 26px', borderRadius: 14, letterSpacing: 3, border: `3px solid ${hero ? C.mag : C.faint}`, color: hero ? C.white : C.dim, background: hero ? 'rgba(255,43,214,0.2)' : 'rgba(255,255,255,0.04)', boxShadow: hero ? glow(C.mag, 0.6) : 'none', transform: `scale(${pop(f, 62 + i * 6)})`}}>
              {t}
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', top: 1300, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 24, letterSpacing: 3, color: C.dim, opacity: k(f, 76, 86)}}>NEW GEMINI 4 TIER · BETWEEN HYDROGEN &amp; CARBON</div>
      {['CARBON-LEVEL BRAINS.', 'FLASH-LEVEL SPEED.'].map((t, i) => {
        const p = pop(f, 92 + i * 12, 12);
        return (
          <div key={t} style={{position: 'absolute', top: 1400 + i * 92, left: 0, right: 0, textAlign: 'center', fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 76, color: i ? C.cyan : C.white, textShadow: glow(i ? C.cyan : C.vio, 0.7), opacity: f < 92 + i * 12 ? 0 : 1, transform: `translateX(${(1 - p) * (i ? 700 : -700)}px) skewX(${-14 * (1 - p)}deg)`}}>
            {t}
          </div>
        );
      })}
    </Shell>
  );
};

const Speed: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const r = 270;
  const circ = 2 * Math.PI * r;
  const arc = (circ * 2) / 3; // 240° gauge
  const v = k(f, 16, 76, 0, 110, EXPO);
  const bars = [
    {name: 'GEMINI 4 NEON', v: 110, hero: true},
    {name: 'GEMINI 4 CARBON', v: 57, hero: false},
  ];
  return (
    <Shell f={f} dur={dur}>
      <Title f={f} kicker="01 · OUTPUT SPEED" text="SPEED" sub="HOW FAST IT TALKS BACK" />
      <svg width={700} height={640} style={{position: 'absolute', left: 190, top: 520, overflow: 'visible'}}>
        <g transform="translate(350 330) rotate(150)">
          <circle r={r} fill="none" stroke="rgba(214,222,255,0.12)" strokeWidth={34} strokeDasharray={`${arc} ${circ}`} strokeLinecap="round" />
          <circle r={r} fill="none" stroke="url(#spd)" strokeWidth={34} strokeDasharray={`${(arc * v) / 130} ${circ}`} strokeLinecap="round" style={{filter: `drop-shadow(0 0 14px ${C.cyan})`}} />
          {Array.from({length: 14}, (_, i) => {
            const a = ((i / 13) * 240 * Math.PI) / 180;
            return <line key={i} x1={Math.cos(a) * 222} y1={Math.sin(a) * 222} x2={Math.cos(a) * 244} y2={Math.sin(a) * 244} stroke={(i / 13) * 130 <= v ? C.cyan : C.faint} strokeWidth={4} />;
          })}
        </g>
        <defs>
          <linearGradient id="spd" x1="0" x2="1">
            <stop offset="0" stopColor={C.mag} />
            <stop offset="1" stopColor={C.cyan} />
          </linearGradient>
        </defs>
      </svg>
      <div style={{position: 'absolute', top: 730, left: 0, right: 0, textAlign: 'center'}}>
        <div style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 180, lineHeight: 1, color: C.white, textShadow: glow(C.cyan, 0.9)}}>
          <span style={{fontSize: 80, color: C.cyan}}>~</span>
          {Math.round(v)}
        </div>
        <div style={{fontFamily: MONO, fontSize: 32, letterSpacing: 8, color: C.cyan, marginTop: 6}}>TOKENS / SEC</div>
      </div>
      {bars.map((b, i) => {
        const p = k(f, 70 + i * 8, 110 + i * 8, 0, 1, EXPO);
        return (
          <div key={b.name} style={{position: 'absolute', top: 1190 + i * 110, left: 110, width: 860, opacity: k(f, 66 + i * 8, 74 + i * 8)}}>
            <div style={{display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 26, letterSpacing: 3, color: b.hero ? C.white : C.dim}}>
              <span>{b.name}</span>
              <span>~{Math.round(b.v * p)} tok/s</span>
            </div>
            <div style={{marginTop: 10, height: 34, borderRadius: 17, background: 'rgba(214,222,255,0.1)'}}>
              <div style={{height: '100%', width: `${(b.v / 115) * 100 * p}%`, borderRadius: 17, background: b.hero ? `linear-gradient(90deg, ${C.mag}, ${C.cyan})` : 'rgba(214,222,255,0.38)', boxShadow: b.hero ? glow(C.cyan, 0.6) : 'none'}} />
            </div>
          </div>
        );
      })}
      <Tag f={f} at={118} text="NEARLY 2× CARBON'S SPEED" color={C.lime} top={1450} size={58} />
      <div style={{position: 'absolute', top: 1600, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: C.faint, opacity: k(f, 130, 140)}}>OUTPUT TOKENS/S · ARTIFICIAL ANALYSIS</div>
    </Shell>
  );
};

const Leaderboard: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const rows = [
    {rank: '1', name: 'Gemini 4 Neon', sub: 'XHIGH · ANTIGRAVITY CLI', score: 59, cost: '$6.86', hero: true},
    {rank: '2', name: 'Claude Fable 5.2', sub: 'XHIGH · CLAUDE CODE', score: 58, cost: '$15.47'},
    {rank: '2', name: 'Claude Opus 5.5', sub: 'MAX', score: 58, cost: '$12.61'},
    {rank: '4', name: 'Gemini 4 Carbon', sub: 'HIGH · ANTIGRAVITY CLI', score: 55, cost: '—'},
  ];
  const at = [96, 68, 46, 24]; // reveal from the bottom up, #1 last
  const minis = [
    {k: 'AA INTELLIGENCE INDEX', big: 61, chip: '#3 OVERALL', note: 'behind only GPT-6.2 Astra & Fable 5.2', at: 176},
    {k: 'AGENT ARENA', big: 1336, chip: '#2 GLOBAL', note: '4,200+ real agent sessions', at: 196},
  ];
  return (
    <Shell f={f} dur={dur}>
      <Title f={f} kicker="02 · RANKINGS" text="LEADERBOARD" sub="ARTIFICIAL ANALYSIS · CODING AGENT INDEX" size={124} />
      <div style={{position: 'absolute', top: 452, left: 110, right: 110, display: 'flex', fontFamily: MONO, fontSize: 21, letterSpacing: 4, color: C.faint, opacity: k(f, 14, 24)}}>
        <span style={{width: 120}}>RANK</span>
        <span style={{flex: 1}}>MODEL</span>
        <span style={{width: 130, textAlign: 'right'}}>SCORE</span>
        <span style={{width: 170, textAlign: 'right'}}>$/TASK</span>
      </div>
      {rows.map((r, i) => {
        const p = pop(f, at[i], 14);
        const pulse = r.hero && f >= at[i] ? 1 + 0.06 * Math.exp(-(f - at[i] - 10) / 10) * (f > at[i] + 10 ? 1 : 0) : 1;
        const shine = r.hero ? k(f, 116, 150, -400, 1300, Easing.inOut(Easing.cubic)) : -999;
        const costHot = r.hero && f > 150;
        return (
          <Card key={r.name} hero={r.hero} style={{top: 500 + i * 150, left: 80, width: 920, height: 128, opacity: f < at[i] ? 0 : 1, transform: `translateX(${(1 - p) * 1100}px) skewX(${(1 - p) * -18}deg) scale(${pulse})`}}>
            <div style={{position: 'absolute', top: 0, bottom: 0, left: shine, width: 220, background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.45), transparent)', transform: 'skewX(-20deg)'}} />
            <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: '0 30px'}}>
              <span style={{width: 110, fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 70, color: r.hero ? C.white : C.dim, textShadow: r.hero ? glow(C.mag, 0.8) : 'none'}}>#{r.rank}</span>
              <span style={{flex: 1}}>
                <div style={{fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: C.white}}>{r.name}</div>
                <div style={{fontFamily: MONO, fontSize: 19, letterSpacing: 3, color: r.hero ? C.cyan : C.faint, marginTop: 4}}>{r.sub}</div>
              </span>
              <span style={{width: 130, textAlign: 'right', fontFamily: DISPLAY, fontWeight: 900, fontSize: 64, color: C.white, textShadow: r.hero ? glow(C.cyan, 0.7) : 'none'}}>{countUp(f, at[i], r.score, 0, 30)}</span>
              <span style={{width: 170, textAlign: 'right', fontFamily: MONO, fontSize: 32, color: costHot ? C.lime : C.dim, textShadow: costHot ? glow(C.lime, 0.5) : 'none'}}>{r.cost}</span>
            </div>
          </Card>
        );
      })}
      <Tag f={f} at={150} text="#1 FOR $6.86 vs $15.47 A TASK" color={C.lime} top={1118} size={50} rot={-3} />
      {minis.map((m, i) => {
        const p = pop(f, m.at, 13);
        return (
          <Card key={m.k} style={{top: 1250, left: 80 + i * 480, width: 440, height: 320, opacity: f < m.at ? 0 : 1, transform: `translateY(${(1 - p) * 300}px) scale(${0.7 + 0.3 * p})`}}>
            <div style={{padding: '26px 30px'}}>
              <div style={{fontFamily: MONO, fontSize: 20, letterSpacing: 3, color: C.cyan}}>{m.k}</div>
              <div style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 120, lineHeight: 1.1, color: C.white, textShadow: glow(C.vio, 0.8)}}>{countUp(f, m.at, m.big)}</div>
              <div style={{display: 'inline-block', fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 34, color: '#07020F', background: C.mag, borderRadius: 8, padding: '4px 16px', boxShadow: glow(C.mag, 0.6)}}>{m.chip}</div>
              <div style={{fontFamily: MONO, fontSize: 19, color: C.dim, marginTop: 14}}>{m.note}</div>
            </div>
          </Card>
        );
      })}
    </Shell>
  );
};

const Benchmarks: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const groups: Array<[string, string, number, number, number]> = [
    ['GraphWalks', '256K–1M CONTEXT', 95.2, 66.8, 80.1],
    ['AutomationBench', 'AGENTS · #1 OVERALL', 56.3, 42.5, 41.3],
    ['HLE-Diamond', 'HARD REASONING', 71.3, 67.9, 64.0],
    ['RiemannBench', 'MATH', 84.0, 80.0, 80.0],
  ];
  const who = [
    {n: 'NEON', c: `linear-gradient(90deg, ${C.mag}, ${C.cyan})`},
    {n: 'OPUS 5.5', c: 'rgba(170,160,255,0.55)'},
    {n: 'GPT-6.2 SOL', c: 'rgba(214,222,255,0.3)'},
  ];
  return (
    <Shell f={f} dur={dur}>
      <Title f={f} kicker="03 · GOOGLE-REPORTED" text="BENCHMARKS" sub="NEON vs CLAUDE OPUS 5.5 vs GPT-6.2 SOL" size={124} />
      {groups.map(([name, tag, ...vals], i) => {
        const s = 18 + i * 52;
        const p = pop(f, s, 15);
        const lead = (vals[0] - Math.max(vals[1], vals[2])).toFixed(1);
        return (
          <Card key={name} style={{top: 470 + i * 270, left: 80, width: 920, height: 245, opacity: f < s ? 0 : 1, transform: `translateX(${(i % 2 ? 1 : -1) * (1 - p) * 1100}px) rotate(${(1 - p) * (i % 2 ? 6 : -6)}deg)`}}>
            <div style={{position: 'absolute', top: 20, left: 30, right: 30, display: 'flex', alignItems: 'baseline', gap: 18}}>
              <span style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 44, color: C.white}}>{name}</span>
              <span style={{fontFamily: MONO, fontSize: 19, letterSpacing: 3, color: C.cyan, flex: 1}}>{tag}</span>
              <span style={{fontFamily: DISPLAY, fontWeight: 900, fontSize: 30, color: '#07020F', background: C.lime, borderRadius: 8, padding: '2px 12px', boxShadow: glow(C.lime, 0.5), transform: `scale(${pop(f, s + 44, 10)})`}}>+{lead}</span>
            </div>
            {vals.map((v, j) => {
              const g = k(f, s + 8 + j * 5, s + 44 + j * 5, 0, 1, EXPO);
              return (
                <div key={j} style={{position: 'absolute', top: 90 + j * 48, left: 30, right: 30, display: 'flex', alignItems: 'center', gap: 16}}>
                  <span style={{width: 170, fontFamily: MONO, fontSize: 20, letterSpacing: 2, color: j ? C.dim : C.white}}>{who[j].n}</span>
                  <div style={{flex: 1, height: 32, borderRadius: 16, background: 'rgba(214,222,255,0.07)'}}>
                    <div style={{height: '100%', width: `${v * g}%`, borderRadius: 16, background: who[j].c, boxShadow: j ? 'none' : glow(C.cyan, 0.6)}} />
                  </div>
                  <span style={{width: 100, textAlign: 'right', fontFamily: DISPLAY, fontWeight: j ? 700 : 900, fontSize: j ? 30 : 36, color: j ? C.dim : C.cyan, textShadow: j ? 'none' : glow(C.cyan, 0.5)}}>{(v * g).toFixed(1)}</span>
                </div>
              );
            })}
          </Card>
        );
      })}
      <div style={{position: 'absolute', top: 1560, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 24, letterSpacing: 3, color: C.white, height: 34}}>
        {typed('ALSO #1 ON VENDING-BENCH 2 · $16,843', f, 230)}
      </div>
    </Shell>
  );
};

const Specs: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const levels = ['LOW', 'MED', 'HIGH', 'XHIGH'];
  const inputs = ['TEXT', 'IMAGE', 'AUDIO', 'VIDEO', 'PDF', 'OFFICE'];
  const big: CSSProperties = {fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 170, lineHeight: 1, color: C.white, textShadow: glow(C.vio, 0.9)};
  const lab: CSSProperties = {fontFamily: MONO, fontSize: 24, letterSpacing: 4, color: C.cyan, marginTop: 10};
  const note: CSSProperties = {fontFamily: MONO, fontSize: 20, color: C.dim, marginTop: 8};
  const tiles: Array<(s: number) => React.ReactNode> = [
    (s) => (
      <>
        <div style={big}>{k(f, s + 4, s + 30) < 1 ? countUp(f, s + 4, 1, 1, 26) : '1'}M</div>
        <div style={lab}>TOKEN CONTEXT</div>
        <div style={note}>{Math.round(Number(countUp(f, s + 4, 1048576, 0, 36))).toLocaleString('en-US')} tokens</div>
      </>
    ),
    (s) => (
      <>
        <div style={big}>{countUp(f, s + 4, 65, 0, 30)}K</div>
        <div style={lab}>OUTPUT / RESPONSE</div>
        <div style={note}>up to 1M with long decode</div>
      </>
    ),
    (s) => (
      <>
        <div style={big}>4</div>
        <div style={lab}>THINKING LEVELS</div>
        <div style={{display: 'flex', gap: 8, marginTop: 16}}>
          {levels.map((l, j) => {
            const on = f >= s + 18 + j * 9;
            const c = j === 3 ? C.mag : C.cyan;
            return (
              <div key={l} style={{flex: 1, textAlign: 'center', fontFamily: MONO, fontSize: 17, padding: '10px 0', borderRadius: 8, color: on ? '#07020F' : C.faint, background: on ? c : 'rgba(214,222,255,0.08)', boxShadow: on ? glow(c, 0.5) : 'none'}}>
                {l}
              </div>
            );
          })}
        </div>
      </>
    ),
    (s) => (
      <>
        <div style={{...big, fontSize: 52, marginTop: 8}}>MULTIMODAL</div>
        <div style={lab}>IN →  TEXT OUT</div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20}}>
          {inputs.map((t, j) => (
            <div key={t} style={{fontFamily: MONO, fontSize: 21, padding: '8px 14px', borderRadius: 8, border: `2px solid ${C.cyan}`, color: C.white, transform: `scale(${pop(f, s + 16 + j * 5, 10)})`}}>
              {t}
            </div>
          ))}
        </div>
      </>
    ),
  ];
  const strips = [
    {text: 'FUNCTION CALLING ✦ CODE EXECUTION ✦ SEARCH GROUNDING ✦ COMPUTER USE ✦ ', c: C.mag, dir: -1, top: 1420, rot: -4},
    {text: 'STRUCTURED OUTPUT ✦ NEON PLANS → HYDROGEN SUBAGENTS EXECUTE ✦ KNOWLEDGE: MAR 2026 ✦ ', c: C.cyan, dir: 1, top: 1510, rot: 3},
  ];
  return (
    <Shell f={f} dur={dur}>
      <Title f={f} kicker="04 · UNDER THE HOOD" text="SPECS" sub="CONTEXT · OUTPUT · THINKING · INPUTS" />
      {tiles.map((render, i) => {
        const s = 10 + i * 14;
        const p = pop(f, s, 14);
        return (
          <div key={i} style={{position: 'absolute', left: 80 + (i % 2) * 480, top: 450 + Math.floor(i / 2) * 470, width: 440, height: 440, perspective: 1200}}>
            <Card hero={i === 0} style={{inset: 0, opacity: f < s ? 0 : 1, transform: `rotateY(${(1 - p) * (i % 2 ? 90 : -90)}deg) scale(${0.8 + 0.2 * p})`}}>
              <div style={{padding: '40px 34px'}}>{render(s)}</div>
            </Card>
          </div>
        );
      })}
      {strips.map((st, i) => {
        const p = k(f, 70 + i * 10, 96 + i * 10, 0, 1, EXPO);
        const shift = ((st.dir * f * 7) % 1400) - 1400;
        return (
          <div key={i} style={{position: 'absolute', top: st.top, left: -100, width: W + 200, height: 76, background: st.c, boxShadow: glow(st.c, 0.8), transform: `rotate(${st.rot}deg) scaleX(${p})`, overflow: 'hidden'}}>
            <div style={{position: 'absolute', left: shift, top: 10, whiteSpace: 'nowrap', fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 44, color: '#07020F'}}>{st.text.repeat(5)}</div>
          </div>
        );
      })}
    </Shell>
  );
};

const Price: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const prices = [
    {v: '$3', l: 'INPUT', at: 14},
    {v: '$15', l: 'OUTPUT', at: 24},
  ];
  const cost = [
    {n: 'NEON · XHIGH', v: 6.44, t: '~21 MIN', hero: true},
    {n: 'CARBON · HIGH', v: 7.76, t: '~36 MIN', hero: false},
  ];
  return (
    <Shell f={f} dur={dur}>
      <Title f={f} kicker="05 · API PRICING" text="PRICE" sub="PER 1M TOKENS · STANDARD TIER" />
      {prices.map((p, i) => {
        const s = pop(f, p.at, 10);
        return (
          <Card key={p.l} hero={i === 0} style={{top: 470, left: 80 + i * 480, width: 440, height: 320, opacity: f < p.at ? 0 : 1, transform: `rotate(${(1 - s) * (i ? 14 : -14)}deg) scale(${s})`}}>
            <div style={{textAlign: 'center', paddingTop: 30}}>
              <div style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 180, lineHeight: 1, color: C.white, textShadow: glow(i ? C.mag : C.cyan, 0.9)}}>{p.v}</div>
              <div style={{fontFamily: MONO, fontSize: 30, letterSpacing: 8, color: C.cyan, marginTop: 16}}>{p.l}</div>
            </div>
          </Card>
        );
      })}
      <div style={{position: 'absolute', top: 830, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 26, letterSpacing: 2, color: C.white, opacity: k(f, 40, 50), height: 36}}>
        {typed('BATCH / FLEX = HALF PRICE → $1.50 / $7.50', f, 40)}
      </div>
      <div style={{position: 'absolute', top: 960, left: 110, fontFamily: MONO, fontSize: 22, letterSpacing: 4, color: C.faint, opacity: k(f, 50, 60)}}>COST + TIME PER TASK · ARTIFICIAL ANALYSIS</div>
      {cost.map((c, i) => {
        const g = k(f, 56 + i * 8, 96 + i * 8, 0, 1, EXPO);
        return (
          <div key={c.n} style={{position: 'absolute', top: 1020 + i * 120, left: 110, width: 860, opacity: k(f, 54 + i * 8, 62 + i * 8)}}>
            <div style={{display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 26, letterSpacing: 2, color: c.hero ? C.white : C.dim}}>
              <span>{c.n}</span>
              <span>
                ${(c.v * g).toFixed(2)} · {c.t}
              </span>
            </div>
            <div style={{marginTop: 10, height: 34, borderRadius: 17, background: 'rgba(214,222,255,0.1)'}}>
              <div style={{height: '100%', width: `${(c.v / 8) * 100 * g}%`, borderRadius: 17, background: c.hero ? `linear-gradient(90deg, ${C.mag}, ${C.cyan})` : 'rgba(214,222,255,0.38)', boxShadow: c.hero ? glow(C.cyan, 0.6) : 'none'}} />
            </div>
          </div>
        );
      })}
      <Tag f={f} at={112} text="−17% COST" color={C.lime} top={1300} rot={-5} size={72} />
      <Tag f={f} at={126} text="~40% FASTER" color={C.cyan} top={1430} rot={3} size={72} />
    </Shell>
  );
};

const Access: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const where = [
    ['Gemini app', 'AI PRO & ULTRA'],
    ['Antigravity', 'AI PRO & ULTRA'],
    ['Gemini API', 'PAID TIER'],
    ['Google AI Studio', 'DEVS'],
    ['Gemini Enterprise', 'BUSINESS'],
  ];
  const endAt = 84;
  const lift = k(f, endAt - 10, endAt + 10, 0, 1, Easing.inOut(Easing.cubic));
  return (
    <Shell f={f} dur={dur} last>
      <div style={{opacity: 1 - lift, transform: `translateY(${-lift * 200}px)`}}>
        <Title f={f} kicker="06 · AVAILABILITY" text="GET IT" sub="LIVE SINCE 18 NOV 2026" />
        {where.map(([n, t], i) => {
          const p = pop(f, 12 + i * 6, 14);
          return (
            <Card key={n} hero={i === 0} style={{top: 470 + i * 112, left: 80, width: 920, height: 92, opacity: f < 12 + i * 6 ? 0 : 1, transform: `translateX(${(1 - p) * -1100}px)`}}>
              <div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 32px'}}>
                <span style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 44, color: C.white}}>{n}</span>
                <span style={{fontFamily: MONO, fontSize: 22, letterSpacing: 3, color: C.cyan}}>{t}</span>
              </div>
            </Card>
          );
        })}
      </div>
      {f >= endAt && (
        <>
          <div style={{position: 'absolute', top: 640, left: 0, right: 0, textAlign: 'center', fontFamily: DISPLAY, fontWeight: 900, fontSize: 130, letterSpacing: 6, color: C.white, textShadow: glow(C.vio, 0.8), transform: `scale(${2 - pop(f, endAt, 12)})`, opacity: k(f, endAt, endAt + 6)}}>
            GEMINI 4
          </div>
          <div style={{position: 'absolute', top: 790, left: 0, right: 0, textAlign: 'center', opacity: flicker(f, endAt + 10)}}>
            <Glitch
              f={f}
              amt={f < endAt + 24 ? 0.7 : 0}
              text="NEON"
              style={{fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 330, lineHeight: 1.1, letterSpacing: -6, color: '#FFF0FC', textShadow: `0 0 8px #fff, 0 0 26px ${C.mag}, 0 0 64px ${C.mag}, 0 0 130px ${C.vio}`}}
            />
          </div>
          <div style={{position: 'absolute', top: 1180, left: 0, right: 0, textAlign: 'center', fontFamily: DISPLAY, fontWeight: 900, fontStyle: 'italic', fontSize: 50, color: C.cyan, textShadow: glow(C.cyan, 0.6), opacity: k(f, endAt + 30, endAt + 40)}}>
            CARBON BRAINS · FLASH SPEED
          </div>
          <div style={{position: 'absolute', top: 1290, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
            <div style={{fontFamily: MONO, fontSize: 32, letterSpacing: 4, color: C.cyan, border: `3px solid ${C.cyan}`, borderRadius: 14, padding: '14px 30px', boxShadow: glow(C.cyan, 0.5), transform: `scale(${pop(f, endAt + 40)})`}}>
              model: gemini-4-neon
            </div>
          </div>
          <div style={{position: 'absolute', top: 1560, left: 0, right: 0, textAlign: 'center', fontFamily: MONO, fontSize: 19, letterSpacing: 2, lineHeight: 1.7, color: C.faint, opacity: k(f, endAt + 50, endAt + 64)}}>
            DATA: GOOGLE · ARTIFICIAL ANALYSIS · 9TO5GOOGLE · DATACAMP (NOV 2026)
            <br />
            UNOFFICIAL FAN EXPLAINER · NOT AFFILIATED WITH GOOGLE
          </div>
        </>
      )}
    </Shell>
  );
};

const SCENE_VIEWS = [Intro, Speed, Leaderboard, Benchmarks, Specs, Price, Access];

export const GeminiNeon: React.FC = () => {
  const f = useCurrentFrame();
  const [handle] = useState(() => delayRender('Loading Gemini Neon fonts'));
  useEffect(() => {
    Promise.all([ensureFonts(staticFile), loadExtraFonts()])
      .then(() => continueRender(handle))
      .catch((e) => cancelRender(e));
  }, [handle]);
  return (
    <AbsoluteFill style={{background: '#030109', overflow: 'hidden'}}>
      <Background f={f} />
      {SCENES.map((s, i) => {
        const View = SCENE_VIEWS[i];
        return (
          <Sequence key={s.label} from={s.from} durationInFrames={s.dur}>
            <View dur={s.dur} />
          </Sequence>
        );
      })}
      <CutFX f={f} />
      <Overlay f={f} />
    </AbsoluteFill>
  );
};

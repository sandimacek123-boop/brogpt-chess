// Drawing kit shared by every scene: timing, easing, colour and Apple-style type.
// Every scene is a pure function of its local frame, so any frame renders the same picture.

export const W = 1920;
export const H = 1080;
export const FPS = 60;
export const BEAT = 30; // frames per beat at 120 BPM: every cut and hit sits on this grid
export const DURATION = 60 * BEAT; // 30 s

export type Ctx = CanvasRenderingContext2D;
export type Fill = string | string[] | CanvasGradient;
export type Pt = [number, number];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const prog = (t: number, start: number, dur: number) => clamp((t - start) / dur);
export const outCubic = (t: number) => 1 - (1 - t) ** 3;
export const outQuint = (t: number) => 1 - (1 - t) ** 5;
export const inCubic = (t: number) => t ** 3;
export const inOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const inOutSine = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
export const smooth = (t: number) => t * t * (3 - 2 * t);
/** Apple-style entrance: 0 → 1 over `dur` frames, fast then settling */
export const rise = (t: number, start: number, dur = 20) => outCubic(prog(t, start, dur));

export const C = {
  white: '#f5f5f7',
  gray: '#86868b',
  silver: '#a1a1a6',
  blue: '#2997ff',
  indigo: '#5e5ce6',
  purple: '#bf5af2',
  pink: '#ff375f',
  orange: '#ff9f0a',
  yellow: '#ffd60a',
  teal: '#64d2ff',
  green: '#30d158',
};
export const GLOW = ['#0894ff', '#c959dd', '#ff2e54', '#ff9004'];

export const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;

/** deterministic PRNG, so particles land in the same place on every render */
export const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};
export const shuffle = <T,>(a: T[], rnd: () => number) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------------------------------------------------------------------------
// Fonts: Inter Display (OFL), registered under its own family name so a system
// copy can never stand in for it.
export const FAMILY = 'MathFilm Display';
const FACES: Array<[string, string, string]> = [
  ['InterDisplay-Medium.otf', '500', 'normal'],
  ['InterDisplay-SemiBold.otf', '600', 'normal'],
  ['InterDisplay-SemiBoldItalic.otf', '600', 'italic'],
];
export const loadFonts = (resolve: (p: string) => string) =>
  Promise.all(
    FACES.map(async ([file, weight, style]) => {
      const face = new FontFace(FAMILY, `url("${resolve(`fonts/${file}`)}") format("opentype")`, {weight, style});
      document.fonts.add(await face.load());
    }),
  );

export const font = (size: number, weight = 600, italic = false) => `${italic ? 'italic ' : ''}${weight} ${size}px "${FAMILY}"`;

const setFont = (ctx: Ctx, size: number, weight = 600, italic = false, track = 0) => {
  ctx.font = font(size, weight, italic);
  ctx.letterSpacing = `${track * size}px`;
};

export const hgrad = (ctx: Ctx, x0: number, x1: number, colors: string[]) => {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  colors.forEach((c, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
  return g;
};
const resolveFill = (ctx: Ctx, fill: Fill, x0: number, x1: number) => (Array.isArray(fill) ? hgrad(ctx, x0, x1, fill) : fill);

export type TextOpts = {
  size: number;
  weight?: number;
  italic?: boolean;
  fill?: Fill;
  align?: 'left' | 'center';
  track?: number; // em
  alpha?: number;
  blur?: number;
  dy?: number;
  glow?: [string, number];
};

export const measure = (ctx: Ctx, s: string, o: TextOpts) => {
  setFont(ctx, o.size, o.weight, o.italic, o.track);
  return ctx.measureText(s).width;
};

export const text = (ctx: Ctx, s: string, x: number, y: number, o: TextOpts) => {
  const a = o.alpha ?? 1;
  if (a <= 0.003) return;
  ctx.save();
  setFont(ctx, o.size, o.weight, o.italic, o.track);
  const w = ctx.measureText(s).width;
  const x0 = o.align === 'center' ? x - w / 2 : x;
  ctx.globalAlpha *= a;
  if ((o.blur ?? 0) > 0.3) ctx.filter = `blur(${o.blur}px)`;
  ctx.fillStyle = resolveFill(ctx, o.fill ?? C.white, x0, x0 + w);
  if (o.glow) {
    ctx.shadowColor = o.glow[0];
    ctx.shadowBlur = o.glow[1];
  }
  ctx.fillText(s, x0, y + (o.dy ?? 0));
  ctx.restore();
};

/** word-by-word reveal: each word rises, sharpens and fades in, Apple-headline style */
export const words = (ctx: Ctx, s: string, x: number, y: number, t: number, start: number, o: TextOpts & {stagger?: number}) => {
  const parts = s.split(' ');
  setFont(ctx, o.size, o.weight, o.italic, o.track);
  const space = ctx.measureText(' ').width;
  const ws = parts.map((p) => ctx.measureText(p).width);
  const total = ws.reduce((a, b) => a + b, 0) + space * (parts.length - 1);
  let cx = o.align === 'center' ? x - total / 2 : x;
  const fill = Array.isArray(o.fill) ? hgrad(ctx, cx, cx + total, o.fill) : o.fill;
  parts.forEach((p, i) => {
    const e = rise(t, start + i * (o.stagger ?? 3));
    if (e > 0) text(ctx, p, cx, y, {...o, align: 'left', fill, alpha: (o.alpha ?? 1) * e, blur: (1 - e) * 10, dy: (o.dy ?? 0) + (1 - e) * o.size * 0.25});
    cx += ws[i] + space;
  });
};

// ---------------------------------------------------------------------------
// Tiny formula typesetter. Markup: ^x or ^{..} superscript, _x subscript,
// [..] upright run (function names, the d in dx), | starts the next reveal group.
// Single letters are set in italic, like real maths typesetting.
export type Glyph = {ch: string; x: number; dy: number; size: number; italic: boolean; group: number};

export const layoutFormula = (ctx: Ctx, src: string, size: number) => {
  const glyphs: Glyph[] = [];
  let x = 0;
  let group = 0;
  let upright = false;
  let prevItalic = false;
  const emit = (ch: string, level: number) => {
    const italic = !upright && /[A-Za-zͰ-Ͽ]/.test(ch);
    let s = level ? size * 0.6 : size;
    let dy = level > 0 ? -size * 0.42 : level < 0 ? size * 0.16 : 0;
    if (ch === '∫' || ch === '∑') {
      s = size * 1.22;
      dy = size * 0.07;
    }
    if (prevItalic && !italic && ch !== ' ') x += size * 0.04;
    ctx.font = font(s, 600, italic);
    ctx.letterSpacing = '0px';
    glyphs.push({ch, x, dy, size: s, italic, group});
    x += ctx.measureText(ch).width;
    prevItalic = italic;
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '|') group++;
    else if (c === '[') upright = true;
    else if (c === ']') upright = false;
    else if (c === '^' || c === '_') {
      const level = c === '^' ? 1 : -1;
      let content = src[i + 1];
      if (content === '{') {
        const j = src.indexOf('}', i);
        content = src.slice(i + 2, j);
        i = j;
      } else i++;
      for (const ch of content) emit(ch, level);
    } else emit(c, 0);
  }
  return {glyphs, width: x};
};

export const formula = (
  ctx: Ctx,
  src: string,
  x: number,
  y: number,
  size: number,
  o: {align?: 'left' | 'center'; fill?: Fill; reveal?: (group: number) => number; alpha?: number; glow?: [string, number]} = {},
) => {
  const {glyphs, width} = layoutFormula(ctx, src, size);
  const x0 = o.align === 'center' ? x - width / 2 : x;
  const fill = resolveFill(ctx, o.fill ?? C.white, x0, x0 + width);
  for (const g of glyphs) {
    if (g.ch === ' ') continue;
    const e = (o.reveal ? o.reveal(g.group) : 1) * (o.alpha ?? 1);
    if (e <= 0.003) continue;
    const r = o.reveal ? o.reveal(g.group) : 1;
    ctx.save();
    ctx.font = font(g.size, 600, g.italic);
    ctx.letterSpacing = '0px';
    ctx.globalAlpha *= e;
    if (r < 0.97) ctx.filter = `blur(${(1 - r) * 10}px)`;
    ctx.fillStyle = fill;
    if (o.glow) {
      ctx.shadowColor = o.glow[0];
      ctx.shadowBlur = o.glow[1];
    }
    ctx.fillText(g.ch, x0 + g.x, y + g.dy + (1 - r) * size * 0.25);
    ctx.restore();
  }
  return {x0, width, glyphs};
};

/** the scene caption: eyebrow, headline (words or a formula) and a grey sub line */
export type Block = {
  x: number;
  y: number;
  align?: 'left' | 'center';
  eyebrow: string;
  tint: string[];
  head?: string[];
  formula?: string;
  groupTimes?: number[];
  size?: number;
  sub?: string[];
  start?: number;
};
export const block = (ctx: Ctx, t: number, b: Block) => {
  const s0 = b.start ?? 6;
  const hs = b.size ?? 112;
  const align = b.align ?? 'left';
  words(ctx, b.eyebrow, b.x, b.y, t, s0, {size: 34, weight: 600, fill: b.tint, align, stagger: 2});
  let y = b.y + hs * 1.08;
  if (b.formula) {
    const times = b.groupTimes;
    formula(ctx, b.formula, b.x, y, hs, {align, reveal: (g) => rise(t, times ? times[g] : s0 + 5 + g * 4)});
  }
  const head = b.head ?? [];
  head.forEach((line, i) => {
    words(ctx, line, b.x, y, t, s0 + 5 + i * 6, {size: hs, track: -0.022, align});
    if (i < head.length - 1) y += hs * 1.06;
  });
  y += 70;
  (b.sub ?? []).forEach((line, i) => {
    words(ctx, line, b.x, y + i * 50, t, s0 + 16 + i * 4, {size: 38, weight: 500, fill: C.gray, track: -0.005, align, stagger: 2});
  });
};

// ---------------------------------------------------------------------------
// Lines and dots
export const polyline = (ctx: Ctx, pts: Pt[]) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
};

/** the first fraction p of a polyline, by length: stroke-on animations */
export const partial = (pts: Pt[], p: number): Pt[] => {
  if (p >= 1) return pts;
  if (p <= 0 || pts.length < 2) return [];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(d);
    total += d;
  }
  let left = total * p;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (left >= seg[i - 1]) {
      out.push(pts[i]);
      left -= seg[i - 1];
    } else {
      const f = seg[i - 1] ? left / seg[i - 1] : 0;
      out.push([lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]);
      break;
    }
  }
  return out;
};

export const stroke = (ctx: Ctx, pts: Pt[], style: string | CanvasGradient, width: number, glow?: [string, number], alpha = 1) => {
  if (pts.length < 2 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  if (glow) {
    ctx.shadowColor = glow[0];
    ctx.shadowBlur = glow[1];
  }
  polyline(ctx, pts);
  ctx.stroke();
  ctx.restore();
};

export const dot = (ctx: Ctx, x: number, y: number, r: number, color: string, glow = 0, alpha = 1) => {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (glow) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, glow);
    g.addColorStop(0, rgba(color, 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - glow, y - glow, glow * 2, glow * 2);
  }
  ctx.fillStyle = C.white;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

// ---------------------------------------------------------------------------
// Offscreen layers: each scene draws into its own, so cross-fades blend whole pictures
const pool: Ctx[] = [];
export const layer = (i: number) => {
  if (!pool[i]) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    pool[i] = c.getContext('2d')!;
  }
  const l = pool[i];
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalAlpha = 1;
  l.filter = 'none';
  l.globalCompositeOperation = 'source-over';
  l.clearRect(0, 0, W, H);
  return l;
};

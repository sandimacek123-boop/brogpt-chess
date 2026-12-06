// The eleven scenes. Each draws one picture for local frame t (0 = its first frame,
// negative or past its length during cross-fades). Times are in frames, 30 per beat.
import {
  BEAT, C, GLOW, H, W, block, clamp, dot, font, formula, hgrad, inOutCubic, inOutSine, layoutFormula, lerp,
  measure, mulberry32, outCubic, outQuint, partial, prog, rgb, rgba, rise, shuffle, smooth, stroke, text, words,
  type Ctx, type Pt,
} from './kit';

const TAU = Math.PI * 2;

const poly = (ctx: Ctx, pts: Pt[], fill?: string | CanvasGradient, line?: string, lw = 1.5) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
};

// ======================================================================= 1
// One → Fibonacci → golden spiral (0–4 s). A point of light becomes "1", the "1"
// becomes the first square, and a square lands on every eighth note of bar 2.
const FIB_N = [1, 1, 2, 3, 5, 8, 13, 21];
type Sq = {x: number; y: number; s: number; dir: 'down' | 'right' | 'up' | 'left'; bb: [number, number, number, number]};
const FIB: Sq[] = (() => {
  const dirs = ['down', 'right', 'up', 'left', 'down', 'right', 'up', 'left'] as const;
  let [x0, x1, y0, y1] = [0, 1, 0, 1];
  const out: Sq[] = [{x: 0, y: 0, s: 1, dir: 'down', bb: [0, 1, 0, 1]}];
  for (let k = 1; k < FIB_N.length; k++) {
    const s = FIB_N[k];
    const dir = dirs[k];
    let x = x0;
    let y = y0;
    if (dir === 'right') [x, x1] = [x1, x1 + s];
    else if (dir === 'up') [y, y1] = [y1, y1 + s];
    else if (dir === 'left') [x, x0] = [x0 - s, x0 - s];
    else [y, y0] = [y0 - s, y0 - s];
    out.push({x, y, s, dir, bb: [x0, x1, y0, y1]});
  }
  return out;
})();
const FIB_T = (k: number) => 120 + 15 * k;
// quarter arc of the spiral inside each square: centre corner + start angle
const arcOf = (q: Sq) =>
  q.dir === 'down' ? {cx: q.x + q.s, cy: q.y + q.s, a0: Math.PI}
  : q.dir === 'right' ? {cx: q.x, cy: q.y + q.s, a0: 1.5 * Math.PI}
  : q.dir === 'up' ? {cx: q.x, cy: q.y, a0: 0}
  : {cx: q.x + q.s, cy: q.y, a0: 0.5 * Math.PI};
const FIB_CAM = (() => {
  const keys = [{s: 300, cx: 0.5, cy: 0.5}];
  for (let k = 1; k < FIB.length; k++) {
    const [x0, x1, y0, y1] = FIB[k].bb;
    const prev = keys[k - 1];
    const s = k === 1 ? prev.s : Math.min(prev.s, (W * 0.6) / (x1 - x0), (H * 0.6) / (y1 - y0));
    keys.push({s, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2});
  }
  return keys;
})();
const fibCam = (t: number) => {
  let ls = Math.log(FIB_CAM[0].s);
  let {cx, cy} = FIB_CAM[0];
  for (let k = 1; k < FIB_CAM.length; k++) {
    const e = inOutSine(prog(t, FIB_T(k) - 10, 22));
    ls += (Math.log(FIB_CAM[k].s) - Math.log(FIB_CAM[k - 1].s)) * e;
    cx += (FIB_CAM[k].cx - FIB_CAM[k - 1].cx) * e;
    cy += (FIB_CAM[k].cy - FIB_CAM[k - 1].cy) * e;
  }
  return {s: Math.exp(ls) * (1 - 0.0005 * Math.max(0, t - 120)), cx, cy, sy: 540 - 40 * inOutCubic(prog(t, 96, 40))};
};

export const sceneOne = (ctx: Ctx, t: number) => {
  const cam = fibCam(t);
  const P = (x: number, y: number): Pt => [W / 2 + (x - cam.cx) * cam.s, cam.sy - (y - cam.cy) * cam.s];

  // a point of light, breathing on beat 1
  const dotA = rise(t, 0, 30) * (1 - prog(t, 54, 8));
  if (dotA > 0) {
    const pulse = 1 + 0.4 * (t >= BEAT ? Math.exp(-(t - BEAT) / 7) : 0);
    dot(ctx, W / 2, 540, 5 * pulse, C.white, 120 * pulse, dotA);
  }

  // squares + their numbers
  FIB.forEach((q, k) => {
    const T = FIB_T(k);
    let rect: Pt[];
    if (k === 0) {
      const p = inOutCubic(prog(t, 104, 16));
      if (p <= 0) return;
      stroke(ctx, partial([P(0, 1), P(1, 1), P(1, 0), P(0, 0), P(0, 1)], p), 'rgba(255,255,255,0.55)', 1.5);
      rect = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
      poly(ctx, rect, `rgba(255,255,255,${0.12 * (1 - prog(t, 120, 22)) * (t >= 120 ? 1 : 0)})`);
    } else {
      const e = outQuint(prog(t, T, 12));
      if (e <= 0) return;
      let [x0, x1, y0, y1] = [q.x, q.x + q.s, q.y, q.y + q.s];
      if (q.dir === 'right') x1 = q.x + q.s * e;
      else if (q.dir === 'up') y1 = q.y + q.s * e;
      else if (q.dir === 'left') x0 = q.x + q.s * (1 - e);
      else y0 = q.y + q.s * (1 - e);
      rect = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
      poly(ctx, rect, `rgba(255,255,255,${0.025 + 0.14 * (1 - prog(t, T, 22))})`, 'rgba(255,255,255,0.55)', 1.5);
    }
    const a = k === 0 ? (t >= 122 ? 1 : 0) : rise(t, T + 3, 12);
    const size = Math.min(190, 0.42 * q.s * cam.s);
    const [cx, cy] = P(q.x + q.s / 2, q.y + q.s / 2);
    if (size > 6) text(ctx, String(FIB_N[k]), cx, cy + size * 0.364, {size, align: 'center', fill: C.white, alpha: a * (k > 4 ? 0.5 : 0.88)});
  });

  // the numeral "1": appears on beat 2, then shrinks into the first square
  if (t >= 52 && t < 122) {
    const a = rise(t, 54, 14);
    const size = lerp(380, 0.42 * cam.s, inOutCubic(prog(t, 100, 22))) * lerp(1.25, 1, outQuint(prog(t, 54, 26)));
    const [x, y] = P(0.5, 0.5);
    const bloom = rise(t, 54, 8) * (1 - prog(t, 62, 40));
    if (bloom > 0) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 460);
      g.addColorStop(0, `rgba(255,255,255,${0.2 * bloom})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 460, y - 460, 920, 920);
    }
    const g = ctx.createLinearGradient(0, y - size * 0.37, 0, y + size * 0.37);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#9e9ea6');
    text(ctx, '1', x, y + size * 0.364, {size, align: 'center', fill: g, alpha: a, blur: (1 - a) * 18});
  }
  words(ctx, 'It all starts with one.', W / 2, 830, t, 72, {size: 46, weight: 500, fill: C.gray, align: 'center', alpha: 1 - prog(t, 100, 12)});

  // golden spiral, one quarter turn per square
  const pts: Pt[] = [];
  for (let k = 0; k < FIB.length; k++) {
    const p = inOutSine(prog(t, FIB_T(k), 15));
    if (p <= 0) break;
    const q = FIB[k];
    const {cx, cy, a0} = arcOf(q);
    for (let i = 0; i <= 40; i++) {
      const a = a0 + (Math.PI / 2) * p * (i / 40);
      pts.push(P(cx + q.s * Math.cos(a), cy + q.s * Math.sin(a)));
    }
    if (p < 1) break;
  }
  if (pts.length > 1) {
    const g = ctx.createLinearGradient(480, 900, 1440, 160);
    g.addColorStop(0, C.yellow);
    g.addColorStop(0.5, C.orange);
    g.addColorStop(1, C.pink);
    stroke(ctx, pts, g, 5, ['rgba(255,159,10,0.85)', 22]);
    const [tx, ty] = pts[pts.length - 1];
    dot(ctx, tx, ty, 4.5, C.orange, 42, 1 - prog(t, FIB_T(7) + 12, 10));
  }
  words(ctx, 'The golden ratio', W / 2, 935, t, 172, {size: 34, weight: 600, fill: [C.yellow, C.orange, C.pink], align: 'center', stagger: 2});
  formula(ctx, 'φ = 1.6180339…', W / 2, 1006, 62, {align: 'center', reveal: () => rise(t, 178)});
};

// ======================================================================= 2
// Geometry: a 3-4-5 triangle, squares on its sides, and the 9 + 16 cells fly
// into the 25-cell square: a proof you can watch.
type Frame = {o: Pt; u: Pt; v: Pt; n: number};
const SQ_A: Frame = {o: [0, 0], u: [0, 1], v: [-1, 0], n: 3};
const SQ_B: Frame = {o: [0, 0], u: [1, 0], v: [0, -1], n: 4};
const SQ_C: Frame = {o: [0, 3], u: [0.8, -0.6], v: [0.6, 0.8], n: 5};
const at = (f: Frame, i: number, j: number): Pt => [f.o[0] + i * f.u[0] + j * f.v[0], f.o[1] + i * f.u[1] + j * f.v[1]];
const C_ANGLE = Math.atan2(-0.6, 0.8);
type Cell = {f: Frame; i: number; j: number; to: Pt; color: string; start: number};
const CELLS: Cell[] = (() => {
  const a: Array<[number, number]> = [];
  const b: Array<[number, number]> = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) a.push([i, j]);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) b.push([i, j]);
  const dstA: Pt[] = a.map(([i, j]) => at(SQ_C, i + 0.5, j + 0.5));
  const dstB: Pt[] = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (i >= 3 || j >= 3) dstB.push(at(SQ_C, i + 0.5, j + 0.5));
  // pair sources and targets left-to-right so the flights do not tangle
  const byX = (f: Frame, cells: Array<[number, number]>) => cells.slice().sort((p, q) => at(f, p[0] + 0.5, p[1] + 0.5)[0] - at(f, q[0] + 0.5, q[1] + 0.5)[0]);
  dstB.sort((p, q) => p[0] - q[0]);
  const out: Cell[] = [];
  byX(SQ_A, a).forEach(([i, j], k) => out.push({f: SQ_A, i, j, to: dstA[k], color: C.blue, start: 0}));
  byX(SQ_B, b).forEach(([i, j], k) => out.push({f: SQ_B, i, j, to: dstB[k], color: C.purple, start: 0}));
  out.forEach((c, k) => (c.start = 62 + k * 0.8));
  return out;
})();

export const sceneGeometry = (ctx: Ctx, t: number) => {
  const rot = lerp(-0.08, 0, outCubic(prog(t, -2, 122)));
  const [S, ox, oy] = [74, 690, 575];
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const P = ([x, y]: Pt): Pt => {
    const dx = x - 2;
    const dy = y - 1.5;
    return [ox + (dx * cr - dy * sr) * S, oy - (dx * sr + dy * cr) * S];
  };
  const extA = outQuint(prog(t, 15, 14));
  const extB = outQuint(prog(t, 30, 14));
  const extC = outQuint(prog(t, 45, 14));
  const square = (f: Frame, e: number, color: string, glow = 0) => {
    if (e <= 0) return;
    const pts = [at(f, 0, 0), at(f, f.n, 0), at(f, f.n, f.n * e), at(f, 0, f.n * e)].map(P);
    ctx.save();
    if (glow > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 40 * glow;
    }
    poly(ctx, pts, rgba(color, 0.07 + 0.2 * glow), rgba(color, 0.75), 2);
    ctx.restore();
  };
  square(SQ_A, extA, C.blue);
  square(SQ_B, extB, C.purple);
  square(SQ_C, extC, C.pink, 1 - prog(t, 101, 18) - (t < 101 ? 1 : 0));

  // cells: resting in their source square, flying, or landed in c²
  const h = 0.44;
  for (const c of CELLS) {
    const e = c.f === SQ_A ? extA : extB;
    if (e <= 0) continue;
    let pts: Pt[];
    const fly = inOutCubic(prog(t, c.start, 20));
    if (t < c.start) {
      const [i, j] = [c.i, c.j];
      pts = [at(c.f, i + 0.06, (j + 0.06) * e), at(c.f, i + 0.94, (j + 0.06) * e), at(c.f, i + 0.94, (j + 0.94) * e), at(c.f, i + 0.06, (j + 0.94) * e)].map(P);
    } else {
      const from = at(c.f, c.i + 0.5, c.j + 0.5);
      const mid: Pt = [(from[0] + c.to[0]) / 2, (from[1] + c.to[1]) / 2];
      const d: Pt = [c.to[0] - from[0], c.to[1] - from[1]];
      const ctrl: Pt = [mid[0] - d[1] * 0.25, mid[1] + d[0] * 0.25];
      const u = 1 - fly;
      const ctr: Pt = [u * u * from[0] + 2 * u * fly * ctrl[0] + fly * fly * c.to[0], u * u * from[1] + 2 * u * fly * ctrl[1] + fly * fly * c.to[1]];
      const a = C_ANGLE * fly;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => P([ctr[0] + h * (sx * ca - sy * sa), ctr[1] + h * (sx * sa + sy * ca)]));
    }
    ctx.save();
    if (fly > 0 && fly < 1) {
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 24;
    }
    poly(ctx, pts, rgba(c.color, 0.62));
    ctx.restore();
  }

  // the triangle on top
  stroke(ctx, partial([[0, 0], [0, 3], [4, 0], [0, 0]].map((p) => P(p as Pt)), inOutCubic(prog(t, 0, 16))), C.white, 3);
  stroke(ctx, [P([0.38, 0]), P([0.38, 0.38]), P([0, 0.38])], C.white, 2, undefined, 0.7 * rise(t, 10, 10));
  const lab = (s: string, p: Pt) => {
    const [x, y] = P(p);
    text(ctx, s, x, y + 16, {size: 46, italic: true, align: 'center', alpha: 0.85 * rise(t, 10, 14)});
  };
  lab('a', [0.42, 1.35]);
  lab('b', [2.45, 0.32]);
  lab('c', [1.55, 1.22]);
  const num = (s: string, f: Frame, a: number) => {
    const [x, y] = P(at(f, f.n / 2, f.n / 2));
    text(ctx, s, x, y + 18, {size: 50, align: 'center', alpha: a});
  };
  num('9', SQ_A, rise(t, 22, 12) * (1 - prog(t, 60, 8)));
  num('16', SQ_B, rise(t, 37, 12) * (1 - prog(t, 64, 8)));
  num('25', SQ_C, rise(t, 101, 12));

  block(ctx, t, {
    x: 1180,
    y: 420,
    eyebrow: 'Geometry',
    tint: [C.blue, C.purple],
    formula: 'a^2| + |b^2| = |c^2',
    groupTimes: [15, 27, 30, 42, 45],
    size: 120,
    sub: ['True for every right triangle.', 'Forever.'],
  });
};

// ======================================================================= 3
// Trigonometry: a point turns once per second and its height writes a sine wave.
export const sceneTrig = (ctx: Ctx, t: number) => {
  const [cx, cy, R] = [470, 650, 185];
  const x0 = cx + R + 80;
  const v = 9;
  const w = TAU / 60;
  const th = (tt: number) => w * Math.max(0, tt - 6);
  const a = th(t);
  const px = cx + R * Math.cos(a);
  const py = cy - R * Math.sin(a);

  const ax = outCubic(prog(t, 0, 22));
  stroke(ctx, [[cx - R - 60, cy], [lerp(cx - R - 60, W - 90, ax), cy]], 'rgba(255,255,255,0.2)', 1.5);
  stroke(ctx, [[cx, cy + R + 60], [cx, lerp(cy + R + 60, cy - R - 60, ax)]], 'rgba(255,255,255,0.2)', 1.5);
  const cp = outCubic(prog(t, 0, 18));
  if (cp > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, -TAU * cp, true);
    ctx.stroke();
    ctx.restore();
  }

  // the wave, newest sample at x0
  const pts: Pt[] = [];
  for (let k = 0; ; k++) {
    const tau = t - k * 0.5;
    const x = x0 + (t - tau) * v;
    if (tau < 6 || x > W - 90) break;
    pts.push([x, cy - R * Math.sin(th(tau))]);
  }
  if (pts.length > 1) {
    const g = ctx.createLinearGradient(x0, 0, x0 + 1100, 0);
    g.addColorStop(0, C.teal);
    g.addColorStop(0.45, C.blue);
    g.addColorStop(1, rgba(C.indigo, 0.25));
    stroke(ctx, pts, g, 4.5, [rgba(C.teal, 0.8), 18]);
  }
  if (t >= 6) {
    // angle wedge, projection, radius, sin segment
    const am = a % TAU;
    ctx.save();
    ctx.strokeStyle = C.teal;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 54, 0, -am, true);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'θ', cx + 92 * Math.cos(am / 2), cy - 92 * Math.sin(am / 2) + 12, {size: 36, italic: true, align: 'center', fill: C.teal, alpha: rise(t, 8, 10)});
    ctx.save();
    ctx.setLineDash([6, 9]);
    stroke(ctx, [[px, py], [x0, py]], 'rgba(255,255,255,0.35)', 1.5);
    ctx.restore();
    stroke(ctx, [[cx, cy], [px, py]], C.white, 2.5);
    stroke(ctx, [[px, py], [px, cy]], C.teal, 4, [C.teal, 14]);
    dot(ctx, x0, py, 6.5, C.teal, 46);
    dot(ctx, px, py, 7, C.teal, 46);
  }
  block(ctx, t, {x: 140, y: 190, eyebrow: 'Trigonometry', tint: [C.teal, C.blue], formula: '[sin]| θ', size: 120, sub: ['Circles, turned into waves.']});
};

// ======================================================================= 4
// Calculus: the curve draws, a tangent rides it (derivative), then Riemann
// rectangles halve on every eighth note until they become the area (integral).
const fC = (u: number) => 0.16 + 0.62 * Math.exp(-(((u - 0.3) / 0.16) ** 2)) + 0.36 * Math.exp(-(((u - 0.74) / 0.13) ** 2));
const dfC = (u: number) => (fC(u + 1e-4) - fC(u - 1e-4)) / 2e-4;
const RIEMANN = [
  {n: 6, t: 45},
  {n: 12, t: 60},
  {n: 24, t: 75},
  {n: 48, t: 90},
];

export const sceneCalculus = (ctx: Ctx, t: number) => {
  const [gx, gy, GW, GH] = [830, 860, 950, 500];
  const X = (u: number) => gx + u * GW;
  const Y = (v: number) => gy - v * GH;
  const ax = outCubic(prog(t, 0, 18));
  stroke(ctx, [[gx - 20, gy], [lerp(gx - 20, gx + GW + 30, ax), gy]], 'rgba(255,255,255,0.25)', 1.5);
  stroke(ctx, [[gx, gy + 20], [gx, lerp(gy + 20, gy - 470, ax)]], 'rgba(255,255,255,0.25)', 1.5);

  const fillGrad = ctx.createLinearGradient(0, Y(0.8), 0, gy);
  fillGrad.addColorStop(0, rgba(C.purple, 0.6));
  fillGrad.addColorStop(1, rgba(C.indigo, 0.1));

  // Riemann rectangles, each level splitting the last
  let lvl = -1;
  RIEMANN.forEach((r, i) => t >= r.t && (lvl = i));
  const rectA = 1 - prog(t, 98, 12);
  if (lvl >= 0 && rectA > 0) {
    const {n} = RIEMANN[lvl];
    const e = lvl === 0 ? 1 : outCubic(prog(t, RIEMANN[lvl].t, 9));
    const gap = n <= 12 ? 3 : n <= 24 ? 2 : 1;
    ctx.save();
    ctx.globalAlpha *= rectA;
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      let hgt = fC((u0 + u1) / 2);
      if (lvl > 0) {
        const pn = RIEMANN[lvl - 1].n;
        const pi = Math.floor(i / (n / pn));
        hgt = lerp(fC((pi + 0.5) / pn), hgt, e);
      } else hgt *= outQuint(prog(t, RIEMANN[0].t + i * 1.2, 12));
      const x0 = X(u0) + gap / 2;
      const x1 = X(u1) - gap / 2;
      ctx.fillStyle = fillGrad;
      ctx.fillRect(x0, Y(hgt), x1 - x0, gy - Y(hgt));
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x0, Y(hgt), x1 - x0, 1.5);
    }
    ctx.restore();
  }
  const curve: Pt[] = [];
  for (let i = 0; i <= 240; i++) curve.push([X(i / 240), Y(fC(i / 240))]);
  const areaA = prog(t, 96, 14);
  if (areaA > 0) {
    ctx.save();
    ctx.globalAlpha *= areaA;
    poly(ctx, [[X(0), gy], ...curve, [X(1), gy]], fillGrad);
    ctx.restore();
  }
  stroke(ctx, partial(curve, inOutCubic(prog(t, 4, 28))), hgrad(ctx, gx, gx + GW, [C.purple, C.indigo, C.blue]), 4.5, [rgba(C.purple, 0.8), 18]);

  // tangent line riding the curve
  const tanA = prog(t, 18, 8) * (1 - prog(t, 66, 10));
  if (tanA > 0) {
    const u = lerp(0.07, 0.6, inOutSine(prog(t, 20, 48)));
    const [px, py] = [X(u), Y(fC(u))];
    const dx = GW;
    const dy = -GH * dfC(u);
    const len = Math.hypot(dx, dy);
    const [ux, uy] = [(dx / len) * 180, (dy / len) * 180];
    stroke(ctx, [[px - ux, py - uy], [px + ux, py + uy]], C.white, 2.5, undefined, tanA);
    dot(ctx, px, py, 7, C.purple, 44, tanA);
    formula(ctx, "f′(x)", px - 20, py - 46, 40, {align: 'center', alpha: tanA});
  }
  block(ctx, t, {x: 140, y: 450, eyebrow: 'Calculus', tint: [C.purple, C.indigo], formula: '∫| f(x)| [d]x', size: 120, sub: ['The mathematics of change.']});
};

// ======================================================================= 5
// Probability: a Galton board. Each ball turns left or right at random, yet the
// bins always build the bell curve. Bin counts are fixed to the binomial
// expectation, so the histogram lands exactly on the curve.
const BIN = [1, 12, 66, 220, 495, 792, 924, 792, 495, 220, 66, 12, 1];
const GAL = {bx: 1330, y0: 190, dx: 46, dy: 33, base: 905, drop: 4, row: 3.4, fall: 10};
const BALLS = (() => {
  const rnd = mulberry32(7);
  const bins: number[] = [];
  BIN.forEach((c, k) => {
    for (let i = 0; i < Math.round((420 * c) / 4096); i++) bins.push(k);
  });
  shuffle(bins, rnd);
  const n = bins.length;
  return bins.map((k, i) => {
    const moves = shuffle(Array.from({length: 12}, (_, j) => (j < k ? 1 : -1)), rnd);
    const pre = [0];
    moves.forEach((m) => pre.push(pre[pre.length - 1] + m));
    const T = lerp(-44, 46, i / (n - 1)) + (rnd() - 0.5) * 1.5;
    return {k, pre, T, land: T + GAL.drop + 12 * GAL.row + GAL.fall, jit: (rnd() - 0.5) * 4};
  });
})();
const LANDINGS = BIN.map((_, k) => BALLS.filter((b) => b.k === k).map((b) => b.land).sort((a, b) => a - b));
const UNIT = 270 / Math.max(...LANDINGS.map((l) => l.length));

export const sceneProbability = (ctx: Ctx, t: number) => {
  const {bx, y0, dx, dy, base} = GAL;
  const barH = (k: number) => {
    let n = 0;
    for (const l of LANDINGS[k]) if (l <= t) n++;
    return n * UNIT;
  };
  // pegs cascade in row by row
  ctx.save();
  for (let r = 0; r < 12; r++) {
    ctx.fillStyle = `rgba(255,255,255,${0.32 * rise(t, r * 1.2 - 4, 10)})`;
    ctx.beginPath();
    for (let k = 0; k <= r; k++) {
      const x = bx + (k - r / 2) * dx;
      ctx.moveTo(x + 3.2, y0 + r * dy);
      ctx.arc(x, y0 + r * dy, 3.2, 0, TAU);
    }
    ctx.fill();
  }
  ctx.restore();
  const sep = rise(t, 0, 16);
  for (let k = 0; k <= 13; k++) {
    const x = bx + (k - 6.5) * dx;
    stroke(ctx, [[x, base], [x, base - 290 * sep]], 'rgba(255,255,255,0.1)', 1);
  }
  stroke(ctx, [[bx - 7 * dx, base], [bx + 7 * dx, base]], 'rgba(255,255,255,0.25)', 1.5, undefined, sep);

  // bars
  const barGrad = ctx.createLinearGradient(0, base - 280, 0, base);
  barGrad.addColorStop(0, C.pink);
  barGrad.addColorStop(1, rgba(C.purple, 0.75));
  ctx.fillStyle = barGrad;
  for (let k = 0; k < 13; k++) {
    const hgt = barH(k);
    if (hgt <= 0) continue;
    ctx.beginPath();
    ctx.roundRect(bx + (k - 6) * dx - 17, base - hgt, 34, hgt, [5, 5, 0, 0]);
    ctx.fill();
  }

  // balls in flight
  ctx.save();
  ctx.fillStyle = C.white;
  ctx.beginPath();
  for (const b of BALLS) {
    let s = t - b.T;
    if (s < 0 || t >= b.land) continue;
    let x: number;
    let y: number;
    if (s < GAL.drop) {
      x = bx + b.jit * (1 - s / GAL.drop);
      y = lerp(y0 - 60, y0 - 7, (s / GAL.drop) ** 2);
    } else if ((s -= GAL.drop) < 12 * GAL.row) {
      const r = Math.floor(s / GAL.row);
      const f = s / GAL.row - r;
      x = bx + lerp(b.pre[r], b.pre[r + 1], smooth(f)) * (dx / 2);
      y = y0 - 7 + (r + f) * dy - 8 * Math.sin(Math.PI * f);
    } else {
      s -= 12 * GAL.row;
      x = bx + (b.k - 6) * dx;
      y = lerp(y0 - 7 + 12 * dy, base - barH(b.k) - 4, (s / GAL.fall) ** 2);
    }
    ctx.moveTo(x + 3.4, y);
    ctx.arc(x, y, 3.4, 0, TAU);
  }
  ctx.shadowColor = rgba(C.pink, 0.9);
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.restore();

  // the bell curve it was always going to be
  const p = inOutCubic(prog(t, 90, 20));
  if (p > 0) {
    const n = BALLS.length;
    const pts: Pt[] = [];
    for (let k = -0.6; k <= 12.6; k += 0.05) pts.push([bx + (k - 6) * dx, base - UNIT * (n / Math.sqrt(TAU * 3)) * Math.exp(-((k - 6) ** 2) / 6) - 6]);
    stroke(ctx, partial(pts, p), C.white, 3, ['rgba(255,255,255,0.8)', 14]);
  }
  block(ctx, t, {x: 140, y: 410, eyebrow: 'Probability', tint: [C.pink, C.purple], head: ['Pure chance.', 'Perfect curve.'], sub: ['Randomness has a shape.']});
};

// ======================================================================= 6
// Number theory: primes plotted at (p, p radians). Zooming out, they fall into
// spiral arms and then into straight rays.
const PRIMES = (() => {
  const N = 160000;
  const sieve = new Uint8Array(N + 1);
  const xy: number[] = [];
  for (let i = 2; i <= N; i++) {
    if (sieve[i]) continue;
    xy.push(i * Math.cos(i), i * Math.sin(i));
    for (let j = i * i; j <= N; j += i) sieve[j] = 1;
  }
  return Float64Array.from(xy);
})();
const PRIME_COLORS = [C.yellow, '#ffc20a', C.orange, '#ff7a2f', '#ff5a48', C.pink];

export const scenePrimes = (ctx: Ctx, t: number) => {
  const [cx, cy] = [1180, 540];
  const z = inOutCubic(prog(t, 0, 118));
  const Rv = Math.exp(lerp(Math.log(22), Math.log(140000), z));
  const S = 560 / Rv;
  const rot = t * 0.0025;
  const [cr, sr] = [Math.cos(rot), Math.sin(rot)];
  const maxR = 1500 / S;
  const rad = lerp(6.5, 1.35, z);

  // all whole numbers, faintly, before the primes take over
  const intA = 1 - prog(t, 14, 26);
  if (intA > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${0.2 * intA})`;
    ctx.beginPath();
    for (let n = 1; n <= Math.min(maxR, 6000); n++) {
      const x = n * Math.cos(n);
      const y = n * Math.sin(n);
      const X = cx + (x * cr - y * sr) * S;
      const Y = cy - (x * sr + y * cr) * S;
      ctx.moveTo(X + rad * 0.6, Y);
      ctx.arc(X, Y, rad * 0.6, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  }
  const paths = PRIME_COLORS.map(() => new Path2D());
  for (let i = 0; i < PRIMES.length; i += 2) {
    const x = PRIMES[i];
    const y = PRIMES[i + 1];
    const r = Math.hypot(x, y);
    if (r > maxR) break;
    const X = cx + (x * cr - y * sr) * S;
    const Y = cy - (x * sr + y * cr) * S;
    const band = Math.min(PRIME_COLORS.length - 1, Math.floor((r * S) / 120));
    if (rad < 2.2) paths[band].rect(X - rad, Y - rad, rad * 2, rad * 2);
    else {
      paths[band].moveTo(X + rad, Y);
      paths[band].arc(X, Y, rad, 0, TAU);
    }
  }
  ctx.save();
  ctx.shadowBlur = 6;
  paths.forEach((p, i) => {
    ctx.fillStyle = PRIME_COLORS[i];
    ctx.shadowColor = PRIME_COLORS[i];
    ctx.fill(p);
  });
  ctx.restore();
  // the first primes get their names while we are close enough to read them
  const labA = 1 - prog(t, 6, 18);
  if (labA > 0) {
    for (const p of [2, 3, 5, 7, 11, 13, 17, 19, 23]) {
      const x = p * Math.cos(p);
      const y = p * Math.sin(p);
      text(ctx, String(p), cx + (x * cr - y * sr) * S + 12, cy - (x * sr + y * cr) * S - 12, {size: 26, weight: 500, fill: C.white, alpha: labA});
    }
  }
  const scrim = ctx.createLinearGradient(0, 0, 1080, 0);
  scrim.addColorStop(0, 'rgba(0,0,0,0.92)');
  scrim.addColorStop(0.6, 'rgba(0,0,0,0.6)');
  scrim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, 1080, H);
  block(ctx, t, {x: 140, y: 440, eyebrow: 'Number theory', tint: [C.orange, C.yellow], head: ['2, 3, 5, 7, 11 …'], sub: ['Infinitely many. Euclid proved it.']});
};

// ======================================================================= 7
// Topology: a glossy Möbius strip. Its single edge is traced in light, all the
// way round twice, to come back where it started.
const MOB = (() => {
  const [NU, NV, wv] = [360, 10, 0.42];
  const pt = (u: number, v: number): [number, number, number] => [(1 + v * Math.cos(u / 2)) * Math.cos(u), (1 + v * Math.cos(u / 2)) * Math.sin(u), v * Math.sin(u / 2)];
  const P: Array<[number, number, number]> = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) P.push(pt((TAU * i) / NU, -wv + (2 * wv * j) / NV));
  const E: Array<[number, number, number]> = [];
  for (let k = 0; k <= 400; k++) E.push(pt((2 * TAU * k) / 400, wv));
  const pal = [C.blue, C.indigo, C.purple, C.pink, C.orange, C.blue].map(rgb);
  const col = (i: number) => {
    const p = (i / NU) * (pal.length - 1);
    const k = Math.min(pal.length - 2, Math.floor(p));
    const f = smooth(p - k);
    return [0, 1, 2].map((c) => lerp(pal[k][c], pal[k + 1][c], f));
  };
  return {NU, NV, P, E, colors: Array.from({length: NU}, (_, i) => col(i + 0.5))};
})();

export const sceneMobius = (ctx: Ctx, t: number) => {
  const [cx, cy, D, K] = [1260, 560, 4.2, 300 * 4.2];
  const spin = 0.4 + t * 0.021;
  const tilt = 1.08 + 0.06 * Math.sin(t * 0.03);
  const [cs, ss, ct, st] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt)];
  const rot = ([x, y, z]: [number, number, number]): [number, number, number] => {
    const x1 = x * cs - y * ss;
    const y1 = x * ss + y * cs;
    return [x1, y1 * ct - z * st, y1 * st + z * ct];
  };
  const proj = ([x, y, z]: [number, number, number]): Pt => [cx + (x * K) / (D - z), cy - (y * K) / (D - z)];
  const R = MOB.P.map(rot);
  const S = R.map(proj);
  const L = [-0.45, 0.65, 0.62];
  const Ln = Math.hypot(L[0], L[1], L[2]);
  const [lx, ly, lz] = L.map((c) => c / Ln);
  const hn = Math.hypot(lx, ly, lz + 1);
  const [hx, hy, hz] = [lx / hn, ly / hn, (lz + 1) / hn];
  type Item = {z: number; quad?: Pt[]; fill?: string; seg?: [Pt, Pt]};
  const items: Item[] = [];
  const nv = MOB.NV + 1;
  for (let i = 0; i < MOB.NU; i++) {
    for (let j = 0; j < MOB.NV; j++) {
      const a = i * nv + j;
      const b = (i + 1) * nv + j;
      const [p0, p1, p2, p3] = [R[a], R[b], R[b + 1], R[a + 1]];
      const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const e2 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
      let nx = e1[1] * e2[2] - e1[2] * e2[1];
      let ny = e1[2] * e2[0] - e1[0] * e2[2];
      let nz = e1[0] * e2[1] - e1[1] * e2[0];
      const nn = Math.hypot(nx, ny, nz) || 1;
      [nx, ny, nz] = [nx / nn, ny / nn, nz / nn];
      const diff = Math.abs(nx * lx + ny * ly + nz * lz);
      const spec = Math.abs(nx * hx + ny * hy + nz * hz) ** 48;
      const rim = (1 - Math.abs(nz)) ** 3;
      const c = MOB.colors[i].map((v) => clamp(v * (0.26 + 0.74 * diff + 0.35 * rim) + 255 * 0.6 * spec, 0, 255) | 0);
      items.push({z: (p0[2] + p1[2] + p2[2] + p3[2]) / 4, quad: [S[a], S[b], S[b + 1], S[a + 1]], fill: `rgb(${c[0]},${c[1]},${c[2]})`});
    }
  }
  const edge = inOutCubic(prog(t, 18, 84));
  const ne = Math.floor(edge * 400);
  const E = MOB.E.map(rot);
  for (let k = 0; k < ne; k++) items.push({z: (E[k][2] + E[k + 1][2]) / 2 + 0.01, seg: [proj(E[k]), proj(E[k + 1])]});
  items.sort((p, q) => p.z - q.z);
  const appear = rise(t, -2, 18);
  ctx.save();
  ctx.globalAlpha *= appear;
  ctx.lineCap = 'butt';
  for (const it of items) {
    if (it.quad) {
      poly(ctx, it.quad, it.fill, it.fill, 0.8);
    } else if (it.seg) {
      const [[x0, y0], [x1, y1]] = it.seg;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = C.white;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
  if (ne > 0 && edge < 1) {
    const [x, y] = proj(E[ne]);
    dot(ctx, x, y, 5, C.white, 40);
  }
  block(ctx, t, {x: 140, y: 410, eyebrow: 'Topology', tint: [C.blue, C.purple, C.pink], head: ['One side.', 'One edge.'], sub: ['The Möbius strip.']});
};

// ======================================================================= 8
// Fractals: a 100,000× zoom into the Mandelbrot set's seahorse valley, in
// double precision, every pixel computed per frame. The zoom surges on each beat.
const MB = {cx: -0.743643887037151, cy: 0.13182590420533, w0: 3.4, decades: 5};
const MB_STOPS: Array<[number, string]> = [
  [0, GLOW[0]],
  [0.22, C.indigo],
  [0.42, GLOW[1]],
  [0.62, GLOW[2]],
  [0.8, GLOW[3]],
  [1, GLOW[0]],
];
const PAL_N = 2048;
const PAL = (() => {
  const r = new Float32Array(PAL_N);
  const g = new Float32Array(PAL_N);
  const b = new Float32Array(PAL_N);
  for (let i = 0; i < PAL_N; i++) {
    const p = i / PAL_N;
    let k = 0;
    while (MB_STOPS[k + 1][0] < p) k++;
    const [p0, c0] = MB_STOPS[k];
    const [p1, c1] = MB_STOPS[k + 1];
    const f = smooth((p - p0) / (p1 - p0));
    const [a, z] = [rgb(c0), rgb(c1)];
    r[i] = lerp(a[0], z[0], f);
    g[i] = lerp(a[1], z[1], f);
    b[i] = lerp(a[2], z[2], f);
  }
  return {r, g, b};
})();
let mbCanvas: HTMLCanvasElement | null = null;
let mbImage: ImageData | null = null;

export const mandelZoom = (t: number) => {
  const lin = clamp(t / 240);
  const steps = clamp((Math.floor(t / BEAT) + outCubic((t / BEAT) % 1)) / 8);
  return 0.7 * smooth(lin) + 0.3 * steps;
};

// Colour = smooth iteration count (hue) × distance to the set (glow): the
// boundary lights up and everything far from it falls to black.
const renderMandel = (img: ImageData, width: number, rot: number, phase: number) => {
  const d = img.data;
  const [w, h] = [img.width, img.height];
  const pix = width / w;
  const ca = Math.cos(rot) * pix;
  const sa = Math.sin(rot) * pix;
  const maxIter = Math.round(200 + 160 * Math.log10(MB.w0 / width));
  let o = 0;
  for (let py = 0; py < h; py++) {
    const dy = py - h / 2;
    for (let px = 0; px < w; px++, o += 4) {
      const dx = px - w / 2;
      const cr = MB.cx + dx * ca - dy * sa;
      const ci = MB.cy - (dx * sa + dy * ca);
      const q = (cr - 0.25) * (cr - 0.25) + ci * ci;
      let n = maxIter;
      let zr = 0;
      let zi = 0;
      let zr2 = 0;
      let zi2 = 0;
      let dr = 0;
      let di = 0;
      if (!(q * (q + (cr - 0.25)) <= 0.25 * ci * ci || (cr + 1) * (cr + 1) + ci * ci <= 0.0625)) {
        n = 0;
        while (n < maxIter && zr2 + zi2 <= 1e6) {
          const nr = 2 * (zr * dr - zi * di) + 1; // dz/dc, from the old z
          di = 2 * (zr * di + zi * dr);
          dr = nr;
          zi = 2 * zr * zi + ci;
          zr = zr2 - zi2 + cr;
          zr2 = zr * zr;
          zi2 = zi * zi;
          n++;
        }
      }
      if (n >= maxIter) {
        d[o] = d[o + 1] = d[o + 2] = 0;
      } else {
        const m2 = zr2 + zi2;
        const nu = n + 1 - Math.log2(0.5 * Math.log2(m2));
        const md = Math.sqrt(dr * dr + di * di);
        const mz = Math.sqrt(m2);
        // overflowed derivative (very deep points) counts as touching the boundary
        const dist = md > 0 && md < 1e300 ? (mz * Math.log(mz)) / md : 0;
        const g = 1 / (1 + (dist / pix / 3) ** 1.3);
        let p = (Math.log(Math.max(1, nu)) * 0.9 + phase) % 1;
        if (p < 0) p += 1;
        const i = (p * PAL_N) | 0;
        const k = 0.05 + 1.05 * g;
        const hot = 100 * g * g * g;
        d[o] = PAL.r[i] * k + hot;
        d[o + 1] = PAL.g[i] * k + hot;
        d[o + 2] = PAL.b[i] * k + hot;
      }
      d[o + 3] = 255;
    }
  }
};

export const sceneMandelbrot = (ctx: Ctx, t: number) => {
  if (!mbCanvas) {
    mbCanvas = document.createElement('canvas');
    mbCanvas.width = W;
    mbCanvas.height = H;
    mbImage = new ImageData(W, H);
  }
  const width = MB.w0 * 10 ** (-MB.decades * mandelZoom(t));
  renderMandel(mbImage!, width, 0.55 * inOutSine(prog(t, 0, 240)), 0.15 + t * 0.0035);
  mbCanvas.getContext('2d')!.putImageData(mbImage!, 0, 0);
  ctx.drawImage(mbCanvas, 0, 0);
  const scrim = ctx.createLinearGradient(0, 500, 0, H);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(0,0,0,0.88)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 500, W, H - 500);
  const corner = ctx.createRadialGradient(330, 880, 0, 330, 880, 900);
  corner.addColorStop(0, 'rgba(0,0,0,0.6)');
  corner.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = corner;
  ctx.fillRect(0, 0, W, H);
  block(ctx, t, {x: 140, y: 760, eyebrow: 'Fractals', tint: GLOW, formula: 'z → z^2 + c', size: 110, sub: ['Infinite detail. One tiny equation.'], start: 18});
};

// ======================================================================= 9
// Montage: eight branches of maths, one per eighth note, building into the drop.
const GLYPHS: Array<[string, string, string[]]> = [
  ['x', 'Algebra', [C.blue, C.teal]],
  ['∑', 'Series', [C.indigo, C.purple]],
  ['√2', 'Irrational numbers', [C.purple, C.pink]],
  ['λ', 'Linear algebra', [C.pink, C.orange]],
  ['∂', 'Differential equations', [C.orange, C.yellow]],
  ['σ', 'Statistics', [C.green, C.teal]],
  ['∅', 'Set theory', [C.teal, C.blue]],
  ['∞', 'Infinity', [C.white, C.silver]],
];

export const sceneMontage = (ctx: Ctx, t: number) => {
  const k = clamp(Math.floor(t / 15), 0, GLYPHS.length - 1);
  const lt = t - 15 * k;
  const [g, label, tint] = GLYPHS[k];
  const e = outCubic(prog(lt, -2, 8));
  const sc = lerp(1.22, 1, e) * (1 - 0.035 * prog(lt, 7, 8));
  const glow = ctx.createRadialGradient(W / 2, 470, 0, W / 2, 470, 620);
  glow.addColorStop(0, rgba(tint[0], 0.16 * e));
  glow.addColorStop(1, rgba(tint[0], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, 470);
  ctx.scale(sc, sc);
  formula(ctx, g, 0, 0.36 * 430, 430, {align: 'center', fill: tint, reveal: () => e, glow: [rgba(tint[0], 0.6), 40]});
  ctx.restore();
  text(ctx, label, W / 2, 870, {size: 44, weight: 500, fill: C.gray, align: 'center', alpha: e});
  const flash = 1 - prog(lt, 0, 5);
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.06 * flash})`;
    ctx.fillRect(0, 0, W, H);
  }
};

// ======================================================================= 10
// Euler's identity: e, i, π, 1 and 0 arrive one per beat, then the + and =
// lock them together on beat 49.
const EULER = 'e^{iπ} + 1 = 0';
const CONSTANTS = [
  {idx: 0, name: "Euler's number", value: '2.71828…'},
  {idx: 1, name: 'The imaginary unit', value: '√−1'},
  {idx: 2, name: 'Pi', value: '3.14159…'},
  {idx: 6, name: 'One', value: 'Unity'},
  {idx: 10, name: 'Zero', value: 'Nothing'},
];

export const sceneEuler = (ctx: Ctx, t: number) => {
  const size = 170;
  const {glyphs, width} = layoutFormula(ctx, EULER, size);
  const lock = rise(t, 150, 14);
  const move = inOutCubic(prog(t, 146, 20));
  const sc = lerp(0.62, 1, move);
  const base = lerp(250, 600, move);
  const slot = (i: number) => ({x: W / 2 + (glyphs[i].x - width / 2) * sc, y: base + glyphs[i].dy * sc, s: glyphs[i].size * sc});
  const x0 = W / 2 - width / 2;
  const sweep = lerp(-0.25, 1.25, inOutSine(prog(t, 156, 46)));
  const fill = ctx.createLinearGradient(x0, 0, x0 + width, 0);
  fill.addColorStop(0, C.white);
  const stops: Array<[number, string]> = [
    [sweep - 0.16, C.white],
    [sweep - 0.08, GLOW[0]],
    [sweep, GLOW[1]],
    [sweep + 0.06, GLOW[2]],
    [sweep + 0.12, GLOW[3]],
    [sweep + 0.2, C.white],
  ];
  for (const [p, c] of stops) if (p > 0 && p < 1) fill.addColorStop(p, c);
  fill.addColorStop(1, C.white);

  const draw = (ch: string, x: number, y: number, s: number, italic: boolean, a: number, blur: number, glow: number) => {
    if (a <= 0.003) return;
    ctx.save();
    ctx.font = font(s, 600, italic);
    ctx.letterSpacing = '0px';
    ctx.globalAlpha *= a;
    if (blur > 0.3) ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = move >= 1 ? fill : C.white;
    if (glow > 0) {
      ctx.shadowColor = `rgba(255,255,255,${0.55 * glow})`;
      ctx.shadowBlur = 50;
    }
    ctx.fillText(ch, x, y);
    ctx.restore();
  };
  CONSTANTS.forEach((c, k) => {
    const T = 30 * k;
    const g = glyphs[c.idx];
    const e = rise(t, T, 10);
    if (e <= 0) return;
    const m = inOutCubic(prog(t, T + 16, 16));
    const bigSize = 300 * lerp(1.25, 1, outQuint(prog(t, T, 18)));
    const bw = measure(ctx, g.ch, {size: bigSize, italic: g.italic});
    const lift = /[0-9]/.test(g.ch) ? 0.36 : 0.27;
    const sl = slot(c.idx);
    draw(g.ch, lerp(W / 2 - bw / 2, sl.x, m), lerp(560 + lift * bigSize, sl.y, m), lerp(bigSize, sl.s, m), g.italic, e, (1 - e) * 14, 1 - m);
    const la = rise(t, T + 3, 10) * (1 - prog(t, T + 18, 8));
    text(ctx, c.name, W / 2, 805, {size: 46, align: 'center', alpha: la});
    text(ctx, c.value, W / 2, 865, {size: 40, weight: 500, fill: C.gray, align: 'center', alpha: la});
  });
  for (const i of [4, 8]) {
    const sl = slot(i);
    draw(glyphs[i].ch, sl.x, sl.y + (1 - lock) * 30, sl.s, false, lock, (1 - lock) * 10, 0);
  }
  if (lock > 0) {
    const flare = 1 - prog(t, 150, 30);
    const g = ctx.createRadialGradient(W / 2, base - 50 * sc, 0, W / 2, base - 50 * sc, 900);
    g.addColorStop(0, `rgba(255,255,255,${0.12 * flare})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  words(ctx, "Euler's identity", W / 2, 400, t, 164, {size: 40, weight: 600, fill: GLOW, align: 'center', stagger: 2});
  words(ctx, 'Five constants. One equation.', W / 2, 735, t, 174, {size: 44, weight: 500, fill: C.gray, align: 'center'});
};

// ======================================================================= 11
// Title, on the drop at beat 52: "Mathematics." with a screen-edge glow.
export const sceneTitle = (ctx: Ctx, t: number) => {
  // soft aura behind the type
  const aura = rise(t, 0, 30);
  GLOW.forEach((c, i) => {
    const a = TAU * (i / GLOW.length) + t * 0.012;
    const [x, y] = [W / 2 + Math.cos(a) * 380, 540 + Math.sin(a) * 120];
    const g = ctx.createRadialGradient(x, y, 0, x, y, 520);
    g.addColorStop(0, rgba(c, 0.13 * aura));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  // edge glow: flares on the drop, then settles
  const edge = lerp(0.3, 1, Math.exp(-t / 16)) * rise(t, -2, 4);
  ctx.save();
  const cg = ctx.createConicGradient(t * 0.02, W / 2, H / 2);
  [...GLOW, GLOW[0]].forEach((c, i) => cg.addColorStop(i / GLOW.length, c));
  ctx.strokeStyle = cg;
  ctx.globalAlpha *= edge;
  ctx.filter = 'blur(26px)';
  ctx.lineWidth = 46;
  ctx.strokeRect(0, 0, W, H);
  ctx.filter = 'blur(6px)';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, W, H);
  ctx.restore();

  const size = 220;
  const e = outQuint(prog(t, 0, 44));
  const a = outCubic(prog(t, 0, 14));
  const track = lerp(0.04, -0.025, e);
  const w = measure(ctx, 'Mathematics.', {size, track});
  const shift = (t * 4) % w;
  const g = ctx.createLinearGradient(W / 2 - w / 2 - shift, 0, W / 2 + w * 1.5 - shift, 0);
  [...GLOW, ...GLOW, GLOW[0]].forEach((c, i, arr) => g.addColorStop(i / (arr.length - 1), c));
  ctx.save();
  ctx.translate(W / 2, 520);
  const sc = lerp(1.12, 1, e);
  ctx.scale(sc, sc);
  ctx.translate(-W / 2, -520);
  text(ctx, 'Mathematics.', W / 2, 520 + 0.36 * size, {size, track, align: 'center', fill: g, alpha: a, blur: (1 - a) * 22, glow: [rgba(GLOW[1], 0.35 * a), 60]});
  ctx.restore();
  words(ctx, 'The language of the universe.', W / 2, 760, t, 60, {size: 52, weight: 500, fill: C.silver, align: 'center', track: -0.01});
};

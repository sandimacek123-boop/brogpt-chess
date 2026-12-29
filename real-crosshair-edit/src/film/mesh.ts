// Turns any drawn shape (the official symbol, a numeral) into bevelled 3D
// geometry: trace the raster at 0.5 coverage, smooth the outline, sweep a
// rounded bevel along it. Normals are analytic, so reflections stay clean.
import {BufferAttribute, BufferGeometry, ShapeUtils, Vector2} from 'three';

type Loop = Array<[number, number]>;

const area = (l: Loop) => {
  let a = 0;
  for (let i = 0; i < l.length; i++) {
    const [x0, y0] = l[i];
    const [x1, y1] = l[(i + 1) % l.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
};

const inside = ([x, y]: [number, number], l: Loop) => {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c;
  }
  return c;
};

/** Marching squares on the alpha channel. Every loop keeps the filled side on its left (y up). */
export const trace = (canvas: HTMLCanvasElement): Loop[] => {
  const {width: w, height: h} = canvas;
  const px = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const v = (x: number, y: number) => px[(y * w + x) * 4 + 3] / 255 - 0.5;
  const next = new Map<number, number>();
  const pt = new Map<number, [number, number]>();
  // edge ids: 2·(y·w+x) = horizontal edge to the right, +1 = vertical edge down
  const H = (x: number, y: number) => {
    const id = 2 * (y * w + x);
    const a = v(x, y);
    pt.set(id, [x + a / (a - v(x + 1, y)), -y]);
    return id;
  };
  const V = (x: number, y: number) => {
    const id = 2 * (y * w + x) + 1;
    const a = v(x, y);
    pt.set(id, [x, -(y + a / (a - v(x, y + 1)))]);
    return id;
  };
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const k = (v(x, y) > 0 ? 8 : 0) | (v(x + 1, y) > 0 ? 4 : 0) | (v(x + 1, y + 1) > 0 ? 2 : 0) | (v(x, y + 1) > 0 ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const T = () => H(x, y);
      const B = () => H(x, y + 1);
      const L = () => V(x, y);
      const R = () => V(x + 1, y);
      const seg = (from: number, to: number) => next.set(from, to);
      // direction chosen so the filled corner is on the left of travel (y up)
      if (k === 1) seg(B(), L());
      else if (k === 2) seg(R(), B());
      else if (k === 3) seg(R(), L());
      else if (k === 4) seg(T(), R());
      else if (k === 5) (seg(T(), R()), seg(B(), L()));
      else if (k === 6) seg(T(), B());
      else if (k === 7) seg(T(), L());
      else if (k === 8) seg(L(), T());
      else if (k === 9) seg(B(), T());
      else if (k === 10) (seg(L(), T()), seg(R(), B()));
      else if (k === 11) seg(R(), T());
      else if (k === 12) seg(L(), R());
      else if (k === 13) seg(B(), R());
      else if (k === 14) seg(L(), B());
    }
  }
  const loops: Loop[] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: Loop = [];
    let id: number | undefined = start;
    while (id !== undefined && next.has(id)) {
      loop.push(pt.get(id)!);
      const to: number = next.get(id)!;
      next.delete(id);
      id = to;
    }
    if (loop.length > 24) loops.push(loop);
  }
  return loops;
};

/** even spacing + circular gaussian: removes the pixel staircase without moving the outline */
const smooth = (l: Loop, step: number, sigma: number): Loop => {
  const cum = [0];
  for (let i = 0; i < l.length; i++) {
    const n = l[(i + 1) % l.length];
    cum.push(cum[i] + Math.hypot(n[0] - l[i][0], n[1] - l[i][1]));
  }
  const total = cum[l.length];
  const m = Math.max(24, Math.round(total / step));
  const even: Loop = [];
  for (let i = 0, j = 0; i < m; i++) {
    const s = (i / m) * total;
    while (cum[j + 1] < s) j++;
    const u = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    const n = l[(j + 1) % l.length];
    even.push([l[j][0] + (n[0] - l[j][0]) * u, l[j][1] + (n[1] - l[j][1]) * u]);
  }
  const r = Math.ceil((sigma * 3) / step);
  return even.map((_, i) => {
    let x = 0;
    let y = 0;
    let ws = 0;
    for (let k = -r; k <= r; k++) {
      const g = Math.exp(-0.5 * ((k * step) / sigma) ** 2);
      const p = even[(i + k + m * 4) % m];
      x += p[0] * g;
      y += p[1] * g;
      ws += g;
    }
    return [x / ws, y / ws];
  });
};

export type ExtrudeOptions = {
  /** world units per canvas pixel */
  scale: number;
  depth: number;
  bevel: number;
  /** outline sampling step / smoothing radius, canvas px */
  step?: number;
  sigma?: number;
  bevelSteps?: number;
};

/** Centred on the canvas centre, front face at +z. */
export const extrude = (canvas: HTMLCanvasElement, o: ExtrudeOptions): BufferGeometry => {
  const {scale, depth, bevel, step = 3, sigma = 3, bevelSteps = 7} = o;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const loops = trace(canvas).map((l) => smooth(l, step, sigma).map(([x, y]) => [(x - cx) * scale, (y + cy) * scale] as [number, number]));
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const normals = loops.map((l) =>
    l.map((_, i) => {
      const a = l[(i - 1 + l.length) % l.length];
      const b = l[(i + 1) % l.length];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d] as [number, number]; // filled side is left → outward is right
    }),
  );
  // At a sharp tip the two bevels meet before the full inset: stop every vertex
  // where another part of the outline gets closer (the medial axis) for a true mitre.
  const reach = loops.map((l, li) =>
    l.map(([x, y], i) => {
      const [nx, ny] = normals[li][i];
      const free = (s: number) => {
        const qx = x - nx * s;
        const qy = y - ny * s;
        const lim = (s * 0.985) ** 2;
        return loops.every((m) => m.every(([a, b]) => (a - qx) ** 2 + (b - qy) ** 2 >= lim));
      };
      if (free(bevel)) return bevel;
      let lo = 0;
      let hi = bevel;
      for (let k = 0; k < 9; k++) {
        const mid = (lo + hi) / 2;
        if (free(mid)) lo = mid;
        else hi = mid;
      }
      return lo;
    }),
  );
  /** quarter-round bevel at inset s: [z below the face, cos, sin] */
  const round = (s: number) => {
    const c = 1 - s / bevel;
    const n = Math.sqrt(Math.max(0, 1 - c * c));
    return [bevel * (1 - n), c, n] as const;
  };
  const insets = Array.from({length: bevelSteps + 1}, (_, k) => bevel * (1 - Math.cos((Math.PI / 2) * (1 - k / bevelSteps))));
  loops.forEach((l, li) => {
    const base = pos.length / 3;
    for (const inset of insets) {
      l.forEach(([x, y], i) => {
        const [nx, ny] = normals[li][i];
        const s = Math.min(inset, reach[li][i]);
        const [dz, c, n] = round(s);
        pos.push(x - nx * s, y - ny * s, depth / 2 - dz);
        nor.push(nx * c, ny * c, n);
      });
    }
    l.forEach(([x, y], i) => {
      pos.push(x, y, -depth / 2);
      nor.push(...normals[li][i], 0);
    });
    const m = l.length;
    for (let r = 0; r < insets.length; r++) {
      for (let i = 0; i < m; i++) {
        const a = base + r * m + i;
        const b = base + r * m + ((i + 1) % m);
        idx.push(a, a + m, b, b, a + m, b + m);
      }
    }
  });
  // front + back caps (outer loops are counter-clockwise, holes clockwise)
  const outers = loops.map((l, i) => i).filter((i) => area(loops[i]) > 0);
  const holes = loops.map((l, i) => i).filter((i) => area(loops[i]) < 0);
  for (const oi of outers) {
    const mine = holes.filter((h) => inside(loops[h][0], loops[oi]));
    const ids = [oi, ...mine];
    const rings = ids.map((i) => loops[i].map(([x, y], k) => new Vector2(x - normals[i][k][0] * reach[i][k], y - normals[i][k][1] * reach[i][k])));
    const tris = ShapeUtils.triangulateShape(rings[0], rings.slice(1));
    const flat = rings.flat();
    const drop = ids.flatMap((i) => reach[i].map((s) => round(s)[0]));
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      flat.forEach((p, k) => {
        pos.push(p.x, p.y, side * (depth / 2 - drop[k]));
        nor.push(0, 0, side);
      });
      for (const [a, b, c] of tris) idx.push(...(side > 0 ? [base + a, base + b, base + c] : [base + a, base + c, base + b]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
};

/** small deterministic PRNG (mulberry32): every render tab must build the same film */
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** n points spread uniformly over the filled pixels, in the same space as extrude() */
export const scatter = (canvas: HTMLCanvasElement, n: number, scale: number, rand: () => number): Float32Array => {
  const {width: w, height: h} = canvas;
  const px = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const filled: number[] = [];
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] > 127) filled.push(i);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = filled[Math.floor(rand() * filled.length)];
    out[i * 3] = ((p % w) + rand() - w / 2) * scale;
    out[i * 3 + 1] = -(Math.floor(p / w) + rand() - h / 2) * scale;
    out[i * 3 + 2] = (rand() - 0.5) * 0.16;
  }
  return out;
};

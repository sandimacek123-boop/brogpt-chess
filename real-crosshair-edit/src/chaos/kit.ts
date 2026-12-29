// Demolition kit: anything drawn on a canvas becomes a sheet of glass that can crack,
// then fly apart. Motion is a pure function of time, so every frame renders on its own.
import {BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type IUniform, type Texture} from 'three';
import {rng} from '../film/mesh';
import {pass, premul} from '../film/stage';

type P2 = [number, number];

/** keep the part of a convex polygon nearer to a than to b */
const clip = (poly: P2[], a: P2, b: P2): P2[] => {
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const m = (nx * (a[0] + b[0]) + ny * (a[1] + b[1])) / 2;
  const out: P2[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const dp = p[0] * nx + p[1] * ny - m;
    const dq = q[0] * nx + q[1] * ny - m;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) out.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
  });
  return out;
};

/** Voronoi cells of a w×h sheet, packed tighter around the point of impact (cx, cy) */
export const cells = (w: number, h: number, n: number, cx: number, cy: number, seed: number): P2[][] => {
  const r = rng(seed);
  const sites: P2[] = Array.from({length: n}, (_, i) => {
    const near = i < n * 0.55;
    if (!near) return [(r() - 0.5) * w, (r() - 0.5) * h];
    const a = r() * Math.PI * 2;
    const d = r() ** 1.7 * 0.62;
    return [Math.max(-w / 2, Math.min(w / 2, cx + Math.cos(a) * d * w)), Math.max(-h / 2, Math.min(h / 2, cy + Math.sin(a) * d * h))];
  });
  const sheet: P2[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  return sites.map((s, i) => sites.reduce((poly, o, j) => (i === j || poly.length < 3 ? poly : clip(poly, s, o)), sheet)).filter((p) => p.length > 2);
};

type Builder = {pos: number[]; nor: number[]; uv: number[]; c: number[]; r: number[]; e: number[]};
const builder = (): Builder => ({pos: [], nor: [], uv: [], c: [], r: [], e: []});
const finishGeo = (b: Builder) => {
  const g = new BufferGeometry();
  for (const [k, a, n] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['aC', b.c, 3], ['aR', b.r, 4], ['aE', b.e, 2]] as const) g.setAttribute(k, new BufferAttribute(new Float32Array(a), n));
  return g;
};
/** one vertex: local position, normal, uv, centroid, randoms, (distance to the shard's rim, 1 = broken side) */
const put = (b: Builder, p: number[], n: number[], uv: P2, c: number[], r: number[], e: P2) => {
  b.pos.push(...p); b.nor.push(...n); b.uv.push(...uv); b.c.push(...c); b.r.push(...r); b.e.push(...e);
};

export type SheetOptions = {n?: number; cx?: number; cy?: number; seed?: number; depth?: number};
const sheetGeo = (w: number, h: number, {n = 90, cx = 0, cy = 0, seed = 1, depth = 0.02}: SheetOptions) => {
  const b = builder();
  const r = rng(seed * 77 + 5);
  for (const poly of cells(w, h, n, cx, cy, seed)) {
    const c: P2 = [0, 1].map((k) => poly.reduce((s, p) => s + p[k], 0) / poly.length) as P2;
    const C = [c[0], c[1], 0];
    const R = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r()];
    const uv = (p: P2): P2 => [p[0] / w + 0.5, p[1] / h + 0.5];
    const v = (p: P2, z: number) => [p[0] - c[0], p[1] - c[1], z];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = (q[1] - p[1]) / len;
      const ny = -(q[0] - p[0]) / len;
      const rim = Math.abs((c[0] - p[0]) * nx + (c[1] - p[1]) * ny); // centroid → this side, world units
      for (const [z, nz] of [[depth / 2, 1], [-depth / 2, -1]]) {
        put(b, [0, 0, z], [0, 0, nz], uv(c), C, R, [rim, 0]);
        put(b, v(p, z), [0, 0, nz], uv(p), C, R, [0, 0]);
        put(b, v(q, z), [0, 0, nz], uv(q), C, R, [0, 0]);
      }
      const d = depth / 2;
      for (const [s, z] of [[p, d], [p, -d], [q, d], [q, d], [p, -d], [q, -d]] as Array<[P2, number]>) put(b, v(s, z), [nx, ny, 0], uv(s), C, R, [1, 1]);
    });
  }
  return finishGeo(b);
};

/** n jagged stones inside a box, resting until T passes */
export const rubbleGeo = (n: number, size: number, spread: [number, number, number], seed: number) => {
  const b = builder();
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const C = spread.map((s) => (r() - 0.5) * s);
    const R = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r()];
    const s = size * (0.25 + r() ** 3 * 1.6);
    const k = [1, 0.5 + r() * 0.6, 0.4 + r() * 0.7];
    // an octahedron with every corner knocked about
    const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((p) => p.map((x, a) => (x + (r() - 0.5) * 0.7) * s * k[a]));
    for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) {
      const [p, q, t] = [V[x], V[y], V[z]];
      const u = new Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(new Vector3(t[0] - p[0], t[1] - p[1], t[2] - p[2])).normalize();
      if (u.x * p[0] + u.y * p[1] + u.z * p[2] < 0) u.negate();
      for (const w of [p, q, t]) put(b, w, [u.x, u.y, u.z], [r(), r()], C, R, [1, 1]);
    }
  }
  return finishGeo(b);
};

/** a whole, unbreakable solid using the same material */
export const wholeGeo = (g: BufferGeometry) => {
  const n = g.getAttribute('position').count;
  g.setAttribute('aC', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aR', new BufferAttribute(new Float32Array(n * 4), 4));
  g.setAttribute('aE', new BufferAttribute(new Float32Array(n * 2).fill(1).map((_, i) => (i % 2 ? 0 : 1)), 2));
  return g;
};

const vert = /* glsl */ `
attribute vec3 aC; attribute vec4 aR; attribute vec2 aE;
uniform float T, wave, power, grav, drag, spin, gap, stagger, lift, hide; uniform vec3 impact, wind;
varying vec2 vUv, vE; varying vec3 vN, vP; varying float vT;
vec3 turn(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
void main(){
  vec3 d = aC - impact; float L = length(d); float t = max(0., T - L / wave - aR.w * stagger);
  vec3 k = normalize(aR.xyz + vec3(.001, .3, .002)); vec3 dir = normalize(d / (L + .05) + aR.zxy * .45 + vec3(0., 0., lift));
  float a = t * spin * (.35 + 1.5 * aR.w) + gap * aR.x * .10;
  vec3 p = turn(position * (1. - .014 * min(gap, 1.)), k, a); vec3 n = turn(normal, k, a);
  p += aC + gap * vec3(aR.xy * .008, aR.z * .035) + dir * power * (.35 + 1.1 * aR.z * aR.z + .5 * aR.w) * (1. - exp(-drag * t)) / drag + wind * t;
  p.y -= .5 * grav * t * t;
  vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(modelMatrix) * n; vUv = uv; vE = aE; vT = t;
  gl_Position = hide > .5 && t <= 0. ? vec4(9.) : projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
uniform sampler2D map; uniform vec3 tint, side, fireP, fog; uniform float useMap, lit, gain, gap, rimW, heat, fire, fade, fogD, cut;
varying vec2 vUv, vE; varying vec3 vN, vP; varying float vT;
void main(){
  vec4 s = mix(vec4(1.), texture2D(map, vUv), useMap); if (s.a < cut || fade <= 0.) discard;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N;
  vec3 base = pow(max(s.rgb / max(s.a, .01), 0.), vec3(2.2)) * tint; float broken = vE.y;
  vec3 c = mix(base, side, broken);
  float moved = clamp(vT * 14., 0., 1.); float l = mix(lit, 1., moved * .75);
  float k = max(dot(N, normalize(vec3(-.55, .70, .62))), 0.); float sp = pow(max(dot(N, normalize(normalize(vec3(-.55, .70, .62)) + V)), 0.), 34.);
  c = c * mix(1., .10 + 1.25 * k, l) + sp * .55 * l * (.25 + moved);
  vec3 F = fireP - vP; float fd = length(F); c += (base * .8 + .04) * vec3(1., .30, .10) * fire * (.25 + max(dot(N, F / fd), 0.)) / (.35 + fd * fd);
  // fresh breaks: a bright line on the rim, glowing hot at first
  float rim = (1. - broken) * smoothstep(rimW, 0., vE.x) * clamp(gap * .3 + moved, 0., 1.);
  c = mix(c, vec3(.85), rim * .85 * step(.001, rimW)); c += vec3(1., .22, .05) * heat * (rim + broken * .8) * exp(-vT * 2.6) * clamp(gap * .5 + moved, 0., 1.);
  c = mix(c, fog, 1. - exp(-max(length(cameraPosition - vP) - fogD, 0.) * .16 * step(.001, fogD)));
  gl_FragColor = vec4(c * gain * fade, fade);
}`;

const NUM = {T: -1, wave: 9, power: 3, grav: 4, drag: 1.6, spin: 5, gap: 0, stagger: 0.04, lift: 0.9, useMap: 1, lit: 0, gain: 1, rimW: 0.0028, heat: 0, fire: 0, fade: 1, fogD: 0, cut: 0.5, hide: 0};
export type SolidU = Record<keyof typeof NUM, {value: number}> & Record<'impact' | 'fireP' | 'wind', {value: Vector3}> & Record<'tint' | 'side' | 'fog', {value: Color}> & {map: {value: Texture | null}};
export type Solid = Mesh<BufferGeometry, ShaderMaterial> & {s: SolidU; set: (o: Partial<Record<keyof typeof NUM, number>>) => Solid};
export const solid = (geo: BufferGeometry, map: Texture | null, o: Partial<Record<keyof typeof NUM, number>> = {}, side = 0.5): Solid => {
  const s = {
    ...Object.fromEntries(Object.entries({...NUM, useMap: map ? 1 : 0, ...o}).map(([k, value]) => [k, {value}])),
    map: {value: map}, impact: {value: new Vector3()}, fireP: {value: new Vector3()}, wind: {value: new Vector3()},
    tint: {value: new Color(1, 1, 1)}, side: {value: new Color(side, side, side)}, fog: {value: new Color(0, 0, 0)},
  } as unknown as SolidU;
  const m = new Mesh(geo, new ShaderMaterial({...premul, side: DoubleSide, uniforms: s as unknown as Record<string, IUniform>, vertexShader: vert, fragmentShader: frag})) as unknown as Solid;
  m.frustumCulled = false;
  m.s = s;
  m.set = (v) => {
    for (const [k, x] of Object.entries(v)) s[k as keyof typeof NUM].value = x as number;
    return m;
  };
  return m;
};
/** a w×h breakable sheet carrying `map` */
export const sheet = (map: Texture, w: number, h: number, o: SheetOptions = {}, u: Partial<Record<keyof typeof NUM, number>> = {}) => {
  const m = solid(sheetGeo(w, h, o), map, u);
  m.s.impact.value.set(o.cx ?? 0, o.cy ?? 0, 0);
  return m;
};

// ------------------------------------------------------------------ fire
/** Billboard playing an 8×8 flipbook from scripts/chaos/blast.cpp (R fire, G smoke, B cover) */
export type Blast = Mesh<PlaneGeometry, ShaderMaterial> & {play: (t: number, rate?: number, opacity?: number) => void; bu: Record<'f' | 'opacity' | 'roll' | 'flip' | 'smoke' | 'burn', {value: number}>};
export const blast = (map: Texture, size: number, roll = 0, flip = 0): Blast => {
  const bu = {f: {value: 0}, opacity: {value: 1}, roll: {value: roll}, flip: {value: flip}, smoke: {value: 1}, burn: {value: 1}};
  const m = new Mesh(
    new PlaneGeometry(size, size),
    new ShaderMaterial({
      ...premul,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {map: {value: map}, ...bu},
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */ `
uniform sampler2D map; uniform float f, opacity, roll, flip, smoke, burn; varying vec2 vUv;
vec3 at(float i, vec2 u){ i = clamp(floor(i), 0., 63.); vec2 o = vec2(mod(i, 8.), floor(i / 8.)); return texture2D(map, vec2((o.x + u.x) / 8., 1. - (o.y + 1. - u.y) / 8.)).rgb; }
void main(){
  vec2 u = vUv - .5; if (flip > .5) u.x = -u.x; u = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * u + .5; if (opacity <= 0. || any(lessThan(u, vec2(.004))) || any(greaterThan(u, vec2(.996)))) discard;
  vec3 s = mix(at(f, u), at(f + 1., u), fract(f)); float h = s.r * burn;
  float form = .22 + 1.25 * s.g * s.g; // the smoke's own shading keeps the white-hot frames from going flat
  vec3 c = vec3(s.g * s.g * .85 + s.g * .10) * smoke + (vec3(1., .20, .035) * pow(h, 1.35) * 2.3 + vec3(1., .55, .16) * pow(h, 3.) * 2.6 * form + vec3(1., .90, .68) * pow(h, 8.) * 3.4 * form * form);
  gl_FragColor = vec4(c, clamp(s.b * 1.15, 0., 1.)) * opacity;
}`,
    }),
  ) as unknown as Blast;
  m.bu = bu;
  m.play = (t, rate = 34, opacity = 1) => {
    m.visible = t > 0;
    bu.f.value = Math.min(62.99, t * rate);
    bu.opacity.value = opacity;
  };
  return m;
};

/** n burning fragments thrown from the origin; each is a quad stretched along its own path */
export const sparks = (n: number, seed: number, o: {speed?: number; size?: number; grav?: number; up?: number; white?: number} = {}) => {
  const r = rng(seed);
  const dir: number[] = [];
  const k: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const z = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const q = Math.sqrt(1 - z * z);
    const s = 0.15 + r() ** 2.2;
    const life = r();
    for (const [x, y] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
      dir.push(q * Math.cos(a) * s, (q * Math.sin(a) + (o.up ?? 0)) * s, z * s);
      k.push(x, y, life);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(dir), 3));
  g.setAttribute('k', new BufferAttribute(new Float32Array(k), 3));
  g.setIndex(idx);
  const u = {T: {value: -1}, speed: {value: o.speed ?? 9}, size: {value: o.size ?? 0.012}, grav: {value: o.grav ?? 5}, white: {value: o.white ?? 0}, len: {value: 0.02}};
  const m = new Mesh(
    g,
    new ShaderMaterial({
      ...premul, depthWrite: false, side: DoubleSide, uniforms: u,
      vertexShader: /* glsl */ `
attribute vec3 k; uniform float T, speed, size, grav, len; varying float vA; varying vec2 vQ;
vec3 at(float t){ return position * speed * (1. - exp(-2.2 * t)) / 2.2 - vec3(0., .5 * grav * t * t, 0.); }
void main(){
  float t = max(T, 0.); vec4 a = modelViewMatrix * vec4(at(max(t - len * (1. + k.z), 0.)), 1.), b = modelViewMatrix * vec4(at(t), 1.);
  vec2 d = b.xy / b.z - a.xy / a.z; d = length(d) > 1e-5 ? normalize(d) : vec2(1., 0.); vec4 p = mix(a, b, k.x); float s = size * (.4 + k.z);
  p.xy += vec2(-d.y, d.x) * k.y * s - d * (1. - 2. * k.x) * -s; vQ = k.xy; vA = step(0., T) * pow(max(1. - t / (.35 + 1.5 * k.z), 0.), 1.4) * (.5 + 1.5 * k.z);
  gl_Position = vA <= 0. ? vec4(9.) : projectionMatrix * p;
}`,
      fragmentShader: `uniform float white; varying float vA; varying vec2 vQ; void main(){ float a = (1. - vQ.y * vQ.y) * vA * (.25 + .75 * vQ.x); gl_FragColor = vec4(mix(vec3(1., .30, .07), vec3(1., .85, .7), clamp(white + vA * .35 - .2, 0., 1.)) * a * 5., 0.); }`,
    }),
  );
  m.frustumCulled = false;
  return Object.assign(m, {su: u});
};

/** a printed cut-out with cyan / coral mis-registration behind it; `head` etc. can be added to the group */
export type Cut = Group & {body: Solid; ghosts: Solid[]; split: (x: number, y?: number) => void};
export const cutout = (map: Texture, w: number, h: number, o: SheetOptions = {}): Cut => {
  const g = new Group() as Cut;
  g.body = sheet(map, w, h, {depth: 0.012, ...o});
  const flat = wholeGeo(new PlaneGeometry(w, h));
  g.ghosts = [[0.05, 0.62, 0.95], [1, 0.16, 0.07]].map((c) => {
    const m = solid(flat, map, {lit: 0});
    // the ghost is a flat colour in the shape of the print
    m.material = m.material.clone();
    m.material.fragmentShader = `uniform sampler2D map; uniform vec3 tint; uniform float fade; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < .5 || fade <= 0.) discard; gl_FragColor = vec4(tint * fade, fade); }`;
    m.material.uniforms = m.s as unknown as Record<string, IUniform>;
    m.s.tint.value.setRGB(c[0], c[1], c[2]);
    return m;
  });
  g.split = (x, y = 0) => g.ghosts.forEach((m, i) => (m.position.set(i ? x : -x, i ? y : -y, -0.07 - i * 0.002), (m.visible = x !== 0)));
  g.add(...g.ghosts, g.body);
  g.split(0.008);
  return g;
};

// ---------------------------------------------------------------- finish
/** The print: slice glitches, channel split, 1-bit photocopy frames, scan lines */
export const printPass = () =>
  pass(
    /* glsl */ `
uniform sampler2D src; uniform float time, split, glitch, bit, invert, zoom, roll; uniform vec2 shake;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  float step_ = floor(time * 24.); vec2 c = vUv - .5; c = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * c / zoom; vec2 u = c + .5 + shake;
  float off = 0.; float hot = 0.;
  if (glitch > .001) for (int i = 0; i < 7; i++) { float k = float(i) * 9.7 + step_ * 3.1; float y = h1(k), h = .012 + .09 * h1(k + 1.) * h1(k + 2.); if (abs(u.y - y) < h) { off += (h1(k + 3.) - .5) * .34 * glitch * step(h1(k + 4.), .25 + glitch); hot = 1.; } }
  u.x += off; u.x = 1. - abs(1. - mod(u.x, 2.)); float s = split + abs(off) * .10 * hot;
  vec2 d = vec2(s, s * .22); vec3 col = vec3(texture2D(src, u + d).r, texture2D(src, u).g, texture2D(src, u - d).b);
  if (bit > .001) { // photocopied to death: threshold on a coarse, noisy luminance
    vec2 q = u + (vec2(h2(floor(u * 260.)), h2(floor(u * 260.) + 7.)) - .5) * .006; float l = dot(texture2D(src, q).rgb, vec3(.3, .55, .15)) + (h2(floor(u * 540.) + step_) - .5) * .10; float b = smoothstep(.30, .34, l); b = mix(b, 1. - b, invert); col = mix(col, vec3(b), bit); }
  col *= .955 + .045 * cos(gl_FragCoord.y * 2.0944); // fine print lines
  vec2 e = abs(u - .5); col *= step(max(e.x, e.y), .5);
  gl_FragColor = vec4(col, 1.);
}`,
    {src: {value: null}, time: {value: 0}, split: {value: 0}, glitch: {value: 0}, bit: {value: 0}, invert: {value: 0}, zoom: {value: 1}, roll: {value: 0}, shake: {value: new Vector2()}},
  );

// GPU stage for the brand film: one blend mode, a few hand-written materials,
// and a real-camera pipeline. Each output frame is the average of several
// sub-frames with jittered time (shutter), lens position (depth of field) and
// sub-pixel offset (anti-aliasing), then bloom, streaks, grade and grain.
import {
  AddEquation,
  BufferGeometry,
  CanvasTexture,
  Color,
  CustomBlending,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  LinearMipmapNearestFilter,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
  type IUniform,
  type ShaderMaterialParameters,
  type Texture,
} from 'three';
import {FILM_HEIGHT as H, FILM_WIDTH} from './cues';

export const premul: ShaderMaterialParameters = {
  transparent: true,
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
};

/** golden-angle disk */
const disk = (i: number, n: number): [number, number] => {
  const r = Math.sqrt((i + 0.5) / n);
  const a = i * 2.39996323;
  return [r * Math.cos(a), r * Math.sin(a)];
};

// ------------------------------------------------------------------ planes
// Text, UI and cards. Focus blur is solved per pixel from depth.
const TAPS = 6; // default; × sub-frames, each with the disk rotated
const planeFrag = /* glsl */ `
uniform sampler2D map; uniform vec3 tint; uniform int taps; uniform float opacity, mask, blur, spin, radius, clipX, gain, sheen;
uniform vec2 size; uniform vec4 hot; uniform float hotGain, edge, edgePos, reflY, focus, aperture;
varying vec2 vUv; varying float vZ; varying float vY;
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  if (opacity <= 0. || vUv.x > clipX + .03) discard;
  float coc = blur + aperture * abs(1. / vZ - 1. / focus) * ${H.toFixed(1)};
  if (reflY > 0.) coc += 3. + 26. * max(-vY, 0.);
  vec4 s = vec4(0.);
  // empty parts of a text plane cost one lookup, not a full blur kernel
  vec2 ts = vec2(textureSize(map, 0));
  float lod = log2(max(length(dx * ts), length(dy * ts)) + 1e-6);
  if (mask > .5 && textureLod(map, vUv, max(3., lod + log2(max(coc, 1.)) + 1.5)).a < .002) discard;
  if (coc < .9) s = textureLod(map, vUv, lod - .74);
  else {
    float g = lod + log2(max(.6, coc * .55));
    for (int i = 0; i < taps; i++) {
      float r = sqrt((float(i) + .5) / float(taps)), a = float(i) * 2.39996 + spin;
      vec2 o = coc * r * vec2(cos(a), sin(a));
      s += textureLod(map, vUv + dx * o.x + dy * o.y, g);
    }
    s /= float(taps);
  }
  vec2 p = (vUv - .5) * size;
  float px = length(dx * size) + 1e-6;
  float d = rbox(p, size * .5, radius);
  float w = px * max(1., coc);
  float cover = radius > 0. ? smoothstep(w * .5, -w * .5, d) : 1.;
  cover *= opacity * smoothstep(0., 1., (clipX - vUv.x) / (dx.x * max(1., coc) + 1e-6) + .5);
  vec3 col = mix(lin(s.rgb / max(s.a, 1e-4)), vec3(1.), mask) * tint * gain;
  col *= 1. + sheen * smoothstep(-.2, 1.2, vUv.y);
  float a = s.a * cover;
  // a hot spot (button press) and a light that runs around the window frame
  float hb = rbox((vUv - hot.xy) * size, hot.zw, hot.w);
  col += hotGain * vec3(.50, .62, 1.) * (.05 * smoothstep(px, -px, hb) + 1.5 * exp(-abs(hb) * 220.) + .13 * exp(-max(hb, 0.) * 9.));
  if (edge > 0.) {
    float ang = atan(p.y, p.x) / 6.28318 + .5;
    float run = pow(1. - fract(ang - edgePos), 5.);
    col += edge * vec3(.72, .78, 1.) * smoothstep(w * 1.6, 0., abs(d + w)) * (.12 + 3.2 * run) * (radius > 0. ? 1. : 0.);
  }
  if (reflY > 0.) { a *= reflY * exp(-max(-vY, 0.) * 1.9); }
  gl_FragColor = vec4(col * a, a);
}`;
const planeVert = /* glsl */ `
varying vec2 vUv; varying float vZ; varying float vY;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vY = w.y; vec4 v = viewMatrix * w; vZ = max(.01, -v.z); gl_Position = projectionMatrix * v; }`;

export type PlaneUniforms = Record<
  'map' | 'tint' | 'opacity' | 'mask' | 'blur' | 'spin' | 'radius' | 'clipX' | 'gain' | 'sheen' | 'size' | 'hot' | 'hotGain' | 'edge' | 'edgePos' | 'reflY' | 'focus' | 'aperture' | 'taps',
  IUniform
>;
export type Plane = Mesh<PlaneGeometry, ShaderMaterial> & {u: PlaneUniforms};

export const texture = (cv: HTMLCanvasElement): Texture => {
  const t = new CanvasTexture(cv);
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapNearestFilter; // the sub-frame jitter hides the mip step
  t.magFilter = LinearFilter;
  t.premultiplyAlpha = true;
  return t;
};

/** w × h in world units (or px in the HUD). mask = 1 treats the texture as a stencil in `tint`. */
export const plane = (map: Texture, w: number, h: number, mask = 0): Plane => {
  const u: PlaneUniforms = {
    map: {value: map},
    tint: {value: new Color(1, 1, 1)},
    opacity: {value: 1},
    mask: {value: mask},
    blur: {value: 0},
    spin: {value: 0},
    radius: {value: 0},
    clipX: {value: 2},
    gain: {value: 1},
    sheen: {value: 0},
    size: {value: new Vector2(w, h)},
    hot: {value: new Vector4(-9, -9, 0.01, 0.005)},
    hotGain: {value: 0},
    edge: {value: 0},
    edgePos: {value: 0},
    reflY: {value: 0},
    focus: {value: 1},
    aperture: {value: 0},
    taps: {value: TAPS},
  };
  const m = new Mesh(
    new PlaneGeometry(w, h),
    new ShaderMaterial({...premul, uniforms: u as unknown as Record<string, IUniform>, vertexShader: planeVert, fragmentShader: planeFrag, depthWrite: false, side: DoubleSide}),
  ) as unknown as Plane;
  m.u = u;
  return m;
};

// ------------------------------------------------------------------- metal
// Polished metal under soft boxes. Every light is a real rectangle in space and
// the reflection ray is intersected with it, so highlights slide with parallax.
export const LIGHTS = 6;
const metalFrag = /* glsl */ `
uniform vec3 lc[${LIGHTS}], lu[${LIGHTS}], lv[${LIGHTS}], lcol[${LIGHTS}];
uniform float rough, ambient, reveal; uniform vec3 base;
varying vec3 vP, vN, vO;
#ifdef TILE
varying float vLit, vId;
#endif
float h1(float n){ return fract(sin(n) * 43758.5453); }
float bx(float x, float s){ return smoothstep(1. + s, 1. - s, abs(x)); }
vec3 area(vec3 P, vec3 R, float rg){
  vec3 o = vec3(0.);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 n = cross(lu[i], lv[i]); float d = dot(R, n);
    float t = dot(lc[i] - P, n) / (abs(d) < 1e-5 ? 1e-5 : d);
    if (t <= 0.) continue;
    vec3 h = P + R * t - lc[i];
    float hu = dot(lu[i], lu[i]), hv = dot(lv[i], lv[i]);
    float x = dot(h, lu[i]) / hu, y = dot(h, lv[i]) / hv, tu = t / sqrt(hu), tv = t / sqrt(hv);
    float su = rg * tu, sv = rg * tv, wu = (rg * 5. + .25) * tu, wv = (rg * 5. + .25) * tv; // tight lobe + wide sheen
    o += lcol[i] * (bx(x, su) * bx(y, sv) / ((1. + su) * (1. + sv)) + .22 * bx(x, wu) * bx(y, wv) / ((1. + wu) * (1. + wv)));
  }
  return o;
}
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  if (dot(N, V) < 0.) N = -N;
  float nv = max(dot(N, V), 0.);
  vec3 R = reflect(-V, N);
  float fr = pow(1. - nv, 5.);
  // dark studio with a soft overhead gradient; reflections bend with position so flat faces never go flat
  vec3 Q = normalize(R + vP * vec3(.16, .22, 0.));
  float sky = smoothstep(-.25, .75, Q.y + .35 * Q.x);
  vec3 env = ambient * (vec3(.012, .014, .024) + vec3(.62, .68, .95) * sky * sky + vec3(.10, .14, .42) * smoothstep(.1, .9, -Q.x) * .5);
  vec3 spec = area(vP, R, rough) + env;
#ifdef TILE
  // glass card: dark lacquer, lines of code that light up on the lit face
  vec3 F = vec3(.05) + .95 * fr;
  vec3 col = spec * F * 1.5;
  if (abs(N.z) > -1. && abs(vO.z) > .0) {
    vec2 q = vO.xy / vec2(.46, .30);
    float side = step(0., vO.z);
    float row = floor((q.y * .5 + .5) * 9.), fy = fract((q.y * .5 + .5) * 9.);
    float k = vId * 17.3 + row * 3.1 + side * 91.;
    float x0 = -.82 + .16 * floor(h1(k + 2.) * 3.), len = .25 + 1.1 * h1(k);
    float on = step(.18, h1(k + 5.)) * step(.5, row) * step(row, 7.5);
    float bar = smoothstep(.02, .06, q.x - x0) * smoothstep(.02, .06, min(x0 + len, .84) - q.x) * smoothstep(.22, .3, fy) * smoothstep(.22, .3, 1. - fy);
    vec3 hue = mix(vec3(.38, .47, 1.), vec3(.86, .89, 1.), h1(k + 7.));
    float face = smoothstep(.034, .036, abs(vO.z));
    col += bar * on * hue * face * mix(.02, 1.5, vLit);
    col += face * vLit * vec3(.010, .015, .055) * (1.3 - q.y);
  }
#else
  vec3 F = mix(base, vec3(1.), fr);
  vec3 col = spec * F;
  col *= mix(.35, 1., smoothstep(-.5, .35, vO.z + .4));
#endif
  gl_FragColor = vec4(col * reveal, reveal);
}`;
const metalVert = /* glsl */ `
varying vec3 vP, vN, vO;
#ifdef TILE
attribute vec2 info; varying float vLit, vId;
#endif
void main(){
  vec4 p = vec4(position, 1.); vec3 n = normal; vO = position;
#ifdef TILE
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n; vLit = info.x; vId = info.y;
#endif
  vec4 w = modelMatrix * p; vP = w.xyz; vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** soft box: centre, half-width axis, half-height axis, colour × power */
export type Light = {c: [number, number, number]; u: [number, number, number]; v: [number, number, number]; rgb: [number, number, number]; power: number};

export const metal = (tile = false) => {
  const v3 = () => Array.from({length: LIGHTS}, () => new Vector3());
  const u = {
    lc: {value: v3()},
    lu: {value: v3()},
    lv: {value: v3()},
    lcol: {value: v3()},
    rough: {value: 0.12},
    ambient: {value: 0.2},
    reveal: {value: 1},
    base: {value: new Color(0.86, 0.88, 0.95)},
  };
  const m = new ShaderMaterial({...premul, uniforms: u, vertexShader: metalVert, fragmentShader: metalFrag, defines: tile ? {TILE: 1} : {}});
  const light = (ls: Light[]) => {
    for (let i = 0; i < LIGHTS; i++) {
      const l = ls[i];
      if (!l) {
        u.lcol.value[i].set(0, 0, 0);
        u.lu.value[i].set(1, 0, 0);
        u.lv.value[i].set(0, 1, 0);
        continue;
      }
      u.lc.value[i].set(...l.c);
      u.lu.value[i].set(...l.u);
      u.lv.value[i].set(...l.v);
      u.lcol.value[i].set(...l.rgb).multiplyScalar(l.power);
    }
  };
  return {material: m, u, light};
};

// ------------------------------------------------------------------- crowd
// One vertex = one user. Position is a pure function of time.
export const crowdMaterial = () =>
  new ShaderMaterial({
    ...premul,
    depthWrite: false,
    uniforms: {T: {value: 0}, focus: {value: 6}, aperture: {value: 0.004}, dim: {value: 1}, weight: {value: 1}},
    vertexShader: /* glsl */ `
attribute vec4 seed; attribute vec2 gauss;
uniform float T, focus, aperture, dim, weight;
varying vec3 vC; varying float vS;
float io(float x){ x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
void main(){
  bool first = seed.w < 0.;
  float sw = abs(seed.w);
  // burst outwards into a slow spiral
  float e = 1. - pow(2., -9. * clamp((T - 1.5 - seed.z * .5) / 1.9, 0., 1.));
  float r = 5.6 * pow(seed.x, .62) + .15;
  float arm = floor(seed.y * 2.) * 3.14159 + gauss.x * (seed.x < .8 ? .62 : 2.6) / (.35 + r * .16);
  float a = arm + 2.1 * log(r + .25) - (T - 1.5) * (.9 / (.5 + r * .42));
  vec3 g = vec3(cos(a) * r, gauss.y * (.07 + .62 * exp(-r * r * .9)) + .05 * sin(r * 2.2 - T * 1.7 + a), sin(a) * r);
  vec3 p = g * e;
  // …then every light finds its place in the mark
  float c = io((T - 3.55 - (.72 * (position.x / 3. + .5) + .28 * sw) * 1.15) / 1.25);
  float tw = c * (1. - c) * 4.;
  vec3 q = mix(p, position, c);
  float an = tw * (1.2 + sw * .8); q.xz = mat2(cos(an), -sin(an), sin(an), cos(an)) * q.xz;
  // after the hit, a breath of dust
  float o = max(T - 6., 0.);
  vec3 dir = normalize(position + vec3(sin(sw * 91.), cos(sw * 57.), 1.6 * sin(sw * 33.)) * .9);
  q += dir * (1. - exp(-o * 2.2)) * (.25 + 2.8 * sw * sw);
  if (first) q = mix(vec3(0.), q, io((T - 3.) / 2.5));
  vec4 v = viewMatrix * vec4(q, 1.);
  gl_Position = projectionMatrix * v;
  float z = max(-v.z, .05);
  float px = ${H.toFixed(1)} * projectionMatrix[1][1] * .5 / z;
  float coc = aperture * abs(1. / z - 1. / focus) * px * z * 2.;
  float big = step(.985, fract(sw * 7.77));
  float core = max(1.2, .0062 * px * (first ? 5. : .7 + .9 * fract(sw * 3.7) + 1.2 * big));
  float d = min(core + coc, 90.);
  gl_PointSize = d;
  float born = first ? smoothstep(.0, .5, T) : smoothstep(0., .2, T - 1.5 - seed.z * .5);
  float twinkle = .7 + .6 * pow(.5 + .5 * sin(T * (3. + 9. * sw) + sw * 300.), 4.) * (1. + 5. * big);
  float I = (first ? 9. : mix(.95, .40, c) * (1. + 1.6 * exp(-r * 1.3) * (1. - c)) + 1.2 * tw * sw * sw) * core * core / (d * d) * twinkle * born;
  if (o > 0.) I *= exp(-o * (first ? 9. : 2.4)) * (sw > .965 ? 1. + 7. * smoothstep(0., .3, o) : exp(-o * 9.));
  float hue = clamp(mix(r / 5.6, .5 - position.y * .42, c), 0., 1.);
  vC = mix(vec3(1., .96, .92), mix(vec3(.50, .56, 1.), vec3(.09, .18, 1.), hue), smoothstep(.05, .5, hue * .85 + .15 * sw)) * I * dim * weight;
  vS = d;
  if (z < .12 || I <= 0.) gl_Position = vec4(9., 9., 9., 1.);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vC; varying float vS;
void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 1. - min(1., 2.4 / vS), r); gl_FragColor = vec4(vC * a, 0.); }`,
  });

// -------------------------------------------------------------------- post
const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const pass = (frag: string, uniforms: Record<string, IUniform>, p: ShaderMaterialParameters = {}) =>
  new ShaderMaterial({uniforms, vertexShader: quadVert, fragmentShader: `varying vec2 vUv;\n${frag}`, depthTest: false, depthWrite: false, ...p});

export type Look = {
  /** backdrop glow: centre in screen uv, radius, colour (linear), haze amount */
  glow: {x: number; y: number; r: number; rgb: [number, number, number]; haze: number};
  exposure: number;
  bloom: number;
  streak: number;
  flash: number;
  fade: number; // 0 = black
  /** radial smear + split, 0..1, for hits */
  hit: number;
};
export const LOOK: Look = {glow: {x: 0.5, y: 0.5, r: 0.6, rgb: [0, 0, 0], haze: 0.5}, exposure: 1, bloom: 1, streak: 0, flash: 0, fade: 1, hit: 0};

export type Shot = {
  scene: Scene;
  hud?: Scene;
  camera: PerspectiveCamera;
  samples: number;
  /** lens radius (world units) for geometry; planes use their own aperture */
  lens?: number;
  /** distance to the plane of focus */
  focus?: number;
  look: Look;
};

const MIPS = 6;

/** `finish` is an optional last pass over the graded picture (display-space, reads `src`) */
export const createStage = (canvas: HTMLCanvasElement, W = FILM_WIDTH, finish?: ShaderMaterial) => {
  const renderer = new WebGLRenderer({canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.autoClear = false;
  renderer.outputColorSpace = LinearSRGBColorSpace; // the grade pass encodes sRGB itself
  renderer.setClearColor(0x000000, 0);

  const rt = (w: number, h: number, depthBuffer = false) => new WebGLRenderTarget(w, h, {type: HalfFloatType, depthBuffer, minFilter: LinearFilter, magFilter: LinearFilter});
  const sub = rt(W, H, true);
  const acc = rt(W, H);
  const mips = Array.from({length: MIPS}, (_, i) => rt(W >> (i + 1), H >> (i + 1)));
  const ups = mips.map((m) => rt(m.width, m.height));
  const graded = finish && rt(W, H);
  const streakA = rt(W >> 3, H >> 3);
  const streakB = rt(W >> 3, H >> 3);

  const quadScene = new Scene();
  const quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh<BufferGeometry, ShaderMaterial>(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  const run = (m: ShaderMaterial, target: WebGLRenderTarget | null) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };

  const add = pass(`uniform sampler2D src; uniform float w; void main(){ gl_FragColor = texture2D(src, vUv) * w; }`, {src: {value: sub.texture}, w: {value: 1}}, {
    ...premul,
    blendDst: OneFactor,
  });
  const down = pass(
    `uniform sampler2D src; uniform vec2 px; uniform float knee;
     vec3 t(vec2 o){ vec3 c = texture2D(src, vUv + o * px).rgb; if (knee > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.55, 1.6, l) * .9 + .1; c = min(c, vec3(14.)); } return c; }
     void main(){ gl_FragColor = vec4(.25 * t(vec2(0.)) + .1875 * (t(vec2(1.)) + t(vec2(-1.)) + t(vec2(1., -1.)) + t(vec2(-1., 1.))), 1.); }`,
    {src: {value: null}, px: {value: new Vector2()}, knee: {value: 0}},
  );
  const up = pass(
    `uniform sampler2D src, prev; uniform vec2 px; uniform float mixUp;
     void main(){ vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); c += w * texture2D(prev, vUv + vec2(x, y) * px).rgb; }
       gl_FragColor = vec4(texture2D(src, vUv).rgb + c / 16. * mixUp, 1.); }`,
    {src: {value: null}, prev: {value: null}, px: {value: new Vector2()}, mixUp: {value: 1}},
  );
  const smear = pass(
    `uniform sampler2D src; uniform float step_; void main(){ vec3 c = vec3(0.); float s = 0.; for (int i = -9; i <= 9; i++) for (int j = -1; j <= 1; j++) { float w = exp(-float(i * i) / 34.) * (j == 0 ? 2. : 1.); c += w * texture2D(src, vUv + vec2(float(i) * step_, float(j) * .012)).rgb; s += w; } gl_FragColor = vec4(c / s, 1.); }`,
    {src: {value: null}, step_: {value: 0}},
  );
  const fog = pass(
    `uniform float time;
     float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
     float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
     float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.; a *= .5; } return s; }
     void main(){ vec2 p = vUv * vec2(${(W / H).toFixed(5)}, 1.); gl_FragColor = vec4(fbm(p * 2.6 + vec2(time * .05, -time * .03) + fbm(p * 3. - time * .04))); }`,
    {time: {value: 0}},
  );
  const fogRT = rt(W >> 2, H >> 2);
  const grade = pass(
    `uniform sampler2D src, bloomT, streakT; uniform sampler2D fogT; uniform float time, exposure, bloom, streak, flash, fade, hit, haze, glowR; uniform vec2 glowP; uniform vec3 glowC;
     float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
     vec3 shoulder(vec3 x){ return mix(x, .72 + .28 * tanh((x - .72) / .28), step(.72, x)); }
     void main(){
       vec2 c = vUv - .5; vec2 as = vec2(${(W / H).toFixed(5)}, 1.);
       vec4 s;
       if (hit > .001) { s = vec4(0.); for (int i = 0; i < 8; i++) { float k = 1. - hit * .055 * float(i) / 7.; vec4 a = texture2D(src, .5 + c * k), b = texture2D(src, .5 + c * (k - hit * .006)); s += vec4(b.r, a.g, texture2D(src, .5 + c * (k + hit * .006)).b, a.a); } s /= 8.; }
       else s = texture2D(src, vUv);
       vec2 g = (vUv - glowP) * as; float d = length(g) / glowR;
       float fog = mix(1., .25 + 1.5 * texture2D(fogT, vUv).r, haze);
       vec3 col = s.rgb + glowC * exp(-d * d * 2.2) * fog * (1. - clamp(s.a, 0., 1.));
       col += texture2D(bloomT, vUv).rgb * bloom + max(texture2D(streakT, vUv).rgb - .12, 0.) * vec3(.45, .6, 1.) * streak * .22;
       col = col * exposure + flash * vec3(.80, .87, 1.) * exp(-dot(c * as, c * as) * 3.2);
       col *= 1. - .42 * smoothstep(.35, 1.05, length(c * as * vec2(.86, 1.)));
       col = shoulder(max(col, 0.)) * fade;
       col = mix(12.92 * col, 1.055 * pow(max(col, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, col));
       col = max(col, 0.); float n = h2(gl_FragCoord.xy + fract(time * 7.13) * 311.) + h2(gl_FragCoord.yx + fract(time * 3.77) * 173.) - 1.;
       float l = dot(col, vec3(.3, .6, .1));
       col += n * (.004 + .018 * sqrt(max(l, 0.)) * (1. - l)) * step(.0001, fade);
       gl_FragColor = vec4(col, 1.);
     }`,
    Object.fromEntries(
      ['src', 'bloomT', 'streakT', 'fogT', 'time', 'exposure', 'bloom', 'streak', 'flash', 'fade', 'hit', 'haze', 'glowR', 'glowP', 'glowC'].map((k) => [
        k,
        {value: k === 'glowP' ? new Vector2() : k === 'glowC' ? new Vector3() : 0} as IUniform,
      ]),
    ),
  );

  const hudCam = new OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10);
  hudCam.position.z = 5;
  const right = new Vector3();
  const upv = new Vector3();
  const fwd = new Vector3();
  const home = new Vector3();
  const homeQ = new Matrix4();

  /** shot(t) poses the scene for one instant; called once per sub-frame */
  const render = (shotAt: (t: number) => Shot, t: number, frameLen: number) => {
    const n = shotAt(t).samples;
    renderer.setRenderTarget(acc);
    renderer.clear();
    add.uniforms.w.value = 1 / n;
    let shot = shotAt(t);
    for (let i = 0; i < n; i++) {
      shot = shotAt(t + ((i + 0.5) / n) * 0.5 * frameLen); // 180° shutter
      const {camera, scene, hud, lens = 0, focus = 1} = shot;
      const spin = (i / n) * Math.PI * 2 * 7;
      for (const s of [scene, hud]) s?.traverse((o) => (o as Plane).u?.spin && ((o as Plane).u.spin.value = spin));
      // sub-pixel offset: R2 low-discrepancy sequence
      const jx = ((0.5 + (i + 1) * 0.7548776662) % 1) - 0.5;
      const jy = ((0.5 + (i + 1) * 0.569840291) % 1) - 0.5;
      camera.setViewOffset(W, H, jx, jy, W, H);
      hudCam.setViewOffset(W, H, jx * 0.6, jy * 0.6, W, H);
      if (lens > 0) {
        // move the lens, keep the focal plane fixed
        const [lx, ly] = disk((i * 7) % n, n);
        camera.updateMatrixWorld();
        homeQ.copy(camera.matrixWorld);
        homeQ.extractBasis(right, upv, fwd);
        home.copy(camera.position);
        const target = home.clone().addScaledVector(fwd, -focus);
        camera.position.addScaledVector(right, lx * lens).addScaledVector(upv, ly * lens);
        camera.up.copy(upv);
        camera.lookAt(target);
      }
      camera.updateMatrixWorld();
      renderer.setRenderTarget(sub);
      renderer.clear();
      renderer.render(scene, camera);
      if (hud) renderer.render(hud, hudCam);
      run(add, acc);
    }
    // bloom pyramid
    let src: Texture = acc.texture;
    let sw = W;
    let sh = H;
    mips.forEach((m, i) => {
      down.uniforms.src.value = src;
      down.uniforms.px.value.set(1 / sw, 1 / sh);
      down.uniforms.knee.value = i === 0 ? 1 : 0;
      run(down, m);
      src = m.texture;
      sw = m.width;
      sh = m.height;
    });
    let prev = mips[MIPS - 1];
    for (let i = MIPS - 2; i >= 0; i--) {
      up.uniforms.src.value = mips[i].texture;
      up.uniforms.prev.value = prev.texture;
      up.uniforms.px.value.set(1 / prev.width, 1 / prev.height);
      run(up, ups[i]);
      prev = ups[i];
    }
    const L = shot.look;
    if (L.streak > 0) {
      smear.uniforms.src.value = ups[4].texture;
      smear.uniforms.step_.value = 3 / streakA.width;
      run(smear, streakA);
      smear.uniforms.src.value = streakA.texture;
      smear.uniforms.step_.value = 14 / streakA.width;
      run(smear, streakB);
    }
    fog.uniforms.time.value = t;
    run(fog, fogRT);
    const g = grade.uniforms;
    g.fogT.value = fogRT.texture;
    g.src.value = acc.texture;
    g.bloomT.value = ups[0].texture;
    g.streakT.value = streakB.texture;
    g.time.value = t;
    g.exposure.value = L.exposure;
    g.bloom.value = L.bloom * 0.055;
    g.streak.value = L.streak;
    g.flash.value = L.flash;
    g.fade.value = L.fade;
    g.hit.value = L.hit;
    g.haze.value = L.glow.haze;
    g.glowR.value = L.glow.r;
    g.glowP.value.set(L.glow.x, L.glow.y);
    g.glowC.value.set(...L.glow.rgb);
    run(grade, graded ?? null);
    if (finish) {
      finish.uniforms.src.value = graded!.texture;
      run(finish, null);
    }
  };
  return {renderer, render};
};

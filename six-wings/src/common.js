import * as THREE from 'three';

export const DEG = Math.PI / 180, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, x) => a + (b - a) * x;
export const sat = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const k = sat(a, b, x); return k * k * (3 - 2 * k); };
export const bump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// monotone cubic through [t, value | values[]] keys: smooth, never overshoots a key
export function track(keys) {
  const n = keys.length, T = keys.map(k => k[0]), scalar = !Array.isArray(keys[0][1]);
  const V = keys.map(k => scalar ? [k[1]] : k[1]), m = V[0].length;
  const S = V.map(() => new Float64Array(m));
  for (let c = 0; c < m; c++) for (let i = 1; i < n - 1; i++) {
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i];
    const d0 = (V[i][c] - V[i - 1][c]) / h0, d1 = (V[i + 1][c] - V[i][c]) / h1;
    if (d0 * d1 > 0) S[i][c] = 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  }
  return (t, out = new Array(m)) => {
    let i = 0;
    if (t <= T[0]) { for (let c = 0; c < m; c++) out[c] = V[0][c]; return scalar ? out[0] : out; }
    if (t >= T[n - 1]) { for (let c = 0; c < m; c++) out[c] = V[n - 1][c]; return scalar ? out[0] : out; }
    while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], x = (t - T[i]) / h, x2 = x * x, x3 = x2 * x;
    const a = 2 * x3 - 3 * x2 + 1, b = x3 - 2 * x2 + x, c1 = -2 * x3 + 3 * x2, d = x3 - x2;
    for (let c = 0; c < m; c++) out[c] = a * V[i][c] + b * h * S[i][c] + c1 * V[i + 1][c] + d * h * S[i + 1][c];
    return scalar ? out[0] : out;
  };
}

// linear-space GLSL colour from a hex string
export const C = hex => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

// order in which the camera passes the lands
export const SAND = 0, WATER = 1, ICE = 2, FIRE = 3, LEAF = 4, STONE = 5;
export const landAz = k => (30 + 60 * k) * DEG;            // azimuth of a land's middle, x = sin, z = cos

/* ---------- noise textures (tiling) ---------- */
const grad = (seed, n, dim) => { const r = rng(seed), g = new Float32Array(n ** dim * dim); for (let i = 0; i < g.length; i += dim) { let l = 0; for (let d = 0; d < dim; d++) { g[i + d] = r() * 2 - 1; l += g[i + d] ** 2; } l = Math.sqrt(l) || 1; for (let d = 0; d < dim; d++) g[i + d] /= l; } return g; };
const fade = x => x * x * x * (x * (x * 6 - 15) + 10);
function perlin2(g, n, x, y) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fade(fx), v = fade(fy);
  const d = (i, j) => { const k = (((Y + j) % n) * n + (X + i) % n) * 2; return g[k] * (fx - i) + g[k + 1] * (fy - j); };
  return lerp(lerp(d(0, 0), d(1, 0), u), lerp(d(0, 1), d(1, 1), u), v);
}
function perlin3(g, n, x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), w = fade(fz);
  const d = (i, j, l) => { const k = ((((Z + l) % n) * n + (Y + j) % n) * n + (X + i) % n) * 3; return g[k] * (fx - i) + g[k + 1] * (fy - j) + g[k + 2] * (fz - l); };
  return lerp(lerp(lerp(d(0, 0, 0), d(1, 0, 0), u), lerp(d(0, 1, 0), d(1, 1, 0), u), v), lerp(lerp(d(0, 0, 1), d(1, 0, 1), u), lerp(d(0, 1, 1), d(1, 1, 1), u), v), w);
}
export function makeNoise2(N = 512) {
  const out = new Uint16Array(N * N * 4), H = THREE.DataUtils.toHalfFloat;
  const G = [8, 16, 32, 64, 128].map((n, i) => [grad(11 + i, n, 2), n]);
  const cell = 20, rp = rng(5), P = new Float32Array(cell * cell * 2).map(() => rp()), rw = rng(9);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let f = 0, a = 0.5; for (const [g, n] of G) { f += a * perlin2(g, n, x / N * n, y / N * n); a *= 0.5; }
    const cx = x / N * cell, cy = y / N * cell, ix = Math.floor(cx), iy = Math.floor(cy); let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (((iy + j + cell) % cell) * cell + (ix + i + cell) % cell) * 2, dx = ix + i + P[k] - cx, dy = iy + j + P[k + 1] - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const o = (y * N + x) * 4;
    out[o] = H(clamp(f * 1.05 + 0.5)); out[o + 1] = H(1 - Math.min(1, d1)); out[o + 2] = H(Math.min(1, d2 - d1)); out[o + 3] = H(rw());
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export function makeNoise3(N = 64) {
  const out = new Uint8Array(N * N * N * 2), G = [4, 8, 16, 32].map((n, i) => [grad(31 + i, n, 3), n]);
  const W = [6, 12].map((c, i) => { const r = rng(71 + i); return [new Float32Array(c * c * c * 3).map(() => r()), c]; });
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    let f = 0, a = 0.5; for (const [g, n] of G) { f += a * perlin3(g, n, x / N * n, y / N * n, z / N * n); a *= 0.5; }
    let w = 0, b = 0.65;
    for (const [P, c] of W) {
      const cx = x / N * c, cy = y / N * c, cz = z / N * c, ix = cx | 0, iy = cy | 0, iz = cz | 0; let m = 9;
      for (let l = -1; l <= 1; l++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = ((((iz + l + c) % c) * c + (iy + j + c) % c) * c + (ix + i + c) % c) * 3, dx = ix + i + P[k] - cx, dy = iy + j + P[k + 1] - cy, dz = iz + l + P[k + 2] - cz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d;
      }
      w += b * (1 - Math.min(1, Math.sqrt(m))); b = 0.35;
    }
    out[o] = clamp(f * 1.15 + 0.5) * 255; out[o + 1] = clamp(w) * 255;
  }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

/* ---------- uniforms every material shares ---------- */
const v3 = () => new THREE.Vector3();
export const U = {
  uT: { value: 0 }, uDusk: { value: 0 }, uSunDir: { value: v3() }, uSunCol: { value: v3() }, uAmbUp: { value: v3() }, uAmbDn: { value: v3() },
  uCloudT: { value: 0 }, uHole: { value: 0 }, uTear: { value: 0 }, uHorizonFlash: { value: 0 },
  uPl: { value: v3() }, uBack: { value: v3() }, uGlowPos: { value: v3() }, uGlowCol: { value: v3() },
  uLandR: { value: new Float32Array(6) }, uCrack: { value: 0 }, uCrackGlow: { value: 0 }, uWipe: { value: 0 }, uShockR: { value: 0 }, uShockA: { value: 0 }, uAnswer: { value: new Float32Array(6) },
  uWallR: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 },
  tN: { value: null }, tN3: { value: null }, tDepth: { value: null }, tScene: { value: null }, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() },
  tPath: { value: null }, uProj: { value: new THREE.Vector2(0.1, 6000) },
};

export const GLSL = /* glsl */`
precision highp float; precision highp sampler3D;
uniform float uT, uDusk, uCloudT, uHole, uTear, uHorizonFlash, uCrack, uCrackGlow, uWipe, uShockR, uShockA, uWallR, uPx;
uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbDn, uPl, uBack, uGlowPos, uGlowCol; uniform float uLandR[6]; uniform float uAnswer[6];
uniform vec2 uRes, uProj; uniform sampler2D tN, tDepth, tScene, tShadow, tPath; uniform sampler3D tN3; uniform mat4 uShadowM;
#define PI 3.14159265
#define TAU 6.2831853
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float ss(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);} // edges may run either way
float hash(float n){return fract(sin(n*127.1)*43758.5453);} float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec4 n2(vec2 p){return texture(tN,p);} vec4 n2l(vec2 p){return textureLod(tN,p,0.);}
const vec3 ECOL[6]=vec3[6](${C('#f2b84b')},${C('#1f9fe8')},${C('#a5ecff')},${C('#ff7a1c')},${C('#ff8fc0')},${C('#9d5cff')});
// the sky without clouds; everything far away fades into its horizon, so there is never a seam
vec3 skyBase(vec3 d){
  float h=max(d.y,0.), s=max(dot(normalize(vec3(d.x,max(d.y,0.),d.z)),uSunDir),0.);
  vec3 day=mix(${C('#c9e0f2')},${C('#3b82d4')},ss(-.05,.62,h)); day=mix(day,${C('#eaf3fa')},exp(-h*11.)*.75);
  day+=vec3(1.,.95,.85)*(pow(s,350.)*3.+pow(s,14.)*.13);
  float az=max(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz+1e-5)),0.);
  vec3 low=mix(${C('#b24a72')},${C('#ff8a34')},pow(az,1.6)*.9+.08);
  vec3 dsk=mix(low,${C('#70358f')},ss(0.,.22,h)); dsk=mix(dsk,${C('#33238a')},ss(.12,.42,h)); dsk=mix(dsk,${C('#1c1552')},ss(.35,.95,h));
  dsk+=${C('#ffb35a')}*(pow(s,6.)*.28+pow(s,40.)*.7)+vec3(1.,.8,.5)*pow(s,900.)*9.;
  return mix(day,dsk,uDusk);
}
vec3 mirror(vec3 d){vec3 c=skyBase(d);return c/(1.+max(c.r,max(c.g,c.b))*.55);} // the sky as things reflect it, without the glare of the sun
vec3 horizon(vec3 d){return skyBase(normalize(vec3(d.x,.012,d.z)));}
vec3 aerial(vec3 c,vec3 w){
  vec3 d=w-cameraPosition; float r=length(d); float f=1.-exp(-pow(r*mix(.00095,.00060,uDusk),1.35));
  return mix(c,horizon(d/r),sat(f));
}
vec3 amb(vec3 n){return mix(uAmbDn,uAmbUp,n.y*.5+.5);}
vec3 glow(vec3 w,vec3 n){vec3 d=uGlowPos-w;float r2=dot(d,d);return uGlowCol*(dot(n,d/sqrt(r2))*.5+.5)/(1.+r2*.004);}
// one lighting model for all solid things: wrapped sun, sky, a rim and the light of the wings
vec3 lit(vec3 alb,vec3 n,vec3 v,vec3 w,float gloss,float wrap){
  float nl=sat((dot(n,uSunDir)+wrap)/(1.+wrap)); vec3 h=normalize(v+uSunDir);
  vec3 c=alb*(uSunCol*nl+amb(n)+glow(w,n)); float f=pow(1.-sat(dot(n,v)),4.);
  c+=uSunCol*pow(sat(dot(n,h)),mix(8.,220.,gloss))*gloss*1.6*nl; c+=mirror(reflect(-v,n))*f*(.12+.6*gloss);
  return c;
}
vec3 fire(float x){ // 0 edge .. 1 core: deep red, orange, bright yellow-orange, never white
  vec3 c=mix(${C('#6a0d02')},${C('#e8330a')},ss(0.,.3,x)); c=mix(c*1.1,${C('#ff6a0e')}*1.7,ss(.22,.58,x)); return mix(c,${C('#ffb92e')}*2.3,ss(.62,1.,x));
}
float linZ(float d){float n=uProj.x,f=uProj.y;return n*f/(f-d*(f-n));}
float sceneZ(vec2 uv){return linZ(textureLod(tDepth,uv,0.).r);}
/* ---- where a land is: borders, front and the wind that wipes it away ---- */
float warpAz(vec2 p){float r=length(p)+1e-3;return atan(p.x,p.y)+(textureLod(tN,p*.0021,0.).r-.5)*.34*ss(8.,120.,r)+(textureLod(tN,p*.017,0.).r-.5)*min(.5,5./r)+(textureLod(tN,p*.09,0.).r-.5)*min(.5,1.3/r);}
// x: land, y: distance in studs to the nearest border
vec2 sector(vec2 p){float a=mod(warpAz(p)+TAU,TAU)/TAU*6.;float k=floor(a),f=a-k;return vec2(mod(k,6.),min(f,1.-f)*TAU/6.*length(p));}
float ragged(vec2 p){float r=length(p);vec2 d=p/max(r,1e-3);return (textureLod(tN,d*.35+r*.0007,0.).r-.5)*1.1+(textureLod(tN,p*.011,0.).r-.5)*.5;}
float frontOf(float R,vec2 p){return R*(1.+ragged(p)*.55);}
float innerR(vec2 p){return 6.5+(textureLod(tN,p*.06,0.).r-.5)*7.;}
float wipeR(vec2 p){return uWipe*(1.+ragged(p)*.10);}
float isLand(vec2 p,float k){float r=length(p);return step(r,frontOf(uLandR[int(k)],p))*step(innerR(p),r)*step(wipeR(p),r);}
// what the wall of wind has reached rides along in it
vec3 ride(vec3 p,float k){float L=length(p.xz),R=uWallR*(.74+.26*k);if(R>L){p.y+=(R-L)*.05*k;p.xz*=R/max(L,1.);}return p;}
float rideS(vec3 p){return uWallR>0.?(1.+min(uWallR,1200.)*.002)*ss(15.4,15.0,uT):1.;}
/* ---- baked paths of the film: row 0 player, 1 back, 2..7 wing tips ---- */
vec3 pathAt(int row,float t){float x=clamp(t/18.5,0.,1.)*1023.;int i=int(x);return mix(texelFetch(tPath,ivec2(i,row),0).xyz,texelFetch(tPath,ivec2(min(i+1,1023),row),0).xyz,fract(x));}
`;
// a material whose shaders start with the shared chunk and whose uniforms include the shared ones
export function mat(o) {
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, ...o, uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: GLSL + o.vertexShader, fragmentShader: GLSL + o.fragmentShader });
  return m;
}
// premultiplied: alpha 0 adds light, alpha 1 covers; both mix in one pass without sorting trouble
export const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
export const quadGeo = new THREE.PlaneGeometry(2, 2);
export const add = (scene, geo, material, order = 0) => { const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

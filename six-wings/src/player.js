import * as THREE from 'three';
import { DEG, C, U, mat, clamp, bump } from './common.js';
import { playerPos, poseAt, planted, kneeling } from './timeline.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ARM = V(.78, -.62, 0).normalize(), LEG = V(.1, -1, 0).normalize(), mir = v => V(-v.x, v.y, v.z);
const LA = [.92, .85], LL = [1.18, 1.14];
const J = {}; // joints of the bind pose
J.hips = V(0, 2.72, 0); J.spine = V(0, 3.0, .02); J.chest = V(0, 3.42, .03); J.head = V(0, 4.3, 0);
for (const [s, f] of [['R', v => v], ['L', mir]]) {
  J['ua' + s] = f(V(.55, 4.0, .04)); J['fa' + s] = J['ua' + s].clone().addScaledVector(f(ARM), LA[0]); J['ha' + s] = J['fa' + s].clone().addScaledVector(f(ARM), LA[1]);
  J['th' + s] = f(V(.25, 2.6, 0)); J['sh' + s] = J['th' + s].clone().addScaledVector(f(LEG), LL[0]); J['ft' + s] = J['sh' + s].clone().addScaledVector(f(LEG), LL[1]);
}
const NAMES = ['hips', 'spine', 'chest', 'head', 'uaR', 'faR', 'uaL', 'faL', 'thR', 'shR', 'ftR', 'thL', 'shL', 'ftL'];
const PARENT = { spine: 'hips', chest: 'spine', head: 'chest', uaR: 'chest', faR: 'uaR', uaL: 'chest', faL: 'uaL', thR: 'hips', shR: 'thR', ftR: 'shR', thL: 'hips', shL: 'thL', ftL: 'shL' };
const B = {}; NAMES.forEach(n => { B[n] = new THREE.Bone(); });
NAMES.forEach(n => { const p = PARENT[n]; if (p) { B[p].add(B[n]); B[n].position.copy(J[n]).sub(J[p]); } else B[n].position.copy(J[n]); });

// materials: 0 jacket 1 trousers 2 boots and gloves 3 skin 4 hair 5 scarf 6 trim
function shape() {
  const P = []; const cap = (bone, col, a, b, ra, rb, fz = 1) => P.push({ bone: NAMES.indexOf(bone), col, a, d: b.clone().sub(a), ra, rb, fz, l2: a.distanceToSquared(b) || 1e-6 });
  cap('hips', 1, V(-.13, 2.68, .01), V(.13, 2.68, .01), .33, .33, 1.15); cap('spine', 0, V(-.06, 2.98, .0), V(.06, 3.3, .0), .35, .37, 1.22);
  cap('hips', 6, V(-.12, 2.82, .01), V(.12, 2.82, .01), .335, .335, 1.12);
  cap('chest', 0, V(-.24, 3.68, .03), V(.24, 3.68, .03), .4, .4, 1.22); cap('chest', 0, V(-.42, 3.97, .05), V(.42, 3.97, .05), .23, .23);
  cap('chest', 5, V(-.14, 4.2, -.1), V(.14, 4.2, -.1), .17, .17); cap('chest', 5, V(-.16, 4.23, .1), V(.16, 4.23, .1), .18, .18);
  cap('head', 3, V(0, 4.2, .02), V(0, 4.5, 0), .15, .16); cap('head', 3, V(0, 4.76, .02), V(0, 4.8, .02), .35, .36); cap('head', 3, V(0, 4.55, -.1), V(0, 4.62, -.08), .22, .27);
  cap('head', 3, V(0, 4.67, -.36), V(0, 4.62, -.4), .03, .045);
  cap('head', 4, V(0, 4.9, .1), V(0, 4.86, .12), .37, .37);
  const spikes = [[0, .5, -.3, .1, .30, -.36], [.18, .5, -.22, .34, .34, -.38], [-.2, .48, -.22, -.40, .26, -.30], [.1, .55, .02, .18, .74, .22], [-.14, .56, .05, -.22, .74, .32], [.26, .4, .12, .46, .30, .34], [-.27, .4, .12, -.47, .26, .36], [0, .5, .25, .04, .74, .56], [.2, .32, .34, .36, .38, .72], [-.2, .3, .34, -.34, .28, .74], [0, .12, .38, .02, .02, .66], [.24, .05, .24, .34, -.14, .4], [-.24, .05, .24, -.36, -.12, .42]];
  for (const s of spikes) cap('head', 4, V(s[0], 4.42 + s[1], s[2]), V(s[3], 4.42 + s[4], s[5]), .15, .03);
  for (const [s, f] of [['R', v => v], ['L', mir]]) {
    const at = (a, b, x) => J[a + s].clone().lerp(J[b + s], x);
    cap('ua' + s, 0, at('ua', 'fa', 0), at('ua', 'fa', 1), .235, .185); cap('fa' + s, 0, at('fa', 'ha', 0), at('fa', 'ha', .5), .185, .19);
    cap('fa' + s, 6, at('fa', 'ha', .5), at('fa', 'ha', .56), .2, .2); cap('fa' + s, 2, at('fa', 'ha', .6), at('fa', 'ha', 1.0), .165, .14);
    cap('fa' + s, 2, at('fa', 'ha', 1.16), at('fa', 'ha', 1.3).add(V(0, 0, -.03)), .15, .16); cap('fa' + s, 2, at('fa', 'ha', 1.14).add(V(0, 0, -.12)), at('fa', 'ha', 1.32).add(V(0, 0, -.18)), .06, .06);
    cap('th' + s, 1, at('th', 'sh', 0), at('th', 'sh', 1), .32, .225); cap('sh' + s, 1, at('sh', 'ft', 0), at('sh', 'ft', .35), .22, .215);
    cap('sh' + s, 6, at('sh', 'ft', .4), at('sh', 'ft', .44), .235, .235); cap('sh' + s, 2, at('sh', 'ft', .5), at('sh', 'ft', 1), .2, .17);
    const an = J['ft' + s]; cap('ft' + s, 2, V(an.x, .2, .1), V(an.x + .02 * Math.sign(an.x), .15, -.46), .19, .14);
  }
  return P;
}
function bodyGeometry() {
  const P = shape(), K = P.length, h = .045, lo = [-2.35, -.06, -.85], n = [105, 126, 40], D = new Float32Array(K);
  const dist = (x, y, z, keep) => {
    let m = 9; for (let i = 0; i < K; i++) {
      const p = P[i], px = x - p.a.x, py = y - p.a.y, pz = (z - p.a.z) * p.fz, k = clamp((px * p.d.x + py * p.d.y + pz * p.d.z) / p.l2);
      const dx = px - p.d.x * k, dy = py - p.d.y * k, dz = pz - p.d.z * k, d = (Math.sqrt(dx * dx + dy * dy + dz * dz) - p.ra - (p.rb - p.ra) * k) / (p.fz > 1 ? 1.08 : 1);
      if (keep) D[i] = d; const kk = p.col === 4 ? .035 : .1, q = Math.max(kk - Math.abs(m - d), 0) / kk; m = Math.min(m, d) - q * q * kk * .25;
    } return m;
  };
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = dist(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  // surface nets: one vertex per crossed cell, one quad per crossed edge
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0; const f = (a, b, d) => F[id(i + a, j + b, k + d)];
    const edge = (a, b, d, a2, b2, d2) => { const u = f(a, b, d), v = f(a2, b2, d2); if ((u < 0) !== (v < 0)) { const w = u / (u - v); sx += a + (a2 - a) * w; sy += b + (b2 - b) * w; sz += d + (d2 - d) * w; c++; } };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (c) { cell[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0, q = (a, b, c, d, fl) => fl ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
    if (s !== F[id(i + 1, j, k)] < 0) q(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], s);
    if (s !== F[id(i, j + 1, k)] < 0) q(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], s);
    if (s !== F[id(i, j, k + 1)] < 0) q(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), col = new Float32Array(N * 2), e = .02;
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const g = V(dist(x + e, y, z) - dist(x - e, y, z), dist(x, y + e, z) - dist(x, y - e, z), dist(x, y, z + e) - dist(x, y, z - e)).normalize(); nor.set([g.x, g.y, g.z], v * 3);
    dist(x, y, z, true); let b = 0, c0 = 0, dt = 9; for (let i = 1; i < K; i++) { if (D[i] < D[b]) b = i; if (P[i].col === 6) dt = Math.min(dt, D[i]); else if (D[i] < D[c0]) c0 = i; } col.set([P[c0].col, D[c0] - dt], v * 2);
    const w = new Float32Array(NAMES.length); for (let i = 0; i < K; i++) w[P[i].bone] = Math.max(w[P[i].bone], Math.exp(-(D[i] - D[b]) / .06));
    const o = [...w.keys()].sort((a, c) => w[c] - w[a]).slice(0, 4), s = o.reduce((a, i) => a + w[i], 0); o.forEach((i, c) => { si[v * 4 + c] = i; sw[v * 4 + c] = w[i] / s; });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 2)); g.setIndex(idx);
  return g;
}
const uPower = { value: 0 };
const LOOK = /* glsl */`
vec3 clothes(float id,vec3 b,out float gloss){ gloss=.12; float ax=abs(b.x);
  vec3 ivory=${C('#e9e4d8')}, coal=${C('#262a36')}, dark=${C('#14161e')}, trim=${C('#c89a4a')};
  vec3 c=ivory; if(id>.5) c=coal; if(id>1.5){c=dark;gloss=.45;} if(id>2.5){c=${C('#d79a78')};gloss=.18;} if(id>3.5){c=${C('#2a1a18')}*(.8+.5*n2(vec2(b.x*1.2+b.z,b.y*.22)).r);gloss=.4;} if(id>4.5){c=${C('#c22436')};gloss=.08;}
  if(id<.5){ float seam=ss(.02,.012,abs(b.x))*step(b.z,0.); c=mix(c,coal,seam); c=mix(c,coal,ss(.0,.02,ax-.36-(b.y-3.)*.05)*step(ax,.75)*step(b.y,3.85)); c=mix(c,trim,ss(.022,.012,abs(ax-.36-(b.y-3.)*.05))*step(b.y,3.85)*step(ax,.75)); c*=.93+.14*n2(b.xy*.9+b.z).r; }
  if(id>2.5&&id<3.5&&b.z<-.2){ vec2 e=vec2(ax-.135,b.y-4.735); float eye=ss(1.,.75,length(e/vec2(.075,.042+.02*e.x*4.))); vec2 q=e+vec2(.012,.0); float iris=ss(.042,.034,length(q));
    c=mix(c,vec3(.75),eye); c=mix(c,vec3(.02,.03,.06),eye*iris); float brow=ss(.018,.01,abs(e.y-.085+e.x*e.x*3.+e.x*.12))*ss(.1,.08,abs(e.x-.01)); c=mix(c,${C('#2a1a18')},brow);
    float m=ss(.012,.006,abs(b.y-4.505-b.x*b.x*.7))*ss(.095,.08,ax); c=mix(c,${C('#7d3f38')},m); }
  return c; }
`;
const frag = /* glsl */`
varying vec3 vW,vN,vB; varying vec2 vC; uniform float uPower; ${LOOK}
void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); if(dot(n,v)<0.)n=-n; float g; vec3 a=clothes(floor(vC.x+.5),vB,g); float tr=fwidth(vC.y)+1e-4; tr=ss(-tr,tr,vC.y); a=mix(a,${C('#c89a4a')},tr); g=mix(g,.6,tr);
  vec3 c=lit(a,n,v,vW,g,.35); float rim=pow(1.-sat(dot(n,v)),3.); c+=rim*mix(vec3(.12),uAmbUp*1.6,uDusk)*(.5+a);
  if(vC.x>2.5&&vC.x<3.5&&vB.z<-.2){ vec2 q=vec2(abs(vB.x)-.123,vB.y-4.735); c+=vec3(1.,.86,.6)*uPower*2.2*ss(.045,.02,length(q)); }
  gl_FragColor=vec4(aerial(c,vW),1.); }`;

export function makePlayer(scene) {
  const g = bodyGeometry();
  const m = mat({ uniforms: { uPower }, vertexShader: `attribute vec2 aCol; varying vec3 vW,vN,vB; varying vec2 vC;
#include <skinning_pars_vertex>
void main(){ vC=aCol; vB=position;
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: frag });
  const mesh = new THREE.SkinnedMesh(g, m); mesh.frustumCulled = false; mesh.add(B.hips); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(NAMES.map(n => B[n]))); scene.add(mesh);
  // scarf: two tails that follow the way the neck has flown
  const SEG = 22, tails = [0, 1].map(() => { const q = new THREE.BufferGeometry(), p = new Float32Array((SEG + 1) * 6), id = []; for (let i = 0; i < SEG; i++) { const a = i * 2; id.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length), 3)); q.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2).map((_, i) => i % 2 ? -1 : 5), 2)); q.setIndex(id);
    const s = new THREE.Mesh(q, mat({ uniforms: { uPower }, vertexShader: `attribute vec2 aCol; varying vec3 vW,vN,vB; varying vec2 vC; void main(){vC=aCol;vB=vec3(9.);vW=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: frag })); s.frustumCulled = false; scene.add(s); return s; });
  return { mesh, tails, SEG };
}

/* ---------- the rig at any moment, without history ---------- */
const o = [], q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const pitch = (bone, p, y = 0, r = 0) => bone.quaternion.setFromEuler(e.set(-p * DEG, y * DEG, r * DEG, 'YXZ'));
// two-bone reach: writes the directions of both bones towards a target, bending towards the pole
function reach(from, to, l1, l2, pole, d1, d2) {
  a.copy(to).sub(from); const L = Math.min(a.length(), (l1 + l2) * .9995); a.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize(); d1.copy(a).multiplyScalar(x).addScaledVector(b, h); d2.copy(a).multiplyScalar(L).sub(d1); d1.normalize(); d2.normalize();
}
const d1 = V(0, 0, 0), d2 = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0), hipQ = new THREE.Quaternion(), chestQ = new THREE.Quaternion(), qi = new THREE.Quaternion();
function limb(up, low, rest, u, l) { up.quaternion.setFromUnitVectors(rest, u); q.setFromUnitVectors(rest, l); low.quaternion.copy(up.quaternion).invert().multiply(q); return q; }
export function rig(t) {
  poseAt(t, o); const P = planted(t), K = kneeling(t);
  playerPos(t, B.hips.position);
  hipQ.setFromAxisAngle(Y, o[2] * DEG).multiply(q.setFromAxisAngle(X, -o[0] * DEG)).multiply(q.setFromAxisAngle(Z, o[3] * DEG)).multiply(q.setFromAxisAngle(Y, o[1] * DEG)); B.hips.quaternion.copy(hipQ);
  pitch(B.spine, o[4]); pitch(B.chest, o[5], o[6]); pitch(B.head, o[7], o[8]);
  B.hips.updateMatrixWorld(true); chestQ.setFromRotationMatrix(B.chest.matrixWorld);
  for (const [s, i, m] of [['R', 9, 1], ['L', 15, -1]]) {
    d1.set(o[i], o[i + 1], o[i + 2]).normalize(); d2.set(o[i + 3], o[i + 4], o[i + 5]).normalize();
    if (m > 0 && K > 0) { reach(c.setFromMatrixPosition(B['ua' + s].matrixWorld), V(.62, .2, -1.35), LA[0], LA[1] + .22, V(.8, .2, .5), e1, e2); qi.copy(chestQ).invert(); d1.lerp(e1.applyQuaternion(qi), K).normalize(); d2.lerp(e2.applyQuaternion(qi), K).normalize(); }
    limb(B['ua' + s], B['fa' + s], m > 0 ? ARM : mir(ARM), d1, d2);
  }
  for (const [s, i, m] of [['R', 21, 1], ['L', 27, -1]]) {
    d1.set(o[i], o[i + 1], o[i + 2]).normalize(); d2.set(o[i + 3], o[i + 4], o[i + 5]).normalize(); qi.copy(hipQ).invert();
    const from = c.setFromMatrixPosition(B['th' + s].matrixWorld).clone();
    if (P > 0) { reach(from, V(.34 * m, .3, m > 0 ? .06 : -.08), LL[0], LL[1], V(.15 * m, 0, -1), e1, e2); d1.lerp(e1.applyQuaternion(qi), P).normalize(); d2.lerp(e2.applyQuaternion(qi), P).normalize(); }
    if (K > 0) { m > 0 ? reach(from, V(.4, .28, 1.25), LL[0], LL[1], V(.1, -1, -.6), e1, e2) : reach(from, V(-.6, .3, -.95), LL[0], LL[1], V(-.3, .8, -1), e1, e2); d1.lerp(e1.applyQuaternion(qi), K).normalize(); d2.lerp(e2.applyQuaternion(qi), K).normalize(); }
    const w = limb(B['th' + s], B['sh' + s], m > 0 ? LEG : mir(LEG), d1, d2), ft = B['ft' + s];
    ft.quaternion.setFromAxisAngle(X, -o[33] * DEG);
    const flat = Math.max(P, K * (m < 0 ? 1 : 0)); if (flat > 0) { q2.copy(hipQ).multiply(w).invert().multiply(new THREE.Quaternion().setFromAxisAngle(Y, -.16 * m)); ft.quaternion.slerp(q2, flat); }
    else if (K > 0) ft.quaternion.slerp(q2.setFromAxisAngle(X, .5), K);
  }
  B.hips.updateMatrixWorld(true);
  return B;
}
const pv = V(0, 0, 0), nx = V(0, 0, 0), side = V(0, 0, 0), dir = V(0, 0, 0), vel = V(0, 0, 0), w0 = V(0, 0, 0), w1 = V(0, 0, 0);
export function updatePlayer(pl, t) {
  rig(t); U.uPl.value.copy(B.hips.position); U.uBack.value.set(0, 3.55, .42).sub(J.chest).applyMatrix4(B.chest.matrixWorld);
  uPower.value = bump(1.4, 1.7, 16.4, 17, t);
  const M = B.chest.matrixWorld, back = dir.clone();
  pl.tails.forEach((s, k) => {
    const p = s.geometry.attributes.position, n = s.geometry.attributes.normal; pv.set(k ? .13 : -.12, 4.2, .3).sub(J.chest).applyMatrix4(M); back.set(0, 0, 1).transformDirection(M); side.set(1, 0, 0).transformDirection(M);
    const tt = t < 5 ? t : t - 18, len = (k ? 1.9 : 2.35) / pl.SEG;
    for (let i = 0; i <= pl.SEG; i++) {
      const x = i / pl.SEG, tl = t - x * .3; playerPos(tl, w0); playerPos(tl - .02, w1); vel.copy(w0).sub(w1).multiplyScalar(-50 * .1);
      const calm = 1 / (1 + vel.length() * .2);
      dir.set(Math.sin(tt * 1.9 - x * 4 + k * 2) * .16 * x, -1.1, .14).addScaledVector(vel, 1).addScaledVector(back, .5 * calm * (1 - x) + .12);
      const fl = (1 - calm) * .7 + .06; dir.x += Math.sin(t * 19 - x * 9 + k) * fl * x * 1.2; dir.z += Math.cos(t * 23 - x * 8 + k * 2) * fl * x; dir.normalize();
      const wd = .13 * (1 - x * .35) * (i === pl.SEG ? .8 : 1);
      nx.copy(dir).cross(side).normalize();
      p.setXYZ(i * 2, pv.x - side.x * wd, pv.y - side.y * wd, pv.z - side.z * wd); p.setXYZ(i * 2 + 1, pv.x + side.x * wd, pv.y + side.y * wd, pv.z + side.z * wd); n.setXYZ(i * 2, nx.x, nx.y, nx.z); n.setXYZ(i * 2 + 1, nx.x, nx.y, nx.z);
      pv.addScaledVector(dir, len); if (pv.y < .06) pv.y = .06;
    }
    p.needsUpdate = n.needsUpdate = true;
  });
  return B;
}
export { B, J };

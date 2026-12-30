import * as THREE from 'three';
import { C, U, DEG, add, mat, PRE, rng, clamp, lerp, smooth, sat, SAND, WATER, ICE, FIRE, LEAF, STONE } from './common.js';
import { T, WING, wingPose, wingGrow, bud, leaves, pulseAt } from './timeline.js';
import { rig, B } from './player.js';
import { MATS } from './mats.js';

/* ---------- where every feather sits: rows like on a real bird's wing ---------- */
export const FEATHERS = [];
{
  const r = rng(77), row = (n, q0, q1, len, w, id, faces = [0]) => { for (const f of faces) for (let i = 0; i < n; i++) { const k = (i + .5 * (f > 0)) / (n - 1 || 1); FEATHERS.push({ q: clamp(lerp(q0, q1, k), 0, 1), k: clamp(k), len: len(clamp(k)) * (.96 + r() * .08), w, id, f, s: r(), s2: r() }); } };
  row(12, .62, 1, k => .37 + .17 * Math.sin(Math.PI * (.12 + k * .72)), .044, 0);
  row(16, .06, .62, k => .23 + .14 * k, .038, 1);
  row(26, .05, 1, k => .15 + .09 * Math.sin(Math.PI * (.15 + k * .7)), .030, 2, [1, -1]);
  row(26, .04, 1, k => .10 + .05 * Math.sin(Math.PI * (.15 + k * .7)), .026, 3, [1, -1]);
  row(24, .02, 1, () => .075, .022, 4, [1, -1]);
  row(22, .0, 1, () => .085, .020, 5);
}
const N = FEATHERS.length, LAG = 9;
const BETA = { [FIRE]: 30, [LEAF]: 90, [SAND]: 150, [STONE]: 210, [WATER]: 270, [ICE]: 330 };
const ROOT = [[.27, 3.98, .36], [.3, 3.62, .4], [.24, 3.2, .36]];
const smp = Array.from({ length: LAG }, () => [0, 0, 0, 0]), m3 = new THREE.Matrix4(), v = new THREE.Vector3(), root = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UPQ = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0);
const st = { side: 1, L: 11, S: [0, 0], E: [0, 0], W: [0, 0], H: [0, 0], open: 1, bud: 0, c: new THREE.Vector3() };
function setup(e, t) { // wing e at time t; the rig must already stand at t
  const [side, tier] = WING[e], big = smooth(12.6, 12.75, t), dt = .032 * (1 - big * .22);
  for (let j = 0; j < LAG; j++) wingPose(e, t - j * dt, smp[j]);
  st.side = side; st.e = e; st.L = smp[0][3]; const o = st.open = smp[1][0], a1 = lerp(-72, 44, o) * DEG, a2 = lerp(78, 13, o) * DEG, a3 = lerp(-86, -20, o) * DEG;
  st.E[0] = .19 * Math.cos(a1); st.E[1] = .19 * Math.sin(a1); st.W[0] = st.E[0] + .27 * Math.cos(a2); st.W[1] = st.E[1] + .27 * Math.sin(a2); st.H[0] = st.W[0] + .25 * Math.cos(a3); st.H[1] = st.W[1] + .25 * Math.sin(a3);
  const M = B.chest.matrixWorld; root.set(ROOT[tier][0] * side, ROOT[tier][1] - 3.42, ROOT[tier][2] + big * 2.6).applyMatrix4(M);
  Q.setFromRotationMatrix(M); Q2.setFromAxisAngle(YA, 0); Q.slerp(Q2, .8 * big + .55 * (1 - big) * smooth(5.4, 6, t));
  st.bud = bud(t); const br = smooth(12.3, 12.58, t) * (t < 12.6 ? 1 : 0); st.c.copy(B.hips.position); st.c.y += .4; st.Hb = 19 * (1 - .13 * br); st.Rb = 4.7 * (1 - .15 * br + .012 * br * Math.sin(t * 140)); st.tw = br;
}
// Catmull-Rom through shoulder, elbow, wrist, hand: the bent front edge
function arm(q, o) { const P = [st.S, st.S, st.E, st.W, st.H, st.H], x = q * 3, i = Math.min(2, Math.floor(x)), f = x - i, a = P[i], b = P[i + 1], c = P[i + 2], d = P[i + 3]; for (let k = 0; k < 2; k++) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return o; }
function place(x, y, z, d, out) { // wing plane -> world; the further out, the later it follows
  const u = clamp(d) * (LAG - 1), i = Math.min(LAG - 2, Math.floor(u)), f = u - i, el = lerp(smp[i][1], smp[i + 1][1], f) * DEG, sw = lerp(smp[i][2], smp[i + 1][2], f) * DEG;
  const ce = Math.cos(el), se = Math.sin(el), X = x * ce - y * se, Y = x * se + y * ce, Z = z - .10 * x * x, cs = Math.cos(sw), ss = Math.sin(sw);
  return out.set((X * cs - Z * ss) * st.side * st.L, Y * st.L, (X * ss + Z * cs) * st.L).applyQuaternion(Q).add(root);
}
function budPoint(az, h, lift, out) { const r = st.Rb * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(h, 0, 1), .58))), .8) + lift, a = az + h * 1.35; return out.set(st.c.x + Math.sin(a) * r, st.c.y + (h - .42) * st.Hb, st.c.z + Math.cos(a) * r); }
const p = [0, 0], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), n0 = new THREE.Vector3(), s = new THREE.Vector3(), g = new THREE.Vector3(), ba = new THREE.Vector3(), bb = new THREE.Vector3(), bc = new THREE.Vector3();
// three points of the feather's curve and its normal
function feather(f, t) {
  const o = st.open, q = f.q; arm(q, p); let x = p[0], y = p[1];
  let th = lerp(-91 + 5 * q, lerp(-106, 6, Math.pow(q, 1.55)), clamp(o)), len = f.len * lerp(.82, 1, clamp(o)), off = 0;
  if (f.id === 2) off = .006; if (f.id === 3) { off = .011; th += 4; } if (f.id === 4) { off = .015; th += 14; } if (f.id === 5) { th = lerp(-85, lerp(38, -14, q), o); off = 0; y += .012; }
  const z = f.f * off + (f.id < 2 ? (f.k - .5) * .010 : 0), dx = Math.cos(th * DEG), dy = Math.sin(th * DEG), cv = f.id < 2 ? .10 : .05;
  const d0 = Math.hypot(x, y) * .9, x1 = x + dx * len * .5 - dy * len * cv, y1 = y + dy * len * .5 + dx * len * cv, x2 = x + dx * len, y2 = y + dy * len;
  place(x, y, z, d0, a); place(x1, y1, z * 1.3 + .012 * len, d0 + len * .42, b); place(x2, y2, z + .10 * len * len, d0 + len * .95, c);
  g.copy(c).sub(a).normalize(); place(x + dy * .05, y - dx * .05, z, d0, s).sub(a).normalize(); n.copy(s).cross(g).normalize().multiplyScalar(st.side * (f.f < 0 ? -1 : 1)); 
  const tw = (f.id < 2 ? .22 : .1) * (f.f < 0 ? -1 : 1); n.addScaledVector(s, tw * st.side).normalize();
  if (st.bud > 0) {
    const e = smooth(0, 1, clamp(st.bud * 1.5 - f.s2 * .3 - (1 - q) * .2)), big = f.id < 2, u = big ? (f.id ? f.k : (f.k + .03)) * 2 - 1 : f.k * 2 - 1, az = (BETA[st.e] + u * (big ? 19 - 4 * st.tw : 13) + (big ? 0 : (f.s - .5) * 5)) * DEG;
    const h0 = big ? .0 : f.id === 5 ? .02 : .02 + .62 * f.s2, h1 = big ? (f.id ? .80 + .12 * f.s : .97 + .05 * f.s) : h0 + (f.id === 2 ? .34 : f.id === 3 ? .27 : .2), l = big ? (f.id ? .12 : 0) : f.f > 0 ? .32 + f.id * .07 : .05, br = st.tw * (.5 + .5 * f.s) * .25;
    budPoint(az, h0, l, ba); budPoint(az, h1, l + br + (big ? 0 : .22), bc); budPoint(az, (h0 + h1) / 2, l + (big ? .1 : .12), bb); bb.multiplyScalar(2).addScaledVector(ba, -.5).addScaledVector(bc, -.5);
    s.copy(bb).sub(st.c).setY(0).normalize(); a.lerp(ba, e); b.lerp(bb, e); c.lerp(bc, e); n.lerp(s, e).normalize(); f.budW = e;
  } else f.budW = 0;
}
export function wingTip(e, t, out) { setup(e, t); const f = FEATHERS[9]; feather(f, t); return out.copy(c); }
// position along a feather, for things that come out of it
export function featherAt(e, i, x, t, out) { setup(e, t); feather(FEATHERS[i], t); const k = 1 - x; return out.set(0, 0, 0).addScaledVector(a, k * k).addScaledVector(b, 2 * k * x).addScaledVector(c, x * x); }
// births of the feathers that fly off when the wings fall apart: [x, y, z, time]
export function births(last, per, dt = 0) {
  const o = [], r = rng(last ? 5 : 6), tmp = new THREE.Vector3(), list = [];
  for (let e = 0; e < 6; e++) for (let i = 0; i < N; i++) { const f = FEATHERS[i], m = Math.max(1, Math.round(per * (f.id < 2 ? 2.4 : .75))); for (let j = 0; j < m; j++) list.push({ e, i, x: r(), t: leaves(e, f.q, f.s, last) + dt * r() }); }
  list.sort((x, y) => x.t - y.t); let rt = -1; for (const l of list) { const tt = Math.round(l.t * 60) / 60; if (tt !== rt) rig(rt = tt); featherAt(l.e, l.i, l.x, tt, tmp); o.push([tmp.x, tmp.y, tmp.z, l.t, l.e]); }
  return o;
}

/* ---------- how they look ---------- */
const VS = /* glsl */`
attribute vec4 aA,aB,aD,aE,aF; varying vec3 vW,vN,vT,vL; varying vec4 vF; varying vec3 vU; varying float vPx;
void main(){ float gr=aE.w, y=position.y; gl_Position=vec4(2.,2.,2.,1.); if(gr<=.002) return;
  float v=y*gr, k=1.-v; vec3 P=aA.xyz*k*k+aB.xyz*2.*k*v+aD.xyz*v*v, Tn=normalize((aB.xyz-aA.xyz)*k+(aD.xyz-aB.xyz)*v+1e-5), S=normalize(cross(Tn,aE.xyz)), Nn=cross(S,Tn);
  float len=distance(aA.xyz,aB.xyz)+distance(aB.xyz,aD.xyz); 
  #if SLAB
    float w=(y<.12?mix(.35,1.,y/.12):1.)*(y>.72?mix(1.,.0,(y-.72)/.28):1.); w*=mix(1.,aF.y<1.5?pow(max(sin(PI*pow(y*.97+.01,.58)),0.),.8)+.03:sqrt(sin(PI*(y*.98+.01))),aF.z); float th=aA.w*SLAB_T*w*(position.z);
  #else
    float w=mix(.28,1.,ss(0.,.34,y))*sqrt(max(0.,1.-pow(y,7.)))*WIDE; w*=mix(1.,aF.y<1.5?pow(max(sin(PI*pow(y*.97+.01,.58)),0.),.8)+.03:sqrt(sin(PI*(y*.98+.01))),aF.z); float th=(1.-position.x*position.x)*aA.w*.16;
  #endif
  P+=S*position.x*aA.w*w*sqrt(gr)+Nn*th; 
  #if E==3
    P+=(S*sin(uT*11.+aB.w*40.+y*5.)*.16+Nn*cos(uT*9.+aB.w*31.+y*4.)*.12)*y*y*aA.w*1.6;
  #elif E==1
    P+=Nn*sin(uT*7.-y*8.+aB.w*30.)*.12*aA.w*y;
  #endif
  vW=P; vN=normalize(Nn-S*position.x*.55); vT=Tn; vU=vec3(position.x,y,position.z); vF=vec4(aB.w,aF.x,aF.y,aD.w); vL=vec3(position.x*aA.w,y*len,position.z*aA.w*.4+aB.w*50.); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); vPx=len/max(aA.w,.01); }`;
const FS = MATS + /* glsl */`
varying vec3 vW,vN,vT,vL; varying vec4 vF; varying vec3 vU; varying float vPx;
void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); if(dot(n,v)<0.)n=-n; float x=vU.x,y=vU.y,ax=abs(x),sd=vF.x,id=vF.z; vec4 o=vec4(0,0,0,1);
  float pul=exp(-pow((vF.y-y*.25)*13.,2.)); float sc=vL.y/max(y,.02); float tip=ss(.35,1.,y);
#if E==0
  vec2 g=vec2(x*.16+sd*7.,y*.55-uT*.10); float r=n2(g).r,gr=n2(g*3.1).a; float er=ss(.55,1.,y)*.9+ss(.55,1.,ax)*.55; if(r*.9+gr*.25<er*.82-.06) discard;
  float rip=sin((y*26.-ax*7.+r*7.-uT*3.)); vec3 nn=normalize(n+vT*cos(y*26.-ax*7.+r*7.-uT*3.)*.42); o.rgb=sandC(nn,v,vW,vec2(x*.4+sd*5.,y*1.6-uT*.4)); o.rgb*=mix(.62,1.12,sat(rip*.25+.6+.25*y)); o.rgb*=1.-.35*ss(.10,.0,ax)*(1.-y); o.rgb+=${C('#ffb84a')}*(tip*.17+.10)*uDusk;
#elif E==1
  float fl=n2(vec2(x*.12+sd*3.,y*.30-uT*.75)).r, f2=n2(vec2(x*.33+sd*5.,y*.55-uT*1.25)).r; if(ax>.80+.35*fl||y>.80+.32*f2) discard; vec3 S=normalize(cross(vT,n)); vec3 nn=normalize(n+S*(fl-.5)*1.5+vT*(f2-.5)*1.3);
  vec2 uv=gl_FragCoord.xy/uRes; vec3 bg=textureLod(tScene,uv+(mat3(viewMatrix)*nn).xy*.035,0.).rgb; float foam=ss(.60,.74,f2)*.55*ss(.2,.9,y)+ss(.74,.98,ax+(fl-.5)*.5)*.65+ss(.86,1.,y)*.5; 
  vec3 c=waterC(nn,v,vW,sat(foam*.75),.62+.3*fl); o.rgb=mix(c,bg*${C('#58c4f2')},.30*(1.-sat(foam)))+${C('#1e9cff')}*(.10+.2*ss(.5,.62,fl))*uDusk;
#elif E==2
  vec3 fn=flatN(vW,v); float e=ss(.13,.0,ax)*.35+ss(.80,1.,ax)*.9+ss(.88,1.,y)*.5; o.rgb=iceC(fn,v,vW,vec3(x*.8,y*4.,sd*20.),e); vec2 uv=gl_FragCoord.xy/uRes; vec3 bg=textureLod(tScene,uv+(mat3(viewMatrix)*fn).xy*.05,0.).rgb; o.rgb=mix(o.rgb,bg*${C('#b8ecff')}*1.05,.26)+${C('#38c4ff')}*.06*uDusk; o.rgb+=vec3(.8,1.,1.)*step(.982,n2(vec2(x*.3+sd,y*1.3)).a)*pow(sat(sin(uT*5.+sd*90.)*.5+.5),6.)*1.6;
#elif E==3
  float n1=n2l(vec2(x*.10+sd*7.,y*.26-uT*.85)).r,n3=n2l(vec2(x*.23+sd*3.,y*.60-uT*1.6)).r; float body=1.-pow(ax,1.5); float e=body*(1.-y*.45)+(n1-.52)*1.5*(.35+y)+(n3-.5)*.9*(.3+y); e*=ss(0.,.06,y)*ss(1.,.72,y+(n3-.5)*.4); e*=ss(1.,.82,ax); float quill=ss(.10,.0,ax)*(1.-y)*.35; if(e<.03) discard; float a=ss(.03,.34,e);
  float lane=.80+.32*sin(y*26.+ax*9.+n1*6.); o=vec4(fire(sat(e*.98*lane+quill))*a*.95,a*.80);
#elif E==4
  float ser=.05*abs(fract(y*9.)-.5); if(ax>.95-ser*2.) discard; float vein=ss(.05,.0,ax)+ss(.10,.02,abs(fract(y*8.-ax*1.6)-.5)*.6)*.5; float r=n2(vec2(x*.2+sd*3.,y*.5)).r; vec3 al=mix(${C('#17591f')},${C('#7fc23a')},sat(r*.9+y*.42-.1+sd*.22)); al=mix(al,${C('#c9ec7a')},vein*.45); 
  vec3 S=normalize(cross(vT,n)); o.rgb=leafC(al,normalize(n+S*sign(x)*.35+vT*(r-.5)*.5),v,vW)+al*.12*uDusk;
#elif E==5
  vec3 fn=flatN(vW,v); o.rgb=stoneC(fn,v,vW,vec3(x*1.6,y*4.5,sd*70.),1.25)*1.25+${C('#8a3cff')}*ss(.86,1.,ax)*.22;
#endif
  o.rgb+=mix(ECOL[E],vec3(1.,.95,.85),.12)*pul*1.25*o.a; gl_FragColor=vec4(mix(o.rgb,aerial(o.rgb/max(o.a,.01),vW)*o.a,1.),o.a); }`;
function slab(rows) { // closed blade: ridge in the middle on both faces
  const P = [], q = (...a) => P.push(...a), ys = rows; for (let i = 0; i < ys.length - 1; i++) for (const [x0, z0, x1, z1] of [[-1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0]]) q(x0, ys[i], z0, x1, ys[i], z1, x1, ys[i + 1], z1, x0, ys[i], z0, x1, ys[i + 1], z1, x0, ys[i + 1], z0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
}
export function makeWings(ctx) {
  const flat = new THREE.PlaneGeometry(2, 1, 4, 10).translate(0, .5, 0), wings = [];
  for (let e = 0; e < 6; e++) {
    const isSlab = e === ICE || e === STONE, src = isSlab ? slab(e === ICE ? [0, .12, .4, .72, 1] : [0, .12, .38, .55, .72, .9, 1]) : flat, geo = new THREE.InstancedBufferGeometry(); geo.index = src.index; geo.setAttribute('position', src.attributes.position); geo.instanceCount = N;
    const at = {}; for (const k of ['aA', 'aB', 'aD', 'aE', 'aF']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
    const see = e === FIRE, thru = e === ICE || e === WATER;
    const m = mat({ defines: { E: e, SLAB: isSlab ? 1 : 0, SLAB_T: e === ICE ? '.42' : '.36', WIDE: e === FIRE ? '1.75' : e === WATER ? '1.2' : '1.08' }, vertexShader: VS, fragmentShader: FS, ...(see ? PRE : {}), ...(thru ? { transparent: true, depthWrite: true, blending: THREE.NoBlending } : {}) });
    const mesh = add(see || thru ? ctx.T : ctx.O, geo, m, thru ? 5 : 21); mesh.userData.shadow = !see && !thru; wings.push({ e, mesh, at });
  }
  const BN = 230, br = rng(12), BL = Array.from({ length: BN }, () => { let i; do i = Math.floor(br() * N); while (FEATHERS[i].id > 3 || (FEATHERS[i].id < 2 && br() < .4)); return [i, .35 + .6 * br(), .5 + br(), br() * 6.28, br() < .5 ? 1 : -1]; });
  const bg = new THREE.InstancedBufferGeometry(), bq = new THREE.PlaneGeometry(2, 2), bp = new THREE.InstancedBufferAttribute(new Float32Array(BN * 4), 4), bn = new THREE.InstancedBufferAttribute(new Float32Array(BN * 4), 4); bg.index = bq.index; bg.setAttribute('position', bq.attributes.position); bg.setAttribute('aP', bp); bg.setAttribute('aM', bn); bg.instanceCount = BN;
  const flowers = add(ctx.O, bg, mat({ vertexShader: `attribute vec4 aP,aM; varying vec2 vU; varying vec3 vW,vN; varying float vS; void main(){ vec3 n=normalize(aM.xyz),t=normalize(cross(n,vec3(.2,.9,.3))),b=cross(n,t); float c=cos(aM.w),s=sin(aM.w); vec2 q=mat2(c,-s,s,c)*position.xy; vec3 w=aP.xyz+(t*q.x+b*q.y)*aP.w+n*aP.w*.25; vU=position.xy; vN=n; vW=w; vS=aM.w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: MATS + `varying vec2 vU; varying vec3 vW,vN; varying float vS; void main(){ vec2 f=blossom(vU); if(f.x<.5) discard; vec3 v=normalize(cameraPosition-vW),n=normalize(vN); if(dot(n,v)<0.)n=-n; vec3 a=mix(${C('#ff6fae')},${C('#ffeef5')},sat(f.y*.8+fract(vS)*.35)); a=mix(${C('#ffc93a')},a,ss(.16,.26,f.y)); gl_FragColor=vec4(aerial(leafC(a,n,v,vW)+a*.10*uDusk,vW),1.); }` }));
  // the light inside the bud, seen through the slits between the wings
  const u = { uC: { value: new THREE.Vector4() }, uA: { value: 0 } }, core = add(ctx.O, new THREE.SphereGeometry(1, 48, 40), mat({ uniforms: u, vertexShader: `uniform vec4 uC; varying vec3 vN,vW; varying float vH; void main(){ float h=position.y*.5+.5; float r=pow(max(0.,sin(PI*pow(h,.58))),.8)*uC.w*.86; float l=max(length(position.xz),1e-3); vec3 w=uC.xyz+vec3(position.x/l*r,(h-.42)*uC.w*3.9,position.z/l*r); vW=w; vH=h; vN=normalize(vec3(position.x,position.y*.3,position.z)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uA; varying vec3 vN,vW; varying float vH; void main(){ float n=n2(vec2(atan(vN.x,vN.z)*1.27,vH*.4-uT*.6)).r; vec3 c=mix(${C('#ff7a14')},${C('#ffe9b8')},sat(uA*.5+n*1.3-.62)); gl_FragColor=vec4(c*(.5+uA*(1.2+1.6*n)),1.); }` }));
  ctx.on(t => { core.visible = t > 11.75 && t < 12.6; if (core.visible) { setup(0, t); u.uC.value.set(st.c.x, st.c.y, st.c.z, st.Rb * smooth(11.7, 12.05, t)); u.uA.value = smooth(11.8, 12.2, t) * .45 + 2 * smooth(12.3, 12.56, t); } });
  ctx.on(t => {
    { const show = t < 5.5 ? t > 1.45 && t < T.shatter(LEAF) + .1 : t > T.grow[LEAF] + .15 && t < 15.6; flowers.visible = show; if (show) { setup(LEAF, t); const gr = wingGrow(LEAF, t), tmp = new THREE.Vector3(); BL.forEach(([i, x, z, r, sd], k) => { const f = FEATHERS[i], lv = leaves(LEAF, f.q, f.s, t > 14); feather(f, t); const y = 1 - x, G = smooth(.5, 1, clamp(gr * 1.7 - f.q * .7)) * (t > 14 || t > 4 && t < 5.5 ? 1 - smooth(lv - .03, lv + .02, t) : 1); tmp.set(0, 0, 0).addScaledVector(a, y * y).addScaledVector(b, 2 * y * x).addScaledVector(c, x * x); bp.setXYZW(k, tmp.x, tmp.y, tmp.z, .0145 * z * lerp(st.L, 15, f.budW) * G); bn.setXYZW(k, n.x * sd, n.y * sd, n.z * sd, r); }); bp.needsUpdate = bn.needsUpdate = true; } }
    const pt = pulseAt(t), last = t > 14;
    for (const { e, mesh, at } of wings) {
      const gr = wingGrow(e, t), gone = t > 5.4 && t < T.grow[e] || t > 15.75; mesh.visible = gr > 0 && !gone; if (!mesh.visible) continue;
      setup(e, t); const { aA, aB, aD, aE, aF } = at;
      for (let i = 0; i < N; i++) {
        const f = FEATHERS[i], lv = leaves(e, f.q, f.s, last), dead = (last || t < 5.5) ? smooth(lv + .05, lv - .02, t) : 1; const k = i * 4;
        let G = smooth(0, 1, clamp(gr * 1.7 - f.q * .7)) * (t > 4 && (last || t < 5.5) ? 1 - smooth(lv - .02, lv + .06, t) : 1);
        if (G <= .002) { aE.array[k + 3] = 0; continue; }
        feather(f, t); const w = f.w * lerp(st.L, 15, f.budW) * (f.budW > 0 && f.id < 2 ? 1 - .12 * f.budW : 1) * lerp(.7, 1, clamp(st.open));
        aA.array[k] = a.x; aA.array[k + 1] = a.y; aA.array[k + 2] = a.z; aA.array[k + 3] = w; aB.array[k] = b.x; aB.array[k + 1] = b.y; aB.array[k + 2] = b.z; aB.array[k + 3] = f.s;
        aD.array[k] = c.x; aD.array[k + 1] = c.y; aD.array[k + 2] = c.z; aD.array[k + 3] = f.q; aE.array[k] = n.x; aE.array[k + 1] = n.y; aE.array[k + 2] = n.z; aE.array[k + 3] = G; aF.array[k] = pt < 0 ? 9 : pt * 1.35 - f.q; aF.array[k + 1] = f.id; aF.array[k + 2] = f.budW;
      }
      for (const q in at) at[q].needsUpdate = true;
    }
  });
  return wings;
}
// player, back and wing tips over the whole film, so that the GPU can look up where anything was
export function bakePaths() {
  const W = 1024, d = new Float32Array(W * 8 * 4), o = new THREE.Vector3(), put = (r, i) => d.set([o.x, o.y, o.z, 1], (r * W + i) * 4);
  for (let i = 0; i < W; i++) { const t = i / (W - 1) * 18.5; rig(t); o.copy(B.hips.position); put(0, i); o.set(0, .13, .39).applyMatrix4(B.chest.matrixWorld); put(1, i); for (let e = 0; e < 6; e++) { wingTip(e, t, o); put(2 + e, i); } }
  const x = new THREE.DataTexture(d, W, 8, THREE.RGBAFormat, THREE.FloatType); x.needsUpdate = true; U.tPath.value = x;
}

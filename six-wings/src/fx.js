import * as THREE from 'three';
import { C, U, add, mat, PRE, quadGeo, rng, clamp, lerp, sat, smooth, bump, TAU, DEG, SAND, WATER, ICE, FIRE, LEAF, STONE } from './common.js';
import { MATS } from './mats.js';
import { swarm } from './swarm.js';
import { volume } from './powers.js';
import { births, featherAt, wingTip, FEATHERS } from './wings.js';
import { rig, B } from './player.js';
import { T, bud } from './timeline.js';

const KINDS = ['sand', 'water', 'ice', 'fire', 'leaf', 'stone'], HEX = ['#ffc24d', '#2fa8ff', '#a8efff', '#ff7a1c', '#ff86bd', '#a45cff'], COL = HEX.map(h => new THREE.Color(h));
const fl = x => { const s = String(+x.toFixed(4)); return /[.e]/.test(s) ? s : s + '.'; };

export function makeFx(ctx) {
  /* ---------- soft lights, placed by hand each frame ---------- */
  const G = 40, gp = new THREE.InstancedBufferAttribute(new Float32Array(G * 4), 4), gc = new THREE.InstancedBufferAttribute(new Float32Array(G * 4), 4), gg = new THREE.InstancedBufferGeometry(); gg.index = quadGeo.index; gg.setAttribute('position', quadGeo.attributes.position); gg.setAttribute('aP', gp); gg.setAttribute('aC', gc);
  const glows = add(ctx.T, gg, mat({ ...PRE, vertexShader: `attribute vec4 aP,aC; varying vec2 vU; varying vec4 vC; varying float vZ; void main(){ vU=position.xy; vC=aC; vec4 c=viewMatrix*vec4(aP.xyz,1.); c.xy+=position.xy*aP.w; vZ=-c.z; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vZ; void main(){ float r=length(vU); float g=exp(-r*r*5.)*ss(1.,.55,r),k=exp(-r*r*90.); float s=sat((sceneZ(gl_FragCoord.xy/uRes)-vZ)*.4+1.); float al=vC.a*s; gl_FragColor=vec4((vC.rgb*g*.55+(vC.rgb*.6+.5)*k*1.8)*al,(1.-uDusk)*sat(g*1.1*min(al,1.))); }` }), 30);
  let gn = 0; const glow = (p, size, c, a) => { if (a <= .003 || gn >= G) return; gp.setXYZW(gn, p.x, p.y, p.z, size); gc.setXYZW(gn++, c.r, c.g, c.b, a); };
  const v = new THREE.Vector3(), w = new THREE.Vector3(), warm = new THREE.Color('#ffd9a0'), white = new THREE.Color('#fff4e4');
  const seedAt = (e, t, o) => { const a = (e * 60 + 30) * DEG + t * 1.5, r = (1.0 + .07 * Math.sin(t * 9 + e)) * (1 - .35 * smooth(1.0, 1.4, t)), M = B.chest.matrixWorld; return o.set(Math.sin(a) * r * 1.3, .45 + Math.cos(a) * r, .7).applyMatrix4(M); };
  ctx.on(t => {
    gn = 0; const M = B.chest.matrixWorld;
    if (t > .55 && t < 1.6) for (let e = 0; e < 6; e++) { const s = .60 + e * .072, x = t - s; if (x < 0) continue; const k = 1 - Math.exp(-x * 14), out = 1 - smooth(1.42, 1.56, t), pop = 1 + 3.4 * bump(1.37, 1.41, 1.42, 1.56, t); glow(seedAt(e, t, v), (.62 + .08 * Math.sin(t * 23 + e)) * k * pop, COL[e], 1.9 * k * out); }
    const c = bump(4.145, 4.155, 4.165, 4.3, t); v.set(0, .7, -.6); glow(v, 22 * c + 4, warm, 1.7 * c); glow(v, 2.6, warm, .5 * smooth(4.15, 4.2, t) * Math.exp(-(t - 4.15) * 3));
    for (let e = 0; e < 6; e++) { const x = t - T.grow[e]; if (x > -.25 && x < .7) glow(U.uBack.value, 4.2, COL[e], 1.25 * bump(-.25, .02, .05, .7, x)); }
    // the light inside the bud, and the short core of the burst
    const b = smooth(11.7, 12.2, t) * (t < 12.6 ? 1 : 0), br = smooth(12.3, 12.58, t); v.copy(B.hips.position); v.y += 1.2; glow(v, 14 + 4 * br, warm, b * (.16 + .5 * br));
    if (t > 12.6) { const x = t - 12.6; w.copy(v); w.z += 3; glow(w, 30 + 160 * x, warm, 2.3 * Math.exp(-x * 9)); w.z -= 1.6; glow(w, 7.5, white, .75 * smooth(12.66, 12.8, t) * (1 - smooth(14.3, 14.7, t))); w.z += 1.6; glow(w, 15, warm, .42 * smooth(12.7, 12.9, t) * (1 - smooth(14.2, 14.5, t)) * (1 + .8 * Math.exp(-Math.max(0, t - 13.2) * 8) * (t > 13.2) + 1.2 * Math.exp(-Math.max(0, t - 13.7) * 6) * (t > 13.7))); }
    if (t > 14.2 && t < 14.7) { v.copy(B.hips.position); v.y -= 12 + (t - 14.2) * 60; glow(v, 60, warm, 1.1 * Math.exp(-(t - 14.2) * 9)); }
    gg.instanceCount = gn; glows.visible = gn > 0; gp.needsUpdate = gc.needsUpdate = true;
    // one travelling light for everything near the player
    const P = U.uGlowPos.value, L = U.uGlowCol.value; P.copy(B.hips.position); let k = .55 * bump(1.38, 1.42, 1.44, 1.8, t) + 2.4 * bump(4.14, 4.16, 4.18, 4.6, t) + .5 * bump(4.14, 4.2, 4.6, 5.3, t); L.set(1, .85, .62).multiplyScalar(k); if (t > 4 && t < 5.4) P.set(0, 1.6, -1.2);
    let hit = 0; for (let e = 0; e < 6; e++) { const h = bump(-.1, .05, .1, .8, t - T.grow[e]); L.x += COL[e].r * h * 1.1; L.y += COL[e].g * h * 1.1; L.z += COL[e].b * h * 1.1; hit = Math.max(hit, h); } if (hit > 0) P.copy(U.uBack.value).addScaledVector(v.set(0, .3, .9).transformDirection(M), 1.6);
    if (t > 11.6 && t < 12.6) L.setScalar(.7 + 1.6 * br).multiply(v.set(1, .88, .7)); if (t >= 12.6 && t < 14.6) { const q = (1 - smooth(14.2, 14.6, t)); P.set(B.hips.position.x, B.hips.position.y + 10, B.hips.position.z - 24); L.set(1, .9, .82).multiplyScalar(q * (1.15 + 2.6 * Math.exp(-(t - 12.6) * 7) + .9 * bump(13.2, 13.23, 13.25, 13.6, t) + 1.2 * bump(13.7, 13.73, 13.75, 14.2, t))); }
  });

  /* ---------- 1.05 the push of the jump, 16.7 the soft landing ---------- */
  const ringDust = (t0, n, R, a, up, seed, life = .95) => swarm(ctx, 'puff', n, `float x_; vec3 path(float t){ x_=(t-${fl(t0)})/${fl(life)}; float x=max(x_,0.),a=aS.x*TAU,r=.6+${fl(R)}*(.55+.6*aS.y)*(1.-exp(-x*3.4)); return vec3(sin(a)*r,.18+aS.z*${fl(up)}*x,cos(a)*r); } float size(float t){ path(t); gC=vec3(.62,.63,.66); gA=${fl(a)}*ss(0.,.08,x_)*pow(sat(1.-x_),1.6); return x_<0.||x_>1.?0.:(.35+aR.x*.7)*(.7+2.4*x_); }`, { seed, order: 8, on: [t0, t0 + life] });
  ringDust(1.05, 90, 6.5, .42, 1.6, 21); ringDust(16.7, 44, 3.2, .26, .7, 22, 1.1);

  // a torn ring of pressure: bends what is behind it and carries a thin light
  const ring = (t0, dur, R0, R1, flat, tint, a, at = null, w_ = .10) => {
    const u = { uX: { value: 0 }, uC: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(tint || '#ffffff') } };
    const m = add(ctx.T, quadGeo, mat({ ...PRE, uniforms: u, defines: { FLAT: flat ? 1 : 0, SIX: tint ? 0 : 1 }, vertexShader: `varying vec2 vU; varying vec3 vW; varying float vZ; uniform vec4 uC; void main(){ vU=position.xy*1.15; vec3 p=FLAT==1?vec3(vU.x,0.,vU.y):vec3(vU,0.); vW=uC.xyz+p*uC.w; vec4 c=viewMatrix*vec4(vW,1.); vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 vU; varying vec3 vW; varying float vZ; uniform float uX; uniform vec3 uTint; void main(){ float r=length(vU); if(r>1.14) discard; vec2 d=vU/max(r,1e-3); float an=atan(vU.y,vU.x); float n=n2l(d*.33+uX*.1).r,n1=n2l(d*1.1+r*.4-uX*.3).r; float q=r-.92-(n-.5)*.13; float w=${fl(w_)}*(.5+n1); float b=exp(-q*q/(w*w))*ss(1.14,1.05,r); float thin=exp(-q*q/(w*w*.03)); float f=pow(1.-uX,1.5); vec2 uv=gl_FragCoord.xy/uRes; vec2 sd=normalize((viewMatrix*vec4(FLAT==1?vec3(d.x,0.,d.y):vec3(d,0.),0.)).xy+1e-4); vec3 bg=textureLod(tScene,uv-sd*b*f*.035,0.).rgb;
  vec3 c=uTint; if(SIX==1){ float k=an/TAU*6.+n*2.+6.; c=mix(ECOL[int(mod(k,6.))],ECOL[int(mod(k+1.,6.))],ss(.3,1.,fract(k)))*1.1+.12; } float s=sat((sceneZ(uv)-vZ)*.5+.8); float al=b*f*s*.75; gl_FragColor=vec4(bg*al+c*(thin*(.4+n1)*1.1+b*.16)*f*s*${fl(a)},al); }` }), 24);
    ctx.on(t => { const x = (t - t0) / dur; m.visible = x > 0 && x < 1; if (!m.visible) return; u.uX.value = x; const p = at === null ? U.uPl.value : at; u.uC.value.set(p.x, flat && at === null ? .12 : p.y + (flat ? 0 : 2), p.z + (flat ? 0 : 5), lerp(R0, R1, 1 - Math.pow(1 - x, 2.4))); });
  };
  const floor = new THREE.Vector3(0, .12, 0);
  ring(1.05, .6, .8, 15, true, '#e8f0ff', .30, floor); ring(2.02, .55, 3, 26, true, '#ffe6cf', .5, new THREE.Vector3(0, 12, 0)); ring(4.15, .75, 2, 150, true, '#ffd9a8', .7, new THREE.Vector3(0, .5, 0)); ring(4.17, .55, 1, 60, true, '#fff0dc', .8, new THREE.Vector3(0, 1.4, 0), .07);
  ring(12.6, .75, 8, 175, false, null, 1.5, null, .08); ring(13.2, .5, 12, 120, false, null, 1.0, null, .07); ring(13.7, .55, 14, 150, false, null, 1.35, null, .08); ring(12.6, .9, 8, 420, true, '#ffe9cc', 1.5, new THREE.Vector3(0, 6, 0), .05);

  swarm(ctx, 'spark', 420, `float x_; vec3 path(float t){ x_=t-1.4-floor(aS.x*6.)*.012; float x=max(x_,0.); float e=floor(aS.x*5.999); float a=(e+aS.y)*1.0472; vec3 d=vec3(sin(a)*(.6+aS.z),cos(a)*(.6+aS.z),.5*aS.w+.1); return pathAt(1,t)+d*(1.+13.*(1.-exp(-x*7.))); } float size(float t){ path(t); gC=ECOL[int(aS.x*5.999)]*1.1; gStretch=1.3; gA=sat(1.-x_*3.6); return x_<0.?0.:.05+.07*aR.x; }`, { seed: 30, order: 19, on: [1.4, 1.75] });

  /* ---------- trails of the wing tips: ribbons through where the tips have been ---------- */
  { const S = 40, n = 6, P = [], I = []; for (let e = 0; e < n; e++) for (let i = 0; i <= S; i++) { P.push(-1, i / S, e, 1, i / S, e); if (i < S) { const a = (e * (S + 1) + i) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const u = { uLen: { value: .3 }, uWid: { value: .2 }, uA: { value: 0 } };
    const m = add(ctx.T, g, mat({ ...PRE, uniforms: u, vertexShader: `uniform float uLen,uWid; varying vec2 vU; varying vec3 vC,vW; void main(){ int r=2+int(position.z); float t=uT-position.y*uLen; vec3 p=pathAt(r,t),q=pathAt(r,t-.012); vec3 d=p-q; vec3 s=cross(d,cameraPosition-p); float l=length(s); s=l>1e-5?s/l:vec3(0.); vec3 w=p+s*position.x*uWid*(1.-position.y*.6); vU=position.xy; vC=ECOL[int(position.z)]; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform float uA; varying vec2 vU; varying vec3 vC,vW; void main(){ float x=1.-vU.x*vU.x; float n=n2(vec2(vU.y*.8-uT*.4,vC.r*3.+vU.x*.06)).r; float a=x*x*pow(1.-vU.y,1.6)*ss(0.,.06,vU.y)*(.4+n*1.2)*uA; gl_FragColor=vec4(vC*1.3*a,a*.25); }` }), 22);
    ctx.on(t => { const a = bump(1.6, 1.95, 2.7, 3.1, t) * .7 + bump(3.35, 3.55, 4.13, 4.16, t) * 1.1 + bump(12.61, 12.66, 12.95, 13.1, t) * .9 + bump(14.18, 14.24, 14.45, 14.6, t); u.uA.value = a; m.visible = a > .003; u.uLen.value = t > 12 ? .16 : .3; u.uWid.value = t > 12 ? 2.6 : t > 3.3 ? .42 : .5; }); }

  /* ---------- 3.3 the burning trail of the dive ---------- */
  const TRAIL = `float a_; vec3 path(float t){ float life=.62; float k=floor((t-aS.x*life)/life); float b=k*life+aS.x*life; a_=(t-b)/life; if(b<3.3||b>4.13){a_=-1.;} vec3 p=pathAt(0,b); float an=b*46.+aS.y*TAU,r=(.25+a_*2.6)*sqrt(aS.z); return p+vec3(cos(an)*r,(aR.y-.5)*3.+a_*3.,sin(an)*r); }`;
  swarm(ctx, 'fire', 900, TRAIL + `float size(float t){ path(t); gStretch=1.5; gWide=.62; gA=ss(.05,.14,a_)*pow(sat(1.-a_),1.1)*.9; return a_<.05?0.:(1.1+1.5*aR.x)*(1.-.45*a_); }`, { seed: 31, order: 18, on: [3.3, 4.5] });
  swarm(ctx, 'spark', 700, TRAIL.replace('a_*2.6', 'a_*6.5') + `float size(float t){ path(t); gC=ECOL[int(aR.x*5.99)]*1.2; gStretch=.8; gA=pow(sat(1.-a_),1.4); return a_<0.?0.:.10+.13*aR.z; }`, { seed: 32, order: 19, on: [3.3, 4.6] });
  swarm(ctx, 'puff', 110, TRAIL.replace('a_*2.6', 'a_*3.2').replace('life=.62', 'life=.95') + `float size(float t){ path(t); gC=vec3(.20,.13,.20); gG=.9*exp(-a_*5.); gA=.30*ss(0.,.12,a_)*sat(1.-a_); return a_<0.?0.:1.1+a_*3.6; }`, { seed: 33, order: 9, on: [3.3, 4.8] });

  /* ---------- 4.15 the crash ---------- */
  ringDust(4.15, 170, 32, .40, 5, 23, 1.15);
  swarm(ctx, 'stone', 170, `float x_; vec3 path(float t){ x_=t-4.15; float x=max(x_,0.),a=aS.x*TAU,sp=5.+34.*aS.y*aS.y; float y=(6.+26.*aS.z)*x-30.*x*x; return vec3(sin(a)*(4.5+sp*x),max(y,.0),cos(a)*(4.5+sp*x)); } float size(float t){ path(t); gC=vec3(2.6,2.6,2.7); gG=16.; return x_<0.?0.:(.04+aR.x*aR.x*aR.x*.20)*ss(.95,.7,x_); }`, { seed: 34, on: [4.15, 5.1] });
  swarm(ctx, 'spark', 340, `float x_; vec3 path(float t){ x_=t-4.15; float x=max(x_,0.),a=aS.x*TAU,sp=10.+66.*aS.y; return vec3(sin(a)*sp*x,.4+(5.+42.*aS.z)*x-34.*x*x,cos(a)*sp*x); } float size(float t){ gC=mix(${C('#ffb35a')},ECOL[int(aR.x*5.99)],.6); gA=sat(1.-(t-4.15)*1.7); path(t); return x_<0.?0.:.10+.12*aR.y; }`, { seed: 35, order: 19, on: [4.15, 4.8] });

  /* ---------- feathers: they carry the lands outwards, burst from the bud, and fall at the end ---------- */
  const FEA = (list) => { const o = new Float32Array(list.length * 4), e = new Float32Array(list.length); list.forEach((l, i) => { o.set(l.slice(0, 4), i * 4); e[i] = l[4]; }); return { aO: new THREE.InstancedBufferAttribute(o, 4), aE: new THREE.InstancedBufferAttribute(e, 1) }; };
  const b1 = births(false, 2.2);
  swarm(ctx, 'feather', b1.length, `attribute vec4 aO; attribute float aE; float x_; vec3 path(float t){ x_=t-aO.w; float x=max(x_,0.); float az=(30.+60.*aE)*.0174533+(aS.x-.5)*1.0; float q=.25+.95*aS.y; float R=2.+q*(60.*x+640.*pow(x,2.7)); vec3 p=vec3(sin(az)*R,3.+(4.+18.*aR.x)*ss(0.,.35,x)*(1.+R*.012)-6.*x*x+sin(t*7.+aS.z*30.)*(.6+R*.01),cos(az)*R); return mix(aO.xyz+vec3(0.,x*8.,0.),p,ss(0.,.34,x)); }
float size(float t){ path(t); gC=ECOL[int(aE)]; gG=11.; gA=.55; float R=length(path(t).xz); return x_<0.?0.:(.45+.65*aR.y+R*.011)*ss(0.,.06,x_)*ss(1.35,.95,x_); }`, { seed: 41, attrs: FEA(b1), on: [4.15, 6.1] });
  swarm(ctx, 'feather', 2600, `float x_; vec3 path(float t){ x_=t-12.6; float x=max(x_,0.); vec3 o=pathAt(0,12.6); float a=aS.x*TAU,z=aS.y*2.-1.; vec3 d=vec3(cos(a)*sqrt(1.-z*z),z*.85+.1,sin(a)*sqrt(1.-z*z)); float sp=(75.+190.*aS.z)*(1.-exp(-x*2.6))/2.6*1.35; return o+vec3(0.,14.*ss(0.,.2,x),0.)+d*(2.+sp)+vec3(sin(t*4.+aR.x*30.),sin(t*3.+aR.y*30.),cos(t*4.+aR.z*30.))*x*2.2-vec3(0.,5.*x*x,0.); }
float size(float t){ path(t); int e=int(aR.x*5.99); gC=ECOL[e]; gG=10.; gA=.4+1.4*exp(-x_*3.5); return x_<0.||uWallR>60.?0.:(.7+1.9*aR.y*aR.y)*ss(0.,.05,x_)*ss(.75+.8*aR.w,.35+.6*aR.w,x_); }`, { seed: 42, on: [12.6, 14.2] });
  swarm(ctx, 'spark', 1300, `float x_; vec3 path(float t){ x_=t-12.6-aS.w*.05; float x=max(x_,0.); vec3 o=pathAt(0,12.6); float a=aS.x*TAU,z=aS.y*2.-1.; vec3 d=vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z)); return o+vec3(0.,14.*ss(0.,.2,x),0.)+d*(3.+(90.+300.*aS.z)*(1.-exp(-x*3.))/3.)-vec3(0.,16.*x*x,0.); } float size(float t){ path(t); gC=ECOL[int(aR.x*5.99)]*1.1; gStretch=.7; gA=ss(0.,.03,x_)*pow(sat(1.-x_/(.5+.8*aR.y)),1.3)*.7; return x_<0.?0.:.16+.28*aR.z; }`, { seed: 43, order: 23, on: [12.6, 14.0] });
  const b2 = births(true, 1.3, .05);
  swarm(ctx, 'feather', b2.length, `attribute vec4 aO; attribute float aE; float x_; vec3 path(float t){ x_=t-aO.w; float x=max(x_,0.),k=1.-exp(-x*2.6); vec2 o=aO.xz; vec3 p=aO.xyz; p.xz+=normalize(o+1e-3)*(10.+24.*aS.x)*k; p.xz*=mix(1.,.45+.65*aS.y,ss(.1,1.9,x)); float fall=(5.+4.*aS.z)*x+10.5*x*x*(.55+.6*aS.w); p.y-=fall; float s=sat(x*1.4); p+=vec3(sin(t*2.3+aS.x*30.)*1.7,sin(t*3.1+aS.y*20.)*.6,cos(t*2.+aS.z*30.)*1.7)*s; p.y=max(p.y,.08+aR.x*.05); return p; }
float size(float t){ vec3 p=path(t); gC=ECOL[int(aE)]; gG=p.y<.2?0.:5.; gA=.45*uDusk+.12; return x_<0.?0.:mix(3.4,.45+.45*aR.y,ss(.0,1.9,x_))*ss(0.,.05,x_)*ss(17.1-aR.z*.7,16.4-aR.z*.7,t)*(aR.w<.55||x_<1.?1.:ss(1.8,1.,x_)); }`, { seed: 44, attrs: FEA(b2), on: [14.4, 17.15] });

  // the first feathers are torn off by the beat itself and drift down all around, also close to the lens
  swarm(ctx, 'feather', 900, `float x_; vec3 path(float t){ x_=t-14.3-aS.w*.12; float x=max(x_,0.); vec3 o=pathAt(0,14.3); float a=aS.x*TAU,R=20.+190.*sqrt(aS.y); vec3 p=o+vec3(sin(a)*R,(aS.z-.35)*110.,cos(a)*R)*(1.-exp(-x*4.)); p+=vec3(sin(t*2.1+aR.x*30.),0.,cos(t*1.9+aR.y*30.))*2.*sat(x); p.y-=(9.+14.*aR.z)*x+6.*x*x; p.y=max(p.y,.1+aR.x*.05); return p; } float size(float t){ vec3 p=path(t); gC=ECOL[int(aR.x*5.99)]; gG=p.y<.2?0.:6.; gA=.4*uDusk+.12; return x_<0.?0.:(1.0+1.5*aR.y*aR.y)*ss(0.,.08,x_)*ss(2.+.35*aR.w,1.5+.35*aR.w,x_); }`, { seed: 45, on: [14.3, 16.8] });

  /* ---------- 7 to 11.5: the power of each land winds around the player and dives into the back ---------- */
  const STREAM = e => { const a0 = 30 + 60 * e, a1 = e < 4 ? 360 : 720, hi = [-1, 1, .6, -1, 1, -.4][e]; return `
vec3 spine(float u,float t){ vec3 P=pathAt(0,t),Bk=pathAt(1,t); float an=mix(${fl(a0)},${fl(a1)},pow(u,${e < 4 ? '1.15' : '2.2'}))*.0174533; float rho=66.*pow(1.-u,2.3)+8.5*sin(PI*pow(u,.8))+.6; vec2 d=vec2(sin(an),cos(an)); float front=ss(.1,1.,-d.y)*ss(.15,.5,u); float y=mix(${fl(e === LEAF ? 34 : e === FIRE ? 30 : 9)},P.y+.8,ss(0.,.55,u))+${fl(hi)}*6.5*sin(u*TAU*.9)*ss(1.,.7,u)*(1.-front)-front*6.5; vec3 p=vec3(P.x*u+d.x*rho,y,P.z*u+d.y*rho); return mix(p,Bk,ss(.80,1.,u)); }`; };
  const CNT = [2000, 800, 620, 620, 900, 460];
  for (let e = 0; e < 6; e++) {
    const g = T.grow[e], t0 = g - 1.3;
    swarm(ctx, KINDS[e], CNT[e], STREAM(e) + `float u_; vec3 path(float t){ float b=${fl(t0)}+aS.x*1.0; u_=(t-b)/1.22; float u=pow(sat(u_),1.12); vec3 p=spine(u,t); float r=(${e === 3 ? '2.2' : '3.0'}*pow(1.-u,.8)+.35)*sqrt(aR.x),a=aS.y*TAU+u*13.; return p+vec3(cos(a)*r,sin(a*1.1+aR.z*6.)*r,sin(a)*r); }
float size(float t){ path(t); gG=8.; gStretch=${e === 3 ? '1.1' : '1.4'}; gA=${e === 4 ? 'aR.y>.4?2.:1.' : e === 0 ? '.75' : '1.'}; ${e === 3 ? 'gWide=.7;' : ''} return u_<0.||u_>1.?0.:${['.13+.30*aR.w', '.07+.26*aR.w*aR.w', '.20+.62*aR.w*aR.w', '.40+.55*aR.w', '.20+.22*aR.w', '.13+.55*aR.w*aR.w'][e]}*ss(0.,.08,u_)*mix(1.5,.62,u_); }`.replace(/return u_<0\.\|\|u_>1\.\?0\.:(.*?)\*ss/, (_, x) => `return u_<0.||u_>1.?0.:(${x})*ss`), { seed: 50 + e, order: 17, on: [t0, g + 1] });
    if (e === FIRE || e === STONE || e === ICE) swarm(ctx, 'spark', 320, STREAM(e) + `float u_; vec3 path(float t){ float b=${fl(t0)}+aS.x*1.0; u_=(t-b)/1.22; vec3 p=spine(sat(u_),t); float r=3.6*sat(1.-u_)+.6; return p+(aR.xyz-.5)*r*2.; } float size(float t){ path(t); gC=ECOL[${e}]; gA=.9; return u_<0.||u_>1.?0.:.12+.12*aR.w; }`, { seed: 60 + e, order: 18, on: [t0, g + 1] });
    // the closed body of the stream
    const S = 120, R = 9, P = [], I = []; for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { P.push(j / R, i / S, 0); if (i < S && j < R) { const a = i * (R + 1) + j, b = a + R + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); const u = { uH: { value: 0 }, uTl: { value: 0 } }, hot = e === FIRE || e === SAND;
    const m = add(hot ? ctx.T : ctx.O, geo, mat({ ...(hot ? PRE : {}), uniforms: u, defines: { E: e }, vertexShader: STREAM(e) + tubeV('uniform float uH,uTl;', 'mix(uTl,uH,position.y)', 'spine(U_,uT)', '(.62*pow(1.-U_,.5)+.18)*(.65+.7*n2l(vec2(U_*2.-uT*.5,.2)).r)*ss(0.,.06,position.y)*ss(1.,.95,position.y*step(U_,.97))', 9), fragmentShader: MATS + tubeF }), 16);
    ctx.on(t => { u.uH.value = clamp((t - t0) / 1.2); u.uTl.value = clamp((t - t0 - 1.05) / 1.15); m.visible = t > t0 && t < g + .95 && u.uH.value > u.uTl.value + .01; });
  }

  /* ---------- 12.3 the last breath ---------- */
  swarm(ctx, 'spark', 1100, `float u_; vec3 path(float t){ u_=(t-12.28-aS.x*.13)/.19; float u=sat(u_),k=u*u; float e=floor(aS.y*5.999),th=floor(aS.z*4.),az=(e+(th+.5)/4.+(aR.y-.5)*.035)*1.0471976; float R=24.+130.*aS.w; vec3 A=vec3(sin(az+k*.7)*R,3.+hash(e*4.+th)*22.+aR.x*2.5,cos(az+k*.7)*R),B_=pathAt(0,t)+(aR.yzw-.5)*vec3(3.,9.,3.)+vec3(0.,1.5,0.); return mix(A,B_,k); } float size(float t){ path(t); gC=ECOL[int(aS.y*5.999)]; gStretch=.3; gA=.8*ss(0.,.25,u_); return u_<0.||u_>1.?0.:.10+.12*aR.w; }`, { seed: 70, order: 20, on: [12.28, 12.62] });
  for (let e = 0; e < 6; e++) swarm(ctx, KINDS[e], [260, 130, 110, 110, 170, 110][e], `float u_; vec3 path(float t){ u_=(t-12.27-aS.x*.12)/.2; float u=sat(u_),k=u*u; float th=floor(aS.z*4.),az=(${e}.+(th+.5)/4.+(aR.y-.5)*.06)*1.0471976,R=24.+90.*aS.w; vec3 A=vec3(sin(az+k*.7)*R,3.+hash(${e}.*4.+th)*22.+aR.x*3.,cos(az+k*.7)*R),B_=pathAt(0,t)+(aR.yzw-.5)*vec3(5.,12.,5.); return mix(A,B_,k); } float size(float t){ path(t); gG=9.; gA=1.; gStretch=.25; return u_<0.||u_>1.?0.:(${['.4', '.2', '.5', '.35', '.36', '.55'][e]})*(.4+aR.w)*ss(0.,.2,u_)*ss(1.,.8,u_); }`, { seed: 71 + e, order: 17, on: [12.27, 12.62] });

  /* ---------- 12.6 six fans of light, and the light that falls through the torn clouds ---------- */
  { const u = { uA: { value: 0 }, uC: { value: new THREE.Vector3() }, uX: { value: 0 } };
    const m = add(ctx.T, quadGeo, mat({ ...PRE, uniforms: u, vertexShader: `uniform vec3 uC; varying vec2 vU; varying float vZ; void main(){ vU=position.xy; vec4 c=viewMatrix*vec4(uC+vec3(position.xy*210.,0.),1.); vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `uniform float uA,uX; varying vec2 vU; varying float vZ; void main(){ float r=length(vU); if(r>1.) discard; float a=atan(vU.x,vU.y); const float M[6]=float[6](1.02,-1.02,0.,2.02,-2.02,3.1416); const int E_[6]=int[6](4,1,2,0,5,3); vec3 c=vec3(0.); float n=n2l(vec2(a*.9+uX*.05,.3)).r,n1=n2l(vec2(a*3.3-uX*.08,.7)).r; for(int i=0;i<6;i++){ float d=abs(mod(a-M[i]+PI,TAU)-PI); float w=.20+.05*sin(float(i)*2.1); c+=ECOL[E_[i]]*exp(-d*d/(w*w*.55)); } float reach=ss(0.,1.,uX*6.); float f=ss(.015,.08,r)*pow(max(1.-r/max(reach,.01),0.),1.35)*(.35+1.1*n*n1*2.); float s=sat((sceneZ(gl_FragCoord.xy/uRes)-vZ)*.02+.6); gl_FragColor=vec4(c*f*uA*s,0.); }` }), 3);
    ctx.on(t => { const x = t - 12.6; m.visible = x > 0 && t < 14.4; if (!m.visible) return; u.uX.value = x; u.uA.value = (1.15 * Math.exp(-x * 3) + .24 + .5 * bump(13.2, 13.24, 13.28, 13.6, t) + .7 * bump(13.7, 13.74, 13.8, 14.2, t)) * (1 - smooth(14.2, 14.4, t)); u.uC.value.copy(B.hips.position); u.uC.value.z += 9; }); }
  { const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, .5, 0), u = { uA: { value: 0 } };
    const m = add(ctx.T, g, mat({ ...PRE, uniforms: u, vertexShader: `varying vec3 vN,vW; varying vec2 vU; void main(){ float R=mix(66.,190.,position.y); vec3 p=vec3(position.x*R,position.y*560.-8.,position.z*R+8.); vN=normalize(vec3(position.x,-.2,position.z)); vW=p; vU=vec2(uv.x,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uA; varying vec3 vN,vW; varying vec2 vU; void main(){ vec3 v=normalize(cameraPosition-vW); float f=abs(dot(normalize(vN),v)); float n=n2l(vec2(vU.x*2.,uT*.02)).r*n2l(vec2(vU.x*5.,.4-uT*.03)).r*3.; float a=pow(f,2.2)*n*ss(0.,.12,vU.y)*ss(1.,.55,vU.y)*uA; gl_FragColor=vec4(${C('#ffe2b8')}*a,0.); }` }), 4);
    ctx.on(t => { u.uA.value = .13 * smooth(12.66, 12.95, t) * (1 - smooth(14.3, 14.9, t)); m.visible = u.uA.value > .001; }); }
  swarm(ctx, 'puff', 210, `float x_; vec3 path(float t){ x_=t-12.62; float a=aS.x*TAU,R=uShockR*(.86+.16*aS.y); return vec3(sin(a)*R,2.+aS.z*aS.z*(8.+R*.06),cos(a)*R); } float size(float t){ vec3 p=path(t); int e=int(mod(floor(warpAz(p.xz)/TAU*6.+6.),6.)); gC=mix(ECOL[e],vec3(.9),.35); gA=.42*exp(-max(x_,0.)*1.6); return x_<0.||uShockR>1100.?0.:4.+uShockR*.05*(.6+aR.x); }`, { seed: 80, order: 12, on: [12.62, 13.9] });

  /* ---------- 12.9 the wheel, 14.2 the wall it becomes ---------- */
  const WHEEL = `
float phi(float t){ float x=max(t-12.9,0.),y=max(t-13.2,0.),z=max(t-13.7,0.); return x*.62+y*y/(y+.5)*.8+4.6*z*z; }
float flare(float t){ return exp(-max(t-13.2,0.)*7.)*step(13.2,t)+1.3*exp(-max(t-13.7,0.)*6.)*step(13.7,t); }
vec3 ringP(float ring,float al,float dr,float dz,float t){ float R=ring<.5?58.5:(ring<1.5?46.:34.5); R=(R+dr)*(1.+.045*flare(t)-.12*ss(13.7,14.16,t)); al+=(ring>.5&&ring<1.5?-1.25:1.)*phi(t)*(1.+.12*ring); return pathAt(0,t)+vec3(cos(al)*R,13.+sin(al)*R,14.+dz-sin(al)*R*.06); }
float wallR_(float t){ float x=max(t-14.3,0.); return x<=0.?0.:8.+250.*x*sqrt(x)+2400.*x*x*x; }`;
  const WN = [3000, 1500, 1500, 1500, 2300, 1250];
  for (let e = 0; e < 6; e++) {
    swarm(ctx, KINDS[e], WN[e], WHEEL + `float g_; vec3 path(float t){ float b=12.88+aS.x*.52; g_=(t-b)/.55; float u=sat(g_); float ring=aR.z<.45?0.:(aR.z<.76?1.:2.); float al=(${e}.+aS.y)*1.0471976+ring*1.25,cl=n2l(vec2(al*.9,ring*.3)).r; vec3 W=ringP(ring,al,(aR.x-.5)*(5.+9.*cl),(aR.y-.5)*9.,min(t,14.24)); if(u<1.){ vec3 A=pathAt(${2 + e},t),P=pathAt(0,t); vec3 M=A+(A-P)*.42+vec3(0.,6.,16.); float k=u*u*(3.-2.*u); vec3 q=mix(mix(A,M,k),mix(M,W,k),k); W=q+(aR.xyw-.5)*7.*sin(PI*u); }
 if(t>14.2){ float x=t-14.2,k=ss(0.,.26+.08*aS.z,x); float az=(${e}.5+(aS.w-.5)*2.4)*1.0471976+x*.5,H=44.+wallR_(t)*.03; float Rw=max(wallR_(t)*(.86+.22*aR.w),6.); float y=(H+wallR_(t)*.07)*pow(aR.x,1.4)*1.15+sin(t*9.+aS.z*40.)*3.; vec3 D=vec3(sin(az)*Rw,y,cos(az)*Rw); W.y-=x*x*520.*(1.-k); W.y=max(W.y,1.); W=mix(W,D,k); } return W; }
float size(float t){ vec3 p=path(t); gG=7.; gStretch=1.15; float f=flare(t); gA=${e === 4 ? 'aR.y>.3?2.:1.' : '1.'}; gC=vec3(1.+.5*f); float s=${['.62+.8*aR.w', '.20+.85*aR.w*aR.w', '.5+1.6*aR.w*aR.w', '1.5+2.0*aR.w', '.50+.45*aR.w', '.35+1.75*aR.w*aR.w*aR.w'][e]}; float R=length(p.xz); if(t>14.25) s*=1.+min(R,900.)*${e === FIRE ? '.003' : '.0075'}; ${e === FIRE || e === SAND ? 's*=aS.z<.4?1.:ss(14.5,14.32,t);' : ''} return g_<0.?0.:s*ss(0.,.12,g_)*(1.+.3*f)*ss(15.65,15.3,t); }`, { seed: 90 + e, order: e === SAND ? 6 : 7, on: [12.88, 15.65] });
    // the body of its three arcs
    const S = 60, R = 10, P = [], I = []; for (let r = 0; r < 3; r++) for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { P.push(j / R, i / S, r); if (i < S && j < R) { const a = (r * (S + 1) + i) * (R + 1) + j, b = a + R + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); const u = { uFill: { value: 0 } }, hot = e === FIRE || e === SAND;
    const m = add(hot ? ctx.T : ctx.O, geo, mat({ ...(hot ? PRE : {}), uniforms: u, defines: { E: e, WHEEL: 1 }, vertexShader: WHEEL + tubeV('uniform float uFill;', 'position.y*1.06-.03', `ringP(position.z,(${e}.+U_)*1.0471976+position.z*1.25,(n2l(vec2(U_*1.3+${e}.*.3,position.z*.4)).r-.5)*7.,0.,uT)`, '(3.5-.7*position.z)*(.45+.95*n2l(vec2(U_*1.7-uT*.1,.6+position.z*.3)).r)*(.55+.45*uFill)', 40), fragmentShader: MATS + 'uniform float uFill;' + tubeF }), 5);
    ctx.on(t => { u.uFill.value = smooth(13.1, 13.75, t) * (1 - smooth(14.2, 14.3, t)); m.visible = u.uFill.value > .01; });
  }
  // sparks: they leap off the feathers at every pulse, and everything loose is dragged up before the beat
  { const list = [], r = rng(8), o = new THREE.Vector3(); for (const p of T.pulse) for (let i = 0; i < 1500; i++) { const e = i % 6, f = Math.floor(r() * 28), x = r(), q = FEATHERS[f].q; list.push([p + .05 + q * .22 + x * .06, e, f, x]); }
    list.sort((a, b) => a[0] - b[0]); const a = []; let rt = -1; for (const [t, e, f, x] of list) { const tt = Math.round(t * 60) / 60; if (tt !== rt) rig(rt = tt); featherAt(e, f, .55 + .45 * x, tt, o); a.push([o.x, o.y, o.z, t, e]); }
    swarm(ctx, 'spark', a.length, `attribute vec4 aO; attribute float aE; float x_; vec3 path(float t){ x_=t-aO.w; float x=max(x_,0.); vec3 d=normalize(aO.xyz-pathAt(0,aO.w)+vec3(0.,0.,-8.))+(aR.xyz-.5)*.7; return aO.xyz+d*(30.+90.*aS.x)*(1.-exp(-x*3.))/3.-vec3(0.,11.*x*x,0.); } float size(float t){ path(t); gC=ECOL[int(aE)]*1.1; gStretch=1.3; gA=sat(1.-x_*1.9); return x_<0.?0.:.22+.38*aS.y; }`, { seed: 100, order: 23, attrs: FEA(a), on: [13.2, 14.6] }); }
  swarm(ctx, 'spark', 900, `float u_; vec3 path(float t){ u_=(t-13.68-aS.x*.3)/.45; float x=max(t-13.68-aS.x*.3,0.); float a=aS.y*TAU+x*2.5,R=14.+90.*aS.z; return vec3(sin(a)*R*(1.-.4*sat(u_)),2.+(60.+110.*aR.x)*x*x*2.2+aR.y*10.,cos(a)*R*(1.-.4*sat(u_))); } float size(float t){ path(t); gC=ECOL[int(aR.z*5.99)]; gStretch=.7; gA=ss(0.,.15,u_); return u_<0.||t>14.23?0.:.18+.25*aR.w; }`, { seed: 101, order: 20, on: [13.68, 14.24] });
  /* lightning between the wing tips */
  { const n = 7, S = 26, pos = new THREE.BufferAttribute(new Float32Array(n * (S + 1) * 6), 3), si = [], col = [], I = [], order = [ICE, FIRE, LEAF, SAND, STONE, WATER, ICE, LEAF]; for (let k = 0; k < n; k++) for (let i = 0; i <= S; i++) { si.push(-1, i / S, 1, i / S); const c = COL[order[k]].clone().lerp(COL[order[(k + 1) % 8]], i / S); col.push(c.r, c.g, c.b, c.r, c.g, c.b); if (i < S) { const a = (k * (S + 1) + i) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('aU', new THREE.Float32BufferAttribute(si, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(I);
    const m = add(ctx.T, g, mat({ ...PRE, uniforms: { uA: { value: 0 } }, vertexShader: `attribute vec2 aU; attribute vec3 aC; varying vec2 vU; varying vec3 vC; void main(){ vU=aU; vC=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `uniform float uA; varying vec2 vU; varying vec3 vC; void main(){ float x=abs(vU.x); float a=exp(-x*x*140.)*3.2+pow(1.-x,3.)*.55; gl_FragColor=vec4((vC*1.2+.15)*a*uA*ss(0.,.03,vU.y)*ss(1.,.97,vU.y),0.); }` }), 25);
    const tips = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()), p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3();
    ctx.on(t => { m.visible = t > 13.68 && t < 14.23; if (!m.visible) return; for (let e = 0; e < 6; e++) wingTip(e, t, tips[e]); const f = Math.floor(t * 26); let o = 0;
      for (let k = 0; k < n; k++) { const r = rng(f * 31 + k * 7), on = r() < .72, A = tips[order[k]], Z = tips[order[k + 1]], L = A.distanceTo(Z); q.copy(A); for (let i = 0; i <= S; i++) { const x = i / S; p.copy(A).lerp(Z, x); const env = Math.sin(Math.PI * x); p.y += env * L * .10; p.x += (r() - .5) * L * .11 * env; p.y += (r() - .5) * L * .11 * env; p.z += (r() - .5) * L * .11 * env - env * 3; d.copy(p).sub(q); if (i === 0) d.set(0, 1, 0); s.copy(ctx.camera.position).sub(p).cross(d).normalize().multiplyScalar(on ? 1.5 : 0); for (const z of [-1, 1]) { pos.setXYZ(o++, p.x + s.x * z, p.y + s.y * z, p.z + s.z * z); } q.copy(p); } }
      pos.needsUpdate = true; m.material.uniforms.uA.value = smooth(13.68, 13.85, t) * 1.1; }); }

  // the wall of wind itself: deep, torn, lit from inside, all six colours in it
  volume(ctx, `float h_(float h){ return .55*sin(h*2.2)-.25; }
float dens(vec3 p,out vec3 em){ float r=length(p.xz),W=uWallR; float ra=n2l(normalize(p.xz+1e-3)*.21+uT*.06).r,rb=n2l(normalize(p.xz+1e-3)*.63-uT*.09+vec2(p.y*.0045,-p.y*.003)).r; float H=(46.+W*.11)*(.42+.8*ra+.45*rb),T_=20.+W*.05; W*=.72+.56*rb; float az=atan(p.x,p.z); float s=(r-W)/T_; em=vec3(0.); if(s<-1.7||s>.8||p.y>H*1.5||p.y<0.) return 0.; float g=1./(1.+W*.0035); s-=h_(p.y/H); vec3 q=vec3(p.x*.012*g+az*.6,p.y*.016*g-uT*.55,p.z*.012*g+uT*.3); vec4 a=texture(tN3,q),b=texture(tN3,q*2.9+.2),c=texture(tN3,q*7.1); float n=a.g*.8+b.g*.45+c.g*.22-.62; float h=p.y/H; float d=ss(-1.6,-.25,s+n*1.5)*ss(.75,.05,s-n*.9)*ss(1.3,.3,h-n*1.25); d*=ss(.02,.45,n+.40);
  float k=mod(az/TAU*6.+6.+(a.r-.5)*2.6+h*.8+(b.r-.5)*1.2,6.); int i=int(k); vec3 col=mix(ECOL[i],ECOL[int(mod(float(i)+1.,6.))],ss(.35,1.,fract(k))); float core=exp(-pow(s+.15,2.)*7.)*ss(1.1,.0,h); em=col*(.16+.55*a.g*a.g+1.5*core*ss(.35,.75,b.g))*(.35+1.1*ss(.25,.7,c.g*.5+b.g*.5)); return d; }
void main(){ vec3 d=rayDir(),o=cameraPosition; float far=min(solid(d),uWallR*2.3+260.); float H=(46.+uWallR*.11)*2.; float x=0.; if(d.y>0.) far=min(far,max(0.,(H-o.y)/d.y)); else if(o.y>H) x=(H-o.y)/d.y; if(d.y>0.&&o.y>H) discard; float T_=20.+uWallR*.05; vec3 c=vec3(0.),em; float tr=1.; x+=T_*.10*jit();
  for(int i=0;i<80;i++){ if(x>far||tr<.03) break; vec3 p=o+d*x; float s=(length(p.xz)-uWallR); float out_=max(s-.8*T_-uWallR*.28,-s-1.7*T_-uWallR*.28); if(out_>0.){ x+=max(out_*.92,T_*.10); continue; } float st=T_*.115; float a=dens(p,em)*ss(6.,70.,x); if(a>.005){ vec3 l=mix(em,vec3(.5,.42,.42),.12)*(amb(vec3(0.,.7,0.))*.8+uSunCol*.30)+em*.8; float k=1.-exp(-a*st*.19*min(1.,40./T_)*1.4); c+=tr*k*l; tr*=1.-k; } x+=st; }
  float a=1.-tr; float f=ss(2600.,900.,uWallR); a*=f; c*=f; vec3 w=o+d*max(x*.8,1.); gl_FragColor=vec4(c,a); }`, {}, t => t > 14.3 && t < 15.62);

  /* ---------- what keeps falling off the wings ---------- */
  const shed = (e, n, life, drop, sz, ext = '') => swarm(ctx, KINDS[e], n, `float a_,L_; vec3 path(float t){ float life=${fl(life)}*(.6+.8*aS.y); float b=floor(t/life+aS.x)*life-aS.x*life; a_=(t-b)/life; float x=t-b; L_=b>12.62?5.:1.; vec3 Bk=pathAt(1,b),Q=pathAt(${2 + e},b); float s=pow(aS.z,.75)*.95+.05; vec3 p=mix(Bk,Q,s); p.y+=sin(s*PI)*1.2*L_; p+=(aR.xyz-.5)*vec3(1.6,2.6,1.6)*L_; return p+vec3(sin(t*3.+aS.w*20.)*.5,0.,cos(t*2.7+aS.w*20.)*.5)*x*L_+vec3(0.,${fl(drop)}*x*(1.+x*1.4)*L_,0.); }
float size(float t){ path(t); float b=t-a_*${fl(life)}*(.6+.8*aS.y); bool on=(b>1.46&&b<4.1)||(b>${fl(T.grow[e] + .3)}&&b<11.4)||(b>12.75&&b<14.3); gG=6.; ${ext} return !on||t>14.35?0.:(${sz})*ss(0.,.12,a_)*ss(1.,.6,a_)*(L_>2.?3.6:1.); }`, { seed: 110 + e, order: 22, on: [1.46, 14.35] });
  shed(SAND, 420, .8, -3.4, '.07+.13*aR.w', 'gA=.8;gStretch=1.3;'); shed(WATER, 300, .7, -5, '.025+.06*aR.w*aR.w'); shed(ICE, 170, .9, -2.4, '.07+.16*aR.w*aR.w'); shed(FIRE, 260, .45, 3.0, '.22+.34*aR.w', 'gA=.8;gWide=.6;'); shed(LEAF, 190, 1.5, -1.5, '.12+.10*aR.w', 'gA=aR.w>.5?2.:1.;'); shed(STONE, 170, .9, -4.6, '.05+.17*aR.w*aR.w');
}

/* tubes: position.x around, position.y along; the surface shows its material and is torn at its edges */
const tubeV = (head, U_, at, rad, len) => `${head} varying vec3 vW,vN; varying vec2 vU; varying float vR; void main(){ float U_=${U_}; vec3 p=${at}; float V_=U_; vec3 q; { float U_=V_+.012; q=${at}; } vec3 d=normalize(q-p+1e-5),s=normalize(cross(d,vec3(.13,.97,.21))),n=cross(s,d); float a=position.x*TAU; float r=${rad}; vec3 o=s*cos(a)+n*sin(a); r*=.8+.5*n2l(vec2(position.x,U_*${fl(len / 9)}-uT*.45)).r; vN=o; vW=p+o*r; vU=vec2(position.x,U_*${fl(len / 6)}); vR=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const tubeF = /* glsl */`varying vec3 vW,vN; varying vec2 vU; varying float vR; void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); if(dot(n,v)<0.)n=-n; float fl=uT*(E==0?.55:E==1?.7:E==3?.9:.35); vec4 a=n2(vec2(vU.x*1.0,vU.y*.45-fl)),b=n2(vec2(vU.x*2.,vU.y*1.1-fl*1.6)); float f=dot(n,v); vec4 o;
#ifdef WHEEL
  float gate=1.35-uFill*1.2;
#else
  float gate=E==4?.40:.12;
#endif
  float ends=ss(0.,.07,vR)*ss(1.,.93,vR);
#if E==0
  float d=ss(.0,.9,f)*ss(gate-.35,gate+.45,a.r*.8+b.r*.5)*ends*.8; vec3 c=mix(${C('#a8622a')},${C('#ffd488')},sat(b.r*1.7-.4+(n2(vU*vec2(4.,3.)).a-.5)*.8))*(uSunCol*.42+amb(n)*1.1)+${C('#ffb84a')}*.06; o=vec4(aerial(c,vW)*d,d);
#elif E==3
  float e=ss(.05,.95,f)*1.1-(1.-a.r)*.75-(1.-b.r)*.35+.22-max(gate-.12,0.)*.9; if(e<.01) discard; float d=ss(0.,.3,e)*ends; o=vec4(fire(sat(e*1.35))*d*1.05,d*.6);
#else
  if(a.r*.75+b.r*.45<gate+.25+(1.-ends)*.8) discard; vec3 c; vec3 nn=normalize(n+(vec3(a.r,b.r,a.g)-.5)*.9);
  #if E==1
    c=waterC(nn,v,vW,ss(.60,.78,b.r+a.r*.15)*.8+ss(.45,.1,f)*.25,.55+.4*a.r)+${C('#1e9cff')}*.10;
  #elif E==2
    c=iceC(flatN(vW,v),v,vW,vec3(vU*2.,a.r),.25+ss(.5,.1,f)*.5);
  #elif E==4
    c=leafC(mix(${C('#2f8a2c')},${C('#ff9cc8')},ss(.42,.55,b.r+(a.a-.5)*.3))*(.6+.7*n2(vU*vec2(5.,4.)).a),nn,v,vW);
  #else
    c=stoneC(flatN(vW,v),v,vW,vec3(vU*vec2(5.,6.),a.r*2.),1.2);
  #endif
  o=vec4(aerial(c,vW),1.);
#endif
  gl_FragColor=o; }`;

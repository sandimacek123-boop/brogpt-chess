import * as THREE from 'three';
import { C, mat, PRE, rng, TAU } from './common.js';
import { MATS } from './mats.js';

/* geometry of one piece: +y is its long axis */
const plane = (sx, sy) => new THREE.PlaneGeometry(2, 2, sx, sy);
function rock() { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(3), m = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); if (!m.has(k)) m.set(k, .72 + r() * .5); const s = m.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } return g; }
export function crystalGeo(sides = 6, base = false) { // a long crystal: prism with a slanted point
  const p = [], ring = (y, r, tw = 0) => Array.from({ length: sides }, (_, i) => { const a = (i + tw) / sides * TAU, k = 1 + .18 * Math.sin(i * 2.4 + 1); return [Math.cos(a) * r * k, y + (y > 0 ? .10 * Math.sin(i * 1.9) : 0), Math.sin(a) * r * k]; });
  const lo = ring(base ? 0 : -.55, base ? 1 : .8), mid = ring(base ? .62 : .35, .86), tip = [.12, 1, -.08], bot = base ? [0, 0, 0] : [0, -1, 0];
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; p.push(...lo[i], ...mid[i], ...mid[j], ...lo[i], ...mid[j], ...lo[j], ...mid[i], ...tip, ...mid[j], ...bot, ...lo[i], ...lo[j]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g;
}
const KIND = {
  sand:    { id: 0, geo: () => plane(1, 1), bill: 1, T: 1 },
  water:   { id: 1, geo: () => new THREE.IcosahedronGeometry(1, 1) },
  ice:     { id: 2, geo: () => crystalGeo(5) },
  fire:    { id: 3, geo: () => plane(1, 1), bill: 1, T: 1 },
  leaf:    { id: 4, geo: () => plane(2, 2) },
  stone:   { id: 5, geo: rock },
  feather: { id: 6, geo: () => plane(2, 4) },
  puff:    { id: 7, geo: () => plane(1, 1), bill: 1, T: 1 },
  lava:    { id: 9, geo: () => new THREE.IcosahedronGeometry(1, 1) },
  spark:   { id: 8, geo: () => plane(1, 1), bill: 1, T: 1 },
};
const VS = k => /* glsl */`
attribute vec4 aS, aR; varying vec2 vU; varying vec3 vW,vN,vL,vC; varying vec4 vA;
vec3 gC=vec3(1.); float gG=0., gA=1., gStretch=1., gWide=1.;
#MOTION#
mat3 axis(vec3 a,float s){ float c=cos(s),i=1.-c; s=sin(s); return mat3(a.x*a.x*i+c,a.y*a.x*i+a.z*s,a.z*a.x*i-a.y*s,a.x*a.y*i-a.z*s,a.y*a.y*i+c,a.z*a.y*i+a.x*s,a.x*a.z*i+a.y*s,a.y*a.z*i-a.x*s,a.z*a.z*i+c); }
void main(){ float s=size(uT); gl_Position=vec4(2.,2.,2.,1.); if(s<=0.) return;
  vec3 p=path(uT); vec3 vel=(path(uT+.012)-p)/.012; float sp=length(vel); // forward, so a piece just born never measures across its last life
  vU=position.xy; vA=vec4(aS.x,aS.w,gA,s); vC=gC; vL=position; vec3 q=position;
#if BILL
  vec4 c=viewMatrix*vec4(p,1.); vec3 vv=mat3(viewMatrix)*vel; float dist=max(-c.z,.01);
  #if K==7
    float a=aS.x*TAU+uT*(aS.y-.5)*1.2; c.xy+=rot(a)*(position.xy*s); vA.x=aS.x*8.+uT*.12; gG*=ss(1.,6.,dist);
  #else
    vec2 d=length(vv.xy)>.5?normalize(vv.xy):vec2(0.,1.); float len=s*gStretch+length(vv.xy)*(K==8?.016:(K==0?.012:.010))*gStretch; float w=max(s*gWide,dist*uPx*.55); c.xy+=d*(position.y)*max(len,w)+vec2(d.y,-d.x)*position.x*w;
  #endif
  vW=(cameraPosition+transpose(mat3(viewMatrix))*c.xyz); vN=normalize(cameraPosition-vW); vC=gC; vA.z=gA*(K==8?ss(1.,11.,dist):ss(s*1.5,s*9.,dist)); vL=vec3(gG,dist,s); gl_Position=projectionMatrix*c;
#else
  s=min(s,distance(p,cameraPosition)*.075); mat3 R=axis(normalize(aS.xyz-.5+1e-3),aS.w*TAU+uT*(aR.w-.5)*gG);
  #if K==1 || K==9
    vec3 d=sp>1.?vel/sp:vec3(0.,1.,0.); vec3 u=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))); mat3 B=mat3(u,d,cross(u,d)); float len=1.+min(sp*.018/s,5.)*gStretch; q.xz*=1.-.35*q.y; q.y*=len; vN=B*normalize(position*vec3(1.,1./len,1.)); q=B*q;
  #else
    #if K==4
      q.z=(q.y*q.y+q.x*q.x*.5)*.3; q.x*=.8;
    #endif
    #if K==6
      q.x*=.26*(1.-.35*q.y*q.y); q.z=q.y*q.y*.32; 
    #endif
    #if K==2
      q.xz*=.3;
    #endif
    vN=R*vec3(0,0,1); q=R*q;
  #endif
  vW=p+q*s; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
#endif
}`.replaceAll('BILL', k.bill ? '1' : '0');
const FS = MATS + /* glsl */`
varying vec2 vU; varying vec3 vW,vN,vL,vC; varying vec4 vA;
#define gHeat vA.z
void main(){ vec3 v=normalize(cameraPosition-vW); vec4 o=vec4(0.,0.,0.,1.);
#if K==0
  float r=dot(vU,vU); if(r>1.) discard; vec2 g=vU*vec2(.045,.09)*(1.+vA.w*.25)+vA.xy; float gr=n2l(g).a, m=n2l(g*.7).r; float a=ss(1.,.1,r)*ss(.38,.75,gr*.6+m*.55-r*.25)*vA.z; 
  vec3 c=mix(${C('#b8702c')},${C('#ffdf9c')},sat(gr*.8+.1))*vC*(uSunCol*.52+amb(vec3(0,1,0))*.95+glow(vW,v)*.6); o=vec4(aerial(c,vW)*a,a);
#elif K==1
  vec3 n=normalize(vN); if(dot(n,v)<0.)n=-n; o.rgb=aerial(waterC(n,v,vW,.05+.35*step(.75,vA.x),.85)*vC,vW);
#elif K==2
  vec3 n=flatN(vW,v); o.rgb=aerial(iceC(n,v,vW,vL*1.5+vA.xyx*9.,.25)*vC,vW);
#elif K==3
  float y=vU.y*.5+.5; float n=n2l(vec2(vU.x*.10+vA.x,y*.13-uT*.55+vA.y)).r, n1=n2l(vec2(vU.x*.05+vA.y,y*.06-uT*.3)).r; float w=(1.-y)*.9+.12; float e=1.-abs(vU.x+(n1-.5)*1.6*y)/w; e=e*ss(0.,.16,y)*ss(1.,.35,y)-(n-.3)*1.1*y; e*=ss(1.,.8,abs(vU.x))*1.25; if(e<.02) discard;
  float a=ss(.0,.6,e)*vA.z; o=vec4(fire(e*.9)*vC*a*.66,a*.5);
#elif K==4
  float r=length(vU*vec2(1.,.86)+vec2(0.,.12*(1.-vU.x*vU.x))); float notch=ss(.16,.0,abs(vU.x))*.22*step(0.,vU.y); if(r>.98-notch) discard; vec3 n=normalize(vN); if(dot(n,v)<0.)n=-n;
  vec3 a=(vA.x>.34||vA.z>1.5)?mix(${C('#f58ab8')},${C('#ffe3ee')},sat(vA.y*.75+vU.y*.3+.12)):mix(${C('#2f8a2c')},${C('#9fd44a')},vA.y); a*=1.-.12*ss(.05,.0,abs(vU.x)); o.rgb=aerial(leafC(a*vC,n,v,vW)+a*.10*uDusk,vW);
#elif K==5
  vec3 n=flatN(vW,v); o.rgb=aerial(stoneC(n,v,vW,vL*5.+vA.xyx*40.,.8*step(.45,vA.y))*vC,vW);
#elif K==6
  float y=vU.y*.5+.5,x=vU.x; float w=pow(sat(sin(PI*pow(y*.96+.02,.8))),.55); float barb=n2l(vec2(y*1.4-abs(x)*.35,vA.x*7.)).r; if(abs(x)>w*(.72+.5*barb)) discard;
  vec3 n=normalize(vN); if(dot(n,v)<0.)n=-n; float q=ss(.09,.02,abs(x)); vec3 a=mix(vC*.55,vC*1.05,y)*(.75+.5*barb)+q*.12; o.rgb=lit(a,n,v,vW,.15,.4)+vC*vA.z*(.18+q*.5+ss(.4,1.,y)*.25); o.rgb=aerial(o.rgb,vW);
#elif K==7
  float r=length(vU); if(r>1.) discard; vec3 q=vec3(vU*.33+vA.xy,vA.x*.7); vec4 a3=texture(tN3,q),b3=texture(tN3,q*2.3+.3); float d=(1.-r)*1.35+(a3.g*.75+b3.g*.4-.72)*1.25; float a=ss(.05,.75,d)*ss(1.,.62,r)*vA.z; if(a<.004) discard;
  vec3 up=vec3(0,1,0); mat3 V=transpose(mat3(viewMatrix)); vec3 n=normalize(V*vec3(vU*1.1+(vec2(a3.r,b3.r)-.5)*1.7,.55)); float occ=.55+.6*sat(d*.8);
  float soft=sat((sceneZ(gl_FragCoord.xy/uRes)-vL.y)/(vL.z*.55)); a*=soft;
  vec3 c=vC*(uSunCol*(.20+.62*sat(dot(n,uSunDir)*.6+.4))+amb(n)*1.05+glow(vW,n)*.8)*occ; c+=fire(sat(.62-n.y*.45-d*.1))*vL.x*sat(.55-n.y); o=vec4(aerial(c,vW)*a,a);
#elif K==9
  vec3 n=normalize(vN); float h=sat(.62+.38*dot(n,v)+vL.y*.22-(n2l(vL.xy*.12+vA.xy).r-.5)*.9); float cr=ss(.02,.16,n2(vL.xy*.09+vL.z*.05+vA.xy).b); h*=1.-.6*cr*ss(1.7,2.6,vA.w); o.rgb=aerial(fire(h*gHeat),vW);
#elif K==8
  float x=abs(vU.x),y=abs(vU.y); float a=pow(sat(1.-x),2.2)*pow(sat(1.-y),1.3); vec3 c=mix(vC,vec3(1.,.95,.85)*max(vC.r,max(vC.g,vC.b)),pow(sat(1.-x),9.)*.45); o=vec4(c*a*vA.z*2.3,a*vA.z*.25);
#endif
  gl_FragColor=o; }`;

// n pieces whose whole flight is a function of time, written in GLSL as path(t) and size(t)
export function swarm(ctx, name, n, motion, { seed = 1, order = 10, uniforms = {}, on = null, attrs = null, geo = null } = {}) {
  const k = KIND[name], g = new THREE.InstancedBufferGeometry(), src = geo || k.geo(); g.index = src.index; g.setAttribute('position', src.attributes.position);
  const r = rng(seed * 977 + k.id), s = new Float32Array(n * 4), q = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) { s[i] = r(); q[i] = r(); }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(q, 4)); g.instanceCount = n;
  for (const a in attrs || {}) g.setAttribute(a, attrs[a]);
  const m = mat({ defines: { K: k.id }, uniforms, vertexShader: VS(k).replace('#MOTION#', () => motion), fragmentShader: FS, ...(k.T ? PRE : {}) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; (k.T ? ctx.T : ctx.O).add(mesh);
  if (on) ctx.on(t => { mesh.visible = Array.isArray(on) ? t >= on[0] && t <= on[1] : on(t); });
  return mesh;
}

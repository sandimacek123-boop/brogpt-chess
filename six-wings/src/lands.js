import * as THREE from 'three';
import { C, add, mat, PRE, rng, lerp, TAU, DEG, landAz, ICE, FIRE, LEAF, STONE } from './common.js';
import { MATS } from './mats.js';
import { crystalGeo } from './swarm.js';
import { T, camGround } from './timeline.js';

/* height of every land; all of them come down to the floor at their borders, at the player and at their growing edge */
export const HEIGHT = /* glsl */`
vec2 wob(vec2 p){ return vec2(n2l(p).r,n2l(p+vec2(.37,.71)).r)-.5; }
float dune(float x){ x=fract(x); return x<.68?ss(0.,.68,x):1.-ss(.68,1.,x); }
float seaH(vec2 p,float t){ vec2 q=p+wob(p*.0031)*30.; float h=sin(dot(q,vec2(.071,.044))+t*2.1)*1.1+sin(dot(q,vec2(-.052,.113))+t*2.7)*.7+sin(dot(q,vec2(.19,.07))-t*3.4)*.35; float a=n2l(p*.0105+vec2(t*.021,-t*.013)).r,b=n2l(p*.0063-vec2(t*.017,t*.011)).r; h+=(1.-abs(a*2.-1.))*3.0+(1.-abs(b*2.-1.))*3.6-4.6; return h; }
float landH(vec2 p,int k){ float r=length(p),h=0.;
  if(k==0){ vec2 w=p+wob(p*.0011)*170.; float a=dune(dot(w,vec2(.0088,.0050))),b=dune(dot(w,vec2(-.0060,.0170))+.3),c=dune(dot(w,vec2(.0021,.0034))+n2l(p*.0004).r); h=(a*8.+b*3.2*(.3+a))*ss(14.,120.,r)*(.5+.9*n2l(p*.0009+.6).r)+c*30.*ss(130.,700.,r)+a*1.2; }
  else if(k==1) h=seaH(p,uT)*ss(4.,46.,r)*(.55+.45*ss(30.,130.,r))-.3;
  else if(k==2){ float e=n2l(p*.0032).b,f=n2l(p*.0075+.4).r; h=(ss(.03,.17,e)*7.+ss(.45,.62,f)*8.)*ss(16.,190.,r)*(.4+1.1*n2l(p*.0013).r)+ss(.02,.1,e)*1.3+f*1.4-1.; h+=ss(330.,1300.,r)*420.*pow(n2l(p*.00052).r+.1,3.)*(.7+.6*e); }
  else if(k==3){ float a=n2l(p*.0052).r,c=n2l(p*.021).r; float riv=abs(n2l(p*.0036+.2).r-.5); h=(a*9.+c*4.5)*ss(16.,170.,r)*ss(.0,.07,riv)+c*1.7*ss(.0,.04,riv)-.6; h+=ss(400.,1500.,r)*340.*pow(n2l(p*.0005+.1).r+.12,3.); }
  else if(k==4){ h=(n2l(p*.0024).r*16.+n2l(p*.0095).r*2.6-6.)*ss(24.,220.,r)+n2l(p*.013).r*1.2-.4; h+=ss(400.,1500.,r)*230.*pow(n2l(p*.0006+.7).r+.1,2.); }
  else { h=(n2l(p*.0061).r*7.+n2l(p*.027).r*2.8-3.)*ss(16.,90.,r)+n2l(p*.05).r*1.1-.4+ss(500.,1500.,r)*260.*pow(n2l(p*.0007+.2).r+.1,3.); }
  return h; }
// swell where the front of the growing land, the ring of pressure and the wind go through
float landE(vec2 p,int k){ float r=length(p); vec2 s=sector(p); float R=frontOf(uLandR[k],p); float e=ss(0.,9.+r*.045,s.y)*ss(6.,22.,r)*ss(0.,.16*R+3.,R-r); return e; }
float landW(vec2 p,int k){ float r=length(p),x=r-uShockR,b=exp(-x*x/(700.+uShockR*3.))*uShockA*(4.+min(r,300.)*.03)*ss(5.,30.,r);
  if(uLandR[k]>0.){ float R=frontOf(uLandR[k],p),y=(R-r)/(8.+R*.05); b+=exp(-y*y)*min(2.+R*.02,14.)*ss(3.,18.,r)*step(r,R); } return b; }
float landY(vec2 p,int k){ return landH(p,k)*landE(p,k)+landW(p,k); }
// the wall of wind peels, rolls or lifts what it reaches; d: distance still to go until it arrives
vec3 torn(vec3 w,int k){ float r=length(w.xz),W=wipeR(w.xz),d=r-W; if(uWipe<=0.||d<0.) return w; float L=26.+W*.05,x=sat(1.-d/L); vec2 o=w.xz/max(r,.1); float n=n2l(w.xz*.02).r;
  if(k==1){ float a=x*x*4.4; float R=L*.36; w.y+=(1.-cos(a))*R*(.8+.4*n); w.xz+=o*(sin(a)*R+x*L*.5); }
  else if(k==0){ w.y+=x*x*(14.+W*.015)*n*1.6; w.xz+=o*x*x*L*.7; }
  else if(k==4){ w.y+=x*x*x*11.*n; w.xz+=o*x*x*L*.3; }
  else { float c=hash(floor(w.xz*.09)); w.y+=x*x*x*(10.+20.*c); w.xz+=o*x*x*8.*c; } return w; }
float eaten(vec2 p){ float r=length(p),W=wipeR(p),d=r-W; float x=1.-d/(18.+W*.04); return uWipe>0.?x*.75-n2(p*.021).r:-1.; }
`;
/* props: r and azimuth of each piece come as an attribute; they grow when the front has passed and die in the wind */
export const PROP = /* glsl */`
attribute vec4 aP,aQ; // x, z, size, seed | free
float born(vec2 p,int k,float d){ float r=length(p),R=frontOf(uLandR[k],p); return ss(r+2.,r+d+R*.12,R); }
float windX(vec2 p){ return uWipe>0.?sat(1.-(length(p)-uWallR)/(14.+uWallR*.03)):0.; } // 0 calm .. 1 the wall is here
float windT(vec2 p){ float r=length(p); return uT-(14.3+(r<=8.?0.:pow((-250.+sqrt(62500.+9600.*(r-8.)))/4800.,.6667))); } // seconds since the wall came through
mat3 turn(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
mat3 axisM(vec3 a,float s){ float c=cos(s),i=1.-c; s=sin(s); return mat3(a.x*a.x*i+c,a.y*a.x*i+a.z*s,a.z*a.x*i-a.y*s,a.x*a.y*i-a.z*s,a.y*a.y*i+c,a.z*a.y*i+a.x*s,a.x*a.z*i+a.y*s,a.y*a.z*i-a.x*s,a.z*a.z*i+c); }
`;
const lane = Array.from({ length: 24 }, (_, i) => camGround(12.6 + i * .07));
// random places inside a land, denser near the player
export function scatter(k, n, r0, r1, seed, pow = 1.6, spread = 27) {
  const r = rng(seed), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { let R, az; do { R = lerp(r0, r1, Math.pow(r(), pow)); az = landAz(k) + (r() * 2 - 1) * spread * DEG * (1 - 5 / R); } while (R > 40 && lane.some(([x, z]) => Math.hypot(x - Math.sin(az) * R, z - Math.cos(az) * R) < 24)); a.set([Math.sin(az) * R, Math.cos(az) * R, r(), r()], i * 4); b.set([r(), r(), r(), r()], i * 4); }
  return [a, b];
}
export function props(ctx, geo, [a, b], vs, fs, o = {}) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.instanceCount = a.length / 4;
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4));
  const m = mat({ vertexShader: HEIGHT + PROP + vs, fragmentShader: MATS + fs, ...(o.mat || {}) }), mesh = add(o.T ? ctx.T : ctx.O, g, m, o.order || 0);
  const on = o.on || [T.crash, 15.7]; ctx.on(t => { mesh.visible = t > on[0] && t < on[1]; }); return mesh;
}

export function makeLands(ctx) {
  // one fan-shaped grid, fine near the player and coarse at the horizon, used six times
  const A = 100, R = 230, P = new Float32Array((A + 1) * (R + 1) * 3), I = []; for (let j = 0, o = 0; j <= R; j++) for (let i = 0; i <= A; i++, o += 3) { P[o] = (i / A - .5) * 72 * DEG; P[o + 1] = 3 + 9.2 * (Math.exp(j / R * 6.32) - 1); }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const grid = new THREE.BufferGeometry(); grid.setAttribute('position', new THREE.BufferAttribute(P, 3)); grid.setIndex(I);
  for (let k = 0; k < 6; k++) {
    const mesh = add(ctx.O, grid, mat({ defines: { LAND: k },
      vertexShader: HEIGHT + /* glsl */`varying vec3 vW,vN; varying vec2 vP; varying float vH;
void main(){ float a=position.x+${landAz(k).toFixed(5)},r=position.y; vec2 p=vec2(sin(a),cos(a))*r; float e=max(.35,r*.012); float h=landY(p,LAND),hx=landY(p+vec2(e,0.),LAND),hz=landY(p+vec2(0.,e),LAND); vN=normalize(vec3(h-hx,e,h-hz)); vP=p; vH=h; vec3 w=torn(vec3(p.x,h,p.y),LAND); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: HEIGHT + MATS + /* glsl */`varying vec3 vW,vN; varying vec2 vP; varying float vH;
void main(){ vec2 p=vP; vec2 s=sector(p); if(int(s.x)!=LAND||isLand(p,s.x)<.5||eaten(p)>0.) discard; float r=length(p); vec3 v=normalize(cameraPosition-vW),n=normalize(vN),c; float px=length(cameraPosition-vW)*uPx, near=exp(-px*6.);
#if LAND==0
  vec2 q=p+wob(p*.004)*60.; float ph=dot(q,vec2(.9,.55))*1.15+n2(p*.021).r*9.; float amp=ss(1.6,.2,px*9.)*.34; vec3 nn=normalize(n+vec3(.85,0.,.52)*cos(ph)*amp*(.4+n2(p*.03).r)+vec3(n2(p*.13).r-.5,0.,n2(p*.13+.5).r-.5)*.35*near);
  c=sandC(nn,v,vW,p*.05); c*=.80+.34*ss(-1.,9.,vH); c+=uSunCol*vec3(1.,.62,.3)*pow(1.-sat(dot(nn,v)),4.)*.24;
  float st=n2(vec2(dot(p,normalize(vec2(-.86,.5)))*.004-uT*.35,dot(p,vec2(.5,.86))*.05)).r; c=mix(c,${C('#ffd695')}*(uSunCol*.4+amb(n)),ss(.56,.76,st)*.45*near);
#elif LAND==1
  float e=.55+px*2.; vec2 a1=n2(p*.031+vec2(uT*.05,uT*.03)).rg-n2((p+vec2(e,0.))*.031+vec2(uT*.05,uT*.03)).rg; float d1=n2(p*.031+vec2(uT*.05,uT*.03)).r,dx=n2((p+vec2(e,0.))*.031+vec2(uT*.05,uT*.03)).r,dz=n2((p+vec2(0.,e))*.031+vec2(uT*.05,uT*.03)).r,f1=n2(p*.0117-vec2(uT*.02,-uT*.03)).r,fx=n2((p+vec2(e,0.))*.0117-vec2(uT*.02,-uT*.03)).r,fz=n2((p+vec2(0.,e))*.0117-vec2(uT*.02,-uT*.03)).r;
  vec3 nn=normalize(n+(vec3(d1-dx,0.,d1-dz)*2.6+vec3(f1-fx,0.,f1-fz)*5.)/e*exp(-px*3.)); float lace=n2(p*.052+vec2(uT*.03,0.)+(d1-.5)*.15).b; float cr=ss(1.6,4.6,vH+(d1-.5)*4.); float foam=cr*ss(.16,.02,lace)*.9+ss(3.6,6.5,vH+(f1-.5)*4.)*.6+ss(7.,1.,s.y)*ss(.22,.03,lace)*.6;
  c=waterC(nn,v,vW,sat(foam),sat(.22+vH*.10)); c+=uSunCol*pow(sat(dot(reflect(-v,nn),uSunDir)),42.)*.55;
#elif LAND==2
  float cr=n2(p*.0032).b,c2=n2(p*.0135+(n2(p*.02).r-.5)*.02).b; float sn=ss(.62,.86,n.y+(n2(p*.031).r-.5)*.5); float g=n2(p*.09).r; vec3 nn=normalize(n+vec3(g-.5,0.,n2(p*.09+.4).r-.5)*.5*near); vec3 snow=lit(vec3(.56,.66,.78)*(.86+.2*g),nn,v,vW,.12,.5)+vec3(.9,.97,1.)*step(.988,n2(p*.33).a)*near*1.2;
  vec3 ice=iceC(nn,v,vW,vec3(p*.12,vH*.4),0.); c=mix(ice,snow,sn*.86); float k1=ss(.035,.0,cr)*ss(14.,40.,r),k2=ss(.05,.0,c2)*(1.-sn*.6); c=mix(c,${C('#0366b8')}*(.35+amb(n))+${C('#23c8ff')}*.35,max(k1*.9,k2*.75)); c+=${C('#5fe4ff')}*(ss(.07,.03,cr)*(1.-k1)*.3);
#elif LAND==3
  float riv=abs(n2(p*.0036+.2).r-.5)+(n2(p*.03+vec2(0.,uT*.01)).r-.5)*.03,cr=n2(p*.022+(n2(p*.05).r-.5)*.03).b; float g=n2(p*.06).r,g2=n2(p*.27).r; vec3 nn=normalize(n+vec3(g-.5,0.,n2(p*.06+.3).r-.5)*.9+vec3(g2-.5,0.,n2(p*.27+.3).r-.5)*.7*near); c=lit(mix(${C('#141015')},${C('#40353a')},g*.8+g2*.3),nn,v,vW,.35,.1);
  float fl=n2(p*.013+vec2(uT*.035,uT*.02)).r,crust=n2(p*.045+vec2(uT*.03,uT*.018)+(fl-.5)*.2).b; float L=ss(.046,.024,riv); float heat=sat(.42+crust*1.5+(fl-.5)*.7); c=mix(c,fire(heat*.95)*(.75+.5*fl),L); float seam=ss(.06,.0,cr)*ss(.38,.62,n2(p*.0068+.1).r+(1.-ss(.03,.12,riv))*.35); c+=fire(.35+.55*seam)*seam*1.25; c+=${C('#ff4a10')}*exp(-riv*34.)*.55*(1.-L);
#elif LAND==4
  float g=n2(p*.021).r,g2=n2(p*.17).r,wv=n2(p*.008+vec2(uT*.06,uT*.03)).r; vec3 a=mix(${C('#2c7a2a')},${C('#9ccb45')},sat(g*1.15+(wv-.5)*.9+.02)); a=mix(a,${C('#f79ac4')},ss(.60,.74,n2(p*.015+.4).r)*.75*(.5+g2)); vec3 nn=normalize(n+vec3(g2-.5,0.,n2(p*.17+.3).r-.5)*.9*near); c=leafC(a*(.62+.6*g2),nn,v,vW); c+=a*uSunCol*pow(1.-sat(dot(n,v)),3.)*.16;
#else
  float g=n2(p*.05).r,cr=n2(p*.0117).b,c2=n2(p*.043).b; vec3 nn=normalize(n+vec3(g-.5,0.,n2(p*.05+.4).r-.5)*1.1); c=stoneC(nn,v,vW,vec3(p*1.0,vH),.0)*1.05; float k1=ss(.04,.0,cr),k2=ss(.05,.0,c2)*ss(.4,.7,n2(p*.009).r); c+=${C('#a04cff')}*(k1*1.9+k2*1.1)+${C('#6420e0')}*exp(-cr*20.)*.45;
#endif
  // borders glow faintly in the colours of both neighbours; the growing edge glows brighter
  float f6=fract(mod(warpAz(p)+TAU,TAU)/TAU*6.); int nb=int(mod(s.x+(f6>.5?1.:5.),6.)); float w=.35+min(r,500.)*.006+px; vec3 bc=mix(ECOL[LAND],ECOL[nb],.5); c+=bc*(exp(-s.y/w)*1.5+exp(-s.y/(w*7.))*.28)*uCrackGlow;
  float R=frontOf(uLandR[LAND],p); c+=(ECOL[LAND]*(LAND==2?.7:1.4)+.1)*exp(-(R-r)/(2.5+R*.02))*ss(3200.,900.,R); float ir=innerR(p); c+=(ECOL[LAND]+.2)*exp(-(r-ir)/.8)*.7*uCrackGlow;
  float ea=eaten(p); c+=ECOL[LAND]*ss(-.22,.0,ea)*1.3; float x=r-uShockR; c+=(ECOL[LAND]+.35)*exp(-x*x/(160.+uShockR*.9))*uShockA*.55;
  gl_FragColor=vec4(aerial(c,vW),1.); }` }));
    ctx.on(t => { mesh.visible = t > T.shatter(k) && t < 15.75; });
  }

  /* ICE: crystals everywhere */
  props(ctx, crystalGeo(6, true), scatter(ICE, 620, 15, 520, 21, 1.7), /* glsl */`varying vec3 vW,vL; varying float vS;
void main(){ vec2 p=aP.xy; float r=length(p),b=born(p,2,14.),g=windT(p); gl_Position=vec4(2.); if(b<=0.||g>.0) return; float s=(.5+aP.z*aP.z*3.2)*(.55+min(r,260.)*.022)*(r<36.?.5:1.); vec3 q=position*vec3(.24,1.,.24)*s*(b+sin(b*PI)*.25); vec3 ax=normalize(vec3(aQ.x-.5,0.,aQ.y-.5)); q=axisM(ax,(aQ.z*.75))*q; vL=position*vec3(1.,3.,1.)+aP.w*20.; vS=aP.w; vec3 w=vec3(p.x,landY(p,2)-.4,p.y)+q; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `varying vec3 vW,vL; varying float vS; void main(){ vec3 v=normalize(cameraPosition-vW),n=flatN(vW,v); gl_FragColor=vec4(aerial(iceC(n,v,vW,vL,ss(.6,3.,vL.y-vS*20.)*.35),vW),1.); }`);

  /* FIRE: flames that stand on the lava */
  { const [a, b] = scatter(FIRE, 420, 14, 460, 31, 1.35);
    props(ctx, new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, .5, 0), [a, b], /* glsl */`varying vec2 vU; varying vec3 vW; varying vec2 vS; varying float vA,vZ;
void main(){ vec2 p=aP.xy; float r=length(p),b=born(p,3,20.); gl_Position=vec4(2.); if(b<=0.||windT(p)>0.) return; float riv=abs(n2l(p*.0036+.2).r-.5); float s=(.9+aP.z*aP.z*4.2)*(.5+min(r,300.)*.011)*b*(riv<.05?1.3:.45); vec3 w=vec3(p.x,landY(p,3)-.4,p.y); vec3 R=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); w+=R*position.x*s*.52+vec3(0.,position.y*s*1.55,0.); vU=uv; vS=aP.zw*9.; vW=w; vA=b; vec4 c=viewMatrix*vec4(w,1.); vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      /* glsl */`varying vec2 vU; varying vec3 vW; varying vec2 vS; varying float vA,vZ; void main(){ float x=vU.x*2.-1.,y=vU.y; float n=n2l(vec2(x*.09+vS.x,y*.15-uT*.62+vS.y)).r,m=n2l(vec2(x*.045+vS.y,y*.07-uT*.33)).r; float e=1.-abs(x+(m-.5)*1.7*y)/(.12+.72*pow(1.-y,.7)); e=e*ss(0.,.10,y)-(n-.28)*1.55*y-y*y*.25; e*=ss(1.,.75,abs(x))*ss(1.,.7,y); if(e<.02) discard; float a=ss(.02,.35,e)*sat((sceneZ(gl_FragCoord.xy/uRes)-vZ)/1.5+.25); vec3 c=fire(sat(e*1.05-y*.12)); gl_FragColor=vec4(aerial(c,vW)*a,a*.6); }`, { T: 1, order: 12, mat: PRE }); }
  /* FIRE: black spikes of rock */
  props(ctx, crystalGeo(5, true), scatter(FIRE, 240, 26, 520, 33, 1.4), /* glsl */`varying vec3 vW,vL;
void main(){ vec2 p=aP.xy; float r=length(p),b=born(p,3,16.); gl_Position=vec4(2.); if(b<=0.||windT(p)>0.) return; float s=(1.5+aP.z*aP.z*9.)*(.5+min(r,300.)*.012)*b*(r<38.?.4:1.); vec3 q=position*vec3(.45,1.,.45)*s; q=axisM(normalize(vec3(aQ.x-.5,0.,aQ.y-.5)),aQ.z*.6)*q; vL=position*4.+aP.w*30.; vec3 w=vec3(p.x,landY(p,3)-1.,p.y)+q; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `varying vec3 vW,vL; void main(){ vec3 v=normalize(cameraPosition-vW),n=flatN(vW,v); float g=n2(vL.xy*.09).r; vec3 c=lit(mix(${C('#0f0c10')},${C('#3a3034')},g),n,v,vW,.3,.1); float h=vW.y; c+=${C('#ff4a10')}*exp(-max(h,0.)*.28)*(.35+.65*sat(-n.y+.6))*.7+fire(.5)*ss(.04,.0,n2(vL.xy*.05+.3).b)*exp(-max(h,0.)*.12); gl_FragColor=vec4(aerial(c,vW),1.); }`);

  /* FOREST: grass near the player, flowers in it, young trees further out */
  { const g = new THREE.PlaneGeometry(2, 1, 1, 4).translate(0, .5, 0), WIND = `vec3 sway(vec2 p,float y,float x){ float g=n2l(p*.009+vec2(uT*.13,uT*.06)).r-.5; vec2 o=p/max(length(p),1.); return vec3(g*1.5,0.,g*.9)*y*y+vec3(o.x,-.35,o.y)*x*x*y*2.4; }`;
    props(ctx, g, scatter(LEAF, 30000, 7, 170, 41, 1.25, 30), WIND + /* glsl */`varying vec3 vW,vN,vC; varying float vY;
void main(){ vec2 p=aP.xy; gl_Position=vec4(2.); vec2 sc=sector(p); if(int(sc.x)!=4) return; float r=length(p),b=born(p,4,8.); if(b<=0.||windT(p)>.02) return; float h=(1.1+aP.z*1.5)*(.55+n2l(p*.02).r)*b*(1.+r*.006)*(r<34.?.62:1.); float a=aP.w*TAU; vec3 d=vec3(cos(a),0.,sin(a)); float y=position.y; vec3 q=d*position.x*(.055+r*.0011)*(1.-y*y)+vec3(-d.z,0.,d.x)*y*y*h*.35*(aQ.x-.3)+vec3(0.,y*h,0.); q+=sway(p,y,windX(p))*h; vec3 w=vec3(p.x,landY(p,4)-.05,p.y)+q; vW=w; vN=normalize(vec3(-d.z*.6,.8,d.x*.6)); vY=y; vC=mix(${C('#2a7d28')},${C('#b4dc55')},sat(aQ.y*.6+n2l(p*.021).r*.7-.1)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      `varying vec3 vW,vN,vC; varying float vY; void main(){ vec3 v=normalize(cameraPosition-vW),n=normalize(vN); vec3 c=leafC(vC*(.35+.85*vY),n,v,vW); gl_FragColor=vec4(aerial(c,vW),1.); }`);
    props(ctx, new THREE.PlaneGeometry(2, 2), scatter(LEAF, 5200, 8, 230, 43, 1.3, 29), WIND + /* glsl */`varying vec3 vW,vC; varying vec2 vU;
void main(){ vec2 p=aP.xy; gl_Position=vec4(2.); if(int(sector(p).x)!=4) return; float r=length(p),b=born(p,4,12.); if(b<=0.||windT(p)>.02) return; float h=(1.2+aP.z*1.3)*(r<34.?.7:1.),s=(.20+.2*aQ.x)*b*(1.+r*.012); vec3 w=vec3(p.x,landY(p,4)+h*b,p.y)+sway(p,1.,windX(p))*h; vec3 n=normalize(vec3(aQ.y-.5,.9,aQ.z-.5)+normalize(cameraPosition-w)*.7),t=normalize(cross(n,vec3(0.,0.,1.))); w+=(t*position.x+cross(n,t)*position.y)*s; vW=w; vU=position.xy; vC=aQ.w<.4?${C('#ff86bd')}:aQ.w<.65?vec3(.95,.93,.98):aQ.w<.85?${C('#ffd34a')}:${C('#b47bff')}; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      `varying vec3 vW,vC; varying vec2 vU; void main(){ vec2 f=blossom(vU); if(f.x<.5) discard; vec3 v=normalize(cameraPosition-vW); vec3 a=mix(vC*.7,vC,f.y); a=mix(${C('#ffc62e')},a,ss(.22,.30,f.y)); gl_FragColor=vec4(aerial(leafC(a,vec3(0.,1.,0.),v,vW)+a*.08,vW),1.); }`); }

  /* STONE: basalt columns, set like a honeycomb, in different heights */
  { const a = [], b = [], r = rng(51), S = 5.2; for (let R = -90; R < 90; R++) for (let q = -90; q < 90; q++) { const x = S * (q + (R & 1) * .5) * 1.0, z = S * R * .866, d = Math.hypot(x, z); if (d < 22 || d > 430) continue; let da = Math.abs(Math.atan2(x, z) - landAz(STONE)) % TAU; da = Math.min(da, TAU - da); if (da > 28.5 * DEG) continue; if (r() < .25 + d / 900) continue; a.push(x, z, r(), r()); b.push(r(), r(), r(), r()); }
    const hex = new THREE.CylinderGeometry(.5, .52, 1, 6, 1).translate(0, .5, 0).toNonIndexed();
    props(ctx, hex, [new Float32Array(a), new Float32Array(b)], /* glsl */`varying vec3 vW,vL; varying float vT;
void main(){ vec2 p=aP.xy; float r=length(p); gl_Position=vec4(2.); vec2 sc=sector(p); if(int(sc.x)!=5||sc.y<3.) return; float b=born(p,5,18.); if(b<=0.||windT(p)>0.) return; float f=n2l(p*.0085+.35).r; float h=(ss(.42,.72,f)*(9.+16.*ss(80.,260.,r))*ss(26.,90.,r)*ss(3.,40.,sc.y)+aP.z*2.6+.5)*(r<40.?.3:1.); h*=b*(1.+.12*sin(b*PI)); vec3 q=position*vec3(${(S * .985).toFixed(2)},1.,${(S * .985).toFixed(2)}); q.y=position.y*(h+2.); float x=windX(p); q+=vec3(p.x,0.,p.y)/r*x*x*position.y*h*.35; vL=vec3(position.x*5.,q.y,position.z*5.)+aP.w*60.; vT=position.y; vec3 w=vec3(p.x,landY(p,5)-2.,p.y)+q; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      `varying vec3 vW,vL; varying float vT; void main(){ vec3 v=normalize(cameraPosition-vW),n=flatN(vW,v); vec3 c=stoneC(n,v,vW,vL*.24,.5); c*=.55+.6*ss(-1.,7.,vW.y); c+=uSunCol*step(.9,n.y)*.09; c+=${C('#7a2cf0')}*exp(-max(vW.y,0.)*.7)*.35; gl_FragColor=vec4(aerial(c,vW),1.); }`); }
}

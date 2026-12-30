import * as THREE from 'three';
import { C, U, DEG, add, mat, lerp, smooth, bump, sat } from './common.js';
import { T, dusk, landR, wallR, shockR, playerPos } from './timeline.js';

export function makeStage(ctx) {
  // sky, always around the camera; its clouds hang in the world so they pass overhead with parallax
  const sky = add(ctx.O, new THREE.SphereGeometry(5000, 48, 24), mat({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z=gl_Position.w*.999999; }`,
    fragmentShader: /* glsl */`varying vec3 vD;
float clouds(vec2 p,float cov){ float w=n2l(p*.13).r-.5; float a=n2l(p*.31+w*.12).r,b=n2l(p*.9-w*.1+.3).r,c=n2l(p*2.7+.7).r,d=n2l(p*7.1).r; return ss(cov,cov+.22,a*.62+b*.24+c*.10+d*.05); }
void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d);
  if(d.y>.008){ float H=620.; vec2 w=cameraPosition.xz+d.xz/d.y*max(120.,H-cameraPosition.y); float far=length(w);
    float fade=exp(-far/5200.)*ss(.008,.09,d.y);
    // day: a few thin fair-weather clouds
    vec2 q=w*.00062+uCloudT*.004; float a=clouds(q,.57)*fade*(1.-uDusk); float l=sat((a-clouds(q+uSunDir.xz*.05,.57)*fade)*1.4+.75);
    c=mix(c,mix(${C('#b9cbe0')},vec3(1.02,1.01,1.),l),a*.8);
    // dusk: heavy banks lit from below by the sunset, torn open by the great moment
    float ang=n2l(normalize(w-uPl.xz+1e-4)*.21+.3).r, rr=length(w-uPl.xz); float edge=uHole*(.72+.62*ang+.12*(n2l(w*.0011).r-.5));
    float hole=uHole<1.?0.:ss(edge*1.18+30.,edge*.9,rr);
    vec2 g=w*.00050+vec2(.31,.17)+uT*.0016; g+=normalize(w-uPl.xz+1e-4)*-.12*uHole/900.*exp(-rr/max(uHole*1.6,1.));
    float b=clouds(g,mix(.41,.72,uTear)); b=max(b,.0)*ss(.008,.12,d.y)*exp(-far/9000.)*uDusk*(1.-hole);
    float b1=clouds(g-uSunDir.xz*.045,.41), b2=clouds(g-uSunDir.xz*.012,.41); float under=sat((b-b1)*.75+(b-b2)*.7+.12);
    float s=pow(sat(dot(d,uSunDir)*.5+.5),3.);
    vec3 cl=mix(${C('#33246e')},${C('#7a3a92')},sat(1.-b*.7)); cl=mix(cl,mix(${C('#f06a86')},${C('#ffa04a')}*1.5,s),under*(.35+.65*s)); 
    c=mix(c,cl,b*.94);
    float rim=uHole<1.?0.:exp(-abs(rr-edge)/(26.+uHole*.09)); c+=(${C('#ffd9a0')}*1.6+c)*rim*uDusk*.85*exp(-uHole/1500.);
    c+=${C('#bcd6ff')}*hole*uDusk*.35*exp(-rr/max(uHole,1.));
  }
  float fk=mod(atan(d.x,d.z)/TAU*6.+6.,6.); vec3 fl=mix(ECOL[int(fk)],ECOL[int(mod(fk+1.,6.))],ss(.2,1.,fract(fk))); c+=fl*uHorizonFlash*2.8*exp(-abs(d.y)*7.)*(.6+.8*n2l(vec2(atan(d.x,d.z)*.6,d.y*.4)).r);
  gl_FragColor=vec4(c,1.); }`,
  }), -10);

  // the empty grey plain
  add(ctx.O, new THREE.CircleGeometry(5200, 64).rotateX(-Math.PI / 2), mat({
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`varying vec3 vW;
void main(){ vec2 p=vW.xz; float r=length(p); vec2 s=sector(p); if(uLandR[int(s.x)]>0.&&isLand(p,s.x)>.5) discard;
  vec3 v=normalize(cameraPosition-vW); float px=length(cameraPosition-vW)*uPx;
  float g=.27+(n2(p*.004).r-.5)*.07+(n2(p*.05).r-.5)*.05+(n2(p*.9).a-.5)*.035*exp(-px*8.);
  vec2 tl=abs(fract(p/16.)-.5)*16.; float line=1.-ss(0.,.05+px*1.2,8.-max(tl.x,tl.y)); g*=1.-line*.16*exp(-r/240.); vec2 id=floor(p/16.); g*=.975+.05*hash(id+7.3);
  vec3 alb=vec3(g)*vec3(.985,1.,1.02);
  vec3 n=normalize(vec3((n2(p*.21).r-.5)*.05,1.,(n2(p*.21+.4).r-.5)*.05));
  // shadow of the player, softer the higher it flies
  vec4 q=uShadowM*vec4(vW,1.); float sh=0.; float hgt=uPl.y; if(abs(q.x)<1.&&abs(q.y)<1.){ float w=.004+hgt*.0011; for(int i=0;i<12;i++){ float a=float(i)*2.4+n2l(p*3.).a*6.; sh+=textureLod(tShadow,q.xy*.5+.5+vec2(cos(a),sin(a))*w*sqrt((float(i)+.5)/12.),0.).a/12.; } }
  sh*=exp(-max(hgt-2.7,0.)*.022)*(1.-uDusk*.75);
  float contact=exp(-dot(p-uPl.xz,p-uPl.xz)*.9)*ss(4.6,2.2,hgt)*.45;
  vec3 c=alb*(uSunCol*sat(dot(n,uSunDir))*(1.-sh)+amb(n)*(1.-.35*sh)*(1.-contact)+glow(vW,n));
  float f=pow(1.-sat(v.y),5.); c=mix(c,horizon(reflect(-v,n)),f*.35);
  // the crash: six straight breaks with light in them, and fine cracks around the spot
  if(uCrack>0.&&r>wipeR(p)){ float k2=mod(s.x+(fract(mod(warpAz(p)+TAU,TAU)/TAU*6.)>.5?1.:-1.)+6.,6.); vec3 cc=mix(ECOL[int(s.x)],ECOL[int(k2)],.5)*1.3+${C('#ffcf8a')}*.7; float w=.07+min(r,300.)*.0035+px*.8;
    float reach=ss(uCrack,uCrack*.8,r), core=ss(w,w*.3,s.y)*reach; float ed=n2(p*.085).b, sm=ss(.05+px,.0,ed)*ss(15.,4.,r)*ss(.5,3.,uCrack);
    c=mix(c,vec3(.01),max(core,sm*.8)*.9); c+=cc*uCrackGlow*(core*3.2+exp(-s.y/(w*5.))*reach*.55+sm*1.1*exp(-r*.1)); c*=1.-.45*exp(-r*r*.05)*step(.5,uCrack); }
  if(uWipe>0.) c+=ECOL[int(s.x)]*exp(-(wipeR(p)-r)/22.)*step(r,wipeR(p))*.55*ss(3000.,300.,uWipe);
  gl_FragColor=vec4(aerial(c,vW),1.); }`,
  }), -5);

  // dark ground under the lands, seen only where the floor is broken and the land above it is folded away
  const under = add(ctx.O, new THREE.CircleGeometry(5200, 64).rotateX(-Math.PI / 2), mat({
    vertexShader: `varying vec3 vW; void main(){ vW=position-vec3(0.,9.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `varying vec3 vW; void main(){ vec2 s=sector(vW.xz); gl_FragColor=vec4(aerial(ECOL[int(s.x)]*(.05+.10*n2(vW.xz*.03).r),vW),1.); }`,
  }), -6);

  const day = new THREE.Vector3(Math.sin(38 * DEG) * Math.cos(47 * DEG), Math.sin(47 * DEG), Math.cos(38 * DEG) * Math.cos(47 * DEG)), low = new THREE.Vector3(Math.sin(-12 * DEG) * Math.cos(8 * DEG), Math.sin(8 * DEG), Math.cos(-12 * DEG) * Math.cos(8 * DEG));
  const mix3 = (o, a, b, k) => o.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
  ctx.on(t => {
    under.visible = t > T.crash && t < 15.7;
    const d = dusk(t); U.uT.value = t; U.uDusk.value = d; U.uSunDir.value.copy(day).lerp(low, d).normalize();
    mix3(U.uSunCol.value, [2.35, 2.2, 1.98], [2.5, 1.22, .62], d); mix3(U.uAmbUp.value, [.52, .66, .88], [.50, .37, .86], d); mix3(U.uAmbDn.value, [.36, .36, .37], [.40, .22, .36], d);
    U.uCloudT.value = t < 8 ? t : t - 18;
    U.uHole.value = t < T.burst ? 0 : 20 + 900 * (1 - Math.exp(-(t - T.burst) * 1.5)) + 2600 * Math.pow(sat(14.4, 15.8, t), 2);
    U.uTear.value = smooth(14.9, 15.7, t); U.uHorizonFlash.value = bump(15.0, 15.2, 15.25, 15.75, t);
    for (let k = 0; k < 6; k++) { U.uLandR.value[k] = landR(k, t); U.uAnswer.value[k] = t < T.answer(k) ? -1 : t - T.answer(k); }
    U.uWallR.value = wallR(t); U.uWipe.value = Math.max(0, wallR(t) - 10); U.uShockR.value = shockR(t); U.uShockA.value = t > T.burst && t < 14.2 ? Math.exp(-(t - T.burst) * 1.1) : 0;
    U.uCrack.value = t < T.crash || t > T.strike + 1.4 ? 0 : 3 + 420 * Math.pow(t - T.crash, 1.6) * 3; U.uCrackGlow.value = t < T.crash ? 0 : .5 + 1.2 * Math.exp(-(t - T.crash) * 2);
    playerPos(t, U.uPl.value);
  });
  return { sky };
}

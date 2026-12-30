import * as THREE from 'three';
import { U, quadGeo } from './common.js';

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; scene.add(quad);
const vs = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: `precision highp float; varying vec2 vU; ${fs}`, uniforms, depthTest: false, depthWrite: false, ...o });
const target = (depth, samples = 0) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: !!depth, samples });

export function makePost(renderer) {
  const O = target(true, 4), F = target(true), V = target(false), MIPS = 6, down = [], up = [];
  O.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  for (let i = 0; i < MIPS; i++) { down.push(target()); up.push(target()); }
  U.tScene.value = O.texture; U.tDepth.value = O.depthTexture;
  const S = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: true, generateMipmaps: false }); U.tShadow.value = S.texture;
  const copy = pass(`uniform sampler2D a,b; void main(){ gl_FragColor=texture(a,vU); gl_FragDepth=texture(b,vU).r; }`, { a: { value: O.texture }, b: { value: O.depthTexture } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
  const dn = pass(`uniform sampler2D a; uniform vec2 s; uniform float first; vec3 g(vec2 o){ vec3 c=min(texture(a,vU+o*s).rgb,vec3(24.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l); } return c; }
void main(){ vec3 c=g(vec2(0.))*4.+g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)); c+=(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.5; gl_FragColor=vec4(c/10.,1.); }`, { a: { value: null }, s: { value: new THREE.Vector2() }, first: { value: 0 } });
  const us = pass(`uniform sampler2D a,b; uniform vec2 s; uniform float w; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float k=(x==0?2.:1.)*(y==0?2.:1.); c+=k*texture(b,vU+vec2(x,y)*s).rgb; } gl_FragColor=vec4(texture(a,vU).rgb+c/16.*w,1.); }`, { a: { value: null }, b: { value: null }, s: { value: new THREE.Vector2() }, w: { value: 1 } });
  const out = pass(/* glsl */`uniform sampler2D a,b,d; uniform vec2 px; uniform float expo,t,blur,flash; uniform mat4 inv,prev;
vec3 tone(vec3 x){ vec3 c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); float m=max(x.r,max(x.g,x.b))+1e-4; float M=clamp((m*(2.51*m+.03))/(m*(2.43*m+.59)+.14),0.,1.); return mix(c,x/m*M,.45); }
void main(){ float z=texture(d,vU).r; vec4 q=inv*vec4(vec3(vU,z)*2.-1.,1.); q=prev*vec4(q.xyz/q.w,1.); vec2 v=(vU-(q.xy/q.w*.5+.5))*blur; float l=length(v); v*=min(1.,.05/max(l,1e-5)); 
  float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); vec3 c=vec3(0.); for(int i=0;i<8;i++) c+=texture(a,vU+v*((float(i)+j)/8.-.5)).rgb; c/=8.;
  c+=texture(b,vU).rgb*.042; c*=expo; vec2 e=vU-.5; c*=1.-dot(e,e)*.55; c=tone(c); 
  c=mix(c,c*c*(3.-2.*c),.42); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.10); c=mix(c,vec3(1.,.985,.95),flash); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); c+=(j-.5)/200.; gl_FragColor=vec4(c,1.); }`,
    { a: { value: F.texture }, b: { value: null }, d: { value: O.depthTexture }, px: { value: new THREE.Vector2() }, expo: { value: 1 }, t: { value: 0 }, blur: { value: .5 }, flash: { value: 0 }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() } });
  const run = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(scene, cam); };
  let W = 0, H = 0;
  return {
    O, F, V, S, out,
    size(w, h) {
      if (w === W && h === H) return; W = w; H = h; O.setSize(w, h); F.setSize(w, h); V.setSize(w >> 1, h >> 1); U.uRes.value.set(w, h);
      let a = w, b = h; for (let i = 0; i < MIPS; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); down[i].setSize(a, b); up[i].setSize(a, b); }
    },
    copy() { run(copy, F); },
    finish(t, screen = null) {
      let src = F; for (let i = 0; i < MIPS; i++) { dn.uniforms.a.value = src.texture; dn.uniforms.first.value = i ? 0 : 1; dn.uniforms.s.value.set(1 / src.width, 1 / src.height); run(dn, down[i]); src = down[i]; }
      let hi = down[MIPS - 1]; for (let i = MIPS - 2; i >= 0; i--) { us.uniforms.a.value = down[i].texture; us.uniforms.b.value = hi.texture; us.uniforms.s.value.set(1 / hi.width, 1 / hi.height); us.uniforms.w.value = .95; run(us, up[i]); hi = up[i]; }
      out.uniforms.b.value = hi.texture; out.uniforms.t.value = t; run(out, screen);
    },
  };
}

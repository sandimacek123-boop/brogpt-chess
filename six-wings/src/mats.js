import { C } from './common.js';
// what each material looks like, wherever it appears: wing, land, stream, wheel or splinter
export const MATS = /* glsl */`
vec3 flatN(vec3 w,vec3 v){vec3 n=normalize(cross(dFdx(w),dFdy(w)));return dot(n,v)<0.?-n:n;}
vec3 iceC(vec3 n,vec3 v,vec3 w,vec3 l,float edge){ // l: stable local coordinates for the flaws inside
  float f=pow(1.-sat(dot(n,v)),3.); vec3 r=refract(-v,n,.77); vec3 q=l+r*.55; float a=n2(q.xy*.21+q.z*.13).b,b=n2(q.zy*.33+q.x*.17).r;
  vec3 c=mix(${C('#0a3f86')},${C('#5fd2ff')},sat(b*1.5-.35+r.y*.25)); c+=${C('#d8f8ff')}*ss(.10,.0,a)*.55;
  c*=amb(vec3(0,.6,0))*1.15+.16+uSunCol*.22; c+=uSunCol*${C('#bfeeff')}*pow(sat(dot(r,-uSunDir)*-1.*.5+.5),3.)*.12;
  c+=mirror(reflect(-v,n))*(.10+.62*f)*mix(vec3(1.),${C('#a8e2ff')},.7)*.75; c+=uSunCol*pow(sat(dot(normalize(n+(vec3(a,b,a)-.5)*.5),normalize(v+uSunDir))),110.)*1.2; c+=${C('#9ff0ff')}*edge*(.55+.5*uDusk); return c+${C('#9ff0ff')}*glow(w,n)*.5; }
vec3 waterC(vec3 n,vec3 v,vec3 w,float foam,float thin){
  float f=.03+.97*pow(1.-sat(dot(n,v)),4.5); vec3 deep=mix(${C('#043a78')},${C('#12b4d8')},thin); vec3 c=deep*(amb(n)*1.1+uSunCol*(.14+.5*thin*pow(sat(dot(-v,uSunDir)*.5+.5),2.))+.06);
  c=mix(c,mirror(reflect(-v,n)),f*.8); c+=uSunCol*pow(sat(dot(n,normalize(v+uSunDir))),260.)*5.; c+=${C('#35b8ff')}*glow(w,n)*.35;
  vec3 fo=vec3(.92,.96,1.)*(uSunCol*(.34+.3*sat(dot(n,uSunDir)))+amb(n)); return mix(c,fo,foam); }
vec3 stoneC(vec3 n,vec3 v,vec3 w,vec3 l,float vein){
  vec3 an=abs(n); an/=an.x+an.y+an.z; float t=n2(l.yz*.11).r*an.x+n2(l.xz*.11).r*an.y+n2(l.xy*.11).r*an.z, d=n2(l.yz*.47).r*an.x+n2(l.xz*.47).r*an.y+n2(l.xy*.47).r*an.z;
  vec3 a=mix(${C('#1f2027')},${C('#6b6a74')},sat(t*1.5-.4+(d-.5)*.8)); vec3 c=lit(a,normalize(n+(vec3(d,t,d)-.5)*.35),v,w,.22,.15);
  float e=n2(l.yz*.062+.2).b*an.x+n2(l.xz*.062).b*an.y+n2(l.xy*.062+.6).b*an.z; float k=ss(.085,.0,e), h=ss(.32,.0,e);
  float mk=ss(.42,.66,n2(l.xy*.021+l.z*.017).r); return c+(${C('#a24dff')}*k*3.2+${C('#6a1fe0')}*h*h*.42)*vein*mix(.12,1.,mk); }
vec3 sandC(vec3 n,vec3 v,vec3 w,vec2 g){ float r=n2(g*2.3).a,s=n2(g*.31).r; vec3 a=mix(${C('#c9823a')},${C('#f7cf83')},sat(s*1.1+.0+(r-.5)*.5)); vec3 c=lit(a,normalize(n+(r-.5)*.28),v,w,.06,.3);
  return c+uSunCol*step(.985,r)*pow(sat(dot(reflect(-v,n),uSunDir)*.5+.5),4.)*1.4; }
vec3 leafC(vec3 a,vec3 n,vec3 v,vec3 w){ vec3 c=lit(a,n,v,w,.16,.35); return c+a*uSunCol*sat(dot(-n,uSunDir)*.8+.2)*.55*pow(sat(dot(-v,uSunDir)*.5+.5),2.); }
// five-petalled blossom, p in -1..1: x coverage, y shade
vec2 blossom(vec2 p){ float a=atan(p.y,p.x),r=length(p),k=abs(cos(a*2.5)); float e=.42+.5*pow(k,.55)-.1*ss(.9,1.,k); return vec2(ss(e,e-.09,r),r/e); }
`;

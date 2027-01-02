"""render.py OUTDIR frames...   1080x1080 @60. Timeline unit = frame of the 30 fps original (t = n/2), two passes of 376."""
import sys,os,zlib,cv2,numpy as np
from functools import lru_cache as memo
from scipy.interpolate import PchipInterpolator as P1
from shapes import SH
cv2.setNumThreads(1)
W=1080; U=W/576; Q=4; BEAT=11.735; B0=4.0; L=376                  # beat grid measured on the song
AMBER=np.array([40,165,255],np.float32)                             # the cat's eyes, BGR: accent colour of every effect
h3=lambda m:np.vstack([m,[0,0,1.]])
rd=lambda p:cv2.imread('assets/'+p,-1)
def sim(s,r,tx,ty,c=(288,288)): r=np.radians(r); R=s*np.array([[np.cos(r),-np.sin(r)],[np.sin(r),np.cos(r)]]); return np.c_[R,np.array([tx,ty])-R@np.array(c,float)]
def beat(t): return (t-B0)%BEAT                                      # frames since the last beat
def bi(t): return int(np.floor((t-B0)/BEAT))
def pulse(t,d=3.2): return float(np.exp(-beat(t)/d)*min(1,beat(t)/.5)) if t>=B0 else 0.
def ease(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def rng(*k): return np.random.default_rng(zlib.crc32(repr(k).encode()))
# ---------------------------------------------------------------- camera: measured on the original, whips re-authored
Z=dict(np.load('tracks/cam.npz'))  # read fully: workers must not share one open zip handle
SC={ # first,last local frame, zoom boost, inlier floor, whip in (dx,dy), whip out (dx,dy)
'S1':(0,49.5,1.07,20,(0,0),(0,620)),'S2':(49.5,96.8,1.06,25,(0,-620),(60,760)),'S4':(143,190.6,1.07,30,(0,0),(0,660)),'S5':(190.6,260,1.0,40,(0,-700),(0,0)),'S6':(260,305.9,1.08,18,(0,0),(760,40)),'S7':(305.9,376,1.06,20,(-760,0),(0,0))}
def knots(n):
    o=Z[n]; o=o[o[:,5]>=SC[n][3]]; k=np.ones(len(o),bool)
    for j in range(1,len(o)-1): # drop single-frame solver glitches, keep the hand-held shake
        if abs(o[j,1]-(o[j-1,1]+o[j+1,1])/2)>.12: k[j]=False
    return o[k]
PATH={n:[P1(knots(n)[:,0],knots(n)[:,c]) for c in (1,2,3,4)]+[knots(n)[0,0],knots(n)[-1,0]] for n in SC}
def whip(n,k):
    """whip-pan offset in plate units: flies in after the cut, out before the next one"""
    a,b,_,_,vi,vo=SC[n]; u=max(0,1-(k-a)/5.)**3; v=max(0,(k-(b-5))/5.)**2.4; return np.array([u*vi[0]+v*vo[0],u*vi[1]+v*vo[1]])
def cam(n,k,p=1.,t=None):
    z=SC[n][2]; f=PATH[n]; q=np.clip(k,f[4],f[5]); s,r,x,y=(float(g(q)) for g in f[:4]); s+=(k-q)*.004
    s=(1+(s*z-1)*p)*(1+.022*pulse(k if t is None else t)*p); r*=p; x=288+(x-288)*p; y=288+(y-288)*p
    w=whip(n,k)*(.75+.25*p); return U*sim(s,r,x+w[0],y+w[1])
# ---------------------------------------------------------------- layers
def pm(im): a=im[...,3:].astype(np.uint16); im=im.copy(); im[...,:3]=(im[...,:3]*a//255).astype(np.uint8); return im
class Layer:
    def __init__(s,im,q=Q,o=(0,0),pad=None): # o: plate units of pixel (0,0)
        if im.shape[2]==4: im=pm(im)
        if pad: l,r,b,m=pad; im=cv2.copyMakeBorder(im,0,b*q,l*q,r*q,m); o=(o[0]-l,o[1])
        s.m=[(im,q)]; s.o=o
        while max(s.m[-1][0].shape)>300: g,q=s.m[-1]; s.m.append((cv2.resize(g,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),q*g.shape[1]//2/g.shape[1] if 0 else q/2))
    def warp(s,M,border=cv2.BORDER_CONSTANT,size=W):
        z=np.sqrt(abs(np.linalg.det(M[:,:2]))); im,q=next((m for m in reversed(s.m) if m[1]>=z*.95),s.m[0]); A=(h3(M)@np.array([[1/q,0,s.o[0]],[0,1/q,s.o[1]],[0,0,1]]))[:2]; return cv2.warpAffine(im,A,(size,size),flags=cv2.INTER_LINEAR,borderMode=border)
def over(d,l,k=1.):
    if k<1: l=cv2.convertScaleAbs(l,alpha=k)
    a=cv2.bitwise_not(l[...,3]); return cv2.add(cv2.multiply(d,cv2.merge([a,a,a]),scale=1/255.),l[...,:3])
@memo(None)
def body(n):
    im=rd(f'{n}_body.png')
    if n=='S6': # the jacket runs on past the plate; the wrist comes from a wider frame of the original
        im=cv2.copyMakeBorder(im,0,150*Q,150*Q,150*Q,cv2.BORDER_CONSTANT); r=next(r for r in Z['S6'] if r[0]==262); A=h3(cv2.invertAffineTransform(sim(*r[1:5]))); w=cv2.warpAffine(cv2.imread('ref/0262.png'),(np.array([[Q,0,150*Q],[0,Q,0],[0,0,1.]])@A)[:2],im.shape[1::-1],flags=cv2.INTER_CUBIC).astype(np.float32)
        y,x=np.mgrid[0:im.shape[0],0:im.shape[1]].astype(np.float32)/Q; x-=150; inside=(x>1)&(x<575)&(y<574); u=np.clip((y-556)/18,0,1)*np.clip((x-170)/14,0,1)*np.clip((352-x)/14,0,1); c=im[...,:3].astype(np.float32); c=np.where(inside[...,None],c,0)*(1-u[...,None])+w*u[...,None]; a=np.zeros(im.shape[:2],np.uint8)
        for p in ([(2,340),(-50,358),(-84,392),(-106,450),(-118,540),(-122,726),(2,726)],[(574,403),(612,428),(640,470),(660,540),(668,726),(574,726)],[(-10,572),(586,572),(586,726),(-10,726)]): cv2.fillPoly(a,[np.array([((x_+150)*Q,y_*Q) for x_,y_ in p],np.int32)],255,cv2.LINE_AA)
        im=np.dstack([c.clip(0,255).astype(np.uint8),np.maximum(im[...,3],a)]); return Layer(im,o=(-150,0))
    if n=='S5': return Layer(im)
    return Layer(im,pad=(70,70,760 if n=='S2' else 70,cv2.BORDER_REFLECT_101 if n=='S1' else cv2.BORDER_REPLICATE)) # S2 whips in from above: it needs cloth far below the plate
@memo(None)
def head(n): return Layer(rd(f'{n}_head.png'),o=(96,236) if n=='S3' else (0,0))
def nod(n,t,amp=1.):
    """the head bounces on the beat around the chin; never shrinks, so it cannot open a gap at the collar"""
    c=SH[n]['chin']; j=bi(t); e=pulse(t,4.); a=(1 if j%2 else -1)*1.5*e*amp; return h3(sim(1+.03*e*amp,a,*c,c=c))
RK={k:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)) for k in range(3,60,2)}
def figure(d,n,M,t,G,rim=3.,glow=.5,amp=1.,dim=1.):
    """suit + picture head + redrawn white cut-out line; the line also feeds the glow buffer"""
    b=body(n).warp(M); H=(h3(M)@nod(n,t,amp))[:2]; h=head(n).warp(H); a=cv2.max(b[...,3],h[...,3]); z=np.sqrt(abs(np.linalg.det(M[:,:2])))/U
    if G is not None: G*=1-.85*(cv2.resize(a,(W//4,W//4),interpolation=cv2.INTER_AREA)[...,None]/255.).astype(np.float32)   # glow made so far belongs behind the figure
    k=int(np.clip(rim*z*1.7,2,28))*2+1; r=cv2.subtract(cv2.dilate(a,RK[min(k,59)]),a); r=cv2.GaussianBlur(r,(3,3),0); d=over(d,cv2.merge([r,r,r,r]),.96*dim); d=over(over(d,b),h)
    if G is not None: q=cv2.resize(r,(W//4,W//4),interpolation=cv2.INTER_AREA).astype(np.float32); G+=q[...,None]*glow*(.35+1.1*pulse(t))
    return d,a,H
def eye_pts(n,H): return [H@np.array([x,y,1.]) for x,y in EYES[n]]
EYES={}
# ---------------------------------------------------------------- generated sets
@memo(None)
def text_img(t,path,s,col=255,track=0):
    from PIL import Image,ImageDraw,ImageFont
    f=ImageFont.truetype(path,s); w=int(sum(f.getlength(c)+track for c in t))+40; im=Image.new('L',(w,int(s*1.5)),0); d=ImageDraw.Draw(im); x=20
    for c in t: d.text((x,s*.15),c,font=f,fill=255); x+=f.getlength(c)+track
    a=np.array(im); return cv2.merge([np.full_like(a,col)]*3+[a])
SER='/usr/share/fonts/truetype/crosextra/Caladea-BoldItalic.ttf'; BLK='/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'; DJV='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; FIT='/usr/share/fonts/truetype/freefont/FreeSerifItalic.ttf'
@memo(None)
def chalk():
    """scene 1 wall: chalked boards, arrows and the name, 2 px/unit over 900 units"""
    n=1800; im=np.zeros((n,n),np.uint8); g=rng('chalk')
    for i in range(34):
        x,y=g.integers(40,n-300),g.integers(40,n-120); s=int(g.integers(34,74)); a=text_img('karter gasparov',FIT,s)[...,3]; h,w=a.shape; w=min(w,n-x); h=min(h,n-y); im[y:y+h,x:x+w]=np.maximum(im[y:y+h,x:x+w],(a[:h,:w]*g.uniform(.45,1)).astype(np.uint8))
    for i in range(6):
        x,y=g.integers(0,n-330,2); c=int(g.integers(26,40))
        for k in range(9): cv2.line(im,(x+k*c,y),(x+k*c,y+8*c),120,2,cv2.LINE_AA); cv2.line(im,(x,y+k*c),(x+8*c,y+k*c),120,2,cv2.LINE_AA)
        p=(g.integers(0,8,(2,2))+.5)*c+[x,y]; cv2.arrowedLine(im,tuple(p[0].astype(int)),tuple(p[1].astype(int)),230,5,cv2.LINE_AA,tipLength=.2)
    q=cv2.GaussianBlur(g.normal(0,1,(n,n)).astype(np.float32),(0,0),6); q/=q.std(); m=cv2.remap(im,(np.mgrid[0:n,0:n][1]+q*2.4).astype(np.float32),(np.mgrid[0:n,0:n][0]+np.roll(q,99,0)*2.4).astype(np.float32),cv2.INTER_LINEAR).astype(np.float32)
    m*=np.clip(.75+.5*g.normal(0,1,(n,n)),.1,1.3); return Layer(np.repeat(np.clip(m*.46,0,130).astype(np.uint8)[...,None],3,2),2,(-162,-162))
@memo(None)
def pile(dark=0): im=cv2.imread('assets/pile.jpg'); im=cv2.GaussianBlur(im,(0,0),3).astype(np.float32)**1.25*.085 if dark else im; return Layer(np.clip(im,0,255).astype(np.uint8),2,(288-475*2,300-475*2))
@memo(None)
def hero(): return Layer(cv2.cvtColor(cv2.imread('assets/hero.png'),cv2.COLOR_BGR2BGRA),4,(97,3))
@memo(None)
def bg(n): return Layer(rd(f'{n}_bg.png'),o=(-150,-150) if n=='S6' else (0,0))
@memo(None)
def piece(i,tone,blur):
    a=text_img('♚♛♜♝♞♟'[i],DJV,420)[...,3]; a=a[:,20:-20]; a=cv2.copyMakeBorder(a,40,40,40,40,cv2.BORDER_CONSTANT); e=cv2.GaussianBlur(a,(0,0),9).astype(np.float32); l=np.clip((np.roll(e,14,1)-np.roll(e,-14,1))*.45+30,0,255) # soft side light
    c=np.clip(tone*(.55+l/110),0,255).astype(np.uint8); im=cv2.merge([c,c,c,a]); im=cv2.GaussianBlur(pm(im),(0,0),max(.6,blur)); L_=Layer.__new__(Layer); L_.m=[(im,1)]; L_.o=(0,0); L_.c=(im.shape[1]/2,im.shape[0]/2)
    while max(L_.m[-1][0].shape)>120: g_,q=L_.m[-1]; L_.m.append((cv2.resize(g_,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),q/2))
    return L_
def pieces(d,t,seed,n,size,tone,blur,v,off):
    """tumbling chess pieces, looping drift; v = px/frame"""
    g=rng('pc',seed)
    for j in range(n):
        x,y,s,r,w,i=g.uniform(-150,W+150),g.uniform(0,1),g.uniform(*size),g.uniform(0,360),g.uniform(-4,4),int(g.integers(0,6)); H=W+500; y=(y*H+v[1]*t*(.7+.6*(j%5)/4))%H-250; x=(x+v[0]*t+off[0]*U*.8)%(W+300)-150; y=(y+250+off[1]*U*.8)%H-250; p=piece(i,tone,blur); d=over(d,p.warp(sim(s/420,r+w*t,x,y,c=p.c)))
    return d
GL={'K':'10001 10010 10100 11000 10100 10010 10001','A':'01110 10001 10001 11111 10001 10001 10001','R':'11110 10001 10001 11110 10100 10010 10001','T':'11111 00100 00100 00100 00100 00100 00100','E':'11111 10000 10000 11110 10000 10000 11111','G':'01111 10000 10000 10111 10001 10001 01110','S':'01111 10000 10000 01110 00001 00001 11110','P':'11110 10001 10001 11110 10000 10000 10000','O':'01110 10001 10001 10001 10001 10001 01110','V':'10001 10001 10001 10001 01010 01010 00100'}
def cells():
    o=[]
    for word,y in(('KARTER',134),('GASPAROV',212)):
        h=len(word)//2; c=8.1; p=c*6
        for i,ch in enumerate(word):
            x=(238-(h-i)*p) if i<h else 352+(i-h)*p
            o+=[(x+cx*c,y+cy*c,c,i+(0 if word[0]=='K' else 6)) for cy,row in enumerate(GL[ch].split()) for cx,b in enumerate(row) if b=='1']
    return np.array(o)
CELLS=cells()
def letters(d,M,k,t,lv,G):
    """pixel name behind the statue: cells fly in, then hold; flicker and slice on the beats"""
    a=np.zeros((W,W),np.uint8); g=rng('cell'); j=g.uniform(0,1,(len(CELLS),4)); e=pulse(t); tear=beat(t)<2.2 and bi(t)%2==0
    for (x,y,c,l),(u,v,w,q) in zip(CELLS,j):
        z=np.clip((k-191.5-l*.35-u*3)/6,0,1); z=1-(1-z)**3
        if z<=0: continue
        x+=(1-z)*(v-.5)*900; y+=(1-z)*(w-.5)*900
        if tear: x+=(-1)**int(y//22)*(9+10*((int(y//22)*7+bi(t))%3))*max(0,1-beat(t)/2.2)
        if lv==2 and k>253: f=(k-253)/7; x+=(v-.5)*1500*f*f; y+=(w-.5)*1500*f*f
        p=M@np.array([x,y,1.]); r=M@np.array([x+c*.98,y+c*.98,1.]); b=int(np.clip(150+105*(q*.6+.5+e*.4)*z,0,255)); cv2.rectangle(a,tuple(int(s) for s in np.round(p*16)),tuple(int(s) for s in np.round(r*16)),b,-1,cv2.LINE_4,4)
    G+=(cv2.resize(a,(W//4,W//4),interpolation=cv2.INTER_AREA)[...,None]*(.10+.35*e)).astype(np.float32); return cv2.max(d,cv2.merge([a,a,a]))
def trace(d,pts,M,u,wd,col,G,g=1.):
    """a line being drawn, with a hot tip"""
    p=(M@np.c_[pts,np.ones(len(pts))].T).T; n=max(2,int(len(p)*np.clip(u,0,1))); q=np.round(p[:n]*16).astype(np.int32); cv2.polylines(d,[q],False,col,wd,cv2.LINE_AA,4); m=np.zeros((W//4,W//4),np.uint8); cv2.polylines(m,[q//4],False,255,max(1,wd//3),cv2.LINE_AA,4); G+=m[...,None]*(AMBER/255)*g
    if u<1: x,y=p[n-1]/4; cv2.circle(G,(int(x),int(y)),5,tuple(float(c)*2.5 for c in AMBER),-1)
def spline(p,n=160):
    p=np.array(p,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; v=np.linspace(0,s[-1],n); return np.c_[P1(s,p[:,0])(v),P1(s,p[:,1])(v)]
LINE=spline([(-60,620),(-10,545),(30,485),(70,450),(110,436),(165,427),(215,420)]); RISE=spline([(325,388),(360,330),(392,278),(425,222),(470,140),(520,40)])
def bolt(d,a,b,seed,G,w=3,k=1.):
    """lightning"""
    g=rng('bolt',seed); p=np.array([a,b],float)
    for i in range(7): m=(p[1:]+p[:-1])/2; n=np.diff(p,axis=0); m+=np.c_[-n[:,1],n[:,0]]*g.normal(0,.16,(len(m),1)); q=np.empty((len(p)+len(m),2)); q[::2]=p; q[1::2]=m; p=q
    c=tuple(int(x) for x in np.clip(np.array([210,240,255])*k,0,255)); cv2.polylines(d,[np.round(p*16).astype(np.int32)],False,c,w,cv2.LINE_AA,4); cv2.polylines(G,[np.round(p/4).astype(np.int32)],False,tuple(float(x)*1.6*k for x in AMBER),2,cv2.LINE_AA); return p
@memo(None)
def flare():
    y,x=np.mgrid[-300:300,-900:900].astype(np.float32); r=np.hypot(x,y); f=np.exp(-abs(y)/2.2)*np.exp(-abs(x)/230)*.9+np.exp(-r/16)*1.3+np.exp(-r/75)*.34+np.exp(-((r-95)/6)**2)*.05; return f
def flares(A,pts,s,k):
    """anamorphic glints on the cat's eyes, added at half resolution"""
    for x,y in pts:
        M=np.array([[s/2,0,x/2-450*s],[0,s/2,y/2-150*s]]); A+=cv2.warpAffine(flare(),M,(W//2,W//2))[...,None]*(AMBER*k+np.array([60,60,60],np.float32)*k)
def dust(G,t,n=90,seed=0,col=(150,170,190),k=1.):
    g=rng('dust',seed); p=g.uniform(0,1,(n,5)); s=W//4+30
    for x,y,z,v,f in p: X=((x+(v-.5)*t*.006)*s)%s-15; Y=((y-(.2+z)*t*.0035)*s)%s-15; b=(.25+.75*np.sin(f*9+t*.13)**2)*k*(.35+z*.65); cv2.circle(G,(int(X*16),int(Y*16)),int((.5+z*z*2.3)*16),tuple(float(c)*b*(1.3-z*.7) for c in col),-1,cv2.LINE_AA,4)
def speed(t,seed,k):
    """radial streaks for the zoom snaps"""
    a=np.zeros((W//2,W//2),np.uint8); g=rng('sp',seed,int(t))
    for _ in range(70): th=g.uniform(0,2*np.pi); r0=g.uniform(230,330); r1=r0+g.uniform(60,260); u=np.array([np.cos(th),np.sin(th)]); w=g.uniform(.004,.013); n=np.array([-u[1],u[0]]); c=W/4; cv2.fillPoly(a,[np.round((np.array([c+u*r0,c+u*r1+n*r1*w,c+u*r1-n*r1*w]))*16).astype(np.int32)],int(255*k),cv2.LINE_AA,4)
    return a
# ---------------------------------------------------------------- scenes: k local frame, t song frame, lv pass
@memo(None)
def marquee(row):
    a=text_img('KARTER GASPAROV  ',BLK,250,track=-6)[...,3]; w=a.shape[1]; h=300; o=np.zeros((2*h,w),np.uint8); o[row*h:row*h+h]=a[20:20+h]; e=cv2.morphologyEx(o,cv2.MORPH_GRADIENT,np.ones((7,7),np.uint8)); return (o if row else e).astype(np.uint8)
def typewall(d,t,G,off):
    """two counter-scrolling rows of the name, tilted, kicking on the beat"""
    e=pulse(t); v=np.zeros((W,W),np.float32)
    for j in (0,1): M=sim(.92+.05*e,-11,W/2+off[0]*U*.7,W/2+off[1]*U*.7,c=(1000+(9*t+40*e)*(-1)**j*1.6,300+t*.8)); v+=cv2.warpAffine(marquee(j),M,(W,W),borderMode=cv2.BORDER_WRAP).astype(np.float32)*((.30+.45*e) if j==0 else (.11+.17*e))
    return cv2.add(d,np.repeat(v.clip(0,255).astype(np.uint8)[...,None],3,2))
def s1(d,k,t,lv,G,X,M=None,rim=3.,glow=.5):
    own=M is None; M=cam('S1',k,1,t) if own else M
    if own:
        d=cv2.add(d,chalk().warp(cam('S1',k,.55,t),cv2.BORDER_REFLECT)) if lv==1 else typewall(d,t,G,whip('S1',k)); d=pieces(d,t,1,5,(150,330),26,5,(1.3,-2.),whip('S1',k)) if lv==1 else pieces(d,t,1,9,(150,360),44,4,(2,-4.),whip('S1',k))
    d,a,H=figure(d,'S1',M,t,G,rim,glow); X.append(('S1',H,a)); return d
def s2(d,k,t,lv,G,X):
    B=bg('S2').warp(cam('S2',k,.62,t),cv2.BORDER_REFLECT); fl=0
    if lv==2: fl=max((np.exp(-(k-q)/2.2) if k>=q else 0) for q in (62.7,74.4,86.2)); B=cv2.convertScaleAbs(B,alpha=.9+1.5*fl,beta=18*fl)
    d=B; 
    for q,(x0,x1) in zip((62.7,74.4,86.2),((180,420),(860,1010),(120,60))):
        if lv==2 and 0<=k-q<4: p=bolt(d,(x0,-20),(x1,760),(q,int(k*2)//2),G,5,1-(k-q)/5); bolt(d,p[40],(p[40][0]+180,p[40][1]+330),(q,9,int(k*2)//2),G,2,1-(k-q)/5)
    d=pieces(d,t,2,4 if lv==1 else 7,(110,220),60,3,(-1.5,-2.5),whip('S2',k)); d,a,H=figure(d,'S2',cam('S2',k,1,t),t,G); X.append(('S2',H,a)); return d
A3=sim(2.5,-11.2,288,300,c=(296.5,293))                              # wide shot of the heap -> hero page space
def cam3(k,t):
    a,b=Z['S3a'],Z['S3b']; a=a[(a[:,5]>=90)&(a[:,0]<=118)]; b=b[b[:,5]>=40]; b=b[b[:,0]>=121]; inv=cv2.invertAffineTransform(A3)
    def dec(o): A=(h3(sim(o[1],o[2],o[3],o[4]))@h3(inv))[:2]; c=A@[288,300,1]; return [o[0],np.log(np.hypot(A[0,0],A[1,0])),np.degrees(np.arctan2(A[1,0],A[0,0])),*c]
    o=np.array([dec(r) for r in a]+[[r[0],np.log(r[1]),r[2],*(sim(r[1],r[2],r[3],r[4])@[288,300,1])] for r in b]); f=[P1(o[:,0],o[:,c]) for c in (1,2,3,4)]; q=np.clip(k,o[0,0],o[-1,0]); s,r,x,y=(float(g(q)) for g in f); u=max(0,1-(k-96.8)/6)**2.6
    return U*sim(np.exp(s+(k-q)*.006)*(1+.02*pulse(t))*(1-.25*u),r+34*u,x-90*u,y+620*u,c=(288,300))
def s3(d,k,t,lv,G,X):
    M=cam3(k,t); d=pile().warp(M,cv2.BORDER_REFLECT); z=np.hypot(*M[:,0])/U; h=hero().warp(M); a=cv2.GaussianBlur(h[...,3],(0,0),9*z+4); a=cv2.warpAffine(a,np.float32([[1,0,12*z+3],[0,1,14*z+3]]),(W,W)); d=over(d,cv2.merge([a*0]*3+[a]),.75); d=over(d,h)
    H=(h3(M)@nod('S3',t,1.2))[:2]; d=over(d,head('S3').warp(H)); X.append(('S3',H,None))
    if k>126: # marker pen on the headline
        u=ease((k-127.5)/5.5); c=(30,140,255); trace(d,spline([(104,243),(190,239),(290,243),(380,238),(474,242)]),M,u,int(9*z),c,G,.5)
        if k>133: th=np.linspace(-2.2,4.4,160); w=np.array([1+.03*np.sin(3*x) for x in th]); trace(d,np.c_[241+74*w*np.cos(th),322+92*w*np.sin(th)],M,ease((k-133.5)/5),int(7*z),c,G,.5)
    g=rng('fly',lv)
    for j in range(5 if lv==1 else 11): # loose pages blowing past the lens
        k0=g.uniform(96,140); s=(k-k0)/g.uniform(5,9); w,r0,r1,y0,y1,sd=g.uniform(.5,1.1),g.uniform(0,360),g.uniform(-160,160),g.uniform(-200,W),g.uniform(-200,W),(-1)**j
        if 0<s<1: f=abs(np.cos(s*5+j))*.8+.2; x=(s if sd>0 else 1-s)*(W+1100)-550; R=sim(w*1.5,r0+r1*s,x,y0+(y1-y0)*s,c=(288,300)); R[:,1]*=f; R[:,2]=np.array([x,y0+(y1-y0)*s])-R[:,:2]@[288,300]; l=hero().warp(R); d=over(d,cv2.convertScaleAbs(cv2.GaussianBlur(l,(0,0),5),alpha=1))
    return d
def s4(d,k,t,lv,G,X):
    B=pile(1).warp((h3(cam('S4',k,.5,t))@h3(sim(.62,-16+k*.05,288,288+(k-165)*1.2)))[:2],cv2.BORDER_REFLECT); yy,xx=np.mgrid[0:W:4,0:W:4].astype(np.float32); l=np.zeros_like(xx)
    for j in (0,1): th=np.radians(90+(28 if j else -28)+14*np.sin(t*.05+j*2)); dx,dy=xx-(W*.9 if j else W*.1),yy+120; s=dx*np.cos(th)+dy*np.sin(th); o=abs(-dx*np.sin(th)+dy*np.cos(th)); l+=np.exp(-(o/(40+s*.17))**2)*np.clip(1.15-s/1500,0,1) # two sweeping spotlights
    l=cv2.resize(l,(W,W)); d=np.clip(B.astype(np.float32)*(.8+2.6*l[...,None]*(.6+.7*pulse(t)))+9*l[...,None],0,255).astype(np.uint8)
    if lv==2: d=pieces(d,t,4,6,(120,260),50,3,(0,-5),whip('S4',k))
    d,a,H=figure(d,'S4',cam('S4',k,1,t),t,G); X.append(('S4',H,a)); return d
def s5(d,k,t,lv,G,X):
    M=cam('S5',k,1,t); T=cam('S5',k,.07,t); trace(d,LINE,M,(k-196)/18,6,(235,245,250),G,.7)
    if k>212: trace(d,RISE,M,(k-213.5)/ (34 if lv==1 else 22),8,(235,245,250),G,.35)
    d=letters(d,T,k,t,lv,G); d,a,H=figure(d,'S5',M,t,G,1.6,.4,1.6); col=column(); d=over(d,col.warp(M)) ; X.append(('S5',H,a)); return d
@memo(None)
def column():
    im=cv2.imread('assets/S5_x4.png'); y=im.mean(2); a=np.zeros(y.shape,np.uint8); cv2.fillPoly(a,[np.array([(204,380),(381,378),(372,418),(358,458),(343,474),(341,480),(335,482),(335,577),(249,577),(249,482),(240,478),(226,455),(210,415)],np.int32)*Q],255,cv2.LINE_AA)
    b=rd('S5_body.png')[...,3]; a=cv2.subtract(a,cv2.dilate(b,np.ones((7,7),np.uint8))); return Layer(np.dstack([np.clip((im.astype(np.float32)-20)*1.12,0,255).astype(np.uint8),a]),pad=(0,0,760,cv2.BORDER_REPLICATE))
def s6(d,k,t,lv,G,X):
    d=bg('S6').warp(cam('S6',k,.6,t),cv2.BORDER_REFLECT); d=cv2.convertScaleAbs(d,alpha=.62+.5*pulse(t))
    if lv==2:
        for q,(x0,x1) in zip((262.2,273.9,285.7,297.4),((90,210),(1000,880),(60,160),(1010,930))):
            if 0<=k-q<4: bolt(d,(x0,-10),(x1,900),(q,int(k*2)//2),G,5,1-(k-q)/5)
    d,a,H=figure(d,'S6',cam('S6',k,1,t),t,G); X.append(('S6',H,a))
    on=(259<k<263.5) or (272.5<k<277.5) or (lv==2 and 284.9<k<288) or (k<281 and int(k*1.5)%4==0)
    if on: # the censor bar keeps flickering over the eyes, now with the name on it
        im=text_img('KARTER GASPAROV',BLK,120); h,w=im.shape[:2]; e=np.array(EYES['S6']); c=e.mean(0)+[42,2]; r=np.degrees(np.arctan2(*(e[1]-e[0])[::-1]))-3; s=262/w; b=np.dstack([np.full((h,w,3),6,np.uint8),np.full((h,w),255,np.uint8)]); al=im[...,3:]/255.; b[...,:3]=(b[...,:3]*(1-al)+AMBER*al).astype(np.uint8)
        d=over(d,Layer(b,1).warp((h3(H)@h3(sim(s,r,*c,c=(w/2,h/2))))[:2]))
    return d
@memo(None)
def halo(v): y,x=np.mgrid[-1:1:W*1j,-1:1:W*1j]; return np.repeat((v*np.exp(-((x-.1)**2+(y+.35)**2)/.55)).astype(np.uint8)[...,None],3,2)
def s7(d,k,t,lv,G,X):
    if lv==2: d=typewall(d,t,G,whip('S7',k))
    d=cv2.add(d,halo(54 if lv==1 else 30)); d=pieces(d,t,7,20 if lv==1 else 10,(260,560),40 if lv==1 else 26,7,(1,-1.5),whip('S7',k)); d=pieces(d,t,8,18,(120,230),80,3,(-2,-4),whip('S7',k))
    if lv==2:
        for q in (309.5,332.7,356.2):
            if 0<=k-q<4: bolt(d,(980,-10),(900,1000),(q,int(k*2)//2),G,5,1-(k-q)/5); bolt(d,(90,-10),(200,900),(q,5,int(k*2)//2),G,3,1-(k-q)/5)
    d,a,H=figure(d,'S7',cam('S7',k,1,t),t,G); X.append(('S7',H,a))
    if k>364.5: # the next man rises in front
        y=float(P1([364,366,369,372,375,377.5],[640,470,315,272,175,-10])(min(k,377.5))); dk=ease((k-366)/8)*.55; d=cv2.convertScaleAbs(d,alpha=1-dk); d=s1(d,0,t,lv,G,X,U*sim(1.0,2.5,296,284+y),9.,1.1)
    return d
SCN=[('S1',s1,0,49.5),('S2',s2,49.5,96.8),('S3',s3,96.8,143),('S4',s4,143,190.6),('S5',s5,190.6,260),('S6',s6,260,305.9),('S7',s7,305.9,377)]
def compose(t):
    lv=1 if t<L else 2; k=t%L; G=np.zeros((W//4,W//4,3),np.float32); X=[]; z=lambda:np.zeros((W,W,3),np.uint8)
    n,f,a,b=next(s for s in SCN if s[2]<=k<s[3]); d=f(z(),k,t,lv,G,X)
    if 143<=k<146: u=ease((k-143)/3); d=cv2.addWeighted(d,u,cv2.convertScaleAbs(s3(z(),k,t,lv,np.zeros_like(G),[]),alpha=1.5),1-u,0)
    if 248.5<k<260: # scene 6 leaks in from the top while the statue still stands
        y=np.arange(W,dtype=np.float32); q=max(0,(k-257.5)/2.5)**2*W; e=ease((k-248.5)/8)*395+q; m=np.maximum(np.clip((e-y)/46,0,1),np.clip((y-(W-e*.86))/46,0,1))[:,None,None]; o=s6(z(),260+(k-260)*.25,t,lv,np.zeros_like(G),[]); d=(d*(1-m)+o*m).astype(np.uint8)
    return d,G,X,n,k,lv
CUT=[0,49.5,96.8,143.5,190.6,260,305.9]; SNAP=[24,73,119.5,166.5,213,237,284,331,352]
def near(k,S,d): return max([np.exp(-(k-c)/d) for c in S if k>=c]+[0])
@memo(None)
def grain(i): g=rng('grain',i).normal(0,1,(W//2,W//2)).astype(np.float32); return cv2.resize(cv2.GaussianBlur(g,(0,0),.7),(W,W),interpolation=cv2.INTER_LINEAR)*7.5
@memo(None)
def vig(): y,x=np.mgrid[-1:1:W*1j,-1:1:W*1j]; return np.clip(1.08-.42*(x*x+y*y)**1.3*.55,0,1).astype(np.float32)[...,None]
def frame(i):
    t=i/2; c,G,X,n,k,lv=compose(t)
    # motion blur: average sub-frames over a full 1/60 s shutter, as many as the picture moves
    def pos(u):
        u=min(max(u,0),753.9); q=u%L; s=next(s for s in SCN if s[2]<=q<s[3])[0]; M=cam3(q,u) if s=='S3' else cam(s,q,1,u); return M@np.array([[150,430,288],[150,150,500],[1,1,1]])
    mv=np.abs(pos(t+.25)-pos(t-.25)).max() if min(abs(k-e) for e in CUT)>.25 else 40
    N=int(np.clip(mv/2.,1,44)); N=max(N,6) if mv>1.1 else 1; N=max(N,10 if n=='S5' and k<207 or n=='S5' and lv==2 and k>252 or n=='S3' and k<146 else 1)                     # flying letters and pages need their own blur
    if N>1:
        acc=c.astype(np.float32); m=1
        for u in np.linspace(-.28,.28,N):
            q=t+u
            if q<0 or q>=754 or next(s for s in SCN if s[2]<=(q%L)<s[3])[0]!=n or (q<L)!=(t<L): continue
            acc+=compose(q)[0]; m+=1
        c=acc/m
    c=c.astype(np.float32); A=np.zeros((W//2,W//2,3),np.float32); e=pulse(t); big=bi(t)%2==0
    # --- light: glow buffer, blooming highlights, dust, eye glints
    dust(G,t,70 if lv==1 else 120,lv,k=.9 if lv==1 else 1.2)
    if lv==2: dust(G,t*3.1,46,9,tuple(AMBER),1.1)                                                     # embers on the second pass
    hi=cv2.resize(np.maximum(c-205,0),(W//4,W//4),interpolation=cv2.INTER_AREA)*.55; G=cv2.GaussianBlur(G,(0,0),2.2)*.75+cv2.GaussianBlur(G+hi,(0,0),9)*1.1+cv2.GaussianBlur(G,(0,0),28)*.55
    for s,H,a in X:
        if s in EYES and not (s=='S6' and 259<k<263.5):
            z=np.hypot(*H[:,0])/U; flares(A,eye_pts(s,H),.30*z**.6*(1.9 if s=='S5' else 1.)*(.7+.5*e),(.16+(.75 if lv==1 else 1.15)*e*(1 if big or lv==2 else .45))*(.45 if s in('S3','S5') else 1))
    if lv==2 and n=='S7' and 340<k<366 or lv==2 and n=='S1' and 26<k<46: # eye beams
        u=ease(beat(t)/2)*np.exp(-beat(t)/7); s,H,_=X[0]
        for x,y in eye_pts(s,H): cv2.line(A,(int(x/2),int(y/2)),(int(x/2-900),int(y/2+260)),tuple(float(v)*u*.9 for v in AMBER),int(7+5*u),cv2.LINE_AA)
        A=cv2.GaussianBlur(A,(0,0),2)*.7+cv2.GaussianBlur(A,(0,0),9)*.6
    sp=near(k,SNAP,2.4)
    if sp>.06: A+=speed(t,n,sp)[...,None]*np.array([.8,.9,1.],np.float32)*.7
    # --- echo of the cut-out line, thrown outward on every other beat
    if X[0][2] is not None and big and beat(t)<9 and n in('S1','S2','S4','S7','S6'):
        a=cv2.resize(X[0][2],(W//2,W//2),interpolation=cv2.INTER_AREA); r=cv2.subtract(cv2.dilate(a,RK[5]),a); o=(X[0][1]@np.array([*SH[n]['chin'],1.]))/2
        for j in range(3): g=beat(t)-j*1.1; s=1+max(0,g)*.045; A+=cv2.warpAffine(r,sim(s,0,*o,c=o),(W//2,W//2))[...,None]*(AMBER/255 if j else np.ones(3,np.float32))*(max(0,1-g/8)*.42*(g>0))
    c+=cv2.resize(G,(W,W),interpolation=cv2.INTER_LINEAR)+cv2.resize(A,(W,W),interpolation=cv2.INTER_LINEAR)
    if k>=142 or n!='S3': lk=near(k,CUT[1:],5)*.55; x=np.linspace(0,1,W,dtype=np.float32)[None,:,None]; c+=AMBER*.5*lk*np.exp(-((x-(.1+.9*((k*.11)%1)))/.35)**2) # light leak after the cuts
    c*=vig()
    # --- lens: colour split, torn slices, flashes
    sh=near(k,CUT[1:]+SNAP,2.2)*11+(3.5 if lv==2 else 1.8)*e
    if sh>.8: z=1+sh/W*1.1; c[...,2]=cv2.warpAffine(c[...,2],sim(z,0,W/2+sh*.5,W/2,c=(W/2,W/2)),(W,W),borderMode=cv2.BORDER_REFLECT); c[...,0]=cv2.warpAffine(c[...,0],sim(1/z,0,W/2-sh*.5,W/2,c=(W/2,W/2)),(W,W),borderMode=cv2.BORDER_REFLECT)
    gl=[213,237,352,284] if lv==1 else [24,73,166.5,213,225.5,237,284,331,352,361]
    if near(k,gl,1.4)>.25:
        g=rng('gl',int(t)); y=0
        while y<W: h=int(g.integers(14,120)); c[y:y+h]=np.roll(c[y:y+h],int(g.normal(0,46)),1) if g.random()<.5 else c[y:y+h]; y+=h
    if lv==2 and (abs(k-166.75)<.6 or abs(k-284.25)<.6 or abs(k-73.25)<.4): c=255-np.clip(c,0,255)   # negative frame on the snaps
    fl=near(k,CUT[1:],1.7)*(.5 if n!='S3' else .3)
    if t>=L: fl=max(fl,np.exp(-max(0,t-L-1)/6.5))                                                     # the big white-out between the passes: clean, no lettering
    if k>373.2: fl=max(fl,((k-373.2)/2.8)**2)
    if t<3: fl=max(fl,.9*(1-t/3)**1.5)
    c=c*(1-fl)+255*min(fl,1); c+=grain(i%9)[...,None]*(1-.7*fl); return c.clip(0,255).round().astype(np.uint8)
if __name__=='__main__':
    import json; EYES.update({n:json.load(open(f'assets/{n}_eyes.json')) for n in SH})
    from multiprocessing import Pool
    d=sys.argv[1]; EXT='jpg' if d.startswith('full') else 'png'; os.makedirs(d,exist_ok=True); fr=[]
    for a in sys.argv[2:]: a,_,st=a.partition(':'); p=a.split('-'); fr+=range(int(p[0]),int(p[-1])+1,int(st or 1))
    def job(i): cv2.imwrite(f'{d}/{i:04d}.'+EXT,frame(i),[cv2.IMWRITE_PNG_COMPRESSION,1,cv2.IMWRITE_JPEG_QUALITY,98,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
    with Pool(4) as p: p.map(job,fr,chunksize=max(1,min(6,len(fr)//8)))

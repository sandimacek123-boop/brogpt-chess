"""render.py OUTDIR frames...   1080x1080 @60. Timeline unit = frame of the 30 fps original (t = n/2), two passes of 376."""
import sys,os,zlib,cv2,numpy as np
from functools import lru_cache as memo
from scipy.interpolate import PchipInterpolator as P1
from shapes import SH
cv2.setNumThreads(1)
W=1080; U=W/576; Q=4; L=376
h3=lambda m:np.vstack([m,[0,0,1.]])
rd=lambda p:cv2.imread('assets/'+p,-1)
def sim(s,r,tx,ty,c=(288,288)): r=np.radians(r); R=s*np.array([[np.cos(r),-np.sin(r)],[np.sin(r),np.cos(r)]]); return np.c_[R,np.array([tx,ty])-R@np.array(c,float)]
def rng(*k): return np.random.default_rng(zlib.crc32(repr(k).encode()))
# ---------------------------------------------------------------- camera: measured on the original, whips re-authored
Z=dict(np.load('tracks/cam.npz'))  # read fully: workers must not share one open zip handle
SC={ # first,last local frame, zoom boost, inlier floor, whip in (dx,dy), whip out (dx,dy)
'S1':(0,49.5,1.07,20,(0,25),(0,620)),'S2':(49.5,96.8,1.06,25,(0,-620),(60,760)),'S4':(143,190.6,1.07,30,(0,0),(0,660)),'S5':(190.6,260,1.0,40,(0,-700),(0,0)),'S6':(260,305.9,1.08,18,(0,0),(600,40)),'S7':(305.9,376,1.06,20,(-760,0),(0,0))}
def knots(n):
    o=Z[n]; o=o[(o[:,5]>=SC[n][3])|((n=='S6')&(o[:,0]==259))]; k=np.ones(len(o),bool)
    for j in range(1,len(o)-1): # drop single-frame solver glitches, keep the hand-held shake
        if abs(o[j,1]-(o[j-1,1]+o[j+1,1])/2)>.12: k[j]=False
    return o[k]
PATH={n:[P1(knots(n)[:,0],knots(n)[:,c]) for c in (1,2,3,4)]+[knots(n)[0,0],knots(n)[-1,0]] for n in SC}
def whip(n,k):
    """whip-pan offset in plate units: flies in after the cut, out before the next one"""
    a,b,_,_,vi,vo=SC[n]; u=max(0,1-(k-a)/5.)**4.5; v=max(0,(k-(b-5))/5.)**4.5; return np.array([u*vi[0]+v*vo[0],u*vi[1]+v*vo[1]])
def cam(n,k,p=1.):
    z=SC[n][2]; f=PATH[n]; q=np.clip(k,f[4],f[5]); s,r,x,y=(float(g(q)) for g in f[:4]); s+=(k-q)*.004
    s=1+(s*z-1)*p; r*=p; x=288+(x-288)*p; y=288+(y-288)*p; w=whip(n,k)*(.75+.25*p); return U*sim(s,r,x+w[0],y+w[1])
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
RK={k:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)) for k in range(3,60,2)}
def figure(d,n,M,rim=2.5,glow=False):
    """suit + picture head + the white cut-out line"""
    b=body(n).warp(M); h=head(n).warp(M); a=cv2.max(b[...,3],h[...,3]); z=np.sqrt(abs(np.linalg.det(M[:,:2])))/U
    if glow: q=cv2.GaussianBlur(cv2.dilate(cv2.resize(a,(W//4,W//4),interpolation=cv2.INTER_AREA),RK[11]),(0,0),7); q=cv2.resize(q,(W,W)); d=cv2.add(d,cv2.merge([q,q,q]))
    k=int(np.clip(rim*z*1.7,2,28))*2+1; r=cv2.GaussianBlur(cv2.subtract(cv2.dilate(a,RK[k]),a),(3,3),0); return over(over(over(d,cv2.merge([r,r,r,r]),.96),b),h)
# ---------------------------------------------------------------- sets
@memo(None)
def chalk():
    """scene 1 wall: faint handwriting, 2 px/unit over 900 units"""
    from PIL import Image,ImageDraw,ImageFont
    n=1800; im=Image.new('L',(n,n),0); d=ImageDraw.Draw(im); g=rng('chalk')
    for i in range(150): d.text((g.integers(-60,n-100),g.integers(0,n)),'karter gasparov',font=ImageFont.truetype('/usr/share/fonts/truetype/freefont/FreeSerifItalic.ttf',int(g.integers(24,40))),fill=int(g.integers(70,256)))
    m=np.array(im).astype(np.float32)*np.clip(.75+.5*g.normal(0,1,(n,n)),.1,1.3)*.2; return Layer(np.repeat(m.clip(0,70).astype(np.uint8)[...,None],3,2),2,(-162,-162))
@memo(None)
def pile(dark=0): im=cv2.imread('assets/pile.jpg'); im=(255-cv2.GaussianBlur(im,(0,0),1.5).astype(np.float32))**1.6*.0075 if dark else im; return Layer(np.clip(im,0,255).astype(np.uint8),2,(288-475*2,300-475*2))
@memo(None)
def hero(): return Layer(cv2.cvtColor(cv2.imread('assets/hero.png'),cv2.COLOR_BGR2BGRA),4,(97,3))
@memo(None)
def bg(n): im=rd(f'{n}_bg.png'); return Layer(im if im.ndim==3 else cv2.merge([im]*3),o=(-150,-150) if n=='S6' else (0,0))
GL={'K':'10001 10010 10100 11000 10100 10010 10001','A':'01110 10001 10001 11111 10001 10001 10001','R':'11110 10001 10001 11110 10100 10010 10001','T':'11111 00100 00100 00100 00100 00100 00100','E':'11111 10000 10000 11110 10000 10000 11111','G':'01111 10000 10000 10111 10001 10001 01110','S':'01111 10000 10000 01110 00001 00001 11110','P':'11110 10001 10001 11110 10000 10000 10000','O':'01110 10001 10001 10001 10001 10001 01110','V':'10001 10001 10001 10001 01010 01010 00100'}
def cells():
    o=[]; g=rng('cell')
    for word,y in(('KARTER',196),('GASPAROV',274)):
        h=len(word)//2; c=8.1; p=c*6
        for i,ch in enumerate(word): x=(238-(h-i)*p) if i<h else 352+(i-h)*p; o+=[(x+cx*c,y+cy*c,c,g.uniform(175,255)) for cy,row in enumerate(GL[ch].split()) for cx,b in enumerate(row) if b=='1']
    return np.array(o)
CELLS=cells()
def letters(d,M):
    """the pixel name behind the statue, split around the body so that every letter can be read"""
    for x,y,c,b in CELLS: p=M@np.array([x,y,1.]); r=M@np.array([x+c*1.02,y+c*1.02,1.]); cv2.rectangle(d,tuple(int(s) for s in np.round(p*16)),tuple(int(s) for s in np.round(r*16)),(b,b,b),-1,cv2.LINE_4,4)
def trace(d,pts,M,u,wd): # a white line being drawn
    if u>0: p=(M@np.c_[pts,np.ones(len(pts))].T).T; cv2.polylines(d,[np.round(p[:max(2,int(len(p)*min(u,1)))]*16).astype(np.int32)],False,(235,235,235),wd,cv2.LINE_AA,4)
def spline(p,n=160):
    p=np.array(p,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; v=np.linspace(0,s[-1],n); return np.c_[P1(s,p[:,0])(v),P1(s,p[:,1])(v)]
LINE=spline([(-60,620),(-10,545),(30,485),(70,450),(110,436),(165,427),(215,420)]); RISE=spline([(325,388),(360,330),(392,278),(425,222),(470,140),(520,40)])
# ---------------------------------------------------------------- scenes, k = local frame
def s1(d,k): return figure(cv2.add(d,chalk().warp(cam('S1',k,.8),cv2.BORDER_REFLECT)),'S1',cam('S1',k))
def s2(d,k): return figure(bg('S2').warp(cam('S2',k,.8),cv2.BORDER_REFLECT),'S2',cam('S2',k))
A3=sim(2.5,-11.2,288,300,c=(296.5,293))                              # wide shot of the heap -> hero page space
def cam3(k):
    a,b=Z['S3a'],Z['S3b']; a=a[(a[:,5]>=90)&(a[:,0]<=118)]; b=b[b[:,5]>=40]; b=b[b[:,0]>=121]; inv=cv2.invertAffineTransform(A3)
    def dec(o): A=(h3(sim(o[1],o[2],o[3],o[4]))@h3(inv))[:2]; c=A@[288,300,1]; return [o[0],np.log(np.hypot(A[0,0],A[1,0])),np.degrees(np.arctan2(A[1,0],A[0,0])),*c]
    o=np.array([dec(r) for r in a]+[[r[0],np.log(r[1]),r[2],*(sim(r[1],r[2],r[3],r[4])@[288,300,1])] for r in b]); f=[P1(o[:,0],o[:,c]) for c in (1,2,3,4)]; q=np.clip(k,o[0,0],o[-1,0]); s,r,x,y=(float(g(q)) for g in f); u=max(0,1-(k-96.8)/5)**8
    return U*sim(np.exp(s+(k-q)*.006)*(1-.25*u),r+34*u,x-90*u,y+620*u,c=(288,300))
def s3(d,k):
    M=cam3(k); d=pile().warp(M,cv2.BORDER_REFLECT); z=np.hypot(*M[:,0])/U; h=hero().warp(M); a=cv2.GaussianBlur(h[...,3],(0,0),9*z+4); a=cv2.warpAffine(a,np.float32([[1,0,12*z+3],[0,1,14*z+3]]),(W,W)); return over(over(over(d,cv2.merge([a*0]*3+[a]),.75),h),head('S3').warp(M))
def s4(d,k): return figure(pile(1).warp((h3(cam('S4',k,.8))@h3(sim(.62,-16,288,288)))[:2],cv2.BORDER_REFLECT),'S4',cam('S4',k))
def s5(d,k):
    M=cam('S5',k); trace(d,LINE,M,(k-194)/20,6); letters(d,cam('S5',k,.07)); trace(d,RISE,M,(k-213.5)/34,8); return over(figure(d,'S5',M,1.6),column().warp(M))
@memo(None)
def column():
    im=cv2.imread('assets/S5_x4.png'); y=im.mean(2); a=np.zeros(y.shape,np.uint8); cv2.fillPoly(a,[np.array([(204,380),(381,378),(372,418),(358,458),(343,474),(341,480),(335,482),(335,577),(249,577),(249,482),(240,478),(226,455),(210,415)],np.int32)*Q],255,cv2.LINE_AA)
    b=rd('S5_body.png')[...,3]; a=cv2.subtract(a,cv2.dilate(b,np.ones((7,7),np.uint8))); return Layer(np.dstack([np.clip((im.astype(np.float32)-20)*1.12,0,255).astype(np.uint8),a]),pad=(0,0,760,cv2.BORDER_REPLICATE))
BAR=P1([259,262,264,266,269,271,273,277,278,280,282,284,285],[1,1,.7,.38,.35,.7,1,.95,.65,.35,.25,0,0])   # opacity of the black bar, measured
def s6(d,k):
    d=figure(bg('S6').warp(cam('S6',k,.8),cv2.BORDER_REFLECT),'S6',cam('S6',k)); o=float(BAR(np.clip(k,259,285)))
    if o>.01: m=np.zeros((W,W),np.uint8); cv2.fillPoly(m,[np.round(np.array([(178,172),(384,166),(386,214),(180,220)])@cam('S6',k)[:,:2].T*16+cam('S6',k)[:,2]*16).astype(np.int32)],255,cv2.LINE_AA,4); d=over(d,cv2.merge([m*0]*3+[m]),o)
    return d
UP=P1([365,367,369,371,373,374,375,376,377,378.5],[540,402,316,284,262,231,199,137,70,0])   # the next man rises in front
def s7(d,k):
    d=figure(bg('S7').warp(cam('S7',k,.8),cv2.BORDER_REFLECT),'S7',cam('S7',k)); return figure(d,'S1',U*sim(1,2.5,296,284+float(UP(k))),9.,True) if k>365 else d
SCN=[('S1',s1,0,49.5),('S2',s2,49.5,96.8),('S3',s3,96.8,140.6),('S4',s4,140.6,190.6),('S5',s5,190.6,260),('S6',s6,260,305.9),('S7',s7,305.9,378.5)]
ET,EB=(P1([248.5,250,252,254,258,259,260],v) for v in ([0,.13,.19,.2,.21,.34,1.2],[0,.08,.16,.17,.17,.34,1.2]))  # wipe edges, share of the frame from the top / bottom
def local(t): k=t if t<L+.5 else t-L; return k,next(s for s in SCN if s[2]<=k<s[3])
Z0=np.zeros((W,W,3),np.uint8)
def compose(t):
    k,(n,f,_,_)=local(t); d=f(Z0.copy(),k)
    if n=='S4' and k<143.7: u=(k-140.6)/3.1; d=cv2.addWeighted(d,u,s3(Z0.copy(),k),1-u,0)
    if 248.5<k<260: y=np.arange(W,dtype=np.float32); m=np.maximum(np.clip((ET(k)*W-y)/40,0,1),np.clip((y-W+EB(k)*W)/40,0,1))[:,None,None]; d=(d*(1-m)+s6(Z0.copy(),k)*m).astype(np.uint8)
    return d
PT=np.array([[150,430,288],[150,150,500],[1,1,1]])
def frame(i):
    t=i/2; k,sc=local(t); n=sc[0]; c=compose(t); pos=lambda k:(cam3(k) if n=='S3' else cam(n,k))@PT
    mv=np.abs(pos(k+.25)-pos(k-.25)).max()
    if k>365: mv=max(mv,abs(UP(min(k+.25,378.5))-UP(k-.25))*U)
    N=int(np.clip(mv/2.,1,72)); N=max(N,6) if mv>1.1 else 1      # motion blur: average sub-frames over the shutter, as many as the picture moves
    if N>1: q=[t+u for u in np.linspace(-.28,.28,N)]; a=[compose(u).astype(np.float32) for u in q if 0<=u<754 and local(u)[1] is sc and (u<L+.5)==(t<L+.5)]; c=sum(a)/len(a)
    if t>=L+.5: w=np.clip(1-(t-377)/30,0,1); c=c*(1-w)+255*w        # the white flash between the passes, without lettering
    return np.clip(c,0,255).round().astype(np.uint8)
if __name__=='__main__':
    from multiprocessing import Pool
    d=sys.argv[1]; os.makedirs(d,exist_ok=True); fr=[]
    for a in sys.argv[2:]: a,_,st=a.partition(':'); p=a.split('-'); fr+=range(int(p[0]),int(p[-1])+1,int(st or 1))
    def job(i): cv2.imwrite(f'{d}/{i:04d}.png',frame(i),[cv2.IMWRITE_PNG_COMPRESSION,1])
    with Pool(4) as p: p.map(job,fr,chunksize=max(1,min(6,len(fr)//8)))

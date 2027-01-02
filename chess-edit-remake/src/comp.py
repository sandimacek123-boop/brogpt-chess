"""Layered character compositor.  comp.py OUTDIR SCALE frames...   (frames: 12 or 10-40 or 10-40:3)"""
import sys,os,cv2,numpy as np
cv2.setNumThreads(1)
LUT=np.load('assets/gold_lut.npy'); rd=lambda p:cv2.imread(p,-1)
GOLD=rd('assets/gold_head.png').astype(np.float32); MYST={k:(rd(f'assets/myst_{k}.png').astype(np.float32),rd(f'assets/myst_{k}_glow.png').astype(np.float32)) for k in 'LR'}
luma=lambda x:x@np.array([.114,.587,.299],np.float32)
def gold(y): return cv2.remap(LUT[:,None,:].astype(np.float32),np.zeros_like(y,np.float32),np.clip(y,0,255).astype(np.float32),cv2.INTER_LINEAR)
h3=lambda m:np.vstack([m,[0,0,1]])
def place(nk,sx,sy=None,rot=0,flip=0,anchor=(640,800)):
    """asset px -> key-frame px: the anchor (neck) lands on nk"""
    sy=sy or sx; t=np.radians(rot); R=np.array([[np.cos(t),-np.sin(t)],[np.sin(t),np.cos(t)]])@np.diag([-sx if flip else sx,sy]); return np.c_[R,np.array(nk)-R@np.array(anchor,float)]
# --- per-shot specs, all coordinates in key-frame pixels (720 space) --------------------------------------------------
SHOT={
'A1':dict(K=place((268,548),.47,.75),old=[[(150,250),(165,120),(185,-40),(375,-40),(372,120),(372,260),(370,400),(345,440),(325,500),(200,500),(165,390)]],fill='row',light=(1,-.15,.30,.92),gamma=1.12,occ=[[(312,530),(328,480),(345,470),(420,540),(420,640),(292,640),(298,598)]],tint=[[(195,470),(330,440),(330,520),(300,596),(255,560),(205,530)]],hand=[[(598,880),(598,1230),(900,1230),(900,880)]],thr=70),
'A2':dict(K=place((197+190*.57,804),.57,1.26),old=[[(-116,-60),(372,-60),(366,240),(385,262),(380,400),(365,590),(335,625),(318,700),(290,785),(252,815),(250,850),(256,900),(246,990),(210,1080),(-116,1080)]],
    under=dict(neck=[(112,740),(290,740),(284,775),(247,813),(245,850),(251,900),(241,990),(200,1060),(170,1000),(128,900)],suit=[(-119,905),(0,872),(85,846),(118,856),(150,905),(195,965),(238,1000),(238,1090),(-119,1090)]),iris=(197,263,25,32),fill='right',light=(1,0,.34,.9),gamma=1.1,
    reveal=[[(112,262),(128,214),(168,192),(208,188),(236,216),(238,240),(276,258),(286,290),(262,322),(200,335),(145,325),(114,296)]],rfeather=13,rgain=.80),
'A3':dict(K=None,old=None,fill=None,light=(1,0,.34,.9),gamma=1.1,reveal=[[(66,330),(96,180),(150,90),(250,28),(370,18),(450,60),(505,140),(525,285),(590,330),(640,400),(610,540),(520,650),(400,700),(250,700),(150,640),(80,520)]],rfeather=34,rgain=.80),
'D':dict(K=place((388,214),.262,rot=5),old=[[(290,25),(435,25),(435,205),(405,200),(385,184),(375,175),(346,175),(326,171),(305,190),(290,190)]],fill='text',light=(1,-.5,.35,1.12),gamma=1.5,
    occ='D1',occp=[[(240,262),(262,236),(284,210),(308,186),(326,173),(342,175),(346,185),(362,180),(377,177),(384,184),(379,195),(402,200),(405,212),(397,221),(424,234),(436,262),(430,300),(240,330)]],hand=('D1','D2'),hand0=[[(212,345),(255,250),(326,168),(386,174),(412,203),(436,258),(418,268),(330,272),(290,290),(262,316)]],hand1=[[(325,515),(395,497),(440,472),(470,445),(505,462),(500,505),(480,570),(440,615),(330,570)]],tint=[[(384,196),(416,160),(418,240),(414,268),(384,262)]],thr=60),
'F':dict(body=[[(165,372),(262,335),(300,345),(345,325),(374,288),(500,355),(600,400),(600,760),(130,760)]],K=place((334,338),.395,rot=2),old=[[(178,165),(178,100),(194,68),(216,48),(262,32),(332,36),(376,70),(392,125),(400,170),(396,215),(380,240),(365,275),(330,318),(282,326),(246,306),(228,270),(196,246),(184,210)]],fill='edge',light=(1,-.3,.72,1.05),gamma=1.05,outline=7,tint=[[(262,262),(372,215),(376,285),(345,318),(300,338),(262,318)]],shadow=.5),
'G':dict(body=[[(350,250),(470,165),(545,172),(514,205),(520,248),(562,262),(562,480),(340,420)]],K=place((520,234),.212,rot=77),old=[[(512,205),(522,160),(560,144),(600,136),(638,132),(668,154),(679,200),(670,240),(644,262),(604,270),(572,268),(540,258),(518,240)]],fill='edge',light=(-.6,.5,.75,1.05),gamma=1.05,outline=9,hand=[[(413,91),(424,91),(434,93),(446,104),(456,116),(464,118),(462,100),(465,97),(471,106),(477,120),(479,141),(470,148),(458,160),(450,156),(439,148),(428,144),(420,141),(421,138),(436,139),(436,130),(425,128),(414,125),(415,121),(428,122),(436,124),(424,117),(419,112),(413,108)],[(415,485),(452,485),(456,488),(452,496),(458,506),(462,514),(458,522),(450,532),(441,539),(420,542),(405,543),(404,540),(418,536),(401,538),(399,535),(411,530),(408,528),(418,522),(412,519),(408,514),(410,511),(418,509),(412,506),(406,503),(407,500),(415,497)]],thr=95,shadow=.4),
'H1':dict(body=[[(205,282),(226,272),(262,302),(298,290),(350,400),(320,720),(180,720),(150,350)]],K=place((236,296),.226,flip=1),old=[[(186,180),(192,150),(225,132),(290,132),(302,160),(312,210),(304,240),(296,284),(262,290),(240,283),(212,272),(196,240)]],fill='black',light=(1,-.2,.62,1.05),gamma=1.1,outline=6,hand=[[(318,368),(345,330),(400,310),(416,316),(414,326),(392,338),(392,368),(345,388)],[(333,537),(346,533),(350,545),(357,556),(360,575),(356,582),(350,590),(344,597),(341,590),(344,582),(340,578),(336,560)]],thr=110,tint=[[(208,262),(300,262),(300,296),(262,300),(212,280)]],shadow=.5),
'I':dict(body=[[(238,226),(262,232),(302,264),(340,200),(345,190),(420,195),(472,260),(460,480),(410,720),(270,720),(232,320)]],K=place((338,247),.222,rot=-25),old=[[(222,165),(230,128),(262,98),(310,104),(326,140),(338,158),(340,182),(330,196),(345,205),(335,232),(305,262),(290,250),(262,226),(240,218),(244,190)]],fill='black',light=(.7,-.6,.62,1.05),gamma=1.1,outline=7,hand=[[(330,320),(345,290),(352,278),(356,298),(395,276),(405,282),(395,310),(345,345)]],thr=130,shadow=.5),
'K':dict(K=place((532,486),.385,rot=0),old=[[(405,240),(440,215),(505,208),(560,225),(588,262),(592,330),(592,380),(570,420),(530,462),(500,476),(468,466),(440,420),(425,395),(405,360),(410,330)]],fill='black',light=(.8,-.5,.55,1.08),gamma=1.1,
    occ=[[(579,272),(586,257),(604,258),(618,275),(634,330),(642,350),(644,418),(652,428),(678,424),(740,370),(740,560),(590,560),(601,470),(600,420),(594,350)]],hand=[[(470,585),(486,560),(560,540),(590,500),(600,420),(576,272),(586,254),(606,255),(640,345),(646,428),(668,402),(690,380),(732,343),(800,305),(900,270),(900,700),(640,640),(600,596),(500,604)]],thr=45,warm=1,tint=[[(500,455),(585,385),(585,428),(540,480),(505,500)]],shadow=.6),
}
Z=np.array([[3.4,0,343-3.4*197],[0,3.4,310-3.4*263]]); SHOT['A3'].update(iris=(343,312,84,106)); SHOT['A4']=dict(SHOT['A3'],iris=(385,345,268,372),reveal=None); SHOT['A3']['K']=SHOT['A4']['K']=(h3(Z)@h3(SHOT['A2']['K']))[:2] # same head, seen through the tighter A3 framing
def polymask(polys,f,q=2,feather=1.2):
    """key-space mask on a padded canvas (pad 120) at q px per key px"""
    m=np.zeros((1380*q,1040*q),np.uint8)
    for p in polys: cv2.fillPoly(m,[np.round((np.array(p,float)+120)*q*16).astype(np.int32)],255,cv2.LINE_AA,4)
    return cv2.GaussianBlur(m,(0,0),feather*q).astype(np.float32)/255
def NOBLUR(n,i): return (n=='F' and 388<=i<=422) or n=='I' or (n=='H1' and i>=574) or (n=='G' and i>=456) or (n in('D','D1','D2') and i>=254)
STREAK={('F',371):(95,-100),('F',372):(16,-36)} # whip-in frames without a usable motion solve: smear vector read off the plates, 720 px space
FLASH={5:118,6:121,7:125,8:132,9:139} # the silhouette burns out over the opening flash
class Layer:
    def __init__(s,name):
        d=s.d=SHOT[name]; s.name=name; z=np.load(f'tracks/{name}.npz'); s.z={k:z[k] for k in z.files}; s.a=int(z['idx'][0]); s.key=int(z['key'])
        im=GOLD.copy(); a=im[...,3:]/255; rgb=255*(im[...,:3]/255)**d['gamma']; Hh,Ww=a.shape[:2]
        K=d['K']; ax,ay,lo,hi=d['light']; g=np.array([ax,ay]); g=g/np.linalg.norm(g)@(K[:,:2]/np.sqrt(abs(np.linalg.det(K[:,:2])))) # light direction pulled back into asset space
        yy,xx=np.mgrid[0:Hh,0:Ww]; u=((xx-480)*g[0]+(yy-450)*g[1])/380; rgb=rgb*(lo+(hi-lo)*np.clip(u*.5+.5,0,1))[...,None]
        o=d.get('outline',0)
        if o:
            px=o/np.sqrt(abs(np.linalg.det(K[:,:2]))); dist=cv2.distanceTransform((cv2.copyMakeBorder(a[...,0],60,60,60,60,cv2.BORDER_CONSTANT)<.5).astype(np.uint8),cv2.DIST_L2,5)
            # the bee's legs are thinner than the outline: stroke the solid body only
            body=cv2.morphologyEx((cv2.copyMakeBorder(a[...,0],60,60,60,60,cv2.BORDER_CONSTANT)>.5).astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(2,(25,25)))
            dist=cv2.distanceTransform(1-body,cv2.DIST_L2,5); ring=cv2.GaussianBlur(np.clip(px-dist,0,1),(0,0),1.5)[...,None]
            a=cv2.copyMakeBorder(a,60,60,60,60,cv2.BORDER_CONSTANT)[...,None]; rgb=cv2.copyMakeBorder(rgb,60,60,60,60,cv2.BORDER_REPLICATE)
            pm,al=rgb*a,a; s.off=60; s.ring=[(ring*(1-a))[...,0].astype(np.float32)*255]
        else: pm,al=rgb*a,a; s.off=0
        s.mips=[np.dstack([pm,al*255]).astype(np.float32)]
        while min(s.mips[-1].shape[:2])>120:
            s.mips.append(cv2.resize(s.mips[-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
            if o: s.ring.append(cv2.resize(s.ring[-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
        s.m={k:polymask(d[k],0,feather=d.get('rfeather',0) if k=='reveal' else {'old':1.5,'occ':.8,'tint':3,'hand':1.5,'body':2}[k]) for k in ('old','occ','reveal','tint','hand','body') if d.get(k) and not isinstance(d[k],(str,tuple))}; s.ext={}
        if name=='D': s.ext={'occ':[(Track('D1'),polymask(d['occp'],0,feather=.8))],'hand':[(Track('D1'),polymask(d['hand0'],0,feather=1.5)),(Track('D2'),polymask(d['hand1'],0,feather=1.5))]}; s.m.update({'occ':None,'hand':None})
        if d.get('under'): # body below the golden jaw: lit neck + dark collar (key space, same canvas as the masks)
            n,c=(polymask([d['under'][k]],0,feather=1.5)[...,None] for k in ('neck','suit')); yy,xx=np.mgrid[0:n.shape[0],0:n.shape[1]]/2.-120; u=np.clip((xx-85)/160,0,1)
            rgb=gold((26+112*u)*(.5+.5*np.clip((yy-800)/120,0,1))); a=n+c-n*c; s.under=np.dstack([rgb*n*(1-c)+13*c,a*255]).astype(np.float32)
        s.keyimg=cv2.imread(f'ref/{s.key:04d}.png',0).astype(np.float32); s.gain={}
        # jitter clean-up: tiny temporal smoothing where the solve is strong on both sides
        n=len(s.z['idx']); w=s.z['w']
        from scipy.ndimage import median_filter
        if name=='D': # slow drift: robust line-like motion, the head polygon alone is too small for stable roll
            for k in 'sr': s.z[k]=median_filter(s.z[k],15,mode='nearest')
        if name=='G': # whip-in: the blur fit is unreliable here, streak length read off the plates
            for i,b in {438:(2.2,9),439:(2.2,9),440:(2.2,9),441:(2,7),442:(1.8,5),443:(1.6,4),444:(1.4,3),445:(1.2,2)}.items(): s.z['blur'][i-s.a]=b
        if name=='A3': # last frames of the punch-in: full-frame solve values
            for i,v in {108:1.38,109:1.515,110:1.715,111:1.97,112:2.275}.items(): s.z['s'][i-s.a]=v
            full={108:(-128.8,-102.7),109:(-177.2,-142.4),110:(-242.2,-220.6),111:(-333.2,-296.3),112:(-433.4,-400.9)}
            for i,v in full.items(): s.z['t'][i-s.a]=s.z['s'][i-s.a]*s.z['c']+v
        for k in 'srt':
            v=s.z[k]; u=v.copy()
            for j in range(1,n-1):
                if w[j-1]>25 and w[j]>25 and w[j+1]>25: u[j]=.25*v[j-1]+.5*v[j]+.25*v[j+1] if np.abs(v[j-1]-2*v[j]+v[j+1]).max()<(1.2 if k=='t' else .012) else v[j]
            s.z[k]=u
    def M(s,t):
        z=s.z; n=len(z['idx']); t=np.clip(t-s.a,0,n-1); i=int(t); j=min(i+1,n-1); f=t-i; S=z['s'][i]**(1-f)*z['s'][j]**f; r=z['r'][i]*(1-f)+z['r'][j]*f; p=z['t'][i]*(1-f)+z['t'][j]*f
        a,b=S*np.cos(r),S*np.sin(r); R=np.array([[a,-b],[b,a]]); return np.c_[R,p-R@z['c']]
    def times(s,i):
        if NOBLUR(s.name,i): return [i]
        k=s.z['blur'][int(np.clip(i-s.a,0,len(s.z['idx'])-1))][0]; return [i+u*k for u in np.linspace(-.5,.5,11)] if k>0 else [i]
    def sig(s,i): return 0. if NOBLUR(s.name,i) else float(s.z['blur'][int(np.clip(i-s.a,0,len(s.z['idx'])-1))][1])
    def warp(s,img,A,i,sc,n=None):
        """A: img px -> key px"""
        out=0; T=s.times(i)
        if len(T)>1:
            c=s.z['c']; P=lambda t:(s.M(t)@np.array([[c[0]-150,c[1]-150,1],[c[0]+150,c[1]+150,1.]]).T)*sc; n=int(np.clip(np.abs(P(T[0])-P(T[-1])).max()/2.5,7,60)); T=np.linspace(T[0],T[-1],n)
        v=STREAK.get((s.name,i)); T=[i]*31 if v else T
        for j,t in enumerate(T):
            B=(np.diag([sc,sc,1])@h3(s.M(t))@h3(A))[:2]
            if v: B[:,2]+=np.array(v)*sc*(j/30-.5)
            out=out+cv2.warpAffine(img,B,(720*sc,720*sc),flags=cv2.INTER_LINEAR)
        out=out/len(T); g=s.sig(i)
        return cv2.GaussianBlur(out,(0,0),g*sc*.5) if g else out
    def head(s,i,sc):
        K=h3(s.d['K']).copy(); K=K@np.array([[1,0,-s.off],[0,1,-s.off],[0,0,1.]]); e=np.sqrt(abs(np.linalg.det((h3(s.M(i))@K)[:2,:2])))*sc; l=int(np.clip(np.floor(np.log2(1/max(e,1e-3))+.35),0,len(s.mips)-1)); q=2**l
        A=(K@np.diag([q,q,1]))[:2]; H=s.warp(s.mips[l],A,i,sc)
        if s.off: r=s.warp(s.ring[l],A,i,sc)/255*(1-s.mask('body',i,sc)); H[...,:3]+=248*r[...,None]; H[...,3]+=255*r
        return H
    def mask(s,k,i,sc):
        A=np.array([[.5,0,-120],[0,.5,-120.]])
        if k in getattr(s,'ext',{}): return np.maximum.reduce([t.warp(m,A,i,sc) for t,m in s.ext[k]])
        return s.warp(s.m[k],A,i,sc)
    def iris(s,i,sc):
        x,y,a,b=s.d['iris']; M=s.M(i); g=np.sqrt(abs(np.linalg.det(M[:,:2]))); c=(M@np.array([x,y,1.]))*sc; yy,xx=np.mgrid[0:720*sc,0:720*sc].astype(np.float32); d=np.sqrt(((xx-c[0])/(a*g*sc))**2+((yy-c[1])/(b*g*sc))**2)
        w=.10+.02*s.sig(i)+.03*s.z['blur'][int(np.clip(i-s.a,0,len(s.z['idx'])-1))][0]; return np.clip((.99+w/2-d)/w,0,1)
    def exposure(s,i,f):
        """gain/offset of this frame against the key frame, measured on the body (fades, dips)"""
        M=s.M(i); w=s.warp(s.keyimg,np.eye(3)[:2],i,1); m=np.zeros((720,720),np.uint8); P=(M[:,:2]@np.array(POLY[s.name],float).T).T+M[:,2]; cv2.fillPoly(m,[np.round(P).astype(np.int32)],1); m[650:]=0
        if m.sum()<500: return 1.,0.
        x=cv2.GaussianBlur(w,(0,0),6)[m>0]; y=cv2.GaussianBlur(luma(f),(0,0),6)[m>0]; lo,hi=np.percentile(x,[10,90]); yl,yh=np.percentile(y,[10,90]); g=(yh-yl)/(hi-lo+1e-3); return float(np.clip(g,0,1.25)),float(np.clip(yl-g*lo,-20,120))
class Track(Layer):
    def __init__(s,name): s.name=name; z=np.load(f'tracks/{name}.npz'); s.z={k:z[k] for k in z.files}; s.a=int(z['idx'][0]); s.off=0
from track import LAYERS as _L
POLY={k:v[4] for k,v in _L.items()}
def soft_fill(img,m):
    """push-pull fill of masked area from its surroundings"""
    f=8; w=1-np.clip(m*1.6,0,1); a=cv2.resize(img*w[...,None],None,fx=1/f,fy=1/f,interpolation=cv2.INTER_AREA); b=cv2.resize(w,None,fx=1/f,fy=1/f,interpolation=cv2.INTER_AREA); num,den=a*1.,b*1.; 
    for g in (1.5,4,10,25):
        k=np.clip(1-den*4,0,1); num+=cv2.GaussianBlur(a,(0,0),g)*k[...,None]; den+=cv2.GaussianBlur(b,(0,0),g)*k
    return cv2.resize(num/(den[...,None]+1e-4),img.shape[1::-1],interpolation=cv2.INTER_CUBIC)
def side_fill(img,m,mode):
    """extend the (horizontally structured) room behind the head; caption columns are never sampled"""
    out=img.copy(); h,w=m.shape; sc=w//720; hard=m>.01; n=28*sc; ys=np.flatnonzero(hard.any(1))
    if not len(ys): return out
    Ls,Rs,ab=[],[],[]
    for y in ys:
        x=np.flatnonzero(hard[y]); a,b=x[0],x[-1]; c=max(b+2*sc,440*sc) if y>=664*sc else b+2*sc
        R=np.median(img[y,c:c+n],0) if c+n<w else None; L=np.median(img[y,max(0,a-n):a-2*sc],0) if a-n>=0 and mode=='row' and y<664*sc else None
        R=L if R is None else R; L=R if L is None else L; Rs.append(R if R is not None else np.zeros(3)); Ls.append(L if L is not None else np.zeros(3)); ab.append((a,b))
    Ls,Rs=[cv2.GaussianBlur(cv2.medianBlur(np.array(v,np.float32)[:,None],5),(1,0),0.1,sigmaY=2.2*sc)[:,0] for v in (Ls,Rs)]
    rng=np.random.default_rng(3); tex=cv2.GaussianBlur(rng.normal(0,1,(h//sc,w//sc)).astype(np.float32),(0,0),2.2); tex=cv2.resize(tex/tex.std()*2.2,(w,h),interpolation=cv2.INTER_CUBIC)
    for k,y in enumerate(ys):
        a,b=ab[k]; u=np.linspace(0,1,b-a+1)[:,None]; v=Ls[k]*(1-u)+Rs[k]*u; out[y,a:b+1]=v+tex[y,a:b+1,None]*np.clip(v.mean(1,keepdims=True)/120,0,1)
    return out
TEXT=None
def text_plate():
    """CHECKMATE wall: static and 48 px periodic, so the figure is removed by a median over repeats and time"""
    global TEXT
    if TEXT is None:
        st=np.stack([cv2.imread(f'ref/{i:04d}.png')[:672].reshape(14,48,720,3) for i in range(240,290,7)]); TEXT=np.percentile(luma(st.reshape(-1,48,720,3).astype(np.float32)),32,axis=0); TEXT=np.repeat(TEXT[...,None],3,2).astype(np.float32); TEXT=np.tile(TEXT,(15,1,1))
    return TEXT
_C={}
def L(n):
    if n not in _C: _C[n]=Layer(n)
    return _C[n]
def up(f,sc): return f.astype(np.float32) if sc==1 else np.clip(cv2.resize(f,None,fx=sc,fy=sc,interpolation=cv2.INTER_LANCZOS4).astype(np.float32),0,255)
def comp_gold(name,i,f,out,sc,mode=None,i0=None):
    """replace the person of layer `name` by the golden character in `out` (frame f upscaled). mode: thr / inv for flash frames"""
    s=L(name); d=s.d; g,o=s.exposure(i,f) if mode is None else (1,0); base=out.copy(); g=1. if abs(g-1)<.1 and abs(o)<8 else g; o=0. if g==1. else o
    k=float(np.clip(g,.06,1)); tone=lambda v,hi=255: gold(np.clip((v-o)/k,0,hi))*k+o # palette looked up at full exposure, then faded: dark gold must not drift to red
    if 'hand' in s.m and mode is None: # skin of hands / neck takes the golden palette, lit by the original light
        y=luma(base); m=s.mask('hand',i,sc)*np.clip((y-d['thr']*g-o)/40,0,1); m=m*(np.clip((34-np.ptp(base,2))/16,0,1) if name=='D' else 1); base=base*(1-m[...,None])+tone(y*(.92 if d.get('warm') else .9),235)*m[...,None]
    if 'tint' in s.m and mode is None: m=s.mask('tint',i,sc)*np.clip((luma(out)-60*g)/50,0,1); m=m*(np.clip((34-np.ptp(base,2))/16,0,1) if name=='D' else 1); base=base*(1-m[...,None])+tone(luma(base)*.72)*m[...,None]
    plate=base.copy(); H=s.head(i,sc); ha=H[...,3:]/255
    if name=='A3': base=gold(luma(plate)*.62)
    if d.get('old') and d['fill']:
        m=s.mask('old',i,sc)
        if 'tint' in s.m: m=m*(1-s.mask('tint',i,sc)*(name!='A1'))
        need=m*(1-ha[...,0]); fm=d['fill']
        if mode: fill=np.zeros_like(base) if mode=='thr' else (side_fill(base,m,'row')>128)*np.float32(255)
        elif fm=='black': fill=np.zeros_like(base)
        elif fm in('row','right'): fill=side_fill(base,m,fm)
        elif fm=='text': fill=up(text_plate().clip(0,255).astype(np.uint8),sc)*min(1,g)
        else: # small crescents next to the cap: continue the clock lines into them
            q=(cv2.resize(m,(720,720),interpolation=cv2.INTER_AREA)>.02).astype(np.uint8); fill=up(cv2.inpaint(f,q,5,cv2.INPAINT_TELEA),sc)
        if need.max()>.01: base=base*(1-m[...,None])+fill*m[...,None]
    if d.get('under'): U=s.warp(s.under,np.array([[.5,0,-120],[0,.5,-120.]]),i,sc); base=base*(1-U[...,3:]/255)+U[...,:3]*g
    if d.get('shadow') and mode is None: # contact shadow of the head on the clothes
        k=np.sqrt(abs(np.linalg.det(s.M(i)[:,:2]))*abs(np.linalg.det(d['K'][:,:2])))*sc; sh=cv2.GaussianBlur(ha[...,0],(0,0),max(1,28*k)); dy=int(30*k); sh=np.roll(sh,dy,0); sh[:dy]=0; base=base*(1-d['shadow']*np.clip(sh,0,1)[...,None]*(luma(base)<215)[...,None])
    rgb=H[...,:3]
    if mode: y=luma(rgb)/(ha[...,0]+1e-3); v=np.clip((y-FLASH.get(i0,118))/14,0,1)*255; v=255-v if mode=='inv' else v; rgb=np.repeat((v*ha[...,0])[...,None],3,2)
    else: rgb=rgb*g+o*ha
    if 'reveal' in s.m: # the eye: original pixels seen through the shadow under the brim, golden skin, monochrome iris
        r=s.mask('reveal',i,sc)[...,None]; y=luma(plate); skin=gold(np.clip(y*d['rgain'],0,230)); q=s.iris(i,sc)[...,None]; skin=skin*(1-q)+y[...,None]*q; res=base*(1-ha)+rgb; return res*(1-r)+skin*r
    res=base*(1-ha)+rgb
    if 'occ' in s.m: k=s.mask('occ',i,sc)[...,None]; res=res*(1-k)+plate*k
    return res
MS={ # anchor = chin
'H2':dict(im='L',K=place((547,470),.36,anchor=(550,1335)),old=[[(436,470),(495,474),(530,480),(590,457),(632,422),(657,380),(668,332),(730,330),(730,100),(705,5),(600,-5),(470,10),(420,95),(416,200),(448,350)]],glow=.62,dim=1.),
'J':dict(im='R',K=place((378,383),.158,.158,rot=-3,anchor=(850,1335)),old=[[(296,262),(300,225),(330,196),(380,188),(420,190),(450,230),(452,262),(450,330),(436,345),(424,352),(418,328),(405,340),(400,356),(335,346),(318,352),(312,330),(298,318)]],glow=.5,dim=.94,
    occ=[[(318,352),(326,344),(345,343),(400,354),(408,336),(416,327),(423,332),(419,352),(420,375),(434,392),(446,425),(420,440),(330,420),(332,398),(336,385),(318,372)]],clip=[[(203,148),(518,148),(518,592),(203,592)]]),
}
class Myst(Layer):
    def __init__(s,name):
        d=s.d=MS[name]; s.name=name; z=np.load(f'tracks/{name}.npz'); s.z={k:z[k] for k in z.files}; s.a=int(z['idx'][0]); s.key=int(z['key']); s.off=0
        im,gl=MYST[d['im']]; a=im[...,3:]/255; s.mips=[np.dstack([im[...,:3]*a*d['dim'],a*255,gl])]
        while min(s.mips[-1].shape[:2])>120: s.mips.append(cv2.resize(s.mips[-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
        s.m={k:polymask(d[k],0,feather={'old':2,'occ':.8,'clip':.3}[k]) for k in ('old','occ','clip') if d.get(k)}; s.keyimg=cv2.imread(f'ref/{s.key:04d}.png',0).astype(np.float32)
        s.z['blur']=s.z['blur']*(name=='H2')
        w=s.z['w']
        for k in 'srt':
            v=s.z[k]; u=v.copy()
            for j in range(1,len(w)-1):
                if min(w[j-1:j+2])>25 and np.abs(v[j-1]-2*v[j]+v[j+1]).max()<(1.2 if k=='t' else .012): u[j]=.25*v[j-1]+.5*v[j]+.25*v[j+1]
            s.z[k]=u
    def head(s,i,sc):
        K=h3(s.d['K']); e=np.sqrt(abs(np.linalg.det((h3(s.M(i))@K)[:2,:2])))*sc; l=int(np.clip(np.floor(np.log2(1/max(e,1e-3))+.35),0,len(s.mips)-1)); q=2**l; A=(K@np.diag([q,q,1]))[:2]
        return np.dstack([s.warp(s.mips[l][...,:4],A,i,sc),s.warp(s.mips[l][...,4],A,i,sc)])
def myst(name,i,f,out,sc):
    if name not in _C: _C[name]=Myst(name)
    s=_C[name]; d=s.d; g,o=s.exposure(i,f); g=1. if abs(g-1)<.1 and abs(o)<8 else min(g,1.05); plate=out.copy(); H=s.head(i,sc); ha=H[...,3:4]/255; m=s.mask('old',i,sc); base=out*(1-m[...,None])+(soft_fill(out,cv2.dilate(m,np.ones((5*sc,5*sc))))*m[...,None] if name=='H2' else 0)
    gl=H[...,4:5]*d['glow']*min(g,1)
    if 'clip' in s.m: gl=gl*s.mask('clip',i,sc)[...,None]
    base=255-(255-base)*(255-gl*(1-ha))/255; res=base*(1-ha)+H[...,:3]*min(g,1)
    if 'occ' in s.m: k=s.mask('occ',i,sc)[...,None]; lit=255-(255-plate)*(255-gl*.35)/255; res=res*(1-k)+lit*k
    return res
# --- shot E: gold head under the ORIGINAL moving overlays (boards, opening names, IM columns) --------------------------
SE=dict(K=place((400,606),1.06,rot=12),light=(1,-.2,.42,1.02),gamma=1.1,old=[[(95,60),(150,-60),(640,-60),(700,90),(690,230),(722,250),(715,330),(665,425),(600,440),(560,500),(500,620),(440,700),(290,700),(190,640),(150,500),(130,330),(140,230)]],fill=None,occ=[[(172,720),(186,680),(206,655),(212,622),(206,606),(224,584),(240,588),(246,610),(242,640),(252,665),(256,760),(170,760)],[(455,760),(470,650),(500,600),(490,560),(515,500),(560,478),(620,496),(632,540),(720,470),(740,760)],[(-20,415),(30,425),(54,480),(52,600),(30,760),(-20,760)]])
def shot_e(i,f,out,sc):
    if 'E' not in _C:
        SHOT['E']=SE; s=_C['E']=Layer('E'); st=np.load('tracks/E_stab.npy'); C=np.median(st,0).astype(np.float32); C[640:,280:425]=C[640:,425:426]; s.clean=np.pad(C,((200,200),(200,200),(0,0)),'edge')
        y=luma(C); gx,gy=cv2.Sobel(y,cv2.CV_32F,1,0),cv2.Sobel(y,cv2.CV_32F,0,1); e=cv2.GaussianBlur(np.hypot(gx,gy),(0,0),2.5); s.edge=np.pad(1/(1+(e/42)**2),200,'edge')
    s=_C['E']; A=np.array([[1,0,-200],[0,1,-200.]]); g,o=s.exposure(i,f); g=1. if abs(g-1)<.18 else g
    C=luma(s.warp(s.clean,A,i,sc))*g; ed=s.warp(s.edge,A,i,sc); D=(luma(out)-C)*ed; conf=np.clip((s.z['ncc'][i-s.a]-.45)/.35,.35,1); D=D*conf
    if conf<.9: D=cv2.GaussianBlur(D,(0,0),(1-conf)*5*sc)
    H=s.head(i,sc); ha=H[...,3:]/255; y=luma(H[...,:3])*g; m=s.mask('old',i,sc)[...,None]; dark=(34*g+np.clip(D,-30,90)*.75)[...,None]*np.array([.94,1,1.01],np.float32)
    sh=int(125*sc); w=720*sc; side=np.zeros_like(out); side[:,:w-sh]=out[:,sh:]; u=np.clip((w-sh-40*sc-np.arange(w))/(60*sc),0,1)[None,:,None]*np.clip((luma(side)<95)[...,None]*1.,0,1)*float(np.clip((322-i)/8,0,1)+(i>=360)*0); u=cv2.GaussianBlur(u.astype(np.float32)*np.ones_like(out[...,:1]),(0,0),6*sc)[...,None]; dark=dark*(1-u)+np.minimum(side,95)*u
    base=out*(1-m)+dark*m; h=gold(y/(ha[...,0]+1e-3)+D*.85)*min(g,1.)**.5; res=base*(1-ha)+h*ha; k=s.mask('occ',i,sc)[...,None]; return res*(1-k)+out*k
def shot_iris(i,f,out,sc):
    s=L('A4'); y=luma(out); q=s.iris(i,sc)[...,None]; return gold(np.clip(y*.8,0,230))*(1-q)*np.clip((y/25),0,1)[...,None]+out*q
_T={}
def subtitle(i,f,out,sc):
    """put the original caption (box + lettering) back on top where the new character would cover it"""
    if 40<=i<=147:
        for key,x0,x1,y0,y1 in (((66,280,428,680,716),) if i<102 else ((126,275,433,684,720),)):
            if key not in _T: _T[key]=cv2.GaussianBlur(cv2.imread(f'ref/{key:04d}.png',0)[y0:y1,x0:x1],(0,0),1.5).astype(np.float32)
            T=_T[key]; c=cv2.GaussianBlur(luma(f[:,x0:x1].astype(np.float32)),(0,0),1.5); best=min((np.abs(c[y:y+min(T.shape[0],720-y)]-T[:720-y]).mean()+70/min(T.shape[0],720-y),y) for y in range(672,715))
            if best[0]<19:
                y=best[1]; e=min(720,y+T.shape[0]); out[y*sc:e*sc,x0*sc:x1*sc]=up(f[max(0,y-4):e,x0-4:x1+4],sc)[(y-max(0,y-4))*sc:,4*sc:-4*sc]; return out
    if 944<=i<=1004:
        r=np.flatnonzero((luma(f[680:,302:375].astype(np.float32))>120).any(1))
        if len(r): y=max(680,680+r[0]-7); x1=412; out[y*sc:,296*sc:x1*sc]=up(f,sc)[y*sc:,296*sc:x1*sc]
    return out
FM={423:((430,150),.97,-6),424:((462,125),1.05,-2),425:((360,122),1.05,-2),426:((231,160),1.10,-5)} # flash frames: head centre, scale, roll read off the thresholded plates
def flash(i,f,out,sc):
    if 5<=i<=9: n,j,mode='A1',13,'inv'
    elif 291<=i<=296: n,j,mode='D',290,'inv' if i==296 else 'thr'
    else: n,j,mode='F',i,'thr'
    s=L(n)
    if n=='F' and i in FM:
        p,S,r=FM[i]; k=i-s.a; r=np.radians(r); R=S*np.array([[np.cos(r),-np.sin(r)],[np.sin(r),np.cos(r)]]); s.z['s'][k],s.z['r'][k],s.z['t'][k]=S,r,np.array(p)-R@(np.array([295,180.])-s.z['c']); s.z['blur'][k]=0
    b=s.z['blur'][j-s.a].copy(); s.z['blur'][j-s.a]=(0,1); r=comp_gold(n,j,f,out,sc,mode,i); s.z['blur'][j-s.a]=b; return r
CARDS={371:[[(385,158),(439,136),(468,202),(413,224)],[(166,318),(250,306),(282,402),(206,440)]],372:[[(239,153),(294,131),(322,207),(272,227)]],373:[[(152,168),(204,139),(231,202),(176,224)]]}
RANGES=[('A1',13,39),('A2',40,75),('A3',76,112),('D',225,290),('F',371,422),('G',439,567),('H1',569,717),('I',717,858),('K',944,1136)]
def render(i,sc=2):
    f=cv2.imread(f'ref/{i:04d}.png'); out=up(f,sc)
    if 5<=i<=9 or 291<=i<=296 or 423<=i<=426: out=flash(i,f,out,sc)
    if 304<=i<=367: out=shot_e(i,f,out,sc)
    if 113<=i<=147: out=shot_iris(i,f,out,sc)
    if 643<=i<=717: out=myst('H2',i,f,out,sc)
    if 860<=i<=1136: out=myst('J',i,f,out,sc)
    if 568<=i<=572: out=comp_gold('G',i,f,out,sc)
    for n,a,b in RANGES:
        if a<=i<=b: out=comp_gold(n,i,f,out,sc)
    if i in CARDS:
        m=np.zeros((720*sc,720*sc),np.uint8)
        for q in CARDS[i]: cv2.fillPoly(m,[np.round(np.array(q,float)*sc*16).astype(np.int32)],255,cv2.LINE_AA,4)
        m=m[...,None]/255.; out=out*(1-m)+up(f,sc)*m
    return subtitle(i,f,out,sc).clip(0,255).round().astype(np.uint8)
def frames(args):
    r=[]
    for a in args:
        a,_,st=a.partition(':'); p=a.split('-'); r+=range(int(p[0]),int(p[-1])+1,int(st or 1))
    return r
if __name__=='__main__':
    from multiprocessing import Pool
    d,sc=sys.argv[1],int(sys.argv[2]); os.makedirs(d,exist_ok=True); fr=frames(sys.argv[3:])
    def job(i): cv2.imwrite(f'{d}/{i:04d}.png',render(i,sc),[cv2.IMWRITE_PNG_COMPRESSION,1])
    with Pool(4) as p: p.map(job,fr,chunksize=max(1,min(8,len(fr)//8)))

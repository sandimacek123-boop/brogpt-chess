"""Newspapers, drawn from scratch: every word on them is "karter gasparov". -> assets/hero.png (4 px/unit, page rect HERO), assets/pile.jpg (2 px/unit, 1900 units, centred on 288,300)"""
import cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont
F='/usr/share/fonts/truetype/'; HEAD=F+'crosextra/Caladea-Bold.ttf'; BODY=F+'liberation/LiberationSerif-Regular.ttf'; MAST=F+'freefont/FreeSerifBold.ttf'
HERO=(97,3,383,593); rng=np.random.default_rng(5); W=['karter','gasparov']; _f={}
def font(p,s): return _f.setdefault((p,int(s)),ImageFont.truetype(p,int(s)))
def column(d,x,y,w,h,s,ink,cap=False):
    """justified body text"""
    f=font(BODY,s); lead=s*1.16; k=int(rng.integers(0,2)); yy=y; first=True
    while yy+lead<y+h:
        x0=x; 
        if cap and yy<y+lead*2.6: x0=x+s*2.5
        words=[]; 
        while True:
            t=W[k%2]; t=t.capitalize() if first else t; first=False
            if d.textlength(' '.join(words+[t]),font=f)>x+w-x0: break
            words.append(t); k+=1
        if not words: break
        last=yy+2*lead>=y+h or rng.random()<.06; gap=0 if len(words)<2 or last else (x+w-x0-sum(d.textlength(t,font=f) for t in words))/(len(words)-1); gap=gap or s*.26; cx=x0
        for t in words: d.text((cx,yy),t,font=f,fill=ink); cx+=d.textlength(t,font=f)+gap
        yy+=lead
    if cap: d.text((x,y-s*.45),'K',font=font(HEAD,s*3.1),fill=ink)
def fit(d,t,p,w,h=1e9):
    s=int(h)if h<1e9 else 400
    while d.textlength(t,font=font(p,s))>w: s-=max(1,s//40)
    return font(p,s)
def centered(d,t,p,x,y,w,ink,h=1e9): f=fit(d,t,p,w,h); d.text((x+w/2,y),t,font=f,fill=ink,anchor='mt'); return f.size
def halftone(im,pitch=5):
    """newsprint dots, kept light so the picture stays readable"""
    h,w=im.shape[:2]; yy,xx=np.mgrid[0:h,0:w]; a=np.pi/4; u,v=(xx*np.cos(a)+yy*np.sin(a))*np.pi/pitch,(-xx*np.sin(a)+yy*np.cos(a))*np.pi/pitch
    return np.clip(im+(np.cos(u)*np.cos(v)*26)[...,None]*(1-abs(im/127.5-1))[...,:1],0,255)
def board(s):
    b=np.kron(np.indices((8,8)).sum(0)%2,np.ones((s//8,s//8)))*150+55; im=Image.fromarray(b.astype(np.uint8)); d=ImageDraw.Draw(im); q=s//8
    for g,(c,r) in zip('♜♞♝♛♚♟♟♙♙♔♕♖',rng.permutation(64)[:12,None]*[1,0]%64//[1,1]%8+np.c_[np.zeros(12,int),rng.integers(0,8,12)]): d.text((c*q+q/2,r*q+q/2),g,font=font(F+'dejavu/DejaVuSans.ttf',q*.9),fill=15,anchor='mm')
    return im
def page(w,h,q,cat,style):
    """a random page: w,h in units, q px per unit"""
    im=Image.new('L',(int(w*q),int(h*q)),int(rng.integers(196,232))); d=ImageDraw.Draw(im); ink=34; m=10*q; iw=im.width-2*m; y=8*q
    if style!=2: s=centered(d,'KARTER GASPAROV' if style else 'Karter Gasparov',MAST,m,y,iw,ink); y+=s*.95+3*q; d.line((m,y,m+iw,y),fill=ink,width=max(1,int(q))); y+=5*q
    for t in (['Karter','Gasparov'] if style==1 else ['Karter Gasparov']): s=centered(d,t,HEAD,m,y,iw*(1 if style else .8),ink,62*q); y+=s*.95
    y+=5*q; ph=min(im.height*.36,iw*.62); pw=iw*.58; side=rng.integers(0,2); px=m if side else m+iw-pw
    p=cat if style!=1 else board(512); im.paste(p.resize((int(pw),int(ph))),(int(px),int(y))); cx=m+pw+5*q if side else m; column(d,cx,y,iw-pw-5*q,ph,5.6*q,ink); y+=ph+7*q
    n=3; cw=(iw-5*q*(n-1))/n
    for i in range(n): column(d,m+i*(cw+5*q),y,cw,im.height-y-6*q,5.6*q,ink,cap=i==0)
    return np.array(im)
def hero():
    q=4; x0,y0,w,h=HERO; im=Image.new('L',(w*q,h*q),228); d=ImageDraw.Draw(im); U=lambda x,y:((x-x0)*q,(y-y0)*q); ink=22
    d.rectangle((*U(105,8),*U(472,18)),fill=38); d.text(U(288,13),'KARTER  GASPAROV   ·   KARTER  GASPAROV   ·   KARTER  GASPAROV',font=font(HEAD,7*q),fill=215,anchor='mm')
    for i,x in enumerate((106,232,357)): column(d,*U(x,28),118*q,168*q,6.1*q,ink,cap=i==0)
    f=fit(d,'Karter Gasparov',HEAD,372*q); d.text(U(290,216),'Karter Gasparov',font=f,fill=12,anchor='mm'); print('headline px',f.size)
    column(d,*U(357,244),118*q,320*q,6.1*q,ink); column(d,*U(106,563),240*q,26*q,6.1*q,ink)
    a=np.array(im).astype(np.float32); b=cv2.imread('assets/S3_photo.png').astype(np.float32); px,py=U(96,236); a=np.repeat(a[...,None],3,2)
    x1,y1,x2,y2=(int(v) for v in (*U(106,241),*U(350,560))); a[y1:y2,x1:x2]=halftone(np.repeat(b.mean(2,keepdims=True),3,2))[y1-py:y2-py,x1-px:x2-px]
    return texture(a,.05)
def texture(a,k):
    n=rng.normal(0,1,(a.shape[0]//24+2,a.shape[1]//24+2)).astype(np.float32); n=cv2.resize(cv2.GaussianBlur(n,(0,0),1.6),a.shape[1::-1],interpolation=cv2.INTER_CUBIC); return np.clip(a*(1+n/n.std()*k)[...,None]+rng.normal(0,3,a.shape[:2])[...,None],0,255).astype(np.uint8)
def pile():
    q,n=2,1900; C=np.full((n*q,n*q,3),40,np.uint8); c0=(288-n/2,300-n/2); cat=Image.fromarray(cv2.imread('cat.png',0)); P=[page(rng.integers(250,380),rng.integers(360,520),q,cat,i%3) for i in range(12)]
    S=[(rng.uniform(c0[0],c0[0]+n),rng.uniform(c0[1],c0[1]+n),rng.uniform(-180,180),rng.integers(0,12)) for _ in range(150)]+[(-95,330,0,0),(-60,760,-8,7),(655,250,-27,4),(700,700,-14,3),(290,-240,7,10),(330,850,9,2)]
    for j,(x,y,r,k) in enumerate(S):
        p=P[k]; h,w=p.shape; b=.45+.45*j/len(S)*rng.uniform(.8,1.1) if j<150 else .8; r=np.radians(r); R=np.array([[np.cos(r),-np.sin(r)],[np.sin(r),np.cos(r)]]); M=np.c_[R,np.array([(x-c0[0])*q,(y-c0[1])*q])-R@[w/2,h/2]]
        bb=(M@np.array([[0,0,1],[w,0,1],[0,h,1],[w,h,1]]).T).T; lo=np.maximum(bb.min(0).astype(int)-40,0); hi=np.minimum(bb.max(0).astype(int)+40,n*q)
        if (hi-lo).min()<9: continue
        M=M.copy(); M[:,2]-=lo; sz=tuple(int(v) for v in hi-lo); a=cv2.warpAffine(np.full((h,w),255,np.uint8),M,sz); v=cv2.warpAffine(p,M,sz,flags=cv2.INTER_AREA).astype(np.float32); sh=cv2.GaussianBlur(np.roll(a,(10,8),(0,1)),(0,0),11).astype(np.float32)/255; t=C[lo[1]:hi[1],lo[0]:hi[0]].astype(np.float32)*(1-.72*sh)[...,None]; a=(a/255.)[...,None]
        g=np.linspace(1.08,.86,sz[0],dtype=np.float32)[None,:,None]; C[lo[1]:hi[1],lo[0]:hi[0]]=np.clip(t*(1-a)+v[...,None]*b*g*a,0,255)
    return texture(C.astype(np.float32),.04)
if __name__=='__main__':
    cv2.imwrite('assets/hero.png',hero()); cv2.imwrite('assets/pile.jpg',pile(),[cv2.IMWRITE_JPEG_QUALITY,93])

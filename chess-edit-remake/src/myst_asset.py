"""Question-mark character head, rebuilt at high-res from the supplied picture.
writes assets/myst_L.png / myst_R.png (BGRA, face turned left / right) + *_glow.png (additive bloom)"""
import cv2,numpy as np
from PIL import Image,ImageDraw,ImageFont
W,H=1400,1600
rng=np.random.default_rng(7)
def spline(pts,n=40):
    from scipy.interpolate import splprep,splev
    p=np.array(pts+[pts[0]],float); t,_=splprep(p.T,s=0,per=1); return np.array(splev(np.linspace(0,1,len(pts)*n),t)).T
S=4 # fixed-point shift helper
def poly(img,p,c): cv2.fillPoly(img,[np.round(p*16).astype(np.int32)],c,cv2.LINE_AA,4)
# face turned RIGHT, like the supplied picture (coords traced from it, x1.6)
head=spline([(318,600),(330,440),(420,310),(590,222),(790,205),(980,245),(1120,350),(1200,510),(1225,690),(1215,880),(1180,1060),(1105,1215),(985,1310),(850,1335),(715,1300),(600,1200),(520,1060),(430,900),(345,750)])
bun=spline([(345,300),(350,215),(415,145),(505,125),(580,165),(610,250),(570,340),(470,390),(385,370)])
a=np.zeros((H,W),np.uint8); poly(a,head,255); b=np.zeros_like(a); poly(b,bun,255); alpha=np.maximum(a,b)
# hair: strands combed from the hairline back to the bun
hair=np.full((H,W),34,np.float32); st=np.zeros((H,W),np.float32); fc=np.array([900.,800.]); bc=np.array([500.,270.])
for k in range(5200):
    th=rng.uniform(-np.pi*1.12,np.pi*.55); r=rng.uniform(360,640); p0=fc+r*np.array([np.cos(th),np.sin(th)*1.05])
    p2=bc+rng.normal(0,55,2); mid=(p0+p2)/2; n=mid-fc; n/=np.linalg.norm(n)+1e-6; p1=mid+n*rng.uniform(60,190)
    t=np.linspace(0,1,28)[:,None]; q=(1-t)**2*p0+2*t*(1-t)*p1+t*t*p2
    tmp=int(rng.integers(20,120)); cv2.polylines(st,[np.round(q*16).astype(np.int32)],False,float(tmp),int(rng.integers(1,3)),cv2.LINE_AA,4)
for k in range(900): # bun swirl
    th=rng.uniform(0,2*np.pi); r=rng.uniform(15,150); t=np.linspace(0,rng.uniform(.7,2.2),20); c=np.array([480,250])
    q=c+np.c_[np.cos(th+t)*r*1.05,np.sin(th+t)*r*.95]; cv2.polylines(st,[np.round(q*16).astype(np.int32)],False,float(rng.integers(20,120)),1,cv2.LINE_AA,4)
hair=20+cv2.GaussianBlur(st,(0,0),1.5)*.52+14*np.exp(-((np.mgrid[0:H,0:W][0]-300)/220.)**2)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# blown-out face: same soft fall-off into the hair as the original
d=np.sqrt(((xx-935)/400)**2+((yy-870)/530)**2); face=np.exp(-np.maximum(d-.74,0)**2/.085)
lum=hair*(1-face)+255*face
rgb=np.dstack([lum]*3); al=cv2.GaussianBlur(alpha,(0,0),2.2).astype(np.float32)/255
glow=cv2.GaussianBlur((face*al*255).astype(np.float32)[::4,::4],(0,0),34); glow=cv2.resize(glow,(W,H),interpolation=cv2.INTER_CUBIC)
# bloom leaves on the face side only (keeps the bun readable) and dies before the canvas edge
edge=np.clip(np.minimum.reduce([xx,yy,W-1-xx,H-1-yy])/170,0,1); edge=edge*edge*(3-2*edge); glow=glow*edge*np.clip((xx-330)/620,.12,1)
def glyph(cx,cy,size,rot):
    im=Image.new('L',(W,H),0); ImageDraw.Draw(im).text((cx,cy),'?',font=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',size),fill=255,anchor='mm')
    im=im.rotate(rot,Image.BICUBIC,center=(cx,cy)); return np.array(im).astype(np.float32)/255
def finish(name,rgb,al,glow,cx,cy,rot):
    g=cv2.dilate(glyph(cx,cy,680,rot),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))); g=cv2.GaussianBlur(g,(0,0),1.5)
    u=np.clip((xx-(cx-130))/240,0,1)[...,None]                      # brown-grey hook -> crimson bowl, as supplied
    col=(1-u)*np.array([38,48,92],np.float32)+u*np.array([30,24,176],np.float32); col=col*np.clip(1.08-.18*np.abs((yy-cy)/300),.8,1.1)[...,None]
    out=rgb*(1-g[...,None])+col*g[...,None]
    cv2.imwrite(f'assets/myst_{name}.png',np.dstack([out,al*255]).clip(0,255).round().astype(np.uint8)); cv2.imwrite(f'assets/myst_{name}_glow.png',glow.clip(0,255).astype(np.uint8))
    return out*al[...,None]+(1-al[...,None])*glow[...,None]*.55
R=finish('R',rgb,al,glow,960,830,-7); L=finish('L',rgb[:,::-1],al[:,::-1],glow[:,::-1],W-960,830,-4)
cv2.imwrite('sheets/myst.png',cv2.resize(np.hstack([R,L]).clip(0,255).astype(np.uint8),(1400,800),interpolation=cv2.INTER_AREA))

"""Cut every plate into layers at 4x (2304 px = 576 plate units). -> assets/<scene>_{body,head,bg}.png"""
import sys,json,cv2,numpy as np
from shapes import SH
Q=4; N=576*Q
def mask(polys,n=N,soft=1.5):
    m=np.zeros((n,n),np.uint8)
    for p in polys: cv2.fillPoly(m,[np.round(np.array(p,float)*Q*16).astype(np.int32)],255,cv2.LINE_AA,4)
    return cv2.GaussianBlur(m,(0,0),soft).astype(np.float32)/255
def smooth(m,r=5): return np.clip((cv2.GaussianBlur(m,(0,0),r)-.5)*3+.5,0,1)
def cat():
    c=cv2.imread('assets/cat_x4.png').astype(np.float32); c=np.maximum(c,0); y=c.mean(2,keepdims=True); c=np.maximum(0,y+(c-y)*1.45)               # a touch more colour: it is the only colour in a black-and-white edit
    return np.clip(255*(c/255)**.82*1.2,0,255)
def head_picture(alpha,rot,fity=None,shade=.5):
    """the WHOLE picture, stretched to the (tilted) box of the head, then cut by the head's outline"""
    h,w=alpha.shape; ys,xs=np.nonzero(alpha>.5); k=ys<(fity*Q if fity else h); r=np.radians(rot); R=np.array([[np.cos(r),np.sin(r)],[-np.sin(r),np.cos(r)]]) # image -> head frame
    p=(R@np.stack([xs[k],ys[k]])); lo,hi=p.min(1),p.max(1)
    if fity: hi[1]=(R@np.stack([xs,ys]))[1].max()
    c=cat(); S=np.diag([(c.shape[1]-1)/(hi[0]-lo[0]),(c.shape[0]-1)/(hi[1]-lo[1])]); A=np.c_[S@R,-S@lo]; c=cv2.GaussianBlur(c,(0,0),max(.1,S.max()*.35)) # A: layer px -> picture px
    im=cv2.warpAffine(c,A,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
    d=cv2.distanceTransform((alpha>.5).astype(np.uint8),cv2.DIST_L2,5)/(hi[0]-lo[0]); im*=(shade+(1-shade)*np.clip(d/.07,0,1)**.7)[...,None]
    return np.dstack([im,alpha*255]).round().clip(0,255).astype(np.uint8),A
def fill(im,hole,q=8):
    """inpaint a big hole at low resolution, keep the plate elsewhere"""
    s=cv2.resize(im,None,fx=1/q,fy=1/q,interpolation=cv2.INTER_AREA); m=(cv2.resize(hole,s.shape[1::-1],interpolation=cv2.INTER_AREA)>.02).astype(np.uint8); s=cv2.inpaint(s,m,4,cv2.INPAINT_TELEA)
    a=cv2.GaussianBlur(hole,(0,0),6)[...,None]; return (im*(1-a)+cv2.resize(s,im.shape[1::-1],interpolation=cv2.INTER_CUBIC)*a).clip(0,255).astype(np.uint8)
def eyes(n,A,o=(0,0)):
    """where the cat's eyes land, plate units"""
    inv=cv2.invertAffineTransform(A); json.dump([((inv@[x*4,y*4,1])/Q+o).round(1).tolist() for x,y in((118,264),(259,267))],open(f'assets/{n}_eyes.json','w'))
def wall(n,im,bg):
    """retype everything written on the two walls: chess coordinates / printed rows -> the name"""
    from PIL import Image,ImageDraw,ImageFont
    f=lambda p,z:ImageFont.truetype('/usr/share/fonts/'+p,z); g=np.random.default_rng(3); t=Image.new('L',(N,N),0); d=ImageDraw.Draw(t); w='KARTERGASPAROV'
    if n=='S6': # new tiles everywhere (150 units wider than the plate on every side), the painted graffiti is kept on top of them
        p=150*Q; n_=N+2*p; c=int(82*Q); b=np.zeros((n_,n_),np.float32); t=Image.new('L',(n_,n_),0); d=ImageDraw.Draw(t)
        for j in range(-1,12):
            for i in range(-1,12): x,y=p%c-int(20*Q)+i*c,p%c-int(38*Q)+j*c; b[max(y,0):max(y+c-9,0),max(x,0):max(x+c-9,0)]=(62 if (i+j)%2 else 88)+g.uniform(-7,7); d.text((x+c/2,y+c*.52),w[(j*9+i+10)%14],font=f('truetype/freefont/FreeSansBold.ttf',int(c*.5)),fill=255,anchor='mm')
        t=cv2.GaussianBlur(np.array(t),(0,0),3).astype(np.float32)/255; b=b*(1-.78*t); q=cv2.GaussianBlur(g.normal(0,1,(n_//8,n_//8)).astype(np.float32),(0,0),5); b*=1+.10*cv2.resize(q/q.std(),(n_,n_),interpolation=cv2.INTER_CUBIC)
        y=cv2.GaussianBlur(im.mean(2).astype(np.float32),(0,0),4); m=(y>112).astype(np.uint8); m[:,155*Q:408*Q]=0; m[330*Q:]=0; m[:,:155*Q][300*Q:]=0; k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,k); m=cv2.dilate(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((41,41),np.uint8)),np.ones((27,27),np.uint8)); m=cv2.GaussianBlur(m.astype(np.float32),(0,0),4)
        m,bg=(cv2.copyMakeBorder(v,p,p,p,p,cv2.BORDER_REFLECT) for v in (m,bg)); return (b[...,None]*(1-m[...,None])+bg*m[...,None]).clip(0,255).astype(np.uint8)
    for j in range(60): d.text((-60+(j*53)%90,40*Q+j*9*Q),'karter gasparov '*3,font=f('truetype/crosextra/Caladea-Bold.ttf',int(7.4*Q)),fill=255)
    m=mask([[(-5,-5),(118,-5),(128,60),(136,200),(136,580),(-5,580)]],soft=30)[...,None]; t=cv2.GaussianBlur(np.array(t),(0,0),2).astype(np.float32)[...,None]/255; s=cv2.GaussianBlur(bg,(0,0),26).astype(np.float32)
    return (bg*(1-m)+s*(1-.5*t)*m).clip(0,255).astype(np.uint8)
def scene(n):
    d=SH[n]; im=cv2.imread(f'assets/{n}_x4.png'); pm=cv2.resize(cv2.imread(f'assets/{n}_isn.png',0),(N,N),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255; pm=np.clip((pm-.35)/.3,0,1)
    if 'add' in d: pm=np.maximum(pm,mask(d['add']))
    if 'holes' in d: pm*=1-mask(d['holes'])
    for p in d.get('cut',[]): pm*=1-mask([p],soft=.5)
    full=np.maximum(pm,cv2.morphologyEx(pm,cv2.MORPH_CLOSE,np.ones((9,9)))); e=2.2*Q if n=='S5' else 4*Q                       # cut inside the baked-in white line, a clean one is redrawn at render time
    pad=cv2.copyMakeBorder(full,40,40,40,40,cv2.BORDER_REPLICATE); ins=cv2.distanceTransform((pad>.5).astype(np.uint8),cv2.DIST_L2,5)[40:-40,40:-40]; ins=smooth(np.clip(ins-e+.5,0,1),4)
    if n=='S5': col=mask([[(200,378),(385,378),(385,580),(200,580)]],soft=.5)*(im.mean(2)>60); ins=np.maximum(ins*(1-mask([[(200,394),(385,394),(385,580),(200,580)]])),0)
    hp=mask([d['head']]); ha=smooth(ins*hp,4); H,A=head_picture(ha,d['rot'],d.get('fity'))
    under=cv2.erode(hp,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41))); ba=ins*(1-under)                                 # body keeps a 5-unit tongue under the jaw so a nodding head never opens a gap
    b=fill(im,cv2.dilate(hp,np.ones((13,13)))*(ins>0),4); b=b.astype(np.float32)
    if n!='S5': y=b.mean(2,keepdims=True); b=np.clip((y-6)*1.12,0,255)*np.ones(3)                                              # neutral grey, a bit more contrast in the suits
    if 'dark' in d: k=mask(d['dark'],soft=14)[...,None]; b=b*(1-k)+14*k                                                         # slits in the matte: close them in shadow
    cv2.imwrite(f'assets/{n}_body.png',np.dstack([b,ba*255]).clip(0,255).astype(np.uint8)); cv2.imwrite(f'assets/{n}_head.png',H)
    if n in('S2','S6'): cv2.imwrite(f'assets/{n}_bg.png',wall(n,im,fill(im,cv2.dilate((full>.1).astype(np.float32),np.ones((49,49))))))
    eyes(n,A)
def photo(n):
    """the newspaper picture: 4 px/unit, origin (96,236)"""
    im=cv2.imread('assets/S3_x4.png'); h,w=im.shape[:2]; o=np.array([96,236]); sh=lambda p:mask([np.array(p)-o],max(h,w))[:h,:w]; ha=sh(SH[n]['head'])
    im=fill(im,np.maximum(sh([(99,246),(200,246),(200,282),(99,282)]),cv2.dilate(ha,np.ones((15,15)))),4); cv2.imwrite('assets/S3_photo.png',im)
    H,A=head_picture(ha,0); cv2.imwrite('assets/S3_head.png',H); eyes(n,A,o)
if __name__=='__main__':
    for n in sys.argv[1:]: (scene if n!='S3' else photo)(n)

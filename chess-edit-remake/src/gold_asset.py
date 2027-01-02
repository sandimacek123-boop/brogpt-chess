"""Golden character head: matte from the supplied art + duotone LUT. writes assets/gold_head.png (BGRA), assets/gold_lut.npy"""
import cv2,numpy as np
a=cv2.imread('assets/gold_x4.png'); h,w=a.shape[:2]
lab=cv2.cvtColor(a,cv2.COLOR_BGR2LAB).astype(np.float32)
bg=np.median(np.vstack([lab[:60].reshape(-1,3),lab[100:220,:90].reshape(-1,3)]),0)
d=np.linalg.norm((lab-cv2.GaussianBlur(lab,(0,0),1)*0-bg)*[1,1,1],axis=2)
# silhouette: everything between cap, bee and the shirt line
core=np.array([(128,262),(140,246),(290,258),(330,200),(390,125),(450,92),(540,80),(620,92),(700,140),(770,205),(812,275),(826,320),(822,380),(800,425),(786,470),(760,520),(752,600),(746,690),(742,772),(720,768),(672,770),(655,806),(600,806),(540,815),(478,848),(440,812),(380,824),(320,812),(290,795),(285,750),(248,735),(262,690),(228,668),(200,640),(165,628),(150,590),(140,560),(145,505),(190,455),(245,440),(262,425),(256,395),(262,375),(190,335),(135,290)])
m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[core],255)
gc=np.full((h,w),cv2.GC_BGD,np.uint8)
gc[cv2.dilate(m,np.ones((9,9)))>0]=cv2.GC_PR_FGD; gc[cv2.erode(m,np.ones((11,11)))>0]=cv2.GC_FGD
flare=np.zeros_like(m); cv2.fillPoly(flare,[np.array([(756,600),(750,690),(746,790),(900,800),(900,600)])],255); gc[flare>0]=cv2.GC_BGD
gc[(d<9)&(cv2.erode(m,np.ones((11,11)))==0)]=cv2.GC_BGD
b=np.zeros((1,65));f=np.zeros((1,65)); cv2.grabCut(a,gc,None,b,f,4,cv2.GC_INIT_WITH_MASK)
solid=np.isin(gc,(1,3)).astype(np.uint8)*255
solid=cv2.morphologyEx(solid,cv2.MORPH_OPEN,np.ones((5,5))); n,l,st,_=cv2.connectedComponentsWithStats(solid); solid=(l==1+np.argmax(st[1:,4])).astype(np.uint8)*255
alpha=cv2.GaussianBlur(solid,(0,0),1.6).astype(np.float32)/255; alpha=np.clip((alpha-.35)/.45,0,1)
# bee legs / antennae: keyed by darkness against the flat yellow, only in the area left of the face
legs=np.zeros((h,w),np.float32); legs[570:840,110:300]=1; legs=cv2.GaussianBlur(legs,(0,0),6)
L=lab[...,0]; key=np.clip((bg[0]-L-14)/45,0,1)*legs
alpha=np.maximum(alpha,key)
# neck runs on below the shirt line so a collar can cover it
rgb=a.astype(np.float32)
cv2.imwrite('assets/gold_head.png',np.dstack([rgb,alpha*255]).round().astype(np.uint8))
# duotone: median colour per luma of the whole artwork
g=cv2.imread('assets/gold_src.png'); y=cv2.cvtColor(g,cv2.COLOR_BGR2GRAY); xs,cs=[],[]
for t in range(0,256,8):
    s=g[(y>=t)&(y<t+8)]
    if len(s)>300: xs.append(t+4); cs.append(np.median(s,0))
xs,cs=np.array(xs,float),np.array(cs); print(np.c_[xs,cs].round())
xs=np.r_[0,xs,255]; cs=np.vstack([[6,10,22],cs,[150,250,255]])
lut=np.stack([np.interp(np.arange(256),xs,cs[:,c]) for c in range(3)],1); np.save('assets/gold_lut.npy',lut.astype(np.float32))
chk=np.where((np.indices((h,w)).sum(0)//24%2)[...,None]>0,200,60).astype(np.float32); al=alpha[...,None]
ramp=np.repeat(np.repeat(lut[None],60,0),4,1)[:,:960]
cv2.imwrite('sheets/matte.png',np.vstack([rgb*al+chk*(1-al),ramp]))

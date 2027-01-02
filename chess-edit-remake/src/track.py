"""Head-locked motion solve + motion-blur fit per layer.  usage: track.py LAYER  -> tracks/LAYER.npz
p(frame) = s*R(r)*(p(key)-c)+t ; blur = shutter length (in frames) along the solved motion + gaussian sigma."""
import sys,cv2,numpy as np
from scipy.ndimage import median_filter,gaussian_filter1d
cv2.setNumThreads(1)
LAYERS={ # name:(key,first,last,rotates?,polygon around head+shoulders in key-frame px)
'A1':(34,13,39,0,[(60,560),(190,330),(160,0),(380,0),(370,330),(500,560),(500,690),(60,690)]),
'A2':(66,40,75,0,[(0,0),(380,0),(380,620),(0,670)]),
'A3':(92,76,112,0,[(0,0),(720,0),(720,690),(0,690)]),
'A4':(134,113,149,0,[(0,0),(720,0),(720,670),(0,670)]),
'D':(262,225,295,1,[(295,30),(430,30),(430,170),(400,250),(230,330),(260,230),(325,172),(295,160)]),
'D1':(262,225,290,1,[(215,345),(255,250),(326,170),(384,176),(405,205),(425,240),(420,258),(330,275),(265,310)]),
'D2':(262,225,290,1,[(325,512),(395,505),(440,482),(500,455),(530,385),(545,385),(530,470),(480,570),(440,612),(330,575)]),
'E':(344,304,367,1,[(90,60),(660,60),(700,260),(600,480),(420,640),(160,600)]),
'F':(396,371,426,1,[(200,100),(226,64),(262,48),(330,52),(364,82),(380,130),(386,170),(380,215),(366,240),(360,290),(325,318),(282,318),(254,290),(240,250),(205,225),(214,180)]),
'G':(500,438,572,1,[(420,80),(470,80),(540,130),(660,140),(672,250),(580,290),(570,400),(400,360),(340,260),(470,170)]),
'H1':(604,568,717,1,[(150,420),(150,320),(190,130),(310,130),(310,280),(420,310),(360,420)]),
'H2':(690,643,717,1,[(430,20),(700,20),(718,690),(410,690)]),
'I':(770,717,861,1,[(225,98),(335,98),(345,175),(420,190),(420,330),(300,330),(225,230)]),
'J':(876,857,1136,0,[(195,138),(526,138),(526,602),(195,602)]),
'K':(1050,944,1136,0,[(405,210),(590,210),(600,420),(700,420),(700,680),(405,680)]),
}
def sim(s,r,t,c):
    a,b=s*np.cos(r),s*np.sin(r); R=np.array([[a,-b],[b,a]]); return np.c_[R,np.asarray(t)-R@c]
def main(name):
    key,a,b,rot,poly=LAYERS[name]; n=b-a+1; idx=np.arange(a,b+1)
    F=[cv2.imread(f'ref/{i:04d}.png',0) for i in idx]; kraw=F[key-a]
    cl=cv2.createCLAHE(3,(8,8)); norm=lambda g:cl.apply(cv2.normalize(g,None,0,255,cv2.NORM_MINMAX))
    mask=np.zeros((720,720),np.uint8); cv2.fillPoly(mask,[np.array(poly)],255); c=np.array(poly,float).mean(0)
    sift=cv2.SIFT_create(2500,contrastThreshold=.015); bf=cv2.BFMatcher(); kp,kd=sift.detectAndCompute(norm(kraw),mask)
    sub=np.full((720,720),255,np.uint8); sub[650:,150:580]=0
    S,Rr,T,W=np.ones(n),np.zeros(n),np.zeros((n,2)),np.zeros(n)
    for j in range(n):
        k2,d2=sift.detectAndCompute(norm(F[j]),sub)
        if d2 is None or len(d2)<8: continue
        g=[m for m,q in bf.knnMatch(kd,d2,k=2) if m.distance<.78*q.distance]
        if len(g)<6: continue
        P=np.float32([kp[m.queryIdx].pt for m in g]); Q=np.float32([k2[m.trainIdx].pt for m in g])
        A,inl=cv2.estimateAffinePartial2D(P,Q,ransacReprojThreshold=2.2,maxIters=4000)
        if A is None: continue
        s=np.hypot(A[0,0],A[1,0]); r=np.arctan2(A[1,0],A[0,0])
        if not .1<s<6 or abs(r)>1: continue
        S[j],Rr[j],T[j],W[j]=s,r,A[:,:2]@c+A[:,2],int(inl.sum())
    strong=W>=(25 if name!='E' else 22); strong[key-a]=True
    print(name,'strong',int(strong.sum()),'/',n,'weak:',[int(i) for i in idx[~strong]])
    x=np.flatnonzero(strong); ls=np.interp(np.arange(n),x,np.log(S[x])); rr=np.interp(np.arange(n),x,Rr[x] if rot else 0*x)
    ext=lambda v,lo,k=4:v  # ends are solved by the search below
    # weak frames: NCC search outwards from solved ones, over scale / rotation / translation
    done=set(x.tolist()); weak=[j for j in range(n) if j not in done]; ncc=np.ones(n)
    while weak:
        j=min(weak,key=lambda t:min(abs(t-q) for q in done)); q=min(done,key=lambda t:abs(t-j)); weak.remove(j); d=j-q; p=q-d
        inside=any(z<j for z in x) and any(z>j for z in x)
        s0,r0=(ls[j],rr[j]) if inside else (ls[q],rr[q]); t0=T[q]; best=(-1,)
        im=cv2.GaussianBlur(norm(F[j]),(0,0),3.5).astype(np.float32); pad=90; im=cv2.copyMakeBorder(im,pad,pad,pad,pad,cv2.BORDER_REPLICATE)
        for ds in ([0] if inside else np.linspace(-.04,.04,5)):
            for dr in ([0] if inside or not rot else np.radians(np.linspace(-3,3,7))):
                M=sim(np.exp(s0+ds),r0+dr,t0,c); w=cv2.warpAffine(cv2.GaussianBlur(norm(kraw),(0,0),4),M,(720,720)).astype(np.float32); m=cv2.warpAffine(mask,M,(720,720)); m[:6]=0;m[-60:]=0;m[:,:6]=0;m[:,-6:]=0
                ys,xs=np.nonzero(m)
                if len(ys)<400: continue
                y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; f=2; tm=cv2.resize(w[y0:y1,x0:x1],None,fx=1/f,fy=1/f,interpolation=cv2.INTER_AREA); mm=cv2.resize((m[y0:y1,x0:x1]>0).astype(np.float32),tm.shape[::-1],interpolation=cv2.INTER_AREA)
                roi=cv2.resize(im[y0:y1+2*pad,x0:x1+2*pad],None,fx=1/f,fy=1/f,interpolation=cv2.INTER_AREA)
                C=cv2.matchTemplate(roi,tm,cv2.TM_CCOEFF_NORMED,mask=mm); C[~np.isfinite(C)]=-1
                _,v,_,loc=cv2.minMaxLoc(C); v-=.15*abs(dr)+.3*abs(ds)
                if v>best[0]:
                    lx,ly=loc; sx=sy=0
                    if 0<lx<C.shape[1]-1: l,m0,h=C[ly,lx-1:lx+2]; sx=.5*(l-h)/(l-2*m0+h+1e-9)
                    if 0<ly<C.shape[0]-1: l,m0,h=C[ly-1:ly+2,lx]; sy=.5*(l-h)/(l-2*m0+h+1e-9)
                    best=(v,s0+ds,r0+dr,t0+np.array([(lx+np.clip(sx,-1,1))*f-pad,(ly+np.clip(sy,-1,1))*f-pad]))
        if best[0]>0.2: ncc[j],ls[j],rr[j],T[j]=best
        else: T[j]=T[q]+(T[q]-T[q-d] if 0<=q-d<n and (q-d) in done else 0); ls[j],rr[j]=ls[q],rr[q]; ncc[j]=0
        done.add(j)
    M=np.array([sim(np.exp(ls[j]),rr[j],T[j],c) for j in range(n)])
    # motion-blur fit: warp the sharp key with candidate shutter / gaussian and keep the closest to the real frame
    h=360; D=np.diag([.5,.5,1]); small=cv2.resize(kraw,(h,h),interpolation=cv2.INTER_AREA).astype(np.float32); ms=cv2.resize(mask,(h,h)); blur=np.zeros((n,2))
    def at(t):
        t=np.clip(t,0,n-1); i=int(np.floor(t)); i1=min(i+1,n-1); f=t-i
        return sim(np.exp(ls[i]*(1-f)+ls[i1]*f),rr[i]*(1-f)+rr[i1]*f,T[i]*(1-f)+T[i1]*f,c)
    half=lambda m:(D@np.vstack([m,[0,0,1]])@np.linalg.inv(D))[:2]
    for j in range(n):
        if not rot and name in 'JK' or S[j]<.01: continue
        f=cv2.resize(F[j],(h,h),interpolation=cv2.INTER_AREA).astype(np.float32); m=cv2.erode(cv2.warpAffine(ms,half(M[j]),(h,h)),np.ones((9,9)))>0; m[320:]=0
        if m.sum()<300: continue
        best=(1e9,0,0); y=f[m]; y=(y-y.mean())/(y.std()+3)
        for k in (0,1,2,3,4.5):
            acc=np.mean([cv2.warpAffine(small,half(at(j+u*k)),(h,h)) for u in (np.linspace(-.5,.5,9) if k else [0])],0)
            for sg in (0,1,2,3.5,6):
                z=(cv2.GaussianBlur(acc,(0,0),sg) if sg else acc)[m]; z=(z-z.mean())/(z.std()+3); e=((z-y)**2).mean()+.004*(k+sg)
                if e<best[0]: best=(e,k,sg*2)
        blur[j]=best[1:]
    blur=np.c_[median_filter(blur[:,0],3),median_filter(blur[:,1],3)]
    np.savez(f'tracks/{name}.npz',idx=idx,s=np.exp(ls),r=rr,t=T,c=c,M=M,blur=blur,key=key,w=W,ncc=ncc)
    for j in range(0,n,max(1,n//16)): print(idx[j],int(W[j]),'ncc%.2f s%.3f r%.1f t%.0f,%.0f blur%.1f/%.1f'%(ncc[j],np.exp(ls[j]),np.degrees(rr[j]),*T[j],*blur[j]))
if __name__=='__main__': main(sys.argv[1])

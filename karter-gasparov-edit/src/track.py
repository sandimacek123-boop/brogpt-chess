"""Camera of the original per scene: similarity plate->frame by SIFT. -> tracks/cam.npz  {scene: [frame,scale,roll,tx,ty,inliers]} (centre of the 576 picture maps to tx,ty)"""
import cv2,numpy as np
from multiprocessing import Pool
cv2.setNumThreads(1)
R={'S1':(19,0,50),'S2':(69,50,97),'S4':(159,142,191),'S5':(211,193,260),'S6':(282,259,306),'S7':(321,308,376),'S3a':(489-376,98,121),'S3b':(514-376,118,144)}
def go(n):
    k,a,b=R[n]; cl=cv2.createCLAHE(3,(8,8)); sf=cv2.SIFT_create(3000,contrastThreshold=.01); L=lambda i:cl.apply(cv2.imread(f'ref/{i:04d}.png',0)); kp,kd=sf.detectAndCompute(L(k if n[:2]!='S3' else k+376),None); o=[]
    for f in range(a,b):
        best=None
        for i in (f,f+376): # both passes show the same shot: keep the better solve
            if i>753: continue
            q,d=sf.detectAndCompute(L(i),None)
            if d is None or len(d)<8: continue
            g=[m for m,e in (x for x in cv2.BFMatcher().knnMatch(kd,d,k=2) if len(x)==2) if m.distance<.75*e.distance]
            if len(g)<6: continue
            A,inl=cv2.estimateAffinePartial2D(np.float32([kp[m.queryIdx].pt for m in g]),np.float32([q[m.trainIdx].pt for m in g]),ransacReprojThreshold=2.5,maxIters=4000)
            if A is None: continue
            w=int(inl.sum()); s=np.hypot(A[0,0],A[1,0])
            if w>=8 and .15<s<5 and (best is None or w>best[5]): best=(f,s,np.degrees(np.arctan2(A[1,0],A[0,0])),*(A@[288,288,1]),w)
        if best: o.append(best)
    return n,np.array(o)
if __name__=='__main__':
    with Pool(4) as p: r=dict(p.map(go,R,chunksize=1))
    np.savez('tracks/cam.npz',**r)
    for n,o in r.items(): print(n); print('\n'.join('  f%d s%.3f r%.1f t%.0f,%.0f w%d'%tuple(x) for x in o[::2]))

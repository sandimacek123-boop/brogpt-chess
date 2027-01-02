import cv2,numpy as np
from scipy.optimize import minimize
# Scene 5 again after track.py: direct alignment of the man + column (bright rim, face, capital) instead of free features that may sit on the lettering
P=cv2.imread('ref/0211.png',0).astype(np.float32); m=cv2.dilate((cv2.resize(cv2.imread('assets/S5_isn.png',0),(576,576))>90).astype(np.uint8),np.ones((9,9)))
cv2.fillPoly(m,[np.array([(195,372),(390,372),(345,480),(338,576),(246,576),(238,480)])],1); Z=dict(np.load('tracks/cam.npz')); rows=[]
def M(p): s,x,y=p; return np.array([[s,0,x-288*s],[0,s,y-288*s]],np.float32)
gr=lambda i:cv2.GaussianBlur(i,(0,0),1.5)
T=gr(P); w0=m.astype(np.float32)
def cost(p,F,lv):
    W=cv2.warpAffine(F,M(p),(576,576),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderValue=-1); ok=(W>=0)*w0
    a=T[ok>0]; b=W[ok>0]; return -np.corrcoef(a,b)[0,1]
for r in Z['S5']:
    k=int(r[0])
    if k<212: rows.append(r)
    if k<212 or k>258: continue
    F=gr(cv2.imread(f'ref/{k:04d}.png',0).astype(np.float32)); best=None
    for s0 in ([1.19] if k<236 else [1.46,1.4]):
        g=min(((cost((s0,x,y),F,0),x,y) for x in range(264,314,8) for y in range(310,450,6)))
        q=minimize(cost,(s0,g[1],g[2]),args=(F,0),method='Nelder-Mead',options=dict(initial_simplex=[(s0,g[1],g[2]),(s0+.03,g[1],g[2]),(s0,g[1]+5,g[2]),(s0,g[1],g[2]+5)],xatol=.02,fatol=1e-5,maxiter=160)); best=q if best is None or q.fun<best.fun else best
    s,x,y=best.x; rows.append(np.array([k,s,0,x,y,99])); print(k,round(s,3),round(x,1),round(y,1),'r=%.2f'%-best.fun,' was',r[1:5].round(2),flush=True)
Z['S5']=np.array(rows); np.savez('tracks/cam.npz',**Z)

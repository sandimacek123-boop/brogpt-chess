"""Every sound effect is synthesised here and placed on the picture's own timeline (t = original frame, 30/s). song.wav + effects -> mix.wav, sfx.wav"""
import sys,numpy as np,zlib
from scipy.io import wavfile
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve
from scipy.ndimage import maximum_filter1d,gaussian_filter1d
SR=48000; L=376; N=int(round(754/30*SR)); bus=np.zeros((N+SR*3,2)); g=np.random.default_rng(11); T=lambda d:np.arange(int(d*SR))/SR
def put(t,x,gain=1.,pan=0.,at=0.):
    """add x so that its sample `at` seconds lands on frame t; pan -1..1 (scalar or curve)"""
    i=int((t/30-at)*SR); x=x[max(0,-i):]; i=max(i,0); p=np.pi/4*(1+(pan[-len(x):] if np.ndim(pan) else pan)); bus[i:i+len(x)]+=gain*np.c_[x*np.cos(p),x*np.sin(p)]
def bp(x,a,b): return sosfilt(butter(2,[a,b],'band',fs=SR,output='sos'),x)
def lp(x,a): return sosfilt(butter(2,a,fs=SR,output='sos'),x)
nz=lambda d:g.normal(0,1,int(d*SR)); norm=lambda x:x/np.abs(x).max()
def whoosh(d,a,b,peak=.65,q=.38):
    """noise swept from a to b Hz"""
    u=T(d)/d; f=np.log(a*(b/a)**u); n=nz(d); y=0
    for c in np.geomspace(150,11000,16): y=y+bp(n,c/1.25,c*1.25)*np.exp(-((f-np.log(c))/q)**2)
    return norm(y*np.where(u<peak,(u/peak)**2.2,((1-u)/(1-peak))**1.5))
def hit(d=.55,f0=150,f1=44,click=.35): t=T(d); f=f1+(f0-f1)*np.exp(-t*26); return norm(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*7.5)+click*lp(nz(d),2600)*np.exp(-t*60)*1.6+.25*bp(nz(d),60,240)*np.exp(-t*14))
def boom(): t=T(2.2); return norm(np.sin(2*np.pi*np.cumsum(34+90*np.exp(-t*9))/SR)*np.exp(-t*2.2)+.55*lp(nz(2.2),700)*np.exp(-t*3.4)+.4*bp(nz(2.2),2000,9000)*np.exp(-t*5))
def tick(f,d=.05): t=T(d); return np.sin(2*np.pi*f*t)*np.exp(-t*130)+.5*nz(d)*np.exp(-t*600)
def rustle(d): e=sum(a*np.exp(-((T(d)-c)/w)**2) for a,c,w in zip(g.uniform(.3,1,14),g.uniform(.02,d-.02,14),g.uniform(.004,.03,14))); return norm(sosfilt(butter(2,[1500,8500],'band',fs=SR,output='sos'),nz(d))*e)
def scribble(d): t=T(d); return norm(bp(nz(d),1300,4800)*(.35+abs(np.sin(2*np.pi*7*t+np.sin(9*t))))*np.clip(t/.02,0,1)*np.clip((d-t)/.04,0,1))
def zap(d=.7): t=T(d); c=(g.random(len(t))<.004*np.exp(-t*4))*g.normal(0,9,len(t)); return norm(bp(c+nz(d)*np.exp(-t*16)*1.4,900,9500)*1.2+1.3*lp(nz(d),170)*np.exp(-t*5)*3)
def glitch(d=.13): s=int(.016*SR); return norm(np.concatenate([np.sign(np.sin(2*np.pi*g.choice([90,180,420,960,1900])*np.arange(s)/SR))*g.choice([0,.5,1])+g.normal(0,.4)*0 for _ in range(int(d/.016))]))
def shimmer(f,d=.9): t=T(d); return norm(sum(np.sin(2*np.pi*f*r*t+r)*np.exp(-t*(4+r)) /r for r in (1,1.5,2.01,2.76))*np.clip(t/.004,0,1))
def riser(d): u=T(d)/d; f=110*2**(u*2.6); s=np.sin(2*np.pi*np.cumsum(f)/SR)+.5*np.sin(4*np.pi*np.cumsum(f*1.005)/SR); return norm(whoosh(d,300,9000,.97,.55)*1.1+.5*s/1.5*u**2.5*(1+.6*np.sin(2*np.pi*np.cumsum(6+18*u)/SR)))
beat=lambda n:4+11.735*n
for v in (0,1): # the two passes; the second one is denser and louder
    o=v*L; k=1+.25*v
    for c,(a,b) in zip((49.5,96.8,190.6,305.9),((-.6,.6),(.6,-.6),(-.5,.5),(-1,1))): # whip pans
        x=whoosh(.52,260,5200,.62); put(o+c,x,.34*k,np.linspace(a,b,len(x)),.32); put(o+c+.8,hit(),.36*k)
    put(o+143.5,whoosh(.5,5000,500,.3),.20*k,0,.12); put(o+144.5,hit(.5,120,40,.2),.28*k)
    for c in (24,73,119.5,166.5,213,237,284,331,352): x=whoosh(.24,900,7500,.8); put(o+c,x,.24*k,g.uniform(-.4,.4),.19); put(o+c+.4,hit(.34,210,58,.7),.34*k); put(o+c,tick(3100),.10*k)
    for n in range(32): # light pulse under every second beat glint
        t=beat(n); 
        if t<L-6 and n%2==0: put(o+t,shimmer(g.choice([1174.7,1318.5,1568]),.6),.028*k,g.uniform(-.5,.5))
    put(o+97,rustle(.9),.20*k,np.linspace(-.7,.7,int(.9*SR))); put(o+121,rustle(.45),.14*k,.3)
    r=np.random.default_rng(zlib.crc32(repr(('fly',v+1)).encode()))                # same draw order as the flying pages in render.py
    for j in range(5 if not v else 11): k0=r.uniform(96,140); d=r.uniform(5,9); r.uniform(0,1,5); x=.6*whoosh(d/30+.1,500,2600,.5)+.5*rustle(d/30+.1)[:int((d/30+.1)*SR)]; put(o+k0,x,.15*k,np.linspace(-.9,.9,len(x))*(-1)**j)
    put(o+127.5,scribble(.19),.15*k,np.linspace(-.5,.5,int(.19*SR))); put(o+133.5,scribble(.18),.15*k,-.1)
    for l in range(14): # letters locking in, one after another
        for _ in range(3): put(o+191.5+l*.35+g.uniform(0,3)+5,tick(g.uniform(1500,3800),.03),.075*k,(l%7-3)/4)
        put(o+197.5+l*.35+1.5,tick(620+40*l,.05),.10*k,(l%7-3)/4)
    x=shimmer(880,.8); put(o+196,whoosh(.62,1200,4200,.8,.2),.07*k,-.6); y=whoosh(1.1,1500,6500,.9,.2); put(o+213.5,y,.07*k,np.linspace(0,.9,len(y))); put(o+(247 if not v else 235),x,.05*k,.7)
    put(o+260,whoosh(.45,600,3800,.85),.20*k,0,.36); put(o+260.5,hit(.5,130,42,.4),.34*k)
    for c in (259.5,272.5,277.5,279.5): put(o+c,glitch(.10),.055*k,g.uniform(-.5,.5)) # eye bar
    for c in ((213,237,352,284) if not v else (24,73,166.5,213,225.5,237,284,331,352,361)): put(o+c,glitch(),.075*k,g.uniform(-.6,.6))
    put(o+376,riser(1.45 if not v else 1.3),.22*k,0,1.45 if not v else 1.3); put(o+366,whoosh(.4,200,1500,.8),.2*k)
for c,p in zip((62.7,74.4,86.2,262.2,273.9,285.7,297.4,309.5,332.7,356.2),(-.7,.7,-.6,-.8,.8,-.8,.8,.7,-.7,.6)): put(L+c,zap(),.24,p) # lightning, pass 2 only
for c in beat(np.arange(2,4)).tolist()+beat(np.arange(29,31)).tolist(): put(L+c,np.sin(2*np.pi*np.cumsum(1500*np.exp(-T(.3)*7)+160)/SR)*np.exp(-T(.3)*11),.10,-.4)   # eye beams
put(L+.5,boom(),.62); put(L+.5,shimmer(1760,1.6),.06)                              # the white-out
ir=np.stack([nz(.9)*np.exp(-T(.9)*6.5) for _ in (0,1)],1); ir[:int(.012*SR)]=0; ir/=np.sqrt((ir**2).sum(0)); wet=np.stack([fftconvolve(lp(bus[:,c],5200),ir[:,c])[:len(bus)] for c in (0,1)],1)
fx=(bus+.22*wet)[:N]; fx[-int(.03*SR):]*=np.linspace(1,0,int(.03*SR))[:,None]
sr,s=wavfile.read('song.wav'); assert sr==SR; s=s/32768. if s.dtype==np.int16 else s.astype(float); s=np.vstack([s,np.zeros((max(0,N-len(s)),2))])[:N]
m=1.22*(s+fx); pk=maximum_filter1d(np.abs(m).max(1),int(.006*SR)); gain=gaussian_filter1d(np.minimum(1,.87/np.maximum(pk,1e-9)),.0015*SR); m*=gain[:,None]; m=np.clip(m,-.89,.89) # short look-ahead limiter
db=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9); w=int(.25*SR); loud=lambda x:max(db(x[i:i+w]) for i in range(0,N-w,w))
print(f'song rms {db(s):.1f} dB  fx rms {db(fx):.1f} dB  loudest 250 ms: song {loud(s):.1f} fx {loud(fx):.1f}  mix peak {np.abs(m).max():.3f}  limiter active {(gain<.98).mean()*100:.1f}%  worst reduction {20*np.log10(gain.min()):.1f} dB')
for n,x in (('mix',m),('sfx',fx)): wavfile.write(n+'.wav',SR,(x.clip(-1,1)*32767).round().astype(np.int16))

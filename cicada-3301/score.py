"""Compose, perform and mix the soundtrack. Usage: score.py <soundfont.sf2> <vo dir> <out.wav>
Sampled instruments play through FluidSynth; drones, booms, risers and insect voices are synthesised here."""
import subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt
from timeline import *

SR = 48000; N = int(END*SR); rng = np.random.default_rng(3301); bus = {k: np.zeros((N, 2)) for k in ("dry", "wet", "vo")}
def flt(x, f, kind): return sosfilt(butter(2, f, kind, fs=SR, output="sos"), x, axis=0)
def put(x, t, g=1., pan=0., wet=.35):
    x = np.column_stack([x*np.sqrt(.5-.5*pan), x*np.sqrt(.5+.5*pan)])*1.2 if x.ndim == 1 else x
    i = int(t*SR); x = x[max(0, -i):N-max(i, 0)]*g; i = max(i, 0); bus["dry"][i:i+len(x)] += x*(1-wet*.5); bus["wet"][i:i+len(x)] += x*wet
def T(d): return np.arange(int(d*SR))/SR
def boom(d=5, f0=95, f1=30): t = T(d); f = f1+(f0-f1)*np.exp(-t*9); return np.tanh(2.2*np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*1.1))+.35*flt(rng.normal(size=len(t)), 900, "low")*np.exp(-t*7)
def riser(d, f=(200, 5000)):
    t = T(d); n = rng.normal(size=(len(t), 2)); u = t/d; o = np.zeros_like(n); lo = flt(n, f[0]*2, "low"); hi = flt(n, [f[0]*4, f[1]], "band")
    o = lo*((1-u)*u**2)[:, None]*2+hi*(u**4)[:, None]; return o*np.minimum(1, (d-t)/.02)[:, None]
def whoosh(d=2.2): t = T(d); return flt(rng.normal(size=(len(t), 2)), [180, 2600], "band")*(np.exp(-((t-d*.55)/(d*.16))**2))[:, None]
def heart(): t = T(.5); b = np.sin(2*np.pi*(46*t+4*(1-np.exp(-t*30))))*np.exp(-t*13); o = np.zeros(int(.8*SR)); o[:len(b)] += b; o[int(.28*SR):int(.28*SR)+len(b)] += .65*b; return o
def tick(f=3200): t = T(.06); return np.sin(2*np.pi*f*t)*np.exp(-t*160)+.4*rng.normal(size=len(t))*np.exp(-t*400)
def chirr(d, f=4300):   # cicada tymbal: carrier clicked in bursts
    t = T(d); am = np.clip(np.sin(2*np.pi*(118+6*np.sin(t*2))*t), 0, 1)**2*(.55+.45*np.sin(2*np.pi*7.5*t)); return (np.sin(2*np.pi*f*t)+.6*np.sin(2*np.pi*f*1.31*t)+.3*rng.normal(size=len(t)))*am*np.sin(np.pi*t/d)**1.5
def drone(a, b, f, g, det=.004):
    t = T(b-a); o = np.zeros((len(t), 2))
    for h, w in ((1, 1), (2, .5), (3, .28), (4, .12), (5, .08)):
        for c in (0, 1): o[:, c] += w*np.sin(2*np.pi*f*h*(1+det*(c-.5))*t+rng.random()*6)*(.75+.25*np.sin(t*(.21+.07*h)+c))
    e = np.minimum(1, np.minimum(t/3, (b-a-t)/2.5)); put(o*e[:, None], a, g, wet=.2)

# ---------- the orchestra: (program, start, length, midi note, velocity, pan 0-127) ----------
EV = []
def n(p, t, d, m, v, pan=64):
    for q in np.atleast_1d(m): EV.append((p, t, d, int(q), int(v), pan))
PIANO, STR, TREM, CHOIR, VOX, HORN, BRASS, TIMP, CELLO, HARP, TAIKO, VIOL, BELL, CB = 0, 48, 44, 52, 53, 60, 61, 47, 42, 46, 116, 40, 14, 43
# D minor: a four-note cell, D-F-E-A, stands in for 3-3-0-1 and returns transformed in the finale
def cell(t, step, oct=0, v=52):
    for i, m in enumerate((74, 77, 76, 69)): n(PIANO, t+i*step, 4, m+oct, v-3*i, 58+4*i)
cell(1.6, 1.55, 0, 46); cell(9.4, 1.5, 0, 42); cell(9.4, 1.5, -12, 34)
for t, c in ((6, (38, 50, 57)), (11, (34, 50, 58)), (15.4, (31, 50, 55)), (18, (33, 49, 57))): n(STR, t, 5 if t < 15 else 3, c, 40+int(t))
for t, m in zip(DIGITS, (50, 50, 46, 38)): n(TIMP, t, 3, m, 92); n(HORN, t, 1.8, (m, m+12), 60)
n(TREM, 17.6, 3, (62, 69, 74), 66)
CH = [(38, 50, 57, 62, 65), (34, 50, 58, 62, 65), (41, 53, 57, 60, 65), (36, 52, 55, 60, 64)]    # Dm Bb F C
for k, t in enumerate(np.arange(20.6, 43.2, 3.4)):    # clockwork while the camera dives
    c = CH[k % 4]; n(CELLO, t, 3.4, c[:2], 58+3*k); n(STR, t, 3.6, c[1:4], 36+4*k)
    for i in range(16):
        if t+i*.2125 < 43.2: n(HARP if k < 2 else 45, t+i*.2125, .5, (c[1]+12, c[2]+12, c[4]+12, c[3]+12)[i % 4], 44+3*k+(8 if i % 4 == 0 else 0), 40+(i % 4)*16)
for t in PLATES: n(TIMP, t, 2, 38, 88)
for i in range(5): n(BELL, PRIMES+.32*i, 3, (74, 77, 81, 84, 86)[i], 58)
n(HORN, PRODUCT, 2.6, (50, 57, 62), 78); n(TREM, PRODUCT, 2.6, (74, 77, 81), 70)
for k, t in enumerate(np.arange(48.4, 65, 2.55)):     # the world opens: broad chords, taiko, brass
    c = CH[(k+1) % 4]; v = 62+min(k, 4)*8; n(STR, t, 2.9, c, v); n(CB, t, 2.7, c[0], v); n(HORN, t, 2.6, c[1:3], v-6)
    if k > 1: n(BRASS, t, 2.4, c[:3], v-14); n(CHOIR, t, 2.8, c[2:], v-8)
    for i, w in enumerate((1, 0, .5, .6, 0, .7, .5, .8)):
        if w and t+i*.31875 < 62.4: n(TAIKO, t+i*.31875, 1, 45 if i % 3 else 40, 58+w*30)
for t in CITY_T: n(BELL, t, 3, rng.choice((81, 84, 86, 89)), 62, int(rng.integers(20, 108)))
n(STR, 62.6, 5, (38, 50, 57, 62), 50)
for k, t in enumerate((67, 70.2, 73.4, 76.4)):        # runes: choir over an open fifth
    n(CHOIR, t, 3.6, [(50, 57, 62, 65), (50, 58, 62, 67), (50, 57, 60, 65), (49, 57, 61, 64)][k], 76); n(VOX, t, 3.6, (62, 58, 65, 64)[k], 60); n(CELLO, t, 3.6, (38, 45), 52); n(HARP, t, 3, (74, 74, 72, 73)[k], 50)
    for i in range(6): n(HARP, t+.4+i*.45, 2, (62, 65, 69, 74, 77, 81)[i], 38, 30+i*14)
n(PIANO, 83.4, 6, 38, 50); n(PIANO, 89.4, 5, 74, 36); n(PIANO, 95.4, 5, 77, 38); n(PIANO, 100.0, 6, 76, 38); n(PIANO, 104.8, 6, 69, 44)
n(STR, 96.4, 4.4, (62, 69), 30); n(CHOIR, 98, 6, (50, 57), 34)
for k, t in enumerate(YEARS):                         # thirteen years, thirteen strikes
    n(TIMP, t, 1.2, 38, 74+4*k); n(TAIKO, t, 1, 40, 70+4*k); n(TREM, t, (YEARS+[113.4])[k+1]-t, (50+k, 57+k, 62+k), 42+6*k); n(PIANO, t, 1.5, (26, 38), 70+3*k)
F0 = RISE+1.7                                         # the wings open: D major-ward lift, melody = the 3301 cell
PR = [(38, 50, 57, 62, 66), (43, 50, 59, 62, 67), (47, 54, 59, 62, 66), (43, 55, 59, 62, 67), (38, 50, 57, 62, 66), (45, 52, 57, 61, 64)]
for k, t in enumerate(F0+np.arange(6)*2.4):
    c = PR[k]; n(STR, t, 2.8, c, 108); n(STR, t, 2.8, [m+12 for m in c[2:]], 100); n(CHOIR, t, 2.8, c[1:], 112); n(CHOIR, t, 2.8, [m+12 for m in c[2:4]], 96); n(HORN, t, 2.5, c[1:4], 98); n(BRASS, t, 2.4, c[:3], 86); n(CB, t, 2.6, (c[0]-12, c[0]), 100)
    for i, w in enumerate((1, 0, .4, .6, .3, .8, .5, .7)):
        if w: n(TAIKO, t+i*.3, 1, 40 if i in (0, 5) else 45, 70+w*50)
    n(TIMP, t, 2, 38 if k % 2 == 0 else 43, 110)
    for i in range(12): n(VIOL if i % 2 else STR, t+i*.2, .3, (c[3]+12, c[4]+12, c[2]+24, c[4]+12)[i % 4], 74, 30+i*6)
for i, (m, d) in enumerate(((74, 2.4), (78, 2.4), (76, 1.2), (78, 1.2), (81, 4.8), (86, 2.4))): n(VIOL, F0+[0, 2.4, 4.8, 6, 7.2, 12][i], d+.2, (m, m+12), 112); n(HORN, F0+[0, 2.4, 4.8, 6, 7.2, 12][i], d, m-12, 104)
n(VOX, F0+7.2, 4.8, (74, 81), 100); n(STR, F0+14.4, CUT-F0-14.4, (38, 50, 57, 62, 66, 74), 106); n(CHOIR, F0+14.4, CUT-F0-14.4, (50, 57, 62, 66, 74), 110)
for i, m in enumerate((74, 77, 76, 69)): n(PIANO, CODA+.3+i*.75, 4, m, 40-2*i)

def orchestra(sf2):
    import struct
    def vl(x): o = [x & 127]; x >>= 7; return bytes([(x & 127) | 128 for x in iter_hi(x)]+o)
    def iter_hi(x):
        r = []
        while x: r.insert(0, x & 127); x >>= 7
        return r
    progs = sorted({e[0] for e in EV}); chan = {p: c for p, c in zip(progs, [c for c in range(16) if c != 9])}; assert len(progs) <= 15
    msg = [(0, bytes([0xC0 | c, p])) for p, c in chan.items()]
    for p, t, d, m, v, pan in EV:
        h = max(0, t+rng.normal()*.006); msg += [(h, bytes([0xB0 | chan[p], 10, pan])), (h+1e-6, bytes([0x90 | chan[p], m, min(v, 127)])), (h+d, bytes([0x80 | chan[p], m, 0]))]
    trk, last = b"", 0
    for t, b in sorted(msg, key=lambda e: e[0]): k = round(t*960); trk += vl(k-last)+b; last = k   # 960 ticks per second
    trk = b"\0\xff\x51\x03"+(500000).to_bytes(3, "big")+trk+b"\0\xff\x2f\0"
    with tempfile.TemporaryDirectory() as d:
        open(f"{d}/a.mid", "wb").write(b"MThd"+struct.pack(">IHHH", 6, 0, 1, 480)+b"MTrk"+struct.pack(">I", len(trk))+trk)
        subprocess.run(["fluidsynth", "-ni", "-g", "0.5", "-R", "0", "-C", "0", "-r", str(SR), "-F", f"{d}/a.wav", "-O", "s24", sf2, f"{d}/a.mid"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        a = sf.read(f"{d}/a.wav")[0][:N]
    return np.vstack([a, np.zeros((N-len(a), 2))])

def main(sf2, vo, out):
    o = orchestra(sf2); o /= np.percentile(np.abs(o), 99.9); put(o, 0, .85, wet=.6)
    for a, b, f, g in ((0, 20, 36.7, .10), (20, 43.5, 36.7, .08), (43, 66, 36.7, .07), (66, 82, 36.7, .09), (83, 107, 30, .10), (F0, CUT, 36.7, .07), (0, 14, 146.8, .012)): drone(a, b, f, g)
    for t, g in ((.6, .35), *zip(DIGITS, (.5, .5, .55, .8)), *((t, .55) for t in PLATES), (PRODUCT, .7), (48.4, .7), *((t, .22) for t in CITY_T), (57.3, .5), (62.8, .6), (67, .55), (SILENCE+.1, .75), (F0, 1.25), (F0+4.8, .7), (F0+7.2, .9), (TITLE, 1.0), (CUT, .9)): put(boom(), t, g*.8, wet=.4)
    for t in PLATES: put(whoosh(), t-1.3, .55)
    for a, b, g in ((17.6, 20.6, .25), (45.6, 48.4, .35), (77, SILENCE+.1, .22), (109.5, 113.35, .5), (F0-1.6, F0, .5), (TITLE-2.2, TITLE, .35)): put(riser(b-a), a, g)
    for t in np.arange(83.2, 107, 1.75): put(heart(), t, 1.0, wet=.15)
    for t in YEARS: put(heart()[:int(.3*SR)], t, .9, wet=.2)
    for i, t in enumerate(np.arange(21, 43, .425)): put(tick(2600 if i % 2 else 3300), t, .035, .5*(-1)**i, wet=.5)
    for j in range(11): put(np.sin(2*np.pi*np.outer(T(.12), (697+73*(j % 4), 1209+127*(j % 3)))).sum(1)*np.hanning(len(T(.12))), 35.3+.22*j, .05, .2, wet=.5)
    for i in range(90): t = 96.6+rng.random()**.7*8; put(chirr(.5+rng.random()*1.2, 3600+rng.random()*1600), t, .010*(t-95)/8, rng.uniform(-.9, .9), wet=.7)
    for i in range(60): put(chirr(2+rng.random()*2, 3500+rng.random()*1800), F0+rng.random()*13, .010, rng.uniform(-1, 1), wet=.6)
    put(chirr(2.4, 4200), CODA+2.4, .05, .25, wet=.7)
    # cathedral impulse: 5 s, dark, wide
    t = T(5.5); ir = rng.normal(size=(len(t), 2))*np.exp(-t*1.25)[:, None]; ir = .55*flt(ir, 2600, "low")+.25*flt(ir, 700, "low")+.10*ir*np.exp(-t*4)[:, None]; ir[:int(.022*SR)] = 0; ir /= np.sqrt((ir**2).sum(0))
    wet = np.stack([fftconvolve(bus["wet"][:, c], ir[:, c])[:N] for c in (0, 1)], 1); music = flt(bus["dry"], 28, "high")+.75*flt(wet, 90, "high")
    v = np.zeros(N)
    for k, at in VO.items():
        a, sr = sf.read(f"{vo}/{k}.wav"); a = resample_poly(a, 53, 25); i = int(at*SR); assert sr == 24000 and i+len(a) < N   # 24k->48k is 50/25: 6% extra length lowers the voice ~1 semitone
        v[i:i+len(a)] += a/np.abs(a).max()
    v = flt(v, 70, "high"); v = v+.35*flt(v, 170, "low"); v = np.tanh(1.5*v)/1.2; env = np.abs(v); env = flt(env, 3.5, "low"); duck = 1-.62*np.clip(env*9, 0, 1)
    vw = np.stack([fftconvolve(v, ir[:, c])[:N] for c in (0, 1)], 1)
    gate = np.interp(np.arange(N)/SR, [0, 113.35, 113.5, RISE-.15, RISE, CUT, CUT+.05, END-1.2, END], [1, 1, 0.0, 0.0, 1, 1, .75, .75, 0])[:, None]    # dead silence before the wings
    mix = (music*duck[:, None]*.55)*gate+v[:, None]*.62+vw*.10*gate
    mix = np.tanh(mix*1.05); mix *= .89/np.abs(mix).max(); assert np.isfinite(mix).all(); sf.write(out, mix, SR, subtype="PCM_24")
if __name__ == "__main__": main(*sys.argv[1:])

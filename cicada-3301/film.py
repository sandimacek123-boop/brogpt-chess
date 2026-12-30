"""CICADA 3301 - every frame is ~1M points of light, splatted with depth of field and shutter blur.
film.py still T out.png | film.py render OUTDIR   (needs ASSETS=<dir with unpacked npm packages>)"""
import glob, json, os, subprocess, sys
from functools import lru_cache
import cv2, numba as nb, numpy as np
from PIL import Image, ImageDraw, ImageFont
from timeline import *

W, H, BAR = 1920, 804, 138
A = os.environ["ASSETS"]
FONT = {k: glob.glob(f"{A}/**/{v}", recursive=True)[0] for k, v in dict(
    title="cinzel-latin-400-normal.woff2", serif="cormorant-garamond-latin-500-normal.woff2",
    rune="noto-sans-runic-runic-400-normal.woff2").items()}
RUNES = "ᚠᚢᚦᚩᚱᚳᚷᚹᚻᚾᛁᛄᛇᛈᛉᛋᛏᛒᛖᛗᛚᛝᛟᛞᚪᚫᚣᛡᛠ"
GOLD, EMBER = np.array([1.0, .56, .17], "f4"), np.array([1.0, .20, .04], "f4")
BLUE, ICE = np.array([.06, .25, .62], "f4"), np.array([.45, .78, 1.0], "f4")
rng = np.random.default_rng(3301)
cv2.setNumThreads(1)

# ---------- maths ----------
def ss(a, b, t):
    x = np.clip((t - a) / (b - a), 0, 1); return x * x * x * (x * (6 * x - 15) + 10)
def out(a, b, t):
    return 1 - (1 - np.clip((t - a) / (b - a), 0, 1)) ** 4
def hit(t0, t, k=3.0): return float(np.exp(-k * (t - t0))) if t >= t0 else 0.0
def v3(*a): return np.array(a, "f4")
def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({"x": [[1,0,0],[0,c,-s],[0,s,c]], "y": [[c,0,s],[0,1,0],[-s,0,c]], "z": [[c,-s,0],[s,c,0],[0,0,1]]}[axis], "f4")
def catmull(p, n, closed=False):
    p = np.asarray(p, "f4")
    q = np.vstack([p[-1:], p, p[:2]]) if closed else np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]])
    k = len(q) - 3; u = np.linspace(0, k, n, endpoint=False); i = u.astype(int); f = (u - i)[:, None]
    a, b, c, d = q[i], q[i+1], q[i+2], q[i+3]
    return .5 * (2*b + (c-a)*f + (2*a-5*b+4*c-d)*f*f + (3*b-a-3*c+d)*f**3)
def camera(pos, tgt, fov=38, roll=0):
    f = tgt - pos; f = f / np.linalg.norm(f)
    r = np.cross(v3(0, 1, 0), f); r /= np.linalg.norm(r); u = np.cross(f, r)   # left-handed: +x right, +z away
    R = np.stack([r, u, f]); return (rot("z", roll) @ R).astype("f4"), np.asarray(pos, "f4"), W/2/np.tan(np.radians(fov)/2)
def drift(t, a=1.0):
    return a * v3(np.sin(t*.61)+.5*np.sin(t*1.37+1), np.sin(t*.53+2)+.5*np.sin(t*1.19), np.sin(t*.47+4)) * .5
def project(cam, p):
    R, c, f = cam; q = R @ (np.asarray(p, "f4") - c); return W/2 + f*q[0]/q[2], H/2 - f*q[1]/q[2], q[2]

@nb.njit(fastmath=True, cache=True)
def splat(img, P, C, R0, c0, f0, R1, c1, f1, zf, ap, zref, seed):
    np.random.seed(seed); h, w, _ = img.shape
    for i in range(P.shape[0]):
        e = max(C[i,0], C[i,1], C[i,2])
        if e < 1e-5: continue
        s = np.random.random(); x = y = z = 0.0
        # shutter: each point is caught at a random instant between the two camera poses
        ax, ay, az = P[i,0]-c0[0], P[i,1]-c0[1], P[i,2]-c0[2]
        bx, by, bz = P[i,0]-c1[0], P[i,1]-c1[1], P[i,2]-c1[2]
        z0 = R0[2,0]*ax+R0[2,1]*ay+R0[2,2]*az; z1 = R1[2,0]*bx+R1[2,1]*by+R1[2,2]*bz
        if z0 < .05 or z1 < .05: continue
        x0 = f0*(R0[0,0]*ax+R0[0,1]*ay+R0[0,2]*az)/z0; y0 = f0*(R0[1,0]*ax+R0[1,1]*ay+R0[1,2]*az)/z0
        x1 = f1*(R1[0,0]*bx+R1[0,1]*by+R1[0,2]*bz)/z1; y1 = f1*(R1[1,0]*bx+R1[1,1]*by+R1[1,2]*bz)/z1
        z = z0 + (z1-z0)*s; x = w*.5 + x0 + (x1-x0)*s; y = h*.5 - y0 - (y1-y0)*s
        r = min(ap*abs(1/z - 1/zf)*f0, 46.0)
        if x < -r-2 or y < -r-2 or x > w+r+2 or y > h+r+2: continue
        g = min((zref/z)**2, 40.0)
        if r < 1.1:
            r = .75 + .5*r; ir = int(2.5*r)+1; k = 1/(2*r*r); n = k/np.pi
            for yy in range(max(0, int(y)-ir), min(h, int(y)+ir+1)):
                for xx in range(max(0, int(x)-ir), min(w, int(x)+ir+1)):
                    q = g*n*np.exp(-k*((xx-x)**2+(yy-y)**2))
                    img[yy,xx,0] += q*C[i,0]; img[yy,xx,1] += q*C[i,1]; img[yy,xx,2] += q*C[i,2]
        else:
            n = g/(np.pi*r*r); ir = int(r)+1
            if n*e < 2e-6: continue
            for yy in range(max(0, int(y)-ir), min(h, int(y)+ir+1)):
                for xx in range(max(0, int(x)-ir), min(w, int(x)+ir+1)):
                    d = np.sqrt((xx-x)**2+(yy-y)**2)
                    if d < r+.5:
                        q = n*min(1.0, r+.5-d)*(.72+.5*(d/r)**4)
                        img[yy,xx,0] += q*C[i,0]; img[yy,xx,1] += q*C[i,1]; img[yy,xx,2] += q*C[i,2]

# ---------- geometry ----------
def text_pts(s, font, n, size=300, track=0.0):
    """n points inside the glyphs; cap height ~1 unit, centred."""
    f = ImageFont.truetype(FONT[font], size); adv = [f.getlength(c) + track*size for c in s]
    im = Image.new("L", (int(sum(adv)) + 80, size*2)); d = ImageDraw.Draw(im); x = 40.
    for c, a in zip(s, adv): d.text((x, size*.4), c, fill=255, font=f); x += a
    m = np.asarray(im) > 127; ys, xs = np.nonzero(m)
    edge = m & ~cv2.erode(m.astype("u1"), np.ones((5, 5))).astype(bool)
    p = np.where(edge[ys, xs], 4., 1.); i = rng.choice(len(xs), n, p=p/p.sum())
    q = np.stack([xs[i] + rng.random(n), -(ys[i] + rng.random(n))], 1).astype("f4")
    c = np.array([(x - track*size + 40)/2, -(ys.min()+ys.max())/2], "f4"); return (q - c) / (.7*size)
def flat(q, z=0.): return np.column_stack([q, np.full(len(q), z, "f4")]).astype("f4")
def scatter(n, s=1.): return (rng.normal(size=(n, 3)) * s).astype("f4")
def tint(col, k): return (np.asarray(col, "f4") * np.asarray(k, "f4")[..., None]).astype("f4")
def gather(P, Q, t, t0, T, d):
    """points fly from Q to P, each with its own delay d in 0..1"""
    u = out(0, 1, (t - t0 - d*T*.5) / (T*.6))[:, None]; sw = (1-u)*u*2.2
    X = Q + (P-Q)*u; X[:, 0] += (sw*np.sin(9*d[:, None]))[:, 0]; X[:, 1] += (sw*np.cos(7*d[:, None]))[:, 0]
    return X.astype("f4"), u[:, 0]

def wing(scale, n_vein, n_mem):
    """an original cicada wing: u runs outward, v toward the head"""
    edge = catmull([(0,0),(.45,.15),(1.1,.17),(1.7,.04),(2.02,-.2),(1.94,-.42),(1.55,-.6),(1.05,-.63),(.5,-.45),(.12,-.16)], 1600, True)
    mid = np.array([1.05, -.2], "f4"); inner = mid + (edge-mid)*np.array([.955, .88], "f4")
    V = [([(0,0),(.5,.1),(1.1,.1),(1.62,-.02)],2.), ([(.9,.1),(1.35,.0),(1.7,-.12),(1.92,-.26)],1.2),
         ([(.18,.02),(.6,-.05),(1.0,-.1),(1.36,-.17)],1.6), ([(1.36,-.17),(1.62,-.25),(1.86,-.38)],1.),
         ([(1.36,-.17),(1.52,-.33),(1.7,-.5)],1.), ([(1.0,-.1),(1.2,-.3),(1.45,-.57)],1.),
         ([(.2,-.04),(.5,-.2),(.85,-.3),(1.05,-.36)],1.5), ([(1.05,-.36),(1.15,-.48),(1.25,-.6)],1.), ([(.85,-.3),(.93,-.46),(.98,-.6)],1.),
         ([(.06,-.05),(.3,-.21),(.55,-.4),(.68,-.52)],1.2), ([(1.35,.0),(1.33,-.09),(1.36,-.17)],1.), ([(1.62,-.02),(1.58,-.13),(1.62,-.25)],1.),
         ([(1.05,-.36),(1.14,-.33),(1.2,-.3)],1.), ([(1.2,-.3),(1.36,-.31),(1.52,-.33)],1.), ([(.6,-.05),(.58,-.14),(.62,-.23)],1.)]
    P, K = [], []
    for c, w in [(edge, 3.2), (inner, 1.0)] + [(catmull(c, 500), w) for c, w in V]:
        L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum(); n = int(n_vein*L*(w**.5)/18)
        i = rng.integers(0, len(c), n); P.append(c[i] + rng.normal(size=(n, 2))*.0045*w**.6); K.append(np.full(n, 1.))
    q = rng.random((n_mem*3, 2))*np.array([2.1, .85]) - np.array([0, .65])
    m = np.zeros((900, 2200), "u1"); cv2.fillPoly(m, [np.int32((edge + [.05, .67])*1000)], 1); ij = np.int32((q + [.05, .67])*1000)
    ins = m[ij[:, 1], ij[:, 0]] > 0; q = q[ins][:n_mem]
    P.append(q); K.append(np.full(len(q), .0)); q = np.concatenate(P).astype("f4"); k = np.concatenate(K).astype("f4")
    y = .10*np.sin(q[:, 0]*1.5) - .10*(q[:, 1]+.2)**2 + .003*np.sin(q[:, 0]*22)*np.sin(q[:, 1]*26)
    return np.column_stack([q[:, 0], y, q[:, 1]]).astype("f4")*scale, k

def build_cicada(n=620000, u0=-1.06, rng=rng):
    z = np.array([-1.06,-1.0,-.85,-.5,-.1,.15,.4,.60,.70,.78,.90,.98,1.02]); w = np.array([.0,.05,.14,.27,.34,.36,.385,.375,.31,.315,.27,.15,.0])
    u = rng.random(n)*(1.02-u0) + u0; a = rng.random(n)*2*np.pi; r = np.interp(u, z, w); sl = np.interp(u+.02, z, w) - np.interp(u-.02, z, w)
    keep = rng.random(n) < r/.39; u, a, r, sl = u[keep], a[keep], r[keep], sl[keep]
    rings = np.where(u < .02, np.abs(np.sin((u+1.06)*np.pi*8.2))**.35, 1.)
    P = np.column_stack([r*np.cos(a), r*np.sin(a)*.80, u]); P *= np.column_stack([.93+.07*rings]*2 + [np.ones(len(u))])
    N = np.column_stack([np.cos(a), np.sin(a)*1.2, -sl/.04]); N /= np.linalg.norm(N, axis=1)[:, None]
    ax = np.abs(P[:, 0])
    # engraving on the thorax: a chevron, two spirals of dots and the collar lines
    orn = np.exp(-((ax - .62*(u-.05))/.012)**2) + np.exp(-((np.hypot(ax-.17, u-.47)-.075)/.010)**2) + np.exp(-((np.hypot(ax-.17, u-.47)-.035)/.008)**2)
    orn = orn*(u > .05)*(u < .58)*(P[:, 1] > 0) + np.exp(-((u-.60)/.008)**2) + np.exp(-((u-.70)/.008)**2) + .8*np.exp(-((ax)/.008)**2)*(u > .05)*(P[:, 1] > 0)
    tex = (.35 + .65*rings) * (.55 + .45*np.sin(u*40+np.sin(a*3)*2)*np.sin(a*9)) * .55 + 3.2*orn
    m = 26000; d = scatter(m); d /= np.linalg.norm(d, axis=1)[:, None]
    eyes = np.vstack([d*.105 + v3(s*.335, .03, .80) for s in (-1, 1)]); g = 1500; oc = np.vstack([scatter(g, .008) + v3(x, .185, zz) for x, zz in ((0, .90), (-.035, .85), (.035, .85))])
    legs = []
    for s in (-1, 1):
        for pts in ([(.2,-.2,.55),(.55,-.18,.8),(.62,-.42,1.12),(.6,-.5,1.3)], [(.24,-.2,.35),(.68,-.16,.4),(.86,-.44,.5),(.95,-.5,.62)], [(.24,-.2,.1),(.62,-.14,-.1),(.82,-.42,-.42),(.9,-.5,-.62)], [(.1,.06,.98),(.16,.10,1.16),(.25,.12,1.32)]):
            c = catmull(pts, 400); i = rng.integers(0, 400, 4500); legs.append((c[i] + scatter(4500, .011*1)*(1.25 - i[:, None]/400)) * v3(s, 1, 1))
    legs = np.vstack(legs)
    return dict(P=P.astype("f4"), N=N.astype("f4"), tex=tex.astype("f4"), eyes=eyes.astype("f4"), eN=np.vstack([d, d]), oc=oc.astype("f4"), legs=legs.astype("f4"),
                fw=wing(1.12, 200000, 120000), hw=wing(.70, 90000, 60000))
CIC = build_cicada()

def cicada(eye, open_, flap, key=v3(.3, .9, .45), glow=1., eyeglow=1., mem=1.):
    """model space (y up, head +z) -> list of (P, C); `eye` = camera in model space"""
    key = key/np.linalg.norm(key); o = []
    def lit(P, N, base, spec=1.):
        V = eye - P; V /= np.linalg.norm(V, axis=1)[:, None]; nv = (N*V).sum(1); hv = V + key; hv /= np.linalg.norm(hv, axis=1)[:, None]
        k = .10 + .8*np.clip((N*key).sum(1), 0, 1) + spec*2.5*np.clip((N*hv).sum(1), 0, 1)**24 + 1.3*np.clip(1-np.abs(nv), 0, 1)**4
        return base*k*np.where(nv > -.05, 1., .02)
    b = lit(CIC["P"], CIC["N"], CIC["tex"]); hot = np.clip(b/4, 0, 1)[:, None]
    c = (tint(GOLD, b)*(1-.4*hot) + .4*hot*tint([1, .8, .5], b))*1.6*glow; head = CIC["P"][:, 2] > .72
    o += [(CIC["P"][~head], c[~head], 1), (CIC["P"][head], c[head], 1)]      # head second, so it hides the thorax behind it
    e = lit(CIC["eyes"], CIC["eN"], np.full(len(CIC["eyes"]), 1.), 6.); o.append((CIC["eyes"], tint([1., .09, .02], e)*2.6*eyeglow + tint([1., .5, .2], e**2)*.10*eyeglow, .6))
    o.append((CIC["oc"], tint([1., .25, .05], np.full(len(CIC["oc"]), 1.6))*eyeglow)); o.append((CIC["legs"], tint(GOLD, np.full(len(CIC["legs"]), .9))*glow))
    for (Q, vein), hinge, s0, s1, d0 in ((CIC["fw"], (.30, .16, .42), 1.32, -.10, 1.), (CIC["hw"], (.29, .13, .16), 1.36, .42, .8)):
        a = s0 + (s1-s0)*open_; dih = (-.55*(1-open_) + .16*open_ + flap*d0)
        R = rot("y", a) @ rot("z", dih); X = Q @ R.T + v3(*hinge)
        nrm = R @ v3(0, 1, 0)
        for s in (1, -1):
            Y = X*v3(s, 1, 1); V = eye - Y; V /= np.linalg.norm(V, axis=1)[:, None]; nv = np.abs(V @ (nrm*v3(s, 1, 1)))
            # thin-film interference: hue follows path length, i.e. view angle and thickness
            ph = 7.5*nv + 2.2*Q[:, 0] + 3.*Q[:, 2]; film = np.stack([.5+.5*np.cos(ph), .5+.5*np.cos(ph-2.1), .5+.5*np.cos(ph-4.0)], 1).astype("f4")
            c = tint(GOLD, vein*(.75 + 1.1*np.exp(-Q[:, 0]*1.2)))*glow + film*((1-vein)*(.10 + .55*(1-nv)**2))[:, None]*mem
            o.append((Y.astype("f4"), c.astype("f4")))
    return o

def ocean_pts(n=620000):
    d = 1.2*(130/1.2)**rng.random(n)**.8; a = (rng.random(n)-.5)*1.5; return np.column_stack([d*np.sin(a), d*np.cos(a)]).astype("f4")
OC = ocean_pts(); WV = [(rng.normal()*.5, 1, L, rng.random()*6.3) for L in (19, 11, 7.3, 4.9, 3.1, 1.9, 1.1)]
def ocean(t, cam, lights, amb):
    """lights: [(pos, rgb)] - returns particle sea with per-point specular reflection"""
    R, c, _ = cam; f = np.array([R[2, 0], R[2, 2]]); f = f/np.linalg.norm(f)
    x = c[0] + OC[:, 0]*f[1] + OC[:, 1]*f[0]; z = c[2] + OC[:, 1]*f[1] - OC[:, 0]*f[0]
    g = .10; x = np.round(x/g)*g; z = np.round(z/g)*g          # stay on a world grid so the sea does not swim with the camera
    y = np.zeros_like(x); nx = np.zeros_like(x); nz = np.zeros_like(x)
    for dx, dz, L, p in WV:
        m = np.hypot(dx, dz); k = 2*np.pi/L; q = k*(x*dx+z*dz)/m - np.sqrt(9.8*k)*t*.55 + p; a = .021*L
        y += a*np.sin(q); nx -= a*k*dx/m*np.cos(q); nz -= a*k*dz/m*np.cos(q)
    P = np.column_stack([x, y, z]).astype("f4"); N = np.column_stack([nx, np.ones_like(x), nz]); N /= np.linalg.norm(N, axis=1)[:, None]
    V = c - P; D = np.linalg.norm(V, axis=1); V /= D[:, None]; fr = (1-np.clip((N*V).sum(1), 0, 1))**4
    C = tint(BLUE, amb*(.10 + .8*fr + 1.4*np.clip(y+.25, 0, 1)**2)*np.exp(-D/55))
    for lp, lc in lights:
        l = lp - P; l /= np.linalg.norm(l, axis=1)[:, None]; hv = l + V; hv /= np.linalg.norm(hv, axis=1)[:, None]
        C += tint(lc, np.clip((N*hv).sum(1), 0, 1)**90 * np.exp(-D/90))
    return P, C.astype("f4") * (D[:, None]/6)**.75 * .5
DUST = (rng.random((9000, 3))*2-1).astype("f4"); DPH = rng.random(9000)*6.3
def dust(c, t, box, col, k, rise=0.):
    p = DUST*box + v3(0, rise*t, 0) + .02*box*np.column_stack([np.sin(t*.3+DPH), np.cos(t*.23+DPH), np.sin(t*.27+2*DPH)])
    p = (p - c + box) % (2*box) - box + c
    return p.astype("f4"), tint(col, k*(.3+.7*np.sin(t*1.5+DPH*3)**2))

# ---------- scenes: t -> (layers, camera fn, focus, aperture, zref, rays) ----------
DIG = [flat(text_pts(c, "title", 42000))*5.2 + v3(x, 8.6, 66) for c, x in zip("3301", (-7.9, -2.7, 2.8, 7.6))]
DQ = [p*v3(1, .2, 1) + scatter(len(p), 5.) + v3(0, -5, -6) for p in DIG]; DD = [rng.random(len(p)).astype("f4") for p in DIG]
def s_sea(t):
    cam = lambda t: camera(v3(0, 1.75+.35*ss(8, 20, t), 1.15*t + 5*ss(15, 20.5, t)) + drift(t, .12), v3(0, 2.4+2.2*ss(12, 17, t), 46+.5*t), 44, .012*np.sin(t*.4))
    g = sum(ss(a, a+1.1, t) for a in DIGITS)/4; sun = .5*ss(.6, 3.5, t)*(1-.75*ss(15, 17, t)); L = []
    lamp = v3(0, 3.1, 60)
    L.append(ocean(t, cam(t), [(lamp, GOLD*7*sun)] + [(v3(x, 8, 66), GOLD*5*ss(a, a+1, t)) for x, a in zip((-7.6, -2.6, 2.7, 7.3), DIGITS)], .85*ss(1.5, 7, t)))
    n = 3000; L.append((lamp + scatter(n, .05), tint([1, .62, .28], np.full(n, .10*sun*(1+.12*np.sin(t*9))))))
    for p, q, d, a in zip(DIG, DQ, DD, DIGITS):
        if t > a-.6:
            X, u = gather(p, q, t, a-.6, 1.9, d); L.append((X, tint(GOLD, (.15+.85*u)*.42*(1+2.5*hit(a+.35, t, 2.2)))))
    L.append(dust(cam(t)[1], t, 14., ICE, .10*ss(2, 8, t), .1)); return L, cam, 30+14*ss(12, 16, t), .055, 14, (lamp if g < .5 else v3(0, 8.6, 66), .5+.4*g)

def letters(cols, rows, w, h, n, chars="ABCDEFGHIJKLMNOPQRSTUVWXYZ"):
    P, I = [], []; G = {c: text_pts(c, "serif", n) for c in chars}
    for r in range(rows):
        for c in range(cols):
            P.append(flat(G[chars[rng.integers(len(chars))]]*.42*h/rows + np.array([(c+.5)/cols*w-w/2, h/2-(r+.5)/rows*h], "f4"))); I.append(np.full(n, r*cols+c))
    return np.vstack(P), np.concatenate(I)
def frame(w, h, n=26000):
    s = rng.random(n)*2*(w+h); x = np.where(s < w, s, np.where(s < w+h, w, np.where(s < 2*w+h, 2*w+h-s, 0))); y = np.where(s < w, 0, np.where(s < w+h, s-w, np.where(s < 2*w+h, h, 2*w+2*h-s)))
    return np.column_stack([x-w/2 + rng.normal(size=n)*.018, y-h/2 + rng.normal(size=n)*.018, rng.normal(size=n)*.03]).astype("f4")
GAP = 16.; FR = frame(13, 7.4)
def flat_cicada():
    L = cicada(v3(0, 9, 0), 1., -.1); P = np.vstack([l[0] for l in L]); C = np.vstack([l[1] for l in L])
    i = rng.choice(len(P), 480000); return np.column_stack([P[i, 0]*2.2, P[i, 2]*2.2, P[i, 1]*.5]).astype("f4"), C[i]
PC, PCc = flat_cicada(); CI = letters(26, 12, 12, 6.6, 190); BK = [letters(24, 20, 5.2, 6.4, 90) for _ in range(2)]
KEY = [flat(text_pts(c, "title", 9000)*.55 + np.array([(i % 3-1)*2.4, 2.1-(i//3)*1.4], "f4")) for i, c in enumerate("123456789*0#")]
PR = [flat(text_pts(s, "title", 60000 if len(s) > 1 else 9000)*1.0 + np.array([x, .75], "f4")) for s, x in (("509", -4.4), ("×", -2.55), ("503", -.7), ("×", 1.15), ("3301", 3.3))]
PD = flat(text_pts("845145127", "title", 70000, track=.12)*.62 + np.array([0, -1.05], "f4"))
def path(t):
    c = [20.5] + PLATES; z = [-15.] + [GAP*i for i in range(4)]
    if t > PLATES[3]: return GAP*3 + 3.2*out(0, 5.5, t-PLATES[3]) + .12*(t-PLATES[3])
    i = max(0, min(3, int(np.searchsorted(c, t))-1)); u = np.clip((t-c[i])/(c[i+1]-c[i]), 0, 1)
    e = 1-(1-min(u/.45, 1))**3 if u < .45 else 1.; r = max(0., (u-.72)/.28)   # arrive, hold on the plate, then punch through
    return z[i] + (z[i+1]-z[i])*(.20*(e if i else ss(0, .8, u)) + .10*u + .70*r**3)
def s_dive(t):
    cam = lambda t: camera(v3(0, 0, path(t)) + drift(t, .10), v3(0, 0, path(t)+10) + drift(t+9, .12), 52, .05*np.sin(t*.35)); z0 = path(t); L = []; on = lambda k: ss([20.4, *PLATES][k]-1.3, [20.4, *PLATES][k]+.5, t)
    for k in range(5):
        o = v3(0, 0, GAP*k)
        if o[2] < z0-1 or on(k) == 0: continue
        if k < 4: L.append((FR+o, tint(GOLD if k else ICE, np.full(len(FR), .14*on(k)))))
        if k == 0: L.append((PC+o, PCc*.16*on(0)))
        if k == 1:
            P, I = CI; f = (np.sin(I*12.9898+np.floor(t*7+I*.37)*4.1) > .55); L.append((P+o, tint(ICE*.7+GOLD*.15, on(1)*(.07+.35*f))))
        if k == 2:
            for s, (P, I) in zip((-1, 1), BK):
                sel = (I*7919 % 37 == 0) * ss(32.0, 33.6, t - .5*(I % 11)/11); X = P + o + v3(s*3.0, 0, 0); X = X.copy(); X[:, 2] -= .35*np.abs(X[:, 0]) - .03*X[:, 0]**2
                L.append((X, tint([.9, .75, .55], np.full(len(P), .09*on(2))) + tint(GOLD, 1.3*sel*on(2))))
        if k == 3:
            for i, P in enumerate(KEY): L.append((P+o, tint(GOLD, np.full(len(P), on(3)*(.14 + .8*max(hit(35.3+.22*j, t, 5) for j in range(11) if (j*5+3) % 12 == i or j == i % 11))))))
        if k == 4:
            for i, P in enumerate(PR): L.append((gather(P+o, P+o+scatter(len(P), 2.), t, PRIMES+.32*i, 1.5, DD[0][np.arange(len(P)) % 42000])[0], tint(GOLD, np.full(len(P), .17*ss(PRIMES+.32*i, PRIMES+.32*i+.8, t)*(1+1.5*hit(PRODUCT, t, 2))))))
            if t > PRODUCT-.5: X, u = gather(PD+o, PD*v3(1.6, 0, 1)+o+scatter(len(PD), .8), t, PRODUCT-.5, 1.4, DD[0][np.arange(len(PD)) % 42000]); L.append((X, tint(ICE, u*.14)))
    L.append(dust(cam(t)[1], t, 11., GOLD, .10, .05)); d = min((GAP*k - z0 for k in range(5) if GAP*k > z0+.3), default=10); return L, cam, max(d, 1.5), .035, 9, (v3(0, 0, z0+40), .25)

def land():
    J = json.load(open(glob.glob(f"{A}/**/land-50m.json", recursive=True)[0])); s, o = J["transform"]["scale"], J["transform"]["translate"]
    arcs = [np.cumsum(np.array(a), 0)*s + o for a in J["arcs"]]; im = Image.new("L", (3600, 1800)); d = ImageDraw.Draw(im)
    for g in J["objects"]["land"]["geometries"]:
        for poly in g["arcs"]:
            for j, ring in enumerate(poly):
                p = np.vstack([arcs[a] if a >= 0 else arcs[~a][::-1] for a in ring]); d.polygon([((x+180)*10, (90-y)*10) for x, y in p], fill=0 if j else 255)
    return np.asarray(im) > 0, np.vstack([a[:-1] + (a[1:]-a[:-1])*f for a in arcs if len(a) > 3 for f in (0, .25, .5, .75)])
def sph(lat, lon, r=1.): la, lo = np.radians(lat), np.radians(lon); return np.stack([-r*np.cos(la)*np.sin(lo), r*np.sin(la), r*np.cos(la)*np.cos(lo)], -1).astype("f4")
LM, COAST = land(); n = 700000; i = np.arange(n)+.5; la = np.degrees(np.arcsin(1-2*i/n)); lo = (np.degrees(i*2.399963)) % 360-180
isl = LM[np.clip(((90-la)*10).astype(int), 0, 1799), np.clip(((lo+180)*10).astype(int), 0, 3599)]; keep = isl | (rng.random(n) < .22)
G = sph(la[keep], lo[keep]); GL = isl[keep]; GT = np.where(GL, .35+.65*rng.random(keep.sum())**3, .10).astype("f4"); CO = sph(COAST[:, 1], COAST[:, 0], 1.002)
CP = [sph(a, b) for _, a, b in CITIES]; STAR = scatter(5000); STAR = STAR/np.linalg.norm(STAR, axis=1)[:, None]*60; STB = rng.random(5000)**6
def garc(a, b, n=2600):
    w = np.arccos(np.clip(a@b, -1, 1)); u = np.sort(rng.random(n))[:, None]; p = (np.sin((1-u)*w)*a + np.sin(u*w)*b)/np.sin(w); return (p*(1+.30*w/np.pi*np.sin(np.pi*u)*1.4)).astype("f4"), u[:, 0]
ARC = [garc(CP[k], CP[k+1]) for k in range(7)]
def s_globe(t):
    def cam(t):  # the longitude under the lens follows each city as it ignites, then the lens falls away
        T = [43, 48.4]+CITY_T+[59, 67]; Lo = [-10, 8]+[14, 12, 104, 143, 196, 232, 262, 276]+[300, 335]; La = [25, 38]+[46, 43, 28, -8, 12, 36, 31, 28]+[24, 18]
        t0, t = t, t-.3          # linger on each city just after it lights
        w = np.exp(-.5*((np.array(T)-t)/.65)**2)+1e-9*np.exp(-np.abs(np.array(T)-t)); w /= w.sum(); lo, la, t = w@np.array(Lo, float), w@np.array(La, float), t0
        return camera(sph(la, lo, 1.55 + 1.5*ss(43, 51, t) + 1.3*ss(57, 65, t)) + drift(t, .02), v3(0, 0, 0) + v3(0, .04, 0), 44, -.12+.1*ss(43, 60, t))
    c = cam(t)[1]; e = c/np.linalg.norm(c); vis = lambda P: np.where(P@e > 1/np.linalg.norm(c)-.02, 1., .05); sun = sph(20, np.degrees(np.arctan2(e[0], e[2]))+75); L = []
    k = (.30+1.0*np.clip(G@sun+.2, 0, 1)); rim = (1-np.clip(((c-G)/np.linalg.norm(c-G, axis=1)[:, None]*G).sum(1), 0, 1))**3; b = vis(G)
    C = tint(ICE*.5+BLUE*.5, GT*k*b*.85) + tint(BLUE, rim*b*.8); L.append((G, C)); L.append((CO, tint(ICE, vis(CO)*.20)))
    for (nm, *_), p, a in zip(CITIES, CP, CITY_T):
        if t < a: continue
        u = np.linspace(0, 1, 1500)[:, None]**1.5; up = out(a, a+.7, t); fl = 1+5*hit(a, t, 3); L.append(((p*(1+.42*u*up)).astype("f4"), tint(GOLD, .035*fl*(1-u[:, 0])**1.5*vis(p[None])[0]))); L.append((p+scatter(900, .004), tint([1, .7, .4], np.full(900, .10*fl*vis(p[None])[0]))))
        q = np.cross(p, v3(0, 1, 0)); q /= np.linalg.norm(q); r = np.cross(p, q); th = np.linspace(0, 6.283, 2400)[:, None]
        for j in range(3):
            w = ((t-a)*.45+j/3) % 1 if t-a > j*.7 else 0; rr = .16*w; L.append(((p*1.003+rr*(np.cos(th)*q+np.sin(th)*r)).astype("f4"), tint(GOLD, np.full(2400, .05*(1-w)*(w > 0)*vis(p[None])[0]))))
    for (P, u), a in zip(ARC, CITY_T[1:]):
        g = out(a-.75, a+.1, t); L.append((P, tint(GOLD, (u < g)*(.07 + .35*np.exp(-((u-(t*.35) % 1.3)/.03)**2) + .10*np.exp(-((u-g)/.03)**2)*(t < a+.5))*np.where((P@e > .2), 1, .15))))
    L.append(((STAR+c).astype("f4"), tint([.8, .9, 1.], STB*60))); return L, cam, max(np.linalg.norm(c)-1.0, .35), .004, 2.2, (e*0, .18)

RG = [flat(text_pts(c, "rune", 130)) for c in RUNES]
def rune_wall():
    P, I, B = [], [], []
    for R, n, y0, y1, s in ((7.5, 46, -3, 13, .62), (12, 60, -4, 20, .85)):
        ys = np.arange(y0, y1, s*1.9)
        for r, y in enumerate(ys):
            for j in range(n):
                if rng.random() < .1: continue
                a = 2*np.pi*(j+.5*(r % 2))/n; g = RG[rng.integers(29)]*s*.62; P.append(np.column_stack([R*np.sin(a)+g[:, 0]*np.cos(a), y+g[:, 1], R*np.cos(a)-g[:, 0]*np.sin(a)])); I.append(np.full(130, r + 50*(R > 8))); B.append(np.full(130, rng.random()))
    return np.vstack(P).astype("f4"), np.concatenate(I), np.concatenate(B).astype("f4")
RW, RI, RB = rune_wall(); RF = rng.random(len(RW)).astype("f4"); RV = scatter(len(RW), .35)
def book():
    P, K = [], []
    for s in (-1, 1):
        for r in range(11):
            for c in range(9):
                if (r in (0, 10) and c in (0, 8)) or rng.random() < .06: continue
                g = np.repeat(RG[rng.integers(29)], 3, 0); g = g + rng.normal(size=g.shape)*.01; x = .22+c*.235; P.append(np.column_stack([s*(x + s*g[:, 0]*.085), np.zeros(len(g)), 1.45-r*.29+g[:, 1]*.085])); K.append(np.full(len(g), 1.))
        n = 90000; q = np.column_stack([s*(rng.random(n)*2.35), np.zeros(n), rng.random(n)*3.5-1.75]); P.append(q); K.append(np.full(n, .035))
        n = 16000; q = frame(2.1, 3.3, n); P.append(np.column_stack([s*1.2+q[:, 0], np.zeros(n), q[:, 1]])); K.append(np.full(n, .45))
        for j in range(5): n = 9000; q = frame(2.35, 3.5, n); P.append(np.column_stack([s*1.175+q[:, 0], np.full(n, -.035*(j+1)), q[:, 1]])); K.append(np.full(n, .22))
    P = np.vstack(P); ax = np.abs(P[:, 0]); P[:, 1] += .42*np.sqrt(np.clip(ax, 0, 9)/2.35)*np.exp(-ax*.55)*1.3 - .05; return P.astype("f4"), np.concatenate(K).astype("f4")
BP, BKK = book(); SW = rng.random((2600, 4)); SWG = rng.integers(0, 29, 520)
def s_runes(t):
    fall = max(0., t-SILENCE)
    cam = lambda t: camera(v3(2.1*np.sin(.16*(t-66))*(1+1.3*ss(68, 78, t)), .95+2.7*ss(68.5, 78, t), -1.6-4.0*ss(68, 78, t)) + drift(t, .06), v3(0, .15+1.9*ss(69.5, 78, t), .35+1.6*ss(69, 77, t)), 40+22*ss(69, 77, t), .04*np.sin(t*.3)); L = []
    on = ss(66.3, 68.5, t)*(1-ss(80.2, 83.2, t)); a = .035*(t-66); sg = np.where(RI < 50, 1., -.7)*a; X = RW.copy(); c, s = np.cos(sg), np.sin(sg); X[:, 0] = c*RW[:, 0]+s*RW[:, 2]; X[:, 2] = -s*RW[:, 0]+c*RW[:, 2]
    y = RW[:, 1]; rise = ss(0, 1, (t-69.2-(y+3)*.28)/1.2); wave = np.exp(-((y-((t*2.6) % 26-5))/1.1)**2); tw = np.clip(np.sin(t*1.3+RB*40), 0, 1)**10
    die = np.clip((fall-(1-(y+4)/24)*1.7-.5*RF)/1.1, 0, 1) if fall else 0*y
    k = rise*(.5+2.4*wave+3*tw)*(1-die)**2; C = tint(GOLD, k)
    if fall:
        X = X + (RV*v3(2, 1, 2)*die[:, None]*1.4 - v3(0, 5, 0)*(die**2)[:, None]).astype("f4"); C = C + tint(EMBER, 2.2*rise*die*(1-die)*4)
    L.append((X, C)); L.append((BP, tint(GOLD, BKK*.30*on*(1+.35*np.sin(t*2-BP[:, 2]*2)))))
    P = []; h = ((SW[:520, 0]+t*.055*(1+SW[:520, 1])) % 1); th = SW[:520, 2]*6.3+h*5+t*.2; r = .3+h*5
    for j in range(520): P.append(RG[SWG[j]][:70]*.09*(1+h[j]) + v3(r[j]*np.cos(th[j])*.8, .4+h[j]*9, r[j]*np.sin(th[j])*.8))
    L.append((np.vstack(P), tint([1, .7, .35], np.repeat(np.sin(np.pi*h)*1.1*on*ss(68, 71, t), 70)))); L.append(dust(cam(t)[1], t, 7., GOLD, .035*on+.012, .08 if not fall else -.3))
    return L, cam, 1.9+5.2*ss(69, 76, t), .035, 5, (v3(0, .5, .2), .55*on)

RINGA = rng.random(30000)*2*np.pi; RINGN = rng.normal(size=(30000, 2)); FLD = np.column_stack([(rng.random(1500)-.5)*70, rng.random(1500)*.6-1.4, 8-rng.random(1500)*70]); FLR = rng.random(1500)
YR = {y: flat(text_pts(str(y), "title", 60000, track=.06))*v3(-1, 1, 1) for y in range(2014, 2028)}
def beat(t): return max(max(hit(b, t, 5), .7*hit(b+.28, t, 6)) for b in np.arange(83.2, 107, 1.75))
def s_under(t):
    cnt = ss(105.6, 106.8, t); y = 2014 + sum(t >= a for a in YEARS); last = ([106.4]+YEARS)[y-2014]; k = hit(last, t, 4)
    cam = lambda t: camera(v3(1.8*np.sin(.05*(t-94))*(1-ss(104, 106.6, t)), 1.05+.35*ss(84, 100, t)+.35*ss(95, 100, t)-.9*ss(104, 106.6, t), 3.4+1.6*ss(94, 100, t)-.45*ss(107, 113, t)) + drift(t, .035), v3(0, .05+.35*ss(104, 106.6, t), 0), 40); L = []
    b = beat(t) if t < 106 else 0; e = np.array([0., .02, .1], "f4"); live = ss(83, 85, t)*(1-cnt); n = 5000
    L.append((e+scatter(n, .022*(1+.3*b)), tint([1, .33, .08], np.full(n, .030*live*(.35+1.5*b)))))
    if t < 106.5:  # buried: folded, seen only when the heart beats
        ey = cam(t)[1]; R = rot("y", .5); q = (R.T@ey)/.85
        K = cicada(q, 0., .0, key=v3(0, .5, .6), glow=1.3, eyeglow=.8, mem=.25)
        for P, C, *solid in K: L.append(((P@R.T*.85).astype("f4"), C*.020*(live*ss(85, 91, t))*(.16+1.1*b), *solid))
        s = ss(0, 1, (t-96.5-np.hypot(FLD[:, 0], FLD[:, 2])*.055)/.6); up = 5*np.clip(t-98.2-FLR*2.5, 0, 9)**1.4*.22*(1+FLR)
        P = FLD.copy(); P[:, 1] += up; P = np.repeat(P, 24, 0)+rng.normal(size=(36000, 3))*.012; L.append((P.astype("f4"), tint([1, .42, .12], np.repeat(s*(1-ss(103, 105.8, t))*(.5+.5*np.sin(t*4+FLR*50)), 24)*26)))
    if cnt > 0:
        L.append((YR[y]*.62*(1+.10*k)+v3(0, .38, 0), tint(GOLD if y < 2027 else [1, .75, .4], np.full(60000, cnt*(.05+.16*k+(.12 if y == 2027 else 0))))))
        for j in range(y-2014):
            r = .75+.17*j+.05*np.exp(-6*(t-YEARS[j])); q = 1+7*hit(YEARS[j], t, 4); L.append((np.column_stack([r*1.9*np.cos(RINGA)+RINGN[:, 0]*.004, -.45+RINGN[:, 1]*.004, r*np.sin(RINGA)*1.3]).astype("f4"), tint(EMBER*.5+GOLD*.5, np.full(30000, .022*q))))
    L.append(dust(cam(t)[1], t, 5., [1, .5, .25], .010+.012*b, .05)); return L, cam, np.linalg.norm(cam(t)[1]-v3(0, .1, 0)), .035-.022*ss(95, 98, t), 4, (e if t < 106 else v3(0, .38, 0), .5*(b+k))

SPK = rng.random((7000, 4)); CD = None
TI = [flat(text_pts(s, "title", 90000, track=.24)) for s in ("CICADA", "3301")]
def s_rise(t):
    T = t-RISE; S = 3.0; o = v3(0, 6.2+.25*np.sin(t*.7), 26)
    def cam(t):
        T = t-RISE; a = ss(1.2, 9.2, T)   # macro on the eyes -> crane up and away until the whole creature hangs over the sea
        p = o + v3(1.6*(1-a), .8+1.2*a, -7.0-15.5*a-.25*max(T-6, 0)); return camera(p + drift(t, .05), o + v3(0, .1*(1-a)-.70*a, -2.3*(1-a)), 40+10*a, .06*(1-a)*np.sin(t*.5))
    op = out(1.6, 5.4, T)*1.0; fl = .16*np.sin(T*2.1)*np.exp(-max(T-3, 0)*.18)*(T > 2)+.05*np.sin(T*1.1)
    pitch = -.12-1.05*ss(1.4, 8, T); M = rot("y", np.pi*(1-ss(2.0, 8.6, T)))@rot("x", pitch); eye = (M.T@(cam(t)[1]-o))/S; L = []; g = ss(.7, 3.2, T); dead = 1-ss(CUT-1.0, CUT, t)*.0
    body = []
    for j, (P, C, *solid) in enumerate(cicada(eye, op, fl, key=v3(.25, .95, .5), glow=.06+.94*g, eyeglow=ss(.0, .6, T)*(1+2*hit(RISE+.1, t, 1.6)), mem=.9*g)):
        X = P
        if j >= 5:  # wings knit themselves from sparks as they open
            h = (np.sin(np.arange(len(P))*12.9898)*43758.5453) % 1; w = np.clip((T-1.5-h*1.4-np.abs(P[:, 0])*.55)/1.3, 0, 1); w = 1-(1-w)**3; f = (1-w)[:, None]
            X = P + (np.column_stack([np.sin(h*91), np.cos(h*57)-.4, np.sin(h*33)])*f*1.1).astype("f4"); C = C*(w[:, None]*.9+.1*(T > 1.2)) + tint(GOLD, .5*w*(1-w)*2)
        body.append(((X@M.T*S+o).astype("f4"), C*.045*(1+.9*hit(RISE+1.7, t, 1.1)), *solid))
    L.append(ocean(t, cam(t), [(o, GOLD*6*g), (o+v3(5, 1, 0), GOLD*2.5*g*op), (o+v3(-5, 1, 0), GOLD*2.5*g*op)], .75*g))
    h = (SPK[:, 0]+(t*.05*(1+SPK[:, 1]))) % 1; P = np.column_stack([(SPK[:, 2]-.5)*70, h*22, SPK[:, 3]*60+8]); P[:, 0] += .8*np.sin(t*.6+SPK[:, 1]*30); P = np.repeat(P, 6, 0)+rng.normal(size=(42000, 3))*.012; L.append((P.astype("f4"), tint([1, .5, .16], np.repeat(np.sin(np.pi*h)*g, 6)*.22)))
    # thirteen rings stand behind it like a halo, one per buried year
    for j in range(13):
        r = 3.4+.42*j; u = out(2.2+.11*j, 4.0+.11*j, T); a = RINGA[:16000]+(.05*T*(1 if j % 2 else -1)); dash = (np.sin(a*(3+(j*5) % 11)+j) > -.75+.22*(j % 5)); L.append(((o+np.column_stack([r*np.cos(a), r*np.sin(a), np.full(16000, 3.5)+RINGN[:16000, 0]*.01])).astype("f4"), tint(EMBER*.4+GOLD*.6, dash*u*(.05+.4*hit(RISE+2.4+.11*j, t, 2)))))
    L += body[5:] + body[:5] + [dust(cam(t)[1], t, 9., GOLD, .05*g+.01, .3)]; d = np.linalg.norm(cam(t)[1]-o); return L, cam, d-2.6*(1-ss(1.2, 5, T)), .040*(1-ss(2, 7, T))+.02, 13, (o, .30*g+1.1*hit(RISE+1.7, t, 1.3))

# extra density for the face, which fills the frame in the finale (own rng: the scenes above stay identical)
_f = build_cicada(420000, .86, np.random.default_rng(13)); CIC.update({k: np.concatenate([CIC[k], _f[k]*(.6 if k == "tex" else 1)]).astype("f4") for k in ("P", "N", "tex")})

# ---------- overlay type ----------
def label(img, s, x, y, size, col, a, font="serif", track=.3, blur=0.):
    if a <= .003: return
    f = ImageFont.truetype(FONT[font], size); adv = [f.getlength(c)+track*size for c in s]; im = Image.new("L", (W, H)); d = ImageDraw.Draw(im); x = x-(sum(adv)-track*size)/2
    for c, q in zip(s, adv): d.text((x, y-size*.6), c, fill=255, font=f); x += q
    m = np.asarray(im, "f4")/255; m = cv2.GaussianBlur(m, (0, 0), blur) if blur > .3 else m; img += m[..., None]*np.asarray(col, "f4")*a
def fade(t, a, b, i=.9, o=.9): return ss(a, a+i, t)*(1-ss(b-o, b, t))
def overlay(img, t, cam):
    def ti(s, a, b, y, size, col=(1, .86, .66), k=.75, font="serif", tr=.42): label(img, s, W/2, y, size, col, k*fade(t, a, b), font, tr+.10*out(a, b, t), 9*(1-out(a, a+1.2, t))+7*ss(b-.8, b, t))
    ti("JANUARY 4, 2012", 3.0, 7.6, H*.30, 46); ti("2014", 67.6, 72.6, H*.17, 60, font="title"); ti("JANUARY 2014", 101.0, 105.4, H*.20, 46)
    ti("2 0 1 7", 79.2, 82.6, H*.5, 40, k=.0)
    if 43 < t < 67:
        for (nm, *_), p, a in zip(CITIES, CP, CITY_T):
            x, y, z = project(cam, p); e = cam[1]/np.linalg.norm(cam[1])
            if p@e > .42 and 60 < x < W-60: label(img, nm, x, y+44, 27, (1, .86, .66), .8*fade(t, a+.15, 61.5)*ss(.42, .55, p@e), "serif", .28)
    if TITLE < t < CUT:
        g = ss(TITLE, TITLE+1.6, t); label(img, "CICADA 3301", W/2, H*.885, 80, (1, .82, .55), .95*g, "title", .30+.10*out(TITLE, CUT, t), 16*(1-out(TITLE, TITLE+2, t)))
    if CODA < t: label(img, "ᚹᚪᚳᛖ", W/2, H*.5, 58, GOLD, .55*fade(t, CODA, END-.6, 1.6, 1.6), "rune", .5, 5*(1-ss(CODA, CODA+1.8, t)))

# ---------- lens and film stock ----------
yy, xx = np.mgrid[0:H, 0:W].astype("f4"); VIG = 1-.42*(((xx-W/2)/(W/2))**2*.75+((yy-H/2)/(H/2))**2*.45)[..., None]; GR = rng.normal(size=(8, H+64, W+64)).astype("f4")
GR = np.stack([cv2.GaussianBlur(g, (0, 0), .75)*1.7 for g in GR])
def lens(img, ov, t, fr, rays):
    s = cv2.resize(img, (W//2, H//2), interpolation=cv2.INTER_AREA)
    if rays and rays[1] > .01:   # light shafts: radial smear away from the source
        x, y, k = rays; r = cv2.resize(np.minimum(s, 6), (W//4, H//4), interpolation=cv2.INTER_AREA); cx, cy = np.clip(x/4, -W/4, W/2), np.clip(y/4, -H/4, H/2); acc = r.copy()
        for z in (1.015, 1.03, 1.06, 1.12, 1.24):
            acc = .5*acc + .5*cv2.warpAffine(acc, np.float32([[z, 0, cx*(1-z)], [0, z, cy*(1-z)]]), (W//4, H//4))
        img = img + cv2.resize(cv2.GaussianBlur(acc, (0, 0), 2), (W, H))*k*.40*np.float32([1., .85, .7])
    img = img + ov; s = cv2.resize(img, (W//2, H//2), interpolation=cv2.INTER_AREA); b = 0
    for d, sg, w in ((2, 2.2, .16), (4, 3.5, .11), (8, 5, .085), (16, 7, .06)): q = cv2.resize(s, (W//d, H//d), interpolation=cv2.INTER_AREA); b = b + cv2.resize(cv2.GaussianBlur(q, (0, 0), sg), (W, H))*w
    q = np.clip(cv2.resize(s, (W//8, H//4), interpolation=cv2.INTER_AREA)-.9, 0, 8); st = cv2.resize(cv2.GaussianBlur(q, (0, 0), sigmaX=34, sigmaY=.8), (W, H)).mean(2, keepdims=True)
    img = (img*.80 + b*np.float32([1.12, .98, .92]) + st*np.float32([.25, .5, 1.])*1.1)*VIG
    img[..., 0] = cv2.warpAffine(img[..., 0], np.float32([[1.0012, 0, -W*.0006], [0, 1.0012, -H*.0006]]), (W, H)); img[..., 2] = cv2.warpAffine(img[..., 2], np.float32([[.9988, 0, W*.0006], [0, .9988, H*.0006]]), (W, H), borderMode=cv2.BORDER_REPLICATE)
    x = img*1.25; m = x.max(2, keepdims=True); x = x + .06*np.maximum(m-1, 0)          # hot cores roll to white like film
    x = np.clip(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14), 0, 1)**(1/2.2)
    g = GR[fr % 8]; a, c = (fr*37) % 64, (fr*53) % 64; x = x + g[a:a+H, c:c+W, None]*(.010+.018*np.sqrt(np.clip(x.mean(2, keepdims=True), 0, 1)))
    return x + np.float32([.004, .006, .010])

CUTS = [(0, 20.7, s_sea), (20.4, 43.6, s_dive), (43.3, 66.9, s_globe), (66.3, 83.4, s_runes), (82.8, BLACK, s_under), (RISE, CUT, s_rise)]
def render(fr):
    t = fr/FPS; img = np.zeros((H, W, 3), "f4"); rays = None; cm = None
    for a, b, fn in CUTS:
        if not a <= t < b: continue
        w = (ss(a, a+.6, t) if a not in (0, RISE) else 1)*(1-ss(b-.6, b, t) if b not in (BLACK, CUT) else 1); L, cam, zf, ap, zref, r = fn(t); c0, c1 = cam(t), cam(t+.5/FPS); lay = np.zeros_like(img)
        for j, (P, C, *solid) in enumerate(L):
            P, C = np.ascontiguousarray(P, "f4"), np.ascontiguousarray(C, "f4"); lens_ = (*c0, *c1, float(zf), float(ap), float(zref))
            if solid: m = np.zeros((H, W, 3), "f4"); splat(m, P, np.ones_like(C), *lens_, fr); lay *= np.exp(-m*solid[0])   # opaque: hides what is behind it
            splat(lay, P, C, *lens_, fr*31+j)
        img += lay*w; x, y, z = project(c0, r[0]); rays = (x, y, r[1]*w) if z > 0 else rays; cm = c0
    ov = np.zeros_like(img); overlay(ov, t, cm)
    x = lens(img, ov, t, fr, rays); x = x*ss(0, 1.2, t)*(1-ss(END-.5, END, t)); f = np.zeros((H+2*BAR, W, 3), "u1"); f[BAR:BAR+H] = (np.clip(x, 0, 1)*255+rng.random((H, W, 1))).clip(0, 255).astype("u1"); return f
def chunk(a):
    c, d = a; p = f"{d}/{c:04d}.mp4"
    if os.path.exists(p): return
    e = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H+2*BAR}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-vf", "scale=out_color_matrix=bt709", "-f", "mp4", p+".tmp"], stdin=subprocess.PIPE)
    for fr in range(c*24, min((c+1)*24, int(END*FPS))): e.stdin.write(render(fr).tobytes())
    e.stdin.close(); assert e.wait() == 0; os.rename(p+".tmp", p); print(c, flush=True)
if __name__ == "__main__":
    assert 509*503*3301 == 845145127 and 2014+len(YEARS) == 2027 and all(2027 % i for i in range(2, 46))   # the film's arithmetic
    if sys.argv[1] == "still": Image.fromarray(render(int(float(sys.argv[2])*FPS))).save(sys.argv[3])
    else:
        import multiprocessing as mp
        os.makedirs(sys.argv[2], exist_ok=True); render(0)
        with mp.get_context("fork").Pool(4) as p: list(p.imap_unordered(chunk, [(c, sys.argv[2]) for c in range(int(np.ceil(END*FPS/24)))], 1))

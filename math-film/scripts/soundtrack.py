#!/usr/bin/env python3
"""Original soundtrack for the film, synthesised from scratch (numpy only).

120 BPM, 30 s. One beat = 0.5 s = 30 video frames, so every hit below sits on
the same grid as the picture: scene cuts on bar lines, a pluck for each
Fibonacci square, a bell for each of Euler's five constants, the drop on the
title. Writes public/audio/soundtrack.wav (48 kHz, 16-bit stereo).
"""
import pathlib
import wave

import numpy as np

SR = 48000
SPB = 0.5  # seconds per beat at 120 BPM
N = SR * 30
rng = np.random.default_rng(3)
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "audio" / "soundtrack.wav"


def secs(d):
    return np.arange(int(SR * d)) / SR


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def spectral(x, gain):
    """zero-phase FFT filter; gain(f) is the magnitude response"""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * gain(np.maximum(f, 1e-3)), len(x))


def lowpass(x, fc):
    return spectral(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** 8))


def highpass(x, fc):
    return spectral(x, lambda f: 1 / np.sqrt(1 + (fc / f) ** 8))


def sweep(x, f0, f1):
    """one-pole lowpass whose cutoff glides from f0 to f1 (risers, whooshes)"""
    a = np.exp(-2 * np.pi * f0 * (f1 / f0) ** (np.arange(len(x)) / len(x)) / SR)
    y = np.empty(len(x))
    s = 0.0
    for i in range(len(x)):
        s = a[i] * s + (1 - a[i]) * x[i]
        y[i] = s
    return y


def noise(d):
    return rng.standard_normal(int(SR * d))


# ---------------------------------------------------------------- instruments
def kick(soft=False):
    t = secs(0.5)
    body = np.sin(2 * np.pi * np.cumsum(45 + 120 * np.exp(-t * 30)) / SR) * np.exp(-t * 6.5)
    click = lowpass(noise(0.5) * np.exp(-t * 400), 4000) * 0.5
    k = np.tanh(2.2 * (body + click)) * 0.9
    return lowpass(k, 300) if soft else k


def clap():
    t = secs(0.35)
    e = sum(np.exp(-np.clip(t - o, 0, None) * 180) * (t >= o) for o in (0, 0.011, 0.022))
    e = e + 0.6 * np.exp(-t * 16) * (t >= 0.03)
    return spectral(noise(0.35) * e, lambda f: 1 / np.sqrt(1 + (f / 5000) ** 6) / np.sqrt(1 + (900 / f) ** 6))


def hat(decay=60, d=0.1):
    return highpass(noise(d), 7000) * np.exp(-secs(d) * decay) * 0.5


def bass(midi, d=0.24):
    t = secs(d)
    f = hz(midi)
    saw = 2 * ((f * t) % 1) - 1
    e = np.minimum(1, t / 0.004) * np.exp(-t * 6)
    return np.tanh(1.6 * (np.sin(2 * np.pi * f * t) + 0.6 * lowpass(saw, 1400)) * e) * 0.7


def pad(chord, d, att=0.35, rel=0.8):
    t = secs(d + rel)
    out = np.zeros((2, len(t)))
    for m in chord:
        for det, p in ((-0.12, -0.7), (0.0, 0.0), (0.12, 0.7)):
            f = hz(m) * 2 ** (det / 12)
            saw = 2 * ((f * t + rng.random()) % 1) - 1
            out += np.outer(pan_gains(p), saw)
    e = np.minimum(1, t / att) * np.where(t > d, np.exp(-(t - d) * 4 / rel), 1)
    return np.vstack([lowpass(c, 1900) for c in out]) * e * 0.09


def pluck(midi, d=1.0):
    t = secs(d)
    f = hz(midi)
    s = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (4 + 3.2 * k)) / k for k in range(1, 12) if f * k < 16000)
    return s * np.minimum(1, t / 0.002) * 0.45


def bell(midi, d=2.6):
    t = secs(d)
    f = hz(midi)
    parts = ((1, 1.0, 1.4), (2.76, 0.42, 3.0), (5.4, 0.22, 6.0), (8.93, 0.1, 9.0))
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in parts if f * r < 18000) * np.minimum(1, t / 0.001) * 0.4


def whoosh(d=0.45):
    t = secs(d)
    n = noise(d)
    y = sweep(n, 400, 9000) - 0.6 * sweep(n, 150, 2500)
    return y * (t / d) ** 2.2 * np.minimum(1, (d - t) / 0.008) * 0.9


def riser(d):
    t = secs(d)
    tone = np.sin(2 * np.pi * np.cumsum(220 * 4 ** (t / d)) / SR) * 0.22 * (t / d) ** 2
    return (sweep(noise(d), 200, 12000) * 0.7 * (t / d) ** 1.5 + tone) * np.minimum(1, (d - t) / 0.005)


def revcym(d):
    t = secs(d)
    return highpass(noise(d), 4000) * (np.exp(t / d * 5) - 1) / (np.e ** 5 - 1) * np.minimum(1, (d - t) / 0.004) * 0.5


def impact(size=1.0, d=3.0):
    t = secs(d)
    boom = np.sin(2 * np.pi * np.cumsum(30 + 60 * np.exp(-t * 8)) / SR) * np.exp(-t * 2.0)
    body = lowpass(noise(d), 2500) * np.exp(-t * 10) * 0.6
    crash = highpass(noise(d), 5000) * np.exp(-t * 1.6) * 0.2
    return (np.tanh(1.8 * (boom + body)) * 0.9 + crash) * size


def tick():
    t = secs(0.05)
    return np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 120) * 0.3


# ---------------------------------------------------------------- mixing desk
def pan_gains(p):
    a = (p + 1) * np.pi / 4
    return np.array([np.cos(a), np.sin(a)])


BUS = {k: np.zeros((2, N)) for k in ("drums", "music", "fx")}
SEND = np.zeros((2, N))
KICKS = []


def place(bus, sig, beat, gain=1.0, pan=0.0, rev=0.0):
    st = np.outer(pan_gains(pan), sig) if sig.ndim == 1 else sig.copy()
    k = min(st.shape[1], SR // 100)
    st[:, -k:] *= np.linspace(1, 0, k)  # 10 ms release so no one-shot ends in a click
    i = int(round(beat * SPB * SR))
    n = min(st.shape[1], N - i)
    if n <= 0:
        return
    BUS[bus][:, i:i + n] += st[:, :n] * gain
    if rev:
        SEND[:, i:i + n] += st[:, :n] * gain * rev


def hit_kick(b, gain=1.0, soft=False):
    place("drums", kick(soft), b, gain)
    if not soft:
        KICKS.append(b)


AM7, FMAJ7, CMAJ7, G6 = [57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 71], [55, 59, 62, 64]
PROG = [(AM7, 33), (FMAJ7, 29), (CMAJ7, 36), (G6, 31)]

# bars 1-2 (beats 0-8): a point of light, "1" on beat 2, a pluck per Fibonacci square
place("music", pad([57, 60, 64, 71], 4.2, att=1.6), 0, 0.8, rev=0.4)
place("fx", bell(88), 0, 0.22, 0.3, rev=0.8)
for b in range(4):
    place("drums", tick(), b, 0.5, 0.2 * (-1) ** b, rev=0.3)
place("fx", bell(69), 2, 0.5, rev=0.6)
place("drums", kick(soft=True), 2, 0.6)
for k, m in enumerate([69, 72, 74, 76, 79, 81, 84, 88]):
    place("music", pluck(m), 4 + k / 2, 0.55, -0.5 + k / 7, rev=0.5)
for b in (4, 5, 6, 7):
    hit_kick(b, 0.55, soft=True)
place("fx", revcym(1.0), 6, 0.6)

# bars 3-10 (beats 8-40): the groove, one scene per bar, Am-F-C-G twice
place("fx", impact(0.55), 8, 1.0, rev=0.3)
for bar in range(8):
    b0 = 8 + 4 * bar
    chord, root = PROG[bar % 4]
    place("music", pad(chord, 2.0), b0, 1.0, rev=0.35)
    if bar >= 2:  # from bar 5 an arpeggio climbs through each chord, in sixteenths for bars 9-10
        step = 0.25 if bar >= 6 else 0.5
        for k in range(int(4 / step)):
            m = chord[k % 4] + 12 * (1 + (k // 4) % 2 if step < 0.5 else 1)
            place("music", pluck(m, 0.6), b0 + k * step, 0.16, 0.45 * (-1) ** k, rev=0.35)
    for q in range(4):
        b = b0 + q
        hit_kick(b, 0.85)
        if q in (1, 3):
            place("drums", clap(), b, 0.55, rev=0.25)
        place("drums", hat(), b + 0.5, 0.2, 0.3)
        place("music", bass(root), b + 0.5, 0.8)
        place("music", bass(root + 12, 0.12), b + 0.75, 0.25)
        if bar >= 6:  # bars 9-10: sixteenths for the fractal zoom
            place("drums", hat(90, 0.06), b + 0.25, 0.09, -0.3)
            place("drums", hat(90, 0.06), b + 0.75, 0.09, -0.3)
    place("drums", hat(9, 0.5), b0 + 3.5, 0.1, 0.2)
for b in (12, 16, 20, 24, 28, 32, 40):  # whoosh into every cut
    place("fx", whoosh(), b - 0.9, 0.3, 0.4 * (-1) ** b)
for k, m in enumerate([76, 81, 84]):  # a², b², c²
    place("music", pluck(m), 8.5 + k / 2, 0.5, 0.3, rev=0.5)
place("fx", bell(91, 1.5), 11.5, 0.2, 0.4, rev=0.7)  # the proof lands
for k, m in enumerate([72, 76, 79, 84]):  # Riemann sums halve
    place("music", pluck(m), 17.5 + k / 2, 0.5, -0.3, rev=0.5)

# bar 11 (beats 40-44): montage, the build
place("music", pad(FMAJ7, 1.0), 40, 0.8, rev=0.3)
place("music", pad([55, 59, 62, 67], 1.0, rel=0.2), 42, 0.9, rev=0.3)
for k in range(8):
    b = 40 + k / 2
    if k % 2 == 0:
        hit_kick(b)
    place("drums", clap(), b, 0.35 + 0.08 * k, rev=0.3)
    place("music", bass(29 if k < 4 else 31), b, 0.7)
for k in range(4):
    place("drums", clap(), 43.25 + k / 4, 0.5 + 0.1 * k, rev=0.3)
place("fx", riser(2.0), 40, 0.4)

# bars 12-13 (beats 44-52): breakdown, e · i · π · 1 · 0, then the lock on beat 49
place("music", pad(FMAJ7, 2.0, att=0.6), 44, 0.7, rev=0.5)
place("music", pad([55, 60, 62, 67], 1.0), 48, 0.7, rev=0.5)
place("music", pad([55, 59, 62, 67], 1.0, rel=0.2), 50, 0.8, rev=0.5)
place("drums", kick(soft=True), 44, 0.8)
for k, m in enumerate([76, 79, 81, 84, 88]):
    place("fx", bell(m), 44 + k, 0.5, -0.4 + 0.2 * k, rev=0.6)
place("fx", whoosh(0.6), 49 - 1.2, 0.35)
place("fx", impact(0.45), 49, 0.8, rev=0.4)
for m in (84, 88, 91):
    place("fx", bell(m), 49, 0.22, rev=0.7)
place("fx", riser(1.0), 50, 0.35)
place("fx", revcym(1.0), 50, 0.7)

# bars 14-15 (beats 52-60): the drop on the title, then let it ring out
place("fx", impact(1.0, 4.0), 52, 1.0, rev=0.4)
hit_kick(52, 1.1)
place("music", pad([48, 55, 60, 64, 67, 74], 7.0, att=0.05, rel=1.0), 52, 1.1, rev=0.5)
place("music", np.tanh(np.sin(2 * np.pi * hz(36) * secs(7)) * 1.5) * np.exp(-secs(7) * 0.6) * 0.5, 52, 0.8)
for k, m in enumerate([84, 88, 91, 86, 84, 79, 76, 72]):
    place("music", pluck(m, 1.4), 52.5 + k / 2, 0.25, 0.5 * (-1) ** k, rev=0.7)
place("fx", bell(79), 54, 0.35, rev=0.8)  # the tagline

# ---------------------------------------------------------------- master
duck = np.ones(N)
seg = 1 - 0.55 * np.exp(-secs(0.4) / 0.11)
for b in KICKS:
    i = int(round(b * SPB * SR))
    n = min(len(seg), N - i)
    duck[i:i + n] = np.minimum(duck[i:i + n], seg[:n])

ir_t = secs(2.4)
ir = np.vstack([lowpass(rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 3.0), 6000) for _ in range(2)])
ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))  # unit energy: wet ≈ send level
size = 1 << int(np.ceil(np.log2(N + len(ir_t))))
wet = np.vstack([np.fft.irfft(np.fft.rfft(SEND[c], size) * np.fft.rfft(ir[c], size), size)[:N] for c in range(2)]) * 0.35

mix = BUS["drums"] + BUS["music"] * duck + BUS["fx"] + wet
mix = np.vstack([highpass(c, 25) for c in mix])
groove = mix[:, 4 * SR:20 * SR]
mix = np.tanh(mix * 0.22 / np.sqrt((groove ** 2).mean()))  # level the groove, round off the peaks
fade = np.ones(N)
fade[: SR // 200] = np.linspace(0, 1, SR // 200)
tail = secs(30)
fade *= np.clip((60 * SPB - tail) / (3 * SPB), 0, 1) ** 1.5  # fade over the last 3 beats, with the picture
mix *= fade * 0.95

assert mix.shape == (2, N) and np.isfinite(mix).all(), "soundtrack must be 30 s of finite stereo samples"
OUT.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(OUT), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype("<i2").tobytes())
print(f"wrote {OUT} ({N / SR:.1f} s, peak {np.abs(mix).max():.2f})")

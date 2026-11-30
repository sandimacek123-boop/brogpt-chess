"""Mix narration + rain + soft piano bed + sfx into out/audio.wav, then mux with the silent video.

usage: python3 audio.py
"""
import json, subprocess, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).parent
SR = 44100
tl = json.loads((ROOT / "timeline.json").read_text())
N = int((tl["duration"] + 0.5) * SR)
rng = np.random.default_rng(1)


def load(path):
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def add(buf, sig, t, gain=1.0):
    i = int(t * SR)
    sig = sig[: max(0, len(buf) - i)]
    buf[i:i + len(sig)] += sig * gain


def lowpass(x, a):  # one-pole, a in (0,1): smaller = darker
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc); y[i] = acc
    return y


vo = np.zeros(N, np.float32)
for line in tl["lines"]:
    add(vo, load(ROOT / line["wav"]), line["start"])
vo /= max(1e-6, np.abs(vo).max()) / 0.9

# rain: filtered noise with random droplet ticks, louder in outdoor shots
outdoor = {"streetWide", "streetFace", "busStopWide", "busStopClose", "kevinStreet"}
env = np.full(N, 0.25, np.float32)
for line in tl["lines"]:
    for s in line["shots"]:
        if s["n"] in outdoor:
            env[int(s["start"] * SR): int((s["start"] + s["dur"]) * SR)] = 1.0
env = np.convolve(env, np.ones(SR // 5) / (SR // 5), mode="same")
noise = rng.standard_normal(N).astype(np.float32)
rain = noise - lowpass(noise, 0.08)  # high-passed hiss
rain = lowpass(rain, 0.35) * 0.06
ticks = np.zeros(N, np.float32); ticks[rng.integers(0, N, 2500)] = rng.uniform(0.2, 1, 2500)
rain += np.convolve(ticks, np.exp(-np.arange(200) / 25), mode="same") * rng.standard_normal(N) * 0.03
rain *= env

# piano-ish bed: Am F C G, then lifts to C G Am F after the turn
def note(f, dur, amp):
    t = np.arange(int(dur * SR)) / SR
    tone = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.6 for k in (1, 2, 3, 4))
    return (tone * np.exp(-t * 2.2) * np.minimum(1, t * 200) * amp).astype(np.float32)

hz = lambda m: 440 * 2 ** ((m - 69) / 12)
sad = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
hope = [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]]
turn = next(l["start"] for l in tl["lines"] if l["vo"].startswith("So Kevin"))
music = np.zeros(N, np.float32)
bar, t, k = 2.4, 0.4, 0
while t < tl["duration"]:
    chord = (hope if t >= turn else sad)[k % 4]
    add(music, note(hz(chord[0] - 12), bar * 1.4, 0.35), t)
    for j, m in enumerate([chord[0], chord[1], chord[2], chord[1]]):
        add(music, note(hz(m + 12), 1.2, 0.18), t + j * bar / 4)
    t += bar; k += 1
music = music / max(1e-6, np.abs(music).max()) * 0.13

# sfx
def whoosh():
    n = int(0.35 * SR); x = rng.standard_normal(n).astype(np.float32)
    x = lowpass(x, 0.25) * np.sin(np.linspace(0, np.pi, n)) ** 2
    return x * 0.5
def ding():
    t = np.arange(int(0.8 * SR)) / SR
    return ((np.sin(2 * np.pi * 1568 * t) + 0.5 * np.sin(2 * np.pi * 2349 * t)) * np.exp(-t * 6) * 0.22).astype(np.float32)
def bonk():
    t = np.arange(int(0.25 * SR)) / SR
    f = 380 * np.exp(-t * 9)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14) * 0.7).astype(np.float32)
SFX = {"bonk": bonk()}
fx = np.zeros(N, np.float32)
for line in tl["lines"]:
    for s in line["shots"]:
        if "card" in s:
            add(fx, whoosh(), s["start"] + s["dur"] * 0.03)
            add(fx, ding(), s["start"] + s["dur"] * 0.34)
        for name, frac in s.get("sfx", []):
            add(fx, SFX[name], s["start"] + s["dur"] * frac)

# duck music + rain under the voice
voice_env = np.convolve(np.abs(vo), np.ones(SR // 10) / (SR // 10), mode="same")
duck = 1 - 0.45 * np.clip(voice_env / 0.05, 0, 1)
mix = vo + (music + rain) * duck + fx
fade = int(0.8 * SR); mix[-fade:] *= np.linspace(1, 0, fade)
mix = np.clip(mix / max(1.0, np.abs(mix).max() / 0.95), -1, 1)

out = ROOT / "out" / "audio.wav"
with wave.open(str(out), "w") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(ROOT / "out/video_silent.mp4"), "-i", str(out),
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", str(ROOT / "out/history-prime-town.mp4")], check=True)
print("wrote out/history-prime-town.mp4")

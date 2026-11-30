"""Narrate each script line with Piper (local TTS) and write timeline.json.

usage: python3 tts.py <path/to/voice.onnx>
"""
import json, subprocess, sys, wave
from pathlib import Path

ROOT = Path(__file__).parent
VOICE = sys.argv[1]
FPS = 30
LEAD = 0.4  # silence before the first line

out = ROOT / "out" / "vo"
out.mkdir(parents=True, exist_ok=True)
script = json.loads((ROOT / "script.json").read_text())

t = LEAD
lines = []
for i, line in enumerate(script):
    wav = out / f"line{i:02d}.wav"
    subprocess.run([sys.executable, "-m", "piper", "-m", VOICE, "-f", str(wav), "--length-scale", "1.08"],
                   input=line["vo"].encode(), check=True, capture_output=True)
    with wave.open(str(wav)) as w:
        vo = w.getnframes() / w.getframerate()
    dur = vo + line["pad"]
    total_w = sum(s["w"] for s in line["shots"])
    s0, shots = t, []
    for s in line["shots"]:
        d = dur * s["w"] / total_w
        shots.append({**s, "start": round(s0, 4), "dur": round(d, 4)})
        s0 += d
    lines.append({"vo": line["vo"], "wav": str(wav.relative_to(ROOT)), "start": round(t, 4), "voDur": round(vo, 4), "dur": round(dur, 4), "shots": shots})
    t += dur

timeline = {"fps": FPS, "duration": round(t, 4), "frames": int(round(t * FPS)), "lines": lines}
(ROOT / "timeline.json").write_text(json.dumps(timeline, indent=1))
print(f"{len(lines)} lines, {t:.2f}s, {timeline['frames']} frames")

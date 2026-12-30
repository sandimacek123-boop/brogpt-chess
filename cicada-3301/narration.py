"""Record the narration. Usage: narration.py <kokoro.onnx> <voices.bin> <outdir>"""
import json, os, sys
import numpy as np, soundfile as sf


LINES = {
    "a1": "January fourth, twenty twelve.",
    "a2": "A message appears on the internet.",
    "a3": "No name. No face. Only a signature.",
    "a4": "Three, three, oh, one.",
    "b1": "It was searching for brilliant minds. And it had hidden something... inside the picture.",
    "b2": "Behind the image, a cipher.",
    "b3": "Behind the cipher, a book.",
    "b4": "Behind the book, a phone number.",
    "b5": "And behind the number... primes.",
    "c1": "Then, it stepped out of the screen.",
    "c2": "Fourteen coordinates. Scattered across the Earth.",
    "c3": "And at the places they marked, a sheet of paper. A code. And a cicada.",
    "c4": "Someone had been there.",
    "d1": "In twenty fourteen, it left behind a book, written in runes.",
    "d2": "Most of it has never been read.",
    "d3": "And then... silence.",
    "e1": "But there is something you should know, about cicadas.",
    "e2": "Some of them wait, buried in the dark, for exactly thirteen years.",
    "e3": "And then, all at once... they rise.",
    "e4": "The last puzzle began in January, twenty fourteen.",
    "e5": "Count.",
}
if __name__ == "__main__":
    from kokoro_onnx import Kokoro
    model, voices, out = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    k = Kokoro(model, voices)
    v = 0.65 * k.get_voice_style("bm_george") + 0.35 * k.get_voice_style("am_onyx")
    dur = {}
    for key, text in LINES.items():
        a, sr = k.create(text, voice=v, speed=0.86, lang="en-gb")
        on = np.flatnonzero(np.abs(a) > 0.01)
        a = a[max(0, on[0] - 600): on[-1] + 2400]
        sf.write(f"{out}/{key}.wav", a, sr)
        dur[key] = round(len(a) / sr, 2)
    json.dump(dur, open(f"{out}/durations.json", "w"))
    print(dur, sum(dur.values()))

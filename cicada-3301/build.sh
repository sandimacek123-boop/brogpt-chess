#!/usr/bin/env bash
# Full build: narration -> score -> picture -> mux. Everything downloaded or intermediate goes to $1.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p "$1" out; B=$(realpath "$1"); export ASSETS=$B/npm
command -v fluidsynth ffmpeg >/dev/null || { echo "need: apt-get install fluidsynth fluid-soundfont-gm ffmpeg"; exit 1; }
[ -d "$B/v" ] || { python3 -m venv "$B/v"; "$B/v/bin/pip" -q install numpy scipy pillow numba fonttools brotli soundfile opencv-python-headless kokoro-onnx; }
[ -d "$ASSETS" ] || npm i --prefix "$ASSETS" --silent world-atlas@2.0.2 @fontsource/{noto-sans-runic,cormorant-garamond,cinzel}
for f in kokoro-v1.0.onnx voices-v1.0.bin; do [ -f "$B/$f" ] || { curl -fL -o "$B/$f.part" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; mv "$B/$f.part" "$B/$f"; }; done
PY=$B/v/bin/python
$PY narration.py "$B/kokoro-v1.0.onnx" "$B/voices-v1.0.bin" "$B/vo"
$PY score.py /usr/share/sounds/sf2/FluidR3_GM.sf2 "$B/vo" "$B/mix.wav"
$PY film.py render "$B/seg"     # resumable; delete seg/ after editing film.py
$PY captions.py "$B/vo" out/cicada-3301.srt
for f in "$B"/seg/*.mp4; do echo "file '$f'"; done > "$B/list.txt"
# two passes at 5.2 Mb/s keep the grain and stay under GitHub's 100 MB file limit
V=(-c:v libx264 -preset slow -b:v 5200k -maxrate 14M -bufsize 28M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -passlogfile "$B/x264")
ffmpeg -y -loglevel error -f concat -safe 0 -i "$B/list.txt" "${V[@]}" -pass 1 -an -f null -
ffmpeg -y -loglevel error -f concat -safe 0 -i "$B/list.txt" -i "$B/mix.wav" -i out/cicada-3301.srt -map 0:v -map 1:a -map 2:s "${V[@]}" -pass 2 \
  -c:a aac -b:a 256k -c:s mov_text -metadata:s:s:0 language=eng -movflags +faststart out/CICADA_3301.mp4

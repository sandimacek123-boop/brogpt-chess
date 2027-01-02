#!/usr/bin/env bash
# build.sh REFERENCE.mp4 GOLD_SCREENSHOT.png MYSTERY_SCREENSHOT.png
set -euo pipefail
V=$(realpath "$1") G=$(realpath "$2") M=$(realpath "$3"); cd "$(dirname "$0")"; mkdir -p ref assets models out sheets
[ -f ref/1136.png ] || ffmpeg -v error -i "$V" -fps_mode passthrough -start_number 0 ref/%04d.png
if [ ! -f assets/gold_x4.png ]; then
  [ -f models/realesrgan-x4plus.bin ] || { curl -fsSLo models/r.zip https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-ubuntu.zip; unzip -qjo models/r.zip 'models/realesrgan-x4plus.*' -d models; }
  python3 src/upscale.py "$G" "$M"
fi
python3 src/gold_asset.py; python3 src/myst_asset.py
for l in A1 A2 A3 A4 D D1 D2 E F G H1 H2 I J K; do [ -f tracks/$l.npz ] || python3 src/track.py $l; done   # delete a .npz to re-solve it
[ -f tracks/E_stab.npy ] || python3 src/stabilise_e.py
python3 src/comp.py out 2 0-1136
./encode.sh "$V"

#!/usr/bin/env bash
# encode.sh REFERENCE.mp4 : out/*.png -> final.mp4 (audio stream-copied) + side_by_side.mp4, then verify
set -euo pipefail
V=$(realpath "$1"); cd "$(dirname "$0")"
TAG="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -pix_fmt yuv420p -movflags +faststart"
# 0.016016 s: the reference's own video start offset, kept for identical A/V sync
ffmpeg -y -v error -itsoffset 0.016016 -framerate 60 -i out/%04d.png -i "$V" -map 0:v -map 1:a -c:a copy -fps_mode passthrough \
  -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p -c:v libx264 -preset medium -crf 14 $TAG final.mp4
F=/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf; L="fontfile=$F:fontsize=26:fontcolor=white:y=12"
ffmpeg -y -v error -i "$V" -i final.mp4 -map '[v]' -map 1:a -c:a copy -fps_mode passthrough -filter_complex \
  "[0:v]scale=960:960:flags=lanczos,setsar=1[a];[1:v]scale=960:960:flags=lanczos,setsar=1[b];[a][b]hstack,pad=1920:1008:0:48:black,drawtext=$L:x=480-tw/2:text=ORIGINAL,drawtext=$L:x=1440-tw/2:text=REMAKE,drawtext=$L:x=960-tw/2:text='%{n}'[v]" \
  -c:v libx264 -preset medium -crf 17 $TAG side_by_side.mp4
python3 src/verify.py "$V" final.mp4

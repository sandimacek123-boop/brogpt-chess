#!/bin/sh
# full/*.png + the untouched sound of in.mp4 -> final.mp4, plus side_by_side.mp4 (original left, new right)
set -e
C="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart"
ffmpeg -y -v error -framerate 60 -i full/%04d.png -i in.mp4 -map 0:v -map 1:a -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset medium -crf 16 -maxrate 15M -bufsize 30M $C -c:a copy final.mp4
ffmpeg -y -v error -i in.mp4 -i final.mp4 -filter_complex "[0:v]fps=60,scale=1080:1080:flags=lanczos[a];[a][1:v]hstack,format=yuv420p" -map 1:a -c:v libx264 -preset veryfast -crf 20 $C -c:a copy side_by_side.mp4

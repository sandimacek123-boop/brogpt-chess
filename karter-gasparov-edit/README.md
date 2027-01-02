# Karter Gasparov edit

Rebuilds a 25 s chess fan edit from layers: every head keeps its outline but is filled with one picture, the suits stay,
all lettering reads "karter gasparov". Output is 1080x1080, 60 fps, 1508 frames. No media is in this repository.

Put `in.mp4` (the original edit) and `cat.png` (the head picture) in this folder, plus `models/isnet.onnx` and
`models/resr/models/realesrgan-x4plus.*`, then:

```sh
mkdir -p ref assets tracks
ffmpeg -i in.mp4 -start_number 0 ref/%04d.png
ffmpeg -i in.mp4 -ar 48000 -ac 2 song.wav
python src/matte.py                                  # person mattes
python src/upscale.py S1 S2 S3 S4 S5 S6 S7 cat       # 4x plates
python src/track.py                                  # original camera -> tracks/cam.npz (already included)
python src/layers.py S1 S2 S3 S4 S5 S6 S7            # suit / head / wall layers
python src/paper.py                                  # newspapers
python src/render.py full 0-1507                     # about 11 minutes on 4 cores
python src/sfx.py                                    # synthesised effects + song -> mix.wav
sh encode.sh && python check.py
```

- `src/shapes.py`: traced head outlines. To use another picture, replace `cat.png`, move the two eye points in `layers.py` (`eyes`), and rerun from `upscale.py cat`.
- `src/render.py`: scenes, camera and effects. `python src/render.py test 300 926` renders single frames.
- `src/sfx.py`: one line per sound cue, timed in original frames (30 per second).

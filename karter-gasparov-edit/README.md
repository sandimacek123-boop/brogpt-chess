# Karter Gasparov edit

Rebuilds a 25 s chess fan edit from layers: every head keeps its outline but is filled with one picture, the suits stay,
all lettering reads "karter gasparov". Cuts, camera, outline, wipe and flash follow the original; no extra effects, and the
original sound is copied untouched. Output is 1080x1080, 60 fps, 1508 frames. No media is in this repository.

Put `in.mp4` (the original edit) and `cat.png` (the head picture) in this folder, plus `models/isnet.onnx` and
`models/resr/models/realesrgan-x4plus.*`, then:

```sh
mkdir -p ref assets tracks
ffmpeg -i in.mp4 -start_number 0 ref/%04d.png
python src/matte.py                                  # person mattes
python src/upscale.py S1 S2 S3 S4 S5 S6 S7 cat       # 4x plates
python src/track.py && python src/track_s5.py        # original camera -> tracks/cam.npz (already included)
python src/layers.py S1 S2 S3 S4 S5 S6 S7            # suit / head / wall layers
python src/paper.py                                  # newspapers
python src/render.py full 0-1507                     # several minutes on 4 cores
sh encode.sh && python check.py
```

- `src/shapes.py`: traced head outlines. To use another picture, replace `cat.png` and rerun from `upscale.py cat`.
- `src/render.py`: scenes and camera. `python src/render.py test 300 926` renders single frames.

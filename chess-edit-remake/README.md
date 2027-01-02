# Chess edit remake

Rebuilds a 720x720 / 60 fps / 1137-frame edit at 1440x1440 with both people replaced:
the capped player by the golden character, the opponent by the question-mark character.

It is a **tracked composite**, not a from-scratch scene: the original frames are the plates (Lanczos 2x), so
camera, timing, captions and overlays are the original's. The characters, hands and everything uncovered behind
them are new layers that follow per-frame tracks, with matched motion blur, fades, outlines and occlusion.

## Run

    pip install -r requirements.txt          # also needs ffmpeg and the Liberation fonts
    ./build.sh REFERENCE.mp4 GOLD_SCREENSHOT.png MYSTERY_SCREENSHOT.png

Writes `final.mp4`, `side_by_side.mp4` and `compare.csv`. The media is not in this repository because it is public.

| File | Does |
|---|---|
| `src/upscale.py` | crops the art out of the phone screenshots, upscales the heads 4x |
| `src/gold_asset.py` | golden head matte + the gold colour ramp |
| `src/myst_asset.py` | question-mark head, redrawn at high resolution |
| `src/track.py LAYER` | head-locked motion + blur solve; results are in `tracks/` |
| `src/stabilise_e.py` | stabilises the distorted closeup so its overlays can be separated |
| `src/comp.py OUT SCALE FRAMES` | the compositor |
| `src/verify.py REF NEW` | asserts size, fps, frame count, untouched audio and frame-by-frame timing |

## Edit

Everything visual is in `src/comp.py`. Each entry of `SHOT` / `MS` / `SE` is one shot, in 720 px coordinates of that
shot's key frame: `K=place(neck, scale, rot=…)` positions the head, `old` is the area removed, `hand` / `tint` turn
gold, `occ` stays in front, `outline` is the white cut-out stroke, `light` the shading direction.
Preview a few frames with `python3 src/comp.py prev 1 400-420:5`, then render with scale 2 and run `./encode.sh REFERENCE.mp4`.

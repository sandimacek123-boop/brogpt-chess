# history-prime-town

"In this town" story short (vertical 1080x1920, 30fps, ~46s): every name becomes its history prime.
Alexander → Alexander the Great, Albert → Albert Einstein ... and then Kevin shows up.

Final video: `out/history-prime-town.mp4`

## Rebuild
1. `npm install`
2. `python3 tts.py <piper-voice.onnx>` — narration with [Piper](https://github.com/rhasspy/piper) (`pip install piper-tts`, voice used: `en_US-ryan-high`), writes `timeline.json`
3. `node render.mjs` — three.js scene (`scene.js`) rendered in headless Chromium → `out/video_silent.mp4`
   (`node render.mjs --stills 4.5,12` for quick preview frames)
4. `python3 audio.py` — narration + rain + piano bed + sfx, muxed → `out/history-prime-town.mp4`

Edit `script.json` to change lines, shots or name cards.

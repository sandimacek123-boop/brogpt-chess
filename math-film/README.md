# Mathematics. — a 30-second film

All of mathematics in 30 seconds, in an Apple-keynote style: pure black, Inter Display type, gradient glows, and every cut on the beat. 1920×1080, 60 fps, exactly 1800 frames, with an original soundtrack.

**Final export:** `out/Mathematics_30s.mp4` (H.264 + AAC).

## Timeline

The film and the music share one grid: 120 BPM, so 1 beat = 0.5 s = 30 frames, and every scene starts on a bar line.

| Time | Scene | What happens |
| --- | --- | --- |
| 0–4 s | One | A point of light becomes **1**, the 1 becomes a square, and a Fibonacci square lands on every eighth note while the golden spiral draws through them. |
| 4–6 s | Geometry | A 3-4-5 triangle grows its squares, then the 9 + 16 cells fly into the 25-cell square: Pythagoras, proved on screen. |
| 6–8 s | Trigonometry | A point turns once a second and its height writes a sine wave. |
| 8–10 s | Calculus | A tangent rides the curve, then Riemann rectangles halve on each eighth note until they become the integral. |
| 10–12 s | Probability | A Galton board: 421 random balls build an exact bell curve. |
| 12–14 s | Number theory | Primes at (p, p radians), zooming out from single dots to spiral arms to rays. |
| 14–16 s | Topology | A glossy Möbius strip whose one edge is traced in light. |
| 16–20 s | Fractals | A 100,000× zoom into the Mandelbrot set, computed per frame in double precision, surging on each beat. |
| 20–22 s | Montage | Eight branches of maths, one per eighth note: the build. |
| 22–26 s | Euler | e, i, π, 1, 0 arrive one per beat, then lock into e^iπ + 1 = 0. |
| 26–30 s | Title | The drop: **Mathematics.** with a screen-edge glow, then "The language of the universe." |

## Run it

```bash
cd math-film
npm install
npm run studio       # scrub through it in Remotion Studio
npm run soundtrack   # optional: rebuild public/audio/soundtrack.wav (Python 3 + numpy)
npm run render       # → out/Mathematics_30s.mp4
npm run check        # verifies codec, size, 60 fps, 1800 frames and the soundtrack
```

Remotion downloads its own headless Chrome the first time. To use one you already have, set `REMOTION_BROWSER_EXECUTABLE` to its path.

## Layout

```
src/kit.ts           timing grid, easing, colours, Apple-style type + a tiny formula typesetter
src/scenes.ts        the eleven scenes, each a pure function of its frame
src/film.ts          timeline + push-through cross-fades
src/MathFilm.tsx     Remotion component (canvas + soundtrack)
scripts/soundtrack.py  the original music, synthesised from scratch on the same beat grid
public/fonts/        Inter Display (SIL Open Font License, see LICENSE-Inter.txt)
```

Apple-inspired design only: no Apple logos, names or assets are used. The music is synthesised by `scripts/soundtrack.py`, so there is nothing to license.

// The timeline: eleven scenes, every cut on a bar line of the 120 BPM grid,
// composited with Apple-style push-through cross-fades.
import {DURATION, H, W, clamp, inCubic, layer, lerp, outCubic, outQuint, prog, type Ctx} from './kit';
import {
  sceneCalculus, sceneEuler, sceneGeometry, sceneMandelbrot, sceneMobius, sceneMontage, sceneOne, scenePrimes,
  sceneProbability, sceneTitle, sceneTrig,
} from './scenes';

type Scene = {start: number; dur: number; draw: (ctx: Ctx, t: number) => void; cutIn?: boolean};

export const SCENES: Scene[] = [
  {start: 0, dur: 240, draw: sceneOne, cutIn: true}, //       0–4 s   one → golden spiral
  {start: 240, dur: 120, draw: sceneGeometry}, //              4–6 s
  {start: 360, dur: 120, draw: sceneTrig}, //                  6–8 s
  {start: 480, dur: 120, draw: sceneCalculus}, //              8–10 s
  {start: 600, dur: 120, draw: sceneProbability}, //          10–12 s
  {start: 720, dur: 120, draw: scenePrimes}, //               12–14 s
  {start: 840, dur: 120, draw: sceneMobius}, //               14–16 s
  {start: 960, dur: 240, draw: sceneMandelbrot}, //           16–20 s
  {start: 1200, dur: 120, draw: sceneMontage}, //             20–22 s  build
  {start: 1320, dur: 240, draw: sceneEuler, cutIn: true}, //  22–26 s  breakdown
  {start: 1560, dur: 240, draw: sceneTitle}, //               26–30 s  drop
];

export const drawFrame = (ctx: Ctx, frame: number) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  SCENES.forEach((s, i) => {
    const t = frame - s.start;
    const last = i === SCENES.length - 1;
    const cutOut = last || Boolean(SCENES[i + 1].cutIn);
    if (t < (s.cutIn ? 0 : -3) || t >= s.dur + (cutOut ? 0 : 3)) return;
    let alpha = 1;
    let blur = 0;
    let scale = 1 + 0.025 * clamp(t / s.dur);
    if (!s.cutIn && t < 12) {
      alpha *= outCubic(prog(t, -3, 8));
      scale *= lerp(0.93, 1, outQuint(prog(t, -3, 15)));
      blur = 12 * (1 - outCubic(prog(t, -3, 10)));
    }
    if (!cutOut && t > s.dur - 7) {
      const o = inCubic(prog(t, s.dur - 7, 10));
      alpha *= 1 - o;
      scale *= 1 + 0.1 * o;
      blur = Math.max(blur, 14 * o);
    }
    // the scene draws through its own transform, so type stays crisp while it moves
    const l = layer(i % 2);
    l.setTransform(scale, 0, 0, scale, (W / 2) * (1 - scale), (H / 2) * (1 - scale));
    s.draw(l, t);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (blur > 0.3) ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(l.canvas, 0, 0);
    ctx.restore();
  });
  const out = prog(frame, DURATION - 60, 59);
  if (out > 0) {
    ctx.fillStyle = `rgba(0,0,0,${out})`;
    ctx.fillRect(0, 0, W, H);
  }
};

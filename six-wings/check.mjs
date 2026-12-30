// node check.mjs   the promises of the film that can be checked by numbers; run after `npm run build`
import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import * as THREE from 'three';
import { END, T, playerPos, cameraAt, poseAt, wingGrow, landR, wallR, dusk, kneeling, leaves } from './src/timeline.js';

const cam = t => { const c = new THREE.PerspectiveCamera(50, 16 / 9, .3, 6000); cameraAt(t, c); return [...c.matrixWorld.elements, c.fov]; };
const near = (a, b, e, m) => a.forEach((x, i) => assert(Math.abs(x - b[i]) < e, `${m}: ${x} and ${b[i]}`));
// one shot without cuts: neither the camera nor the player ever jumps
let p = playerPos(0), c = cam(0); for (let t = 0; t <= END; t += 1 / 240) { const q = playerPos(t), d = cam(t); assert(q.distanceTo(p) < 1.6, `player jumps at ${t}`); assert(Math.hypot(d[12] - c[12], d[13] - c[13], d[14] - c[14]) < 6, `camera jumps at ${t}`); p = q; c = d; }
// it ends as it began
near(playerPos(0).toArray(), playerPos(18).toArray(), 1e-3, 'place'); near(cam(0), cam(18), 1e-3, 'camera'); near(poseAt(18, []).slice(3), poseAt(18.5, []).slice(3), .05, 'pose'); assert.equal(dusk(0), dusk(18));
// the exact instants
assert(playerPos(1.05).y < 2.4 && playerPos(1.15).y > 4, 'jump at 1.05'); assert.equal(wingGrow(3, 1.38), 0); for (let e = 0; e < 6; e++) assert(wingGrow(e, 1.6) === 1 && wingGrow(e, T.grow[e] - .01) === 0 && wingGrow(e, 11.65) === 1, `wing ${e}`);
assert(kneeling(4.15) === 1 && playerPos(4.15).y < 1.5, 'crash at 4.15');
// no land before the crash, every land reaches the horizon, and nothing of it is left at 15.6
for (let k = 0; k < 6; k++) assert(landR(k, 4.15) === 0 && landR(k, 5.8) > 5200, `land ${k}`); assert(wallR(14.2) === 0 && wallR(15.6) > 5200, 'wall'); assert(leaves(0, 0, 1, true) < 15.5, 'feathers');
// from 5.3 on the wheel is complete: all ground in the picture is land already
const eye = new THREE.PerspectiveCamera(50, 16 / 9, .3, 6000), ray = new THREE.Vector3();
for (let t = 5.3; t < 6.3; t += 1 / 30) { cameraAt(t, eye); eye.updateProjectionMatrix(); eye.updateMatrixWorld(); for (let x = -1; x <= 1; x += .1) for (let y = -1; y <= 1; y += .1) {
  ray.set(x, y, .5).unproject(eye).sub(eye.position); if (ray.y >= 0) continue; ray.multiplyScalar(-eye.position.y / ray.y).add(eye.position); const r = Math.hypot(ray.x, ray.z), k = Math.floor(((Math.atan2(ray.x, ray.z) / Math.PI * 180 + 360) % 360) / 60);
  assert(r > 5200 || landR(k, t) > r, `land ${k} is not finished at ${t.toFixed(2)}: ${Math.round(landR(k, t))} of ${Math.round(r)}`); } }
// the page draws without a complaint, and the last picture is the first one
const dir = mkdtempSync('frames-check-'); execFileSync('node', ['shot.mjs', dir, '320', '180', '0', '18.5'], { stdio: ['ignore', 'ignore', 'inherit'] });
const rgb = f => execFileSync('ffmpeg', ['-v', 'error', '-i', `${dir}/${f}.png`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), a = rgb('00.000'), b = rgb('18.500'); let off = 0; for (let i = 0; i < a.length; i++) off += Math.abs(a[i] - b[i]);
rmSync(dir, { recursive: true }); assert(off / a.length < .6, `first and last picture differ by ${off / a.length}`);
console.log('all good; first and last picture differ by', (off / a.length).toFixed(3), 'of 255');

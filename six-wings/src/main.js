import * as THREE from 'three';
import { U, makeNoise2, makeNoise3, clamp, bump } from './common.js';
import { END, T, cameraAt } from './timeline.js';
import { makePost } from './post.js';
import { makeStage } from './stage.js';
import { makePlayer, updatePlayer } from './player.js';
import { makeWings, bakePaths } from './wings.js';
import { makeLands } from './lands.js';
import { makePowers } from './powers.js';
import { makeFx } from './fx.js';

const canvas = document.getElementById('film'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
renderer.autoClear = false; renderer.info.autoReset = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const camera = new THREE.PerspectiveCamera(50, 16 / 9, .3, 6000), prevCam = camera.clone(); U.uProj.value.set(camera.near, camera.far);
const ups = [], ctx = { O: new THREE.Scene(), T: new THREE.Scene(), V: new THREE.Scene(), renderer, camera, on: f => ups.push(f) };
for (const k of 'OTV') ctx[k].matrixWorldAutoUpdate = false;
U.tN.value = makeNoise2(); U.tN3.value = makeNoise3();
const post = makePost(renderer), player = makePlayer(ctx.O);
makeStage(ctx);
ctx.on(t => updatePlayer(player, t));
bakePaths(); makeWings(ctx); makeLands(ctx); makePowers(ctx); makeFx(ctx);

/* the shadow of the player: only its outline seen from the sun */
const sun = new THREE.OrthographicCamera(-15, 15, 15, -15, 1, 120);
function shadow(t) {
  sun.position.copy(U.uPl.value).addScaledVector(U.uSunDir.value, 60); sun.lookAt(U.uPl.value); sun.updateMatrixWorld();
  U.uShadowM.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
  renderer.setRenderTarget(post.S); renderer.setClearColor(0, 0); renderer.clear(); if (t > 3 && t < 15) return;
  const hide = ctx.O.children.map(c => [c, c.visible]); for (const [c] of hide) c.visible = c.visible && (c === player.mesh || player.tails.includes(c) || !!c.userData.shadow);
  renderer.render(ctx.O, sun); for (const [c, v] of hide) c.visible = v;
}
export function render(t, w, h) {
  post.size(w, h); camera.aspect = prevCam.aspect = w / h;
  cameraAt(Math.max(0, t - 1 / 60), prevCam); cameraAt(t, camera);
  U.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h;
  for (const f of ups) f(t);
  for (const k of 'OTV') ctx[k].updateMatrixWorld();
  shadow(t);
  renderer.setRenderTarget(post.O); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(ctx.O, camera);
  if (ctx.V.children.some(c => c.visible)) { renderer.setRenderTarget(post.V); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(ctx.V, camera); ctx.vol.material.uniforms.a.value = post.V.texture; ctx.vol.visible = true; } else ctx.vol.visible = false;
  post.copy(); renderer.setRenderTarget(post.F); renderer.render(ctx.T, camera);
  const o = post.out.uniforms; o.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); o.prev.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
  o.flash.value = .7 * bump(4.135, 4.15, 4.155, 4.21, t) + .85 * bump(12.59, 12.6, 12.62, 12.67, t); o.expo.value = 1;
  post.finish(t);
}

/* ---------- the page: play, pause, scrub, fullscreen ---------- */
const $ = id => document.getElementById(id), bar = $('bar'), btn = $('play');
let t = 0, playing = false, last = 0, scale = 1, avg = 16, lastDrawn = -1, size = '';
const fit = () => { const w = innerWidth, h = innerHeight, k = Math.min(w / 16, h / 9); return [Math.round(k * 16), Math.round(k * 9)]; };
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(100, now - last); last = now;
  if (playing) { t += dt / 1000; if (t >= END) { t = END; toggle(false); } avg += (dt - avg) * .06; if (avg > 21 && scale > .45) { scale *= .92; avg = 17; } else if (avg < 14.5 && scale < 1) { scale = Math.min(1, scale * 1.02); } }
  const [cw, ch] = fit(), base = Math.min(devicePixelRatio || 1, 1920 / cw, 1.5), k = playing ? scale * base : base, w = Math.max(320, Math.round(cw * k / 8) * 8), h = Math.round(w * 9 / 16);
  const key = `${w}x${h}`; if (key !== size) { size = key; renderer.setSize(w, h, false); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; lastDrawn = -1; }
  if (lastDrawn !== t) { render(t, w, h); lastDrawn = t; if (document.activeElement !== bar || playing) bar.value = t; }
}
function toggle(p) { if (p && t >= END) t = 0; playing = p; document.body.classList.toggle('playing', p); btn.setAttribute('aria-label', p ? 'Pause' : 'Play'); last = performance.now(); }
btn.onclick = () => toggle(!playing); canvas.onclick = () => toggle(!playing);
bar.max = END; bar.oninput = () => { toggle(false); t = +bar.value; };
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); toggle(!playing); } else if (e.code === 'KeyF') $('full').click(); else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { if (document.activeElement === bar) return; toggle(false); t = clamp(t + (e.code === 'ArrowRight' ? 1 : -1) / 30, 0, END); } });
let idle; addEventListener('pointermove', () => { document.body.classList.add('move'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.remove('move'), 1600); });

window.film = { render(tt, w, h) { renderer.setSize(w, h, false); render(tt, w, h); }, renderer, ctx, END };
if (!location.hash.includes('capture')) {
  // draw one small picture from every part of the film first, so nothing has to be prepared while it plays
  const warm = [.8, 1.5, 2.2, 3.6, 4.2, 4.6, 5.5, 6.9, 7.6, 8.3, 9, 9.8, 10.4, 11.3, 12.1, 12.5, 12.7, 13, 13.5, 14, 14.3, 14.7, 15.3, 16]; let i = 0;
  const step = () => { if (i < warm.length) { render(warm[i++], 160, 90); $('load').style.setProperty('--p', i / warm.length); setTimeout(step, 0); } else { document.body.classList.add('ready'); requestAnimationFrame(frame); } };
  setTimeout(step, 30);
}

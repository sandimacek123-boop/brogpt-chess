// The chaos edit: every shot, in beats (see cues.ts). A calm man keeps his composure while everything breaks.
import {BoxGeometry, DoubleSide, Group, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, type Texture} from 'three';
import {clamp, easeInOut, easeOutCubic, easeOutExpo, lerp} from '../engine/bezier';
import {ensureFonts, loadImage} from '../engine/assets';
import {hit, makeCanvas, pose, seg} from '../film/shots';
import {rng} from '../film/mesh';
import {LOOK, createStage, plane, premul, texture, type Look, type Shot} from '../film/stage';
import * as art from './art';
import {CHAOS_SIZE as S, CUT, HITS, beat} from './cues';
import {blast, cutout, printPass, rubbleGeo, sheet, solid, sparks, wholeGeo, type Cut, type Solid} from './kit';

type V3 = [number, number, number];
type Anchor = {neck: [number, number]; hands: Array<[number, number]>; aspect: number};
/** half the height each pose was framed at, metres (scripts/chaos/figures.cjs) */
const HALF = {bust: 0.33, offer: 0.62, tie: 0.55, fall: 1.1, shrug: 0.96, bent: 0.92, giant: 0.52, crush: 0.52, think: 0.4, palm: 0.165};
type Pose = keyof typeof HALF;

/** [from, to, words] in beats */
const CAPTIONS: Array<[number, number, string]> = [
  [0.2, 1.8, 'STAY CALM.'], [2.15, 3.9, 'DON’T BLINK.'], [4.35, 5.9, 'NOTHING IS WRONG.'], [6.2, 6.95, 'EVERYTHING IS FINE.'], [7.35, 7.95, 'OK. MAYBE NOT.'],
  [8.2, 9.9, 'JUST BREATHE.'], [10.4, 11.9, 'LOOK SHARP.'], [12.2, 12.95, 'MIND THE GAP.'], [13.1, 13.95, 'AND THAT ONE.'], [14.1, 15.85, 'AND THAT ONE TOO.'],
  [16.3, 17.95, 'PICK ON SOMEONE YOUR OWN SIZE.'], [18.25, 19.85, 'HE DID NOT.'], [24.4, 26.8, 'HE WARNED US.'], [28.2, 28.95, 'ONE LAST THING.'],
];
/** 1-bit photocopy frames: [from, to, inverted] in beats */
const BITS: Array<[number, number, number]> = [[5.92, 6.05, 1], [6.05, 6.15, 0], [9.86, 9.97, 1], [15.93, 16.05, 1], [19.93, 20.05, 0], [26.9, 27, 0], [30.93, 31, 0]];

/** strongest recent hit */
const env = (t: number, rate = 8, min = 0) => HITS.reduce((m, [n, s]) => (s >= min ? Math.max(m, s * hit(t, beat(n), rate)) : m), 0);

export const createChaos = async (canvas: HTMLCanvasElement, resolve: (src: string) => string) => {
  await ensureFonts(resolve);
  const anton = new FontFace('Anton', `url("${resolve('fonts/anton-latin-400-normal.woff2')}") format("woff2")`);
  document.fonts.add(await anton.load());
  const anchors = (await (await fetch(resolve('chaos/anchors.json'))).json()) as Record<Pose, Anchor>;
  const image = async (name: string) => {
    const im = await loadImage(resolve(`chaos/${name}.webp`));
    const cv = makeCanvas(im.naturalWidth, im.naturalHeight);
    cv.getContext('2d')!.drawImage(im, 0, 0);
    return texture(cv);
  };
  const poses = Object.fromEntries(await Promise.all((Object.keys(HALF) as Pose[]).map(async (k) => [k, await image(k)]))) as Record<Pose, Texture>;
  const [fireball, mushroom] = await Promise.all([image('burst'), image('nuke')]);
  const finish = printPass();
  const stage = createStage(canvas, S, finish);
  const cam = new PerspectiveCamera(36, 1, 0.02, 200);
  const look = (o: Partial<Look>): Look => ({...LOOK, streak: 0.02, ...o});
  const tex = {knot: texture(art.knot()), star: texture(art.starburst()), side: texture(art.rackSide()), racks: [1, 2, 3].map((i) => texture(art.rackFront(i * 13))), gpu: texture(art.gpu()), fan: texture(art.fan()), monitors: Array.from({length: 12}, (_, i) => texture(art.monitor(i)))};

  // ------------------------------------------------------------ building blocks
  /** a suit with a logo for a head */
  const man = (name: Pose, head: Texture, size = 0.5, seed = 1) => {
    const h = HALF[name] * 2;
    const w = h * anchors[name].aspect;
    const g = cutout(poses[name], w, h, {n: 120, seed, depth: 0.01});
    const at = ([u, v]: [number, number]): V3 => [(u - 0.5) * w, (0.5 - v) * h, 0];
    const H = sheet(head, size, size, {n: 60, seed: seed + 1, depth: 0.03}, {heat: 0.8});
    const n = at(anchors[name].neck);
    H.position.set(n[0], n[1] + size * 0.27, 0.03);
    g.add(H);
    return {g, head: H, at, hand: anchors[name].hands.map(at), w, h};
  };
  type Man = ReturnType<typeof man>;
  const shatterMan = (m: Man, T: number, o: Parameters<Solid['set']>[0] = {}) => {
    m.g.body.set({T, ...o});
    m.head.set({T, ...o});
    if (T > 0) m.g.split(0);
  };
  const fireOn = (list: Solid[], p: V3, power: number) => list.forEach((m) => (m.s.fireP.value.set(...p), (m.s.fire.value = power)));
  /** server rack: a box with a breakable face. Origin at the centre. */
  const rack = (i: number, w = 1, h = 2, d = 0.9, n = 50) => {
    const g = new Group();
    const body = solid(wholeGeo(new BoxGeometry(w, h, d)), tex.side, {lit: 1});
    const front = sheet(tex.racks[i % 3], w, h, {n, seed: 30 + i, depth: 0.04}, {lit: 0.55, power: 5, heat: 1});
    front.position.z = d / 2 + 0.025;
    g.add(body, front);
    return {g, body, front};
  };
  const card = (w: number, seed: number) => {
    const h = (w * 480) / 1300;
    const g = new Group();
    const body = sheet(tex.gpu, w, h, {n: 22, seed, depth: 0.05}, {lit: 0.4, power: 5});
    const fans = [-0.3, 0.005, 0.31].map((x, i) => {
      const f = sheet(tex.fan, h * 0.8, h * 0.8, {n: 12, seed: seed + i, depth: 0.02}, {lit: 0.2, power: 6, spin: 9});
      f.position.set(x * w, h * 0.03, 0.04);
      return f;
    });
    g.add(body, ...fans);
    return {g, body, fans};
  };
  const black = (z: number, size: number, tint = 0.02, map: Texture | null = null) => {
    const m = solid(wholeGeo(new PlaneGeometry(size, size)), map);
    m.s.tint.value.setScalar(tint);
    m.position.z = z;
    return m;
  };
  const shake = (t: number, k = 1): V3 => {
    const e = env(t, 7) * 0.05 * k;
    return [Math.sin(t * 97) * e + Math.sin(t * 2.3) * 0.006, Math.cos(t * 113) * e + Math.cos(t * 1.9) * 0.006, 0];
  };
  const aim = (t: number, p: V3, a: V3, fov: number, roll = 0, k = 1) => {
    const s = shake(t, k);
    return pose(cam, [p[0] + s[0], p[1] + s[1], p[2]], [a[0] + s[0] * 0.4, a[1] + s[1] * 0.4, a[2]], fov, roll + s[0] * 0.5);
  };

  // ============================================================ desk (0–2)
  const desk = (() => {
    const scene = new Scene();
    const b = beat(1);
    const boomP: V3 = [0.1, 0.55, -2.4];
    const wall = tex.monitors.map((m, i) => {
      const s = sheet(m, 0.98, 0.65, {n: 34, seed: i + 1}, {power: 8, drag: 1.1, wave: 16, heat: 1.4, lift: 1.1, grav: 3});
      s.position.set(((i % 4) - 1.5) * 1.03, 0.5 + (Math.floor(i / 4) - 1) * 0.72, -2);
      s.s.impact.value.set(boomP[0] - s.position.x, boomP[1] - s.position.y, -0.3);
      scene.add(s);
      return s;
    });
    const hero = man('bust', tex.knot, 0.5, 3);
    const cards = [-0.47, 0.47].map((x, i) => {
      const c = card(0.92, 5 + i);
      c.g.position.set(x, -0.42, 0.22);
      c.g.rotation.z = i ? -0.03 : 0.03;
      return c;
    });
    const fire = [blast(fireball, 4.6), blast(fireball, 3.4, 2, 1)];
    fire[0].position.set(...boomP);
    fire[1].position.set(-0.9, 0.1, -1.6);
    const sp = sparks(420, 4, {speed: 11, size: 0.011});
    sp.position.set(...boomP);
    const rub = solid(rubbleGeo(90, 0.05, [3.4, 1.8, 0.2], 9), null, {hide: 1, lit: 1, power: 9, heat: 2, lift: 1.4}, 0.35);
    rub.position.z = -2.1;
    scene.add(hero.g, ...cards.map((c) => c.g), ...fire, sp, rub);
    return (t: number): Shot => {
      const T = t - b;
      wall.forEach((m, i) => m.set({T, gain: (0.55 + 0.35 * (Math.sin(t * 40 + i * 9) > 0.92 ? 0 : 1)) * (1 + 1.4 * hit(t, beat(0), 5)), gap: 0}));
      fire[0].play(T, 38);
      fire[1].play(T - 0.12, 40);
      sp.su.T.value = rub.s.T.value = T;
      const burn = 5 * hit(t, b, 2.2);
      fireOn([hero.g.body, hero.head, ...cards.flatMap((c) => [c.body, ...c.fans])], [0, 0.7, 0.5], burn * 0.35);
      cards.forEach((c, i) => c.fans.forEach((f) => (f.rotation.z = t * (14 + i * 5))));
      const e = env(t, 9);
      hero.g.split(0.007 + e * 0.05);
      hero.head.scale.setScalar(1 + e * 0.07);
      hero.head.rotation.z = -0.04 + 0.05 * Math.sin(t * 2) + (T > 0 ? 0.03 * Math.sin(t * 60) * hit(t, b, 5) : 0);
      const push = seg(t, beat(0), b, easeOutCubic);
      const dive = seg(t, beat(1.35), beat(2), (x) => x * x * x);
      const hy = hero.head.position.y;
      const f = aim(t, [lerp(0.10, 0, dive), lerp(lerp(0.26, 0.24, push), hy, dive), lerp(lerp(2.15, 1.75, push), 0.27, dive)], [0, lerp(0.19, hy, dive), 0], 36, 0.03 * (1 - push) - 0.02);
      return {scene, camera: cam, samples: dive > 0 || (T > 0 && T < 0.3) ? 10 : 6, lens: 0.012, focus: f, look: look({glow: {x: 0.5, y: 0.6, r: 0.6, rgb: [0.03 + burn * 0.05, 0.03 + burn * 0.012, 0.034], haze: 0.8}, flash: 0.5 * hit(t, b, 16), hit: 0.5 * env(t, 12), exposure: seg(t, 0, 0.12) * (1 + 0.5 * hit(t, b, 8))})};
    };
  })();

  // ============================================================ the eye, and what is behind it (2–6)
  const space = (() => {
    const scene = new Scene();
    const ZE = 3.4;
    const eye = sheet(texture(art.eye()), 2.7, 2.7, {n: 170, cx: 0.22, cy: -0.12, seed: 8, depth: 0.018}, {power: 4.4, drag: 0.7, spin: 4, lift: 1.3, grav: 0, wave: 12, lit: 0.1});
    eye.position.z = ZE;
    const far = plane(texture(art.stars(1, 420)), 30, 30);
    far.position.z = -14;
    const near = plane(texture(art.stars(2, 90)), 12, 12);
    near.position.z = -3;
    const r = rack(1, 1, 2, 0.9, 110);
    const b = beat(5);
    const fire = [blast(fireball, 3.6, 0.4), blast(fireball, 2.6, 2.6, 1), blast(fireball, 5.2, 4)];
    const sp = [sparks(420, 14, {speed: 8, grav: 0}), sparks(300, 15, {speed: 6, grav: 0})];
    const rub = solid(rubbleGeo(80, 0.055, [0.8, 1.7, 0.7], 19), null, {hide: 1, lit: 1, power: 3.4, grav: 0, heat: 2.4, drag: 0.6}, 0.4);
    scene.add(far, near, eye, r.g, ...fire, ...sp, rub);
    return (t: number): Shot => {
      const T = t - b;
      const E = t - beat(4);
      const inEye = E < 0;
      eye.visible = E < 1.6;
      eye.set({T: E, gap: 0.3 * seg(t, beat(3), beat(3) + 0.04) + 0.6 * seg(t, beat(3.5), beat(3.5) + 0.04)});
      eye.rotation.z = 0.05 * Math.sin(t * 1.4);
      const q = Math.max(0, E);
      r.g.rotation.set(0.22 + q * 0.12 + Math.max(0, T) * 0.7, -0.75 + q * 0.75 + Math.max(0, T) * 1.3, 0.18 + Math.max(0, T) * 0.5);
      r.g.position.set(0.03 * Math.sin(t * 40) * hit(t, b, 4), 0, 0);
      r.front.set({T, gap: T > 0 ? 1 : 0, grav: 0, power: 4, lift: 1.6});
      r.body.set({gain: 1 + 0.4 * hit(t, b, 5)});
      const F = [T, t - beat(5.25), t - beat(5.5)];
      fire.forEach((f, i) => f.play(F[i], [34, 40, 34][i]));
      fire[0].position.set(0.2, 0.3, 0.75);
      fire[1].position.set(-0.35, -0.5, 0.8);
      fire[2].position.set(0, 0.1, 0.2);
      sp[0].su.T.value = T;
      sp[1].su.T.value = F[2];
      rub.s.T.value = T;
      fireOn([r.body, r.front, rub], [0.3, 0.4, 1.5], 6 * hit(t, b, 1.4) + 4 * hit(t, beat(5.5), 2));
      far.rotation.z = t * 0.02;
      const zoom = seg(t, beat(2), beat(4), (x) => x ** 1.5);
      const z = inEye ? ZE + lerp(3.1, 1.32, zoom) - 0.14 * env(t, 8) : lerp(ZE + 1.32, 4.1, seg(t, beat(4), beat(5), easeOutCubic)) - 0.5 * hit(t, b, 3);
      const f = aim(t, [0, 0, z], [0, 0, 0], inEye ? 38 : 40, inEye ? 0.1 * (1 - zoom) : 0.08 * Math.sin(q), 1.1);
      return {scene, camera: cam, samples: (E > -0.02 && E < 0.35) || (T > 0 && T < 0.3) ? 11 : 6, lens: inEye ? 0 : 0.02, focus: inEye ? 1 : f, look: look({glow: {x: 0.5, y: 0.5, r: 0.5, rgb: [0.004 + 0.12 * hit(t, b, 2.5), 0.008 + 0.03 * hit(t, b, 2.5), 0.014], haze: 0.9}, hit: 0.7 * env(t, 11), flash: 0.4 * hit(t, beat(4), 14) + 0.45 * hit(t, b, 16)})};
    };
  })();

  // ============================================================ "everything is fine" (6–8)
  const hold = (() => {
    const scene = new Scene();
    const bg = plane(texture(art.wall(['PANIC', 'ERROR', 'FIRE', 'HELP'], '#7fa6b4')), 5.4, 5.4);
    bg.position.z = -2.2;
    const st = plane(texture(art.stars(5, 160)), 7, 7);
    st.position.z = -2.8;
    const hero = man('offer', tex.knot, 0.5, 5);
    hero.g.position.set(-0.13, -0.02, 0);
    const hp: V3 = [hero.hand[1][0] - 0.13, hero.hand[1][1] - 0.02 + 0.40, 0.04];
    const r = rack(0, 0.34, 0.64, 0.3, 70);
    r.g.position.set(...hp);
    const fire = [blast(fireball, 0.75, 1), blast(fireball, 2.9, 0.2, 1), blast(fireball, 1.9, 3)];
    fire[0].position.set(hp[0], hp[1] + 0.28, 0.2);
    fire[1].position.set(hp[0], hp[1], 0.3);
    fire[2].position.set(hp[0] - 0.3, hp[1] - 0.25, 0.45);
    const sp = sparks(520, 24, {speed: 6, size: 0.007, grav: 4});
    sp.position.set(...hp);
    const rub = solid(rubbleGeo(80, 0.024, [0.3, 0.6, 0.25], 29), null, {hide: 1, lit: 1, power: 5, heat: 3, lift: 1.2}, 0.4);
    rub.position.set(...hp);
    scene.add(st, bg, hero.g, r.g, ...fire, sp, rub);
    const b = beat(7);
    return (t: number): Shot => {
      const T = t - b;
      const u = t - beat(6);
      bg.u.opacity.value = 0.30 + 0.25 * env(t, 6);
      bg.position.y = (t * 0.25) % 0.3;
      r.g.rotation.set(0.12, -0.6 + u * 1.6, 0.05 * Math.sin(t * 50) * seg(t, beat(6.4), b));
      r.g.position.set(hp[0], hp[1] + 0.02 * Math.sin(t * 5), hp[2]);
      r.g.visible = T < 0.06;
      r.body.set({gain: 1 + 5 * seg(t, beat(6.6), b, (x) => x ** 3)});
      r.body.s.tint.value.setRGB(1, lerp(1, 0.45, seg(t, beat(6.6), b)), lerp(1, 0.3, seg(t, beat(6.6), b)));
      r.front.set({T: -1, gap: 0.9 * seg(t, beat(6.5), beat(6.6)), heat: 3});
      fire[0].play(t - beat(6.5), 30);
      fire[1].play(T, 38);
      fire[2].play(T - 0.08, 44);
      sp.su.T.value = rub.s.T.value = T;
      const e = env(t, 9);
      hero.g.split(0.008 + e * 0.05);
      const blow = T > 0 ? 1 - Math.exp(-T * 9) : 0;
      hero.g.rotation.z = 0.09 * blow + 0.012 * Math.sin(t * 3);
      hero.g.position.x = -0.13 - 0.10 * blow;
      hero.g.body.set({gap: 0.5 * blow});
      hero.head.set({gap: 1.1 * blow});
      hero.head.rotation.z = 0.05 * Math.sin(t * 3) + 0.35 * blow;
      fireOn([hero.g.body, hero.head], [hp[0], hp[1], 0.7], 1.6 * seg(t, beat(6.5), b) + 7 * hit(t, b, 2.4));
      const k = seg(t, beat(6), beat(7), easeOutCubic);
      const f = aim(t, [0.05, 0.24, lerp(2.95, 2.6, k) + 0.3 * blow], [0.10, 0.22, 0], 36, 0.02 * Math.sin(t * 2));
      return {scene, camera: cam, samples: T > 0 && T < 0.35 ? 10 : 6, lens: 0.012, focus: f, look: look({glow: {x: 0.72, y: 0.6, r: 0.5, rgb: [0.01 + 0.3 * hit(t, b, 3), 0.035 + 0.07 * hit(t, b, 3), 0.05], haze: 0.7}, hit: 0.7 * env(t, 10), flash: 0.55 * hit(t, b, 15)})};
    };
  })();

  // ============================================================ the mark breaks; look sharp (8–12)
  const dial = (() => {
    const scene = new Scene();
    const ZL = 2.3;
    const back = sheet(texture(art.paper()), 5, 5, {n: 90, seed: 41}, {power: 5, drag: 0.8, lift: 0.4, grav: 3});
    back.position.z = ZL - 0.7;
    const mark = sheet(tex.knot, 2.5, 2.5, {n: 190, cx: 0.3, cy: 0.2, seed: 44, depth: 0.05}, {power: 4.2, drag: 0.7, lift: 1.1, grav: 2.5, spin: 4.5, wave: 14, heat: 1.6, rimW: 0.004});
    mark.position.z = ZL;
    const cards = [[-0.62, -0.98, 0.10], [0.66, -1.0, -0.06]].map(([x, y, a], i) => {
      const c = card(1.35, 60 + i);
      c.g.position.set(x, y, ZL + 0.3);
      c.g.rotation.z = a;
      return c;
    });
    const sides = [-1, 1].map((s, i) => {
      const r = rack(i, 0.62, 1.7, 0.4, 24);
      r.g.position.set(s * 1.18, -0.42, ZL + 0.12);
      r.g.rotation.set(0, -s * 0.35, s * 0.06);
      return r;
    });
    const wheel = sheet(texture(art.dial()), 3.7, 3.7, {n: 210, seed: 47, cx: 0.1, cy: 0.1, depth: 0.05}, {power: 6.5, drag: 0.9, lift: 0.8, grav: 2.2, spin: 6, wave: 12, heat: 2, rimW: 0.005});
    wheel.position.z = -1.2;
    const hero = man('tie', tex.knot, 0.5, 7);
    hero.g.position.y = -0.1;
    const fire = [blast(fireball, 5, 0.9), blast(fireball, 3, 3.1, 1), blast(fireball, 2.4, 5)];
    fire[0].position.set(0.1, 0.35, -1.5);
    fire[1].position.set(-0.95, -0.2, -0.8);
    fire[2].position.set(0.95, 0.1, -0.7);
    const sp = sparks(520, 34, {speed: 9, size: 0.009});
    sp.position.set(0, 0.3, -1);
    const sp2 = sparks(260, 35, {speed: 6, size: 0.01, white: 0.6});
    sp2.position.set(0.3, 0.2, ZL - 1.6); // well behind the glass: sparks at the lens strobe
    scene.add(wheel, hero.g, ...fire, sp, sp2, back, mark, ...cards.map((c) => c.g), ...sides.map((r) => r.g));
    const b = beat(11);
    return (t: number): Shot => {
      const L = t - beat(10);
      const T = t - b;
      const inLogo = L < 0;
      const gap = 0.55 * seg(t, beat(9), beat(9) + 0.04) + 0.8 * seg(t, beat(9.5), beat(9.5) + 0.04);
      const dim = 1 - 0.62 * seg(L, 0, 0.1); // white shards this close to the lens would strobe
      mark.set({T: L, gap, gain: dim});
      mark.rotation.z = 0.5 - (t - beat(8)) * 0.42;
      mark.scale.setScalar(1 + 0.05 * env(t, 9));
      back.set({T: L - 0.02, gap: gap * 0.5, gain: dim});
      for (const c of cards) {
        c.body.set({T: L});
        c.fans.forEach((f) => (f.set({T: L}), (f.rotation.z = (t - beat(8)) ** 2 * 26)));
      }
      sides.forEach((r) => (r.front.set({T: L}), (r.body.visible = inLogo)));
      for (const o of [mark, back, ...cards.map((c) => c.g), ...sides.map((r) => r.g)]) o.visible = L < 1.3;
      sp2.su.T.value = L;
      const spin = 1.1 * (t - beat(10)) + 0.35 * Math.max(0, t - beat(10)) ** 2 * 3;
      wheel.rotation.z = T > 0 ? spinAt : spin;
      wheel.set({T, gap: 0.5 * seg(t, beat(10.5), beat(10.5) + 0.04)});
      fire[0].play(T, 36);
      fire[1].play(T - 0.1, 42);
      fire[2].play(T - 0.2, 42);
      sp.su.T.value = T;
      const e = env(t, 9);
      hero.g.split(0.008 + e * 0.05);
      hero.head.rotation.z = 0.06 * Math.sin(t * 2.2) - 0.08 * seg(t, beat(11.1), beat(11.6));
      hero.head.scale.setScalar(1 + e * 0.06);
      fireOn([hero.g.body, hero.head], [0, 0.5, 0.8], 2.2 * hit(t, b, 2));
      const dive = seg(t, beat(10), beat(10.7), easeOutExpo);
      const z = inLogo ? ZL + lerp(3.1, 2.5, seg(t, beat(8), beat(10))) - 0.16 * env(t, 8) : lerp(ZL + 2.5, 2.55, dive) - 0.25 * seg(t, beat(10.7), beat(12));
      const f = aim(t, [0, inLogo ? 0 : 0.18, z], [0, inLogo ? -0.02 : 0.16, 0], 38, inLogo ? 0.05 : 0.03 * Math.sin(t * 2.4), 1.1);
      return {scene, camera: cam, samples: (L > -0.02 && L < 0.4) || (T > 0 && T < 0.3) ? 11 : 6, lens: inLogo ? 0 : 0.013, focus: inLogo ? 1 : f, look: look({glow: {x: 0.5, y: 0.55, r: 0.6, rgb: [0.02 + 0.35 * hit(t, b, 2.6), 0.02 + 0.08 * hit(t, b, 2.6), 0.022], haze: 0.7}, hit: 0.7 * env(t, 10), flash: 0.2 * hit(t, beat(10), 14) + 0.45 * hit(t, b, 15), exposure: inLogo ? 0.8 : lerp(0.6, 1, seg(L, 0.18, 0.5))})};
    };
  })();
  /** where the danger dial stops turning when it bursts */
  const spinAt = 1.1 * (beat(11) - beat(10)) + 1.05 * (beat(11) - beat(10)) ** 2;

  // ============================================================ through the floors (12–16)
  const fall = (() => {
    const scene = new Scene();
    const V = 9.5;
    const plates = [0, 1, 2, 3].map((i) => {
      const p = sheet(texture(art.plate(i)), 8, 8, {n: 260, cx: 0.1, cy: 0.15, seed: 70 + i, depth: 0.12}, {power: 6, drag: 1.2, lift: 0.2, grav: 0, spin: 5, wave: 15, heat: i === 1 ? 2 : 0.6, rimW: 0.007, lit: 0.15, fogD: 6}, );
      scene.add(p);
      return p;
    });
    const hero = man('fall', tex.knot, 0.62, 9);
    scene.add(hero.g);
    const r = rng(77);
    const junk = Array.from({length: 13}, (_, i) => {
      const o: Solid | Group = i % 3 === 0 ? rack(i, 0.5, 1, 0.45, 8).g : i % 3 === 1 ? card(0.95, 80 + i).g : sheet(tex.monitors[i % 12], 0.72, 0.48, {n: 6, seed: i}, {lit: 0.5});
      const a = (i / 13) * Math.PI * 2 * 5 + r();
      const d = 1.35 + r() * 1.1;
      o.userData = {x: Math.cos(a) * d, y: Math.sin(a) * d, p: r(), s: [r() * 5 - 2.5, r() * 5 - 2.5, r() * 4 - 2]};
      scene.add(o);
      return o;
    });
    const rub = [13, 14, 15].map((n, i) => {
      const m = solid(rubbleGeo(110, 0.07, [2.2, 2.2, 0.2], 90 + i), null, {hide: 1, lit: 1, power: 6, grav: 0, lift: 0.9, spin: 7, drag: 0.9}, i % 2 ? 0.16 : 0.6);
      m.userData.n = n;
      scene.add(m);
      return m;
    });
    const dust = [13, 14, 15].map((n, i) => {
      const m = blast(fireball, 5.4, i * 2.1, i % 2);
      m.bu.burn.value = n === 14 ? 1 : 0.25;
      m.bu.smoke.value = 1.1;
      m.userData.n = n;
      scene.add(m);
      return m;
    });
    const sp = sparks(420, 95, {speed: 9, size: 0.013, grav: 0});
    scene.add(sp);
    return (t: number): Shot => {
      const u = t - beat(12);
      plates.forEach((p, i) => {
        const T = t - beat(13 + i);
        p.position.z = T * V * (T > 0 ? 0.28 : 1) - 0.25;
        p.rotation.z = i * 0.8 + T * 0.5;
        p.visible = T < 0.75 && T > -0.593 * 2.2;
        p.set({T});
        p.s.wind.value.set(0, 0, 2.5);
      });
      rub.forEach((m) => (m.set({T: t - beat(m.userData.n)}), (m.visible = t > beat(m.userData.n) && t < beat(m.userData.n + 1.4))));
      dust.forEach((m) => {
        const T = t - beat(m.userData.n);
        m.play(T, 46, 0.85 * (1 - seg(T, 0.25, 0.7)));
        m.position.z = -0.6 + T * 2;
      });
      sp.su.T.value = t - beat(14);
      junk.forEach((o) => {
        const d = o.userData;
        const k = (d.p + u * 0.62) % 1;
        o.position.set(d.x * 1.05, d.y * 1.05, lerp(-15, 5.5, k));
        o.rotation.set(d.s[0] * t, d.s[1] * t, d.s[2] * t);
      });
      const e = env(t, 8);
      hero.g.rotation.set(0.12 * Math.sin(t * 3), 0.18 * Math.sin(t * 2.1), -0.55 + u * 0.62 + 0.16 * Math.sin(t * 7) * e);
      hero.g.position.set(0.05 * Math.sin(t * 2.7), 0.05 * Math.cos(t * 2.2), 0.1);
      hero.g.split(0.02 + e * 0.09);
      const wear = 0.35 * seg(t, beat(13), beat(13) + 0.04) + 0.3 * seg(t, beat(14), beat(14) + 0.04) + 0.4 * seg(t, beat(15), beat(15) + 0.04);
      hero.g.body.set({gap: wear});
      hero.head.set({gap: wear});
      hero.head.rotation.z = Math.sin(t * 5) * 0.12 + e * 0.2;
      fireOn([hero.g.body, hero.head], [0, 0, 1], 2.4 * hit(t, beat(14), 3));
      const drop = seg(t, beat(15.4), beat(16), (x) => x ** 3);
      const f = aim(t, [0, 0, lerp(3.9, 3.35, seg(t, beat(12), beat(15))) - 1.6 * drop], [0, 0, 0], 42, -0.12 * Math.sin(u * 0.9), 1.5);
      return {scene, camera: cam, samples: 9, lens: 0.02, focus: f, look: look({hit: 0.85 * e, flash: 0.22 * env(t, 14, 0.85), exposure: 0.86, bloom: 0.8})};
    };
  })();

  // ============================================================ someone your own size (16–20)
  const giant = (() => {
    const scene = new Scene();
    const K = 1.9;
    const X = 0.12;
    const open = man('giant', tex.star, 0.56, 11);
    const shut = man('crush', tex.star, 0.56, 11);
    for (const m of [open, shut]) {
      m.g.scale.setScalar(K);
      m.g.position.set(X, -0.28, 0);
      scene.add(m.g);
    }
    const s = 0.37;
    const tiny = man('shrug', tex.knot, 0.6, 13);
    tiny.g.scale.setScalar(s);
    const px = open.hand[0][0] * K + X;
    const py = open.hand[0][1] * K - 0.28 + 0.03;
    scene.add(tiny.g);
    const bg = plane(texture(art.diagram()), 6, 6);
    bg.position.z = -2;
    const racks = [-2.5, -1.5, -0.5, 0.6, 1.7, 2.7].map((x, i) => {
      const r = rack(i, 0.85, 2.4 + (i % 3) * 0.7, 0.6, 26);
      r.g.position.set(x, -1.5, -2.9 - (i % 2) * 0.6);
      r.body.s.tint.value.setScalar(0.3);
      r.front.s.tint.value.setScalar(0.3);
      scene.add(r.g);
      return r;
    });
    const tags = ([['YOU', art.CYAN, 0.62, 0.98], ['THE PROBLEM', art.CORAL, 1.08, 1.26]] as const).map(([w, ink, a, b]) => {
      const p = plane(texture(art.bracket(w, ink)), a, b);
      scene.add(p);
      return p;
    });
    const land = blast(fireball, 1.3, 1);
    land.bu.burn.value = 0;
    land.position.set(px, py + 0.1, 0.1);
    const fire = [blast(fireball, 2.3, 0.6), blast(fireball, 1.6, 3, 1), blast(fireball, 4.4, 2), blast(fireball, 4, 5, 1)];
    fire[0].position.set(px, py + 0.35, 0.2);
    fire[1].position.set(px + 0.25, py + 0.1, 0.3);
    fire[2].position.set(-1.4, 0.2, -2.2);
    fire[3].position.set(1.7, 0.5, -2.2);
    const sp = sparks(560, 44, {speed: 6.5, size: 0.009});
    sp.position.set(px, py + 0.3, 0.1);
    scene.add(bg, land, ...fire, sp);
    const b = beat(18);
    return (t: number): Shot => {
      const T = t - b;
      const Q = t - beat(19);
      open.g.visible = T < 0;
      shut.g.visible = T >= 0;
      const e = env(t, 9);
      const drop = seg(t, beat(15.95), beat(16.12), (x) => x * x);
      tiny.g.position.set(px, py + 0.73 * s + (1 - drop) * 1.6 - 0.05 * hit(t, beat(16.12), 9), 0.05);
      tiny.g.split(0.02);
      tiny.g.rotation.z = 0.03 * Math.sin(t * 4);
      tiny.head.rotation.z = 0.1 * Math.sin(t * 4.5);
      shatterMan(tiny, T, {power: 5, heat: 3, lift: 1, grav: 5, gap: 0.6 * drop});
      land.play(t - beat(16.1), 44, 0.8 * (1 - seg(t, beat(16.35), beat(17))));
      const roar = Q > 0 ? 1 : 0;
      for (const m of [open, shut]) {
        m.g.split(0.005 + e * 0.02);
        m.g.position.y = -0.28 - 0.10 * (T > 0 ? hit(t, b, 6) : 0) + 0.008 * Math.sin(t * 2.5);
        m.head.rotation.z = -0.1 + t * 0.25 + 0.05 * Math.sin(t * 90) * hit(t, beat(19), 2);
        m.head.scale.setScalar(1 + 0.10 * e + 0.16 * roar * hit(t, beat(19), 1.6));
        fireOn([m.g.body], [px, py + 0.4, 0.6], 5 * hit(t, b, 2.5));
      }
      fire[0].play(T, 40);
      fire[1].play(T - 0.07, 46);
      fire[2].play(Q, 32);
      fire[3].play(Q - 0.16, 32);
      sp.su.T.value = T;
      racks.forEach((r, i) => {
        r.front.set({T: Q - Math.abs(i - 2.5) * 0.05, power: 7, lift: 1.3});
        r.g.rotation.z = Q > 0 ? (i % 2 ? 1 : -1) * Math.min(0.5, Q * Q * 1.6) : 0;
        fireOn([r.body, r.front], [r.g.position.x, 0.3, -1], 7 * hit(t, beat(19), 1.6));
      });
      bg.u.opacity.value = 0.8 * (1 - seg(t, beat(19), beat(19.2)));
      const pull = seg(t, beat(16), beat(17), easeOutExpo);
      tags.forEach((p, i) => {
        const a = seg(t, beat(17 + i * 0.25), beat(17.12 + i * 0.25), easeOutExpo);
        p.visible = a > 0 && T < 0;
        p.position.set(...((i ? [shut.head.position.x * K + X, shut.head.position.y * K - 0.26, 0.3] : [px, py + 0.42, 0.12]) as V3));
        p.scale.setScalar(1 + (1 - a) * 0.8);
        p.u.opacity.value = Math.sin(t * 60) > -0.6 ? a : 0.2;
      });
      const face = seg(t, beat(19), beat(20), (x) => x * x);
      const hx = shut.head.position.x * K + X;
      const hy = shut.head.position.y * K - 0.28;
      const f = aim(t, [lerp(lerp(px, 0.02, pull), hx * 0.7, face), lerp(lerp(py + 0.4, 0.28, pull), hy, face), lerp(lerp(1.5, 4.3, pull) - 0.3 * hit(t, b, 4), 2.1, face)], [lerp(lerp(px, 0.02, pull), hx * 0.8, face), lerp(lerp(py + 0.4, 0.33, pull), hy, face), 0], 40, 0.03 * Math.sin(t * 2), 1.5);
      return {scene, camera: cam, samples: (pull > 0 && pull < 0.95) || (T > 0 && T < 0.3) ? 10 : 6, lens: 0.02, focus: f, look: look({glow: {x: 0.5, y: 0.5, r: 0.7, rgb: [0.014 + 0.25 * hit(t, beat(19), 2), 0.014 + 0.05 * hit(t, beat(19), 2), 0.018], haze: 0.8}, hit: 0.75 * e, flash: 0.55 * hit(t, b, 14)})};
    };
  })();

  // ============================================================ nothing left to break (20–24)
  const ruins = (() => {
    const scene = new Scene();
    const ground = black(0, 40, 0.035, texture(art.paper()));
    ground.position.set(0, 0, -6);
    ground.rotation.x = -Math.PI / 2;
    ground.set({fogD: 5});
    ground.renderOrder = -3;
    (ground.material as ShaderMaterial).depthWrite = false; // so fireballs are not sliced flat where they meet it
    const r = rng(101);
    const towers = Array.from({length: 24}, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 6);
      const h = 2.6 + r() * 3.4;
      const k = rack(i, 0.95 + r() * 0.4, h, 0.9, 12);
      const p = new Group(); // pivots on its base edge
      p.position.set(side * (0.9 + (i % 6) * 0.62 + r() * 0.4) * (1 + row * 0.12), 0, -2.6 - row * 1.9 - r());
      k.g.position.y = h / 2;
      k.g.rotation.y = (r() - 0.5) * 0.8;
      for (const m of [k.body, k.front]) (m.set({fogD: 5.5}), m.s.tint.value.setScalar(0.62));
      p.add(k.g);
      p.userData = {at: 19.7 + r() * 3.3, dir: r() < 0.5 ? 1 : -1, lean: r() - 0.5};
      scene.add(p);
      return {p, k};
    });
    const hero = man('bent', tex.knot, 0.5, 15);
    hero.g.position.set(-0.72, 0.72, 0);
    hero.head.position.x -= 0.06;
    hero.head.position.y -= 0.10;
    const lines = [['NOTHING', '#f4f3ee'], ['LEFT', '#f4f3ee'], ['TO', '#f4f3ee'], ['BREAK', art.CORAL]].map(([w, ink], i) => {
      const cv = art.word(w, ink);
      const h = i === 0 ? 0.52 : 0.58;
      const wd = Math.min(1.75, (h * cv.width) / cv.height);
      const m = sheet(texture(cv), wd, h, {n: 46, seed: 120 + i, depth: 0.08}, {power: 4.6, grav: 6, lift: 1.1, heat: 2.4, lit: 0});
      m.userData = {x: 1.34 - wd / 2, y: 2.02 - i * 0.56};
      scene.add(m);
      return m;
    });
    const booms = ([[20.05, 0.5, 0.8, -4.6, 5.4], [20.5, -2.6, 0.9, -4, 4.6], [21.3, 2.3, 1, -4.4, 5], [22, -1.3, 0.7, -5.2, 5], [22.5, 2.8, 0.8, -3.2, 4], [23, 0.1, 1.3, -4.2, 7], [23.5, 0.8, 1.1, -0.6, 3.6]] as const).map(([n, x, y, z, s], i) => {
      const m = blast(fireball, s, i * 1.7, i % 2);
      m.position.set(x, y, z);
      m.userData.n = n;
      const q = sparks(220, 130 + i, {speed: 8, size: 0.014, up: 0.5});
      q.position.set(x, y - 0.4, z + 0.3);
      scene.add(m, q);
      return {m, q};
    });
    const rub = solid(rubbleGeo(420, 0.045, [7, 0.05, 5], 140), null, {lit: 1, power: 0}, 0.10);
    rub.position.set(0, 0.03, -2.6);
    const rock = solid(rubbleGeo(120, 0.055, [2.2, 2, 0.4], 141), null, {hide: 1, lit: 1, power: 6, heat: 2, lift: 1.2}, 0.35);
    rock.position.set(0.5, 1.1, -0.3);
    scene.add(ground, hero.g, rub, rock);
    return (t: number): Shot => {
      const u = t - beat(20);
      const Z = t - beat(23.5);
      towers.forEach(({p, k}) => {
        const a = t - beat(p.userData.at);
        const th = a < 0 ? 0 : Math.min(1.45, 0.02 * (Math.exp(3.4 * a) - 1));
        p.rotation.set(p.userData.lean * th * 0.5, 0, p.userData.dir * th + (a < 0 ? 0.006 * Math.sin(t * 60) * env(t, 5) : 0));
        k.front.set({T: a - 0.55, power: 3});
        fireOn([k.body, k.front], [0, 1.4, -2.2], 9 * env(t, 2.4, 0.7));
      });
      booms.forEach(({m, q}) => (m.play(t - beat(m.userData.n), 32), (q.su.T.value = t - beat(m.userData.n))));
      lines.forEach((m, i) => {
        const a = seg(t, beat(20 + i) - 0.07, beat(20 + i) + 0.015, (x) => x * x);
        const later = lines.length - 1 > i ? env(t, 10) * 0.02 : 0;
        m.visible = a > 0;
        m.position.set(m.userData.x + later * Math.sin(t * 80 + i), m.userData.y + (1 - a) * 0.5, 0.15 + (1 - a) * 2.4);
        m.rotation.z = (i % 2 ? 0.025 : -0.02) + (1 - a) * 0.3;
        m.set({T: Z - i * 0.03, gap: 0.35 * seg(t, beat(21 + i), beat(21 + i) + 0.03) + (i === 3 ? 0.5 * seg(t, beat(23.25), beat(23.3)) : 0)});
      });
      rock.s.T.value = Z;
      const e = env(t, 9);
      hero.g.split(0.012 + e * 0.07);
      hero.g.rotation.z = 0.02 * Math.sin(t * 3) + 0.03 * e;
      hero.head.rotation.z = -0.5 + 0.08 * Math.sin(t * 3.2);
      hero.g.body.set({gap: 0.25 + 0.25 * seg(t, beat(22), beat(22.05)) + 0.3 * seg(t, beat(23.5), beat(23.55))});
      hero.head.set({gap: 0.5});
      fireOn([hero.g.body, hero.head], [0.6, 1.4, 0.9], 2.6 * env(t, 3, 0.7));
      const f = aim(t, [0.06 - u * 0.03, 1.16, 4.6 - u * 0.15], [0.02, 1.14, 0], 40, 0.018 * Math.sin(t * 1.7), 1.6);
      const g = 0.10 * env(t, 1.8, 0.7);
      return {scene, camera: cam, samples: e > 0.35 ? 8 : 6, lens: 0.02, focus: f, look: look({glow: {x: 0.5, y: 0.5, r: 0.75, rgb: [0.035 + g * 2.2, 0.026 + g * 0.5, 0.028], haze: 1}, hit: 0.45 * e, flash: 0.35 * hit(t, beat(23.5), 13)})};
    };
  })();

  // ============================================================ employee of the month (24–28)
  const portrait = (() => {
    const scene = new Scene();
    const wall = black(-1.4, 9, 0.035, texture(art.paper()));
    const hang = new Group();
    const fw = 1.24;
    const fh = (fw * 1200) / 900;
    const fr = sheet(texture(art.frame()), fw, fh, {n: 100, seed: 150, depth: 0.07}, {power: 6.5, lift: 1.2, grav: 4, heat: 2.4, lit: 0.12});
    const pic = sheet(poses.think, 1.04, 1.04 / anchors.think.aspect, {n: 90, seed: 151, depth: 0.01}, {power: 6, lift: 1, grav: 4, heat: 1.5});
    const star = sheet(tex.star, 0.86, 0.86, {n: 70, seed: 152, depth: 0.03}, {power: 6.4, lift: 1.2, grav: 4, heat: 2});
    const card_ = solid(wholeGeo(new PlaneGeometry(fw * 0.92, fh * 0.94)), null, {});
    card_.s.tint.value.setScalar(0.008);
    pic.position.set(0, -0.17, 0.02);
    star.position.set(0.01, 0.33, 0.03);
    fr.position.z = 0.05;
    card_.position.z = -0.02;
    const drop = 0.95;
    for (const m of [fr, pic, star, card_]) (m.position.y -= drop, hang.add(m));
    scene.add(wall, hang);
    const hero = man('bust', tex.knot, 0.5, 17);
    scene.add(hero.g);
    const fire = [blast(fireball, 5.4, 1.2), blast(fireball, 3, 4, 1)];
    fire[0].position.set(0, 0.35, -0.7);
    fire[1].position.set(0.8, 0.1, -0.3);
    const sp = sparks(600, 54, {speed: 9, size: 0.011});
    sp.position.set(0, 0.3, -0.2);
    scene.add(...fire, sp);
    const b = beat(27);
    return (t: number): Shot => {
      const T = t - b;
      const u = t - beat(24);
      const gap = 0.35 * seg(t, beat(25), beat(25) + 0.03) + 0.6 * seg(t, beat(26), beat(26) + 0.03);
      for (const m of [fr, pic, star]) m.set({T, gap});
      card_.visible = T < 0;
      hang.position.set(0, 1.2, 0);
      const slip = seg(t, beat(25), beat(25.25), easeOutCubic) * 0.09 + seg(t, beat(26), beat(26.2), easeOutCubic) * 0.11;
      hang.rotation.z = -slip + 0.05 * Math.sin((t - beat(25)) * 9) * hit(t, beat(25), 1.6) + 0.06 * Math.sin((t - beat(26)) * 10) * hit(t, beat(26), 1.8);
      star.rotation.z = u * 0.12;
      fireOn([fr, pic, star], [0, 0.3, 0.9], 0.4 * gap);
      fire[0].play(T, 36);
      fire[1].play(T - 0.1, 42);
      sp.su.T.value = T;
      const rise = seg(t, beat(25.9), beat(27), easeOutExpo);
      hero.g.visible = rise > 0;
      hero.g.position.set(0.22, lerp(-1.75, -0.72, rise), 1.1);
      const e = env(t, 9);
      hero.g.split(0.008 + e * 0.04);
      hero.head.rotation.z = -0.12 + 0.22 * seg(t, beat(26.4), beat(27.6));
      fireOn([hero.g.body, hero.head], [0, 0.4, 1.6], 2.4 * hit(t, b, 1.8));
      const f = aim(t, [0, 0.16, lerp(2.7, 3.35, seg(t, beat(24), beat(26.5)))], [0, lerp(0.24, 0.08, rise), 0], 38, 0, 0.9);
      return {scene, camera: cam, samples: T > 0 && T < 0.35 ? 11 : 6, lens: 0.012, focus: f, look: look({glow: {x: 0.5, y: 0.62, r: 0.45, rgb: [0.022 + 0.4 * hit(t, b, 2.4), 0.015 + 0.09 * hit(t, b, 2.4), 0.01], haze: 0.6}, hit: 0.75 * env(t, 10, 0.9), flash: 0.6 * hit(t, b, 14), fade: seg(t, beat(24) - 0.01, beat(24.2))})};
    };
  })();

  // ============================================================ one last thing (28–31)
  const finale = (() => {
    const scene = new Scene();
    const G = -0.75;
    const grid = new Mesh(
      new PlaneGeometry(80, 80),
      new ShaderMaterial({
        ...premul, side: DoubleSide, uniforms: {ring: {value: -1}, heat: {value: 0}, on: {value: 1}},
        vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float ring, heat, on; varying vec3 vP;
          float ln(vec2 p, float w){ vec2 g = abs(fract(p) - .5); vec2 d = fwidth(p); vec2 q = smoothstep(.5 - w - d, vec2(.5 - w * .4), g) * min(vec2(1.), vec2(w * 3.) / max(d, .001)); return max(q.x, q.y); }
          void main(){ float D = length(vP.xz - vec2(0., -18.)); float r = exp(-pow((D - ring) * .9, 2.)) * step(0., ring); float gone = step(0., ring) * smoothstep(ring + .5, ring - 2., D);
            vec2 p = vP.xz * .9 + r * .25 * normalize(vP.xz + vec2(.01, 18.)); float z = length(vP.xz - vec2(0., 2.)); float l = ln(p, .02) * exp(-z * .10) * on;
            vec3 c = mix(vec3(.05, .55, .75), vec3(1., .20, .05), clamp(gone + heat * .5, 0., 1.)) * l * (.8 + 2. * gone * exp((D - ring) * .25));
            c += vec3(1., .28, .07) * (r * 3. + heat * .16 * exp(-D * .12)) + vec3(.004, .006, .009); gl_FragColor = vec4(c, 1.); }`,
      }),
    );
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = G;
    const nuke = blast(mushroom, 19);
    nuke.position.set(-0.4, G + 9.3, -19);
    nuke.renderOrder = -2;
    const r = rng(160);
    const city = Array.from({length: 22}, (_, i) => {
      const h = 1.6 + r() * 3.4;
      const k = rack(i, 0.9, h, 0.8, 10);
      const p = new Group();
      p.position.set((i % 2 ? 1 : -1) * (1.6 + Math.floor(i / 2) * 0.95 + r() * 0.3), G, -7.5 - r() * 4);
      k.g.position.y = h / 2;
      for (const m of [k.body, k.front]) (m.set({fogD: 7}), m.s.tint.value.setScalar(0.25));
      p.add(k.g);
      scene.add(p);
      return {p, k, d: Math.hypot(p.position.x, p.position.z + 18)};
    });
    const hero = man('bust', tex.knot, 0.5, 21);
    hero.g.position.set(-0.17, -0.24, 0);
    const palm = cutout(poses.palm, 0.33 * anchors.palm.aspect, 0.33, {n: 70, seed: 22, depth: 0.01});
    const sp = sparks(700, 64, {speed: 16, size: 0.012, grav: 1, up: 0.2});
    sp.position.set(0, 0.2, -3);
    const rub = solid(rubbleGeo(160, 0.08, [6, 1.8, 1], 65), null, {hide: 1, lit: 1, power: 5, grav: 1.5, heat: 3, lift: 2.2, drag: 0.5}, 0.35);
    rub.position.set(0, 0.2, -3.5);
    rub.s.wind.value.set(0, 0, 7);
    scene.add(grid, nuke, hero.g, palm, sp, rub);
    const b = beat(29);
    const W = beat(30);
    return (t: number): Shot => {
      const T = t - b;
      const Q = t - W;
      nuke.play(T, 44, 1);
      nuke.bu.f.value = Math.min(43, nuke.bu.f.value);
      nuke.bu.burn.value = lerp(0.72, 0.95, seg(t, b, W));
      const ring = T > 0 ? 18 * (T / (W - b)) ** 1.25 : -1;
      const u = (grid.material as ShaderMaterial).uniforms;
      u.ring.value = ring;
      u.heat.value = 1.6 * hit(t, b, 1.1);
      city.forEach(({p, k, d}, i) => {
        const a = ring > d ? (ring - d) / 26 : -1;
        k.front.set({T: a, power: 7, lift: 1.8, heat: 3});
        p.rotation.x = a > 0 ? Math.min(1.5, a * a * 14) : 0;
        fireOn([k.body, k.front], [p.position.x * 0.4, 2, -14], 60 * hit(t, b, 1.2));
        p.visible = i < 40;
      });
      const e = env(t, 9);
      const raise = seg(t, beat(28), beat(28.45), easeOutExpo);
      palm.position.set(lerp(0.42, 0.25, raise), lerp(-0.75, 0.0, raise) + 0.006 * Math.sin(t * 3), lerp(0.5, 0.95, raise));
      palm.rotation.z = lerp(0.5, -0.05, raise) + 0.02 * Math.sin(t * 40) * hit(t, b, 2);
      palm.scale.setScalar(1.65);
      palm.split(0.004 + e * 0.012);
      palm.ghosts.forEach((m) => (m.position.z = -0.014));
      hero.g.split(0.008 + e * 0.04);
      hero.head.rotation.z = -0.05 + 0.04 * Math.sin(t * 2) + 0.05 * Math.sin(t * 70) * Math.max(0, seg(t, b, W)) * 0.5;
      const o = {power: 3.4, lift: 1.5, grav: 0.5, drag: 0.5, spin: 6, heat: 3.4, wave: 5, gap: 0.8 * seg(t, beat(29.5), beat(29.55))};
      shatterMan(hero, Q, o);
      palm.body.set({T: Q - 0.03, ...o});
      if (Q > 0) palm.split(0);
      for (const m of [hero.g.body, hero.head, palm.body]) (m.s.wind.value.set(0, 0.3, 3.6), m.s.impact.value.set(-0.3, 0, -0.4));
      fireOn([hero.g.body, hero.head, palm.body], [-0.2, 0.9, 1.6], 2.2 * hit(t, b, 1) + 3 * hit(t, W, 2));
      sp.su.T.value = Q + 0.12;
      rub.s.T.value = Q + 0.15;
      const f = aim(t, [0, 0.10, 2.05 - 0.12 * raise + 0.10 * seg(t, b, beat(31))], [0, 0.10, 0], 42, 0.012 * Math.sin(t * 2), 1 + 1.4 * seg(t, b, W));
      const heat = hit(t, b, 1.3);
      return {scene, camera: cam, samples: Q > 0 ? 10 : 7, lens: 0.012, focus: f, look: look({glow: {x: 0.5, y: 0.52, r: 0.55, rgb: [0.004 + 0.55 * heat, 0.012 + 0.13 * heat, 0.02 + 0.03 * heat], haze: 0.6}, hit: 0.8 * env(t, 6, 0.9), flash: 0.9 * hit(t, b, 9) + 1.5 * seg(t, beat(30.55), beat(31), (x) => x ** 3), bloom: 1.2, streak: 0.12 * heat})};
    };
  })();

  // ============================================================ the picture itself (31–)
  const over = (() => {
    const scene = new Scene();
    const D = 2;
    const size = 2 * D * Math.tan((20 * Math.PI) / 180);
    let pane: Solid | null = null;
    return {
      ready: () => pane !== null,
      freeze: () => {
        const cv = makeCanvas(S, S);
        cv.getContext('2d')!.drawImage(canvas, 0, 0);
        pane = sheet(texture(cv), size, size, {n: 210, cx: 0.05, cy: 0.05, seed: 170, depth: 0.03}, {power: 2.6, lift: 1.2, grav: 5, drag: 0.6, spin: 4, wave: 9, heat: 1.2});
        scene.add(pane);
      },
      shot: (t: number): Shot => {
        const T = t - beat(CUT.end);
        pane!.set({T: T - 0.02, gap: 1, fade: 1, gain: 1 - 0.75 * seg(T, 0.05, 0.42)});
        pose(cam, [0, 0, D], [0, 0, 0], 40);
        return {scene, camera: cam, samples: 10, look: look({bloom: 0.6, hit: 0.6 * hit(T, 0, 9), fade: 1 - seg(T, 0.3, 0.47)})};
      },
    };
  })();

  // ------------------------------------------------------------ captions + order
  const hud = new Scene();
  const caps = CAPTIONS.map(([a, b, s]) => {
    const cv = art.caption(s);
    const p = plane(texture(cv), cv.width * 0.6, cv.height * 0.6);
    hud.add(p);
    return {p, a, b};
  });
  const ORDER: Array<[number, (t: number) => Shot]> = [[CUT.desk, desk], [CUT.eye, space], [CUT.hold, hold], [CUT.logo, dial], [CUT.fall, fall], [CUT.giant, giant], [CUT.ruins, ruins], [CUT.portrait, portrait], [CUT.finale, finale]];
  const shotAt = (t: number, cut: number): Shot => {
    const s = cut >= beat(CUT.end) ? over.shot(t) : [...ORDER].reverse().find(([n], i) => cut >= beat(n) - 1e-6 || i === ORDER.length - 1)![1](t);
    caps.forEach(({p, a, b}) => {
      const k = seg(t, beat(a), beat(a) + 0.09, easeOutExpo);
      p.visible = t >= beat(a) && t < beat(b);
      p.position.set(Math.sin(t * 90) * 5 * env(t, 9), -462 - (1 - k) * 26, 0);
      p.scale.set(1, k, 1);
    });
    return {...s, hud};
  };
  const paint = (t: number, fps: number) => {
    const n = (t - beat(0)) / (beat(1) - beat(0));
    const e = env(t, 10);
    const f = finish.uniforms;
    const bit = BITS.find(([a, b]) => n >= a && n < b);
    f.time.value = t;
    f.split.value = 0.0011 + 0.011 * e;
    f.glitch.value = 0.9 * env(t, 9, 0.75) + (n > 5.8 && n < 6.2 ? 0.8 : 0);
    f.bit.value = bit ? 1 : 0;
    f.invert.value = bit?.[2] ?? 0;
    f.zoom.value = 1 + 0.05 * e;
    f.roll.value = 0.014 * e * Math.sin(Math.floor(n) * 2.4);
    f.shake.value.set(Math.sin(t * 131) * 0.012 * e, Math.cos(t * 149) * 0.012 * e);
    // a shot is chosen by the frame's own time, so a shutter never straddles a cut
    stage.render((x) => shotAt(x, t), t, 1 / fps);
  };
  return {
    draw: (frame: number, fps: number) => {
      const t = frame / fps;
      if (t >= beat(CUT.end) && !over.ready()) {
        paint(beat(CUT.end) - 0.03, fps);
        over.freeze();
      }
      paint(t, fps);
    },
  };
};

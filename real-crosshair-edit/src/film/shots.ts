// The 30 s brand film for projectreal.gg: every shot, camera move and line of copy.
// Facts on screen come from projectreal.gg as checked on 2026-12-29.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Points,
  Scene,
} from 'three';
import {clamp, easeInOut, easeOutCubic, easeOutExpo, lerp, smoothstep} from '../engine/bezier';
import {ensureFonts, loadImage} from '../engine/assets';
import {CUT, FILM_HEIGHT as H, FILM_WIDTH as W, FIRST_LINE, TYPED, USERS} from './cues';
import {EDITOR_H, EDITOR_W, INJECT, drawEditor} from './editor';
import {extrude, rng, scatter} from './mesh';
import {LOOK, createStage, crowdMaterial, metal, plane, texture, type Light, type Look, type Plane, type Shot} from './stage';

type V3 = [number, number, number];
const ASPECT = W / H;
/** 0→1 between two times */
export const seg = (t: number, a: number, b: number, ease: (x: number) => number = easeInOut) => ease(clamp((t - a) / (b - a), 0, 1));
/** decaying hit */
export const hit = (t: number, at: number, rate = 7) => (t < at ? 0 : Math.exp(-(t - at) * rate));
const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export const pose = (cam: PerspectiveCamera, pos: V3, at: V3, fov: number, roll = 0) => {
  cam.position.set(...pos);
  cam.up.set(Math.sin(roll), Math.cos(roll), 0);
  cam.fov = fov;
  cam.near = 0.02;
  cam.far = 200;
  cam.lookAt(...at);
  cam.updateProjectionMatrix();
  return Math.hypot(pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]);
};

export const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
};

type TextStyle = {size: number; weight?: number; track?: number; font?: string};
/** one text run as a stencil plane, em box centred vertically; `per` = world units per px */
const type_ = (s: string, {size, weight = 600, track = -0.045, font = 'Geist'}: TextStyle, per = 1) => {
  const res = 2;
  const pad = size * 0.3;
  const probe = makeCanvas(8, 8).getContext('2d')!;
  const css = `${weight} ${size}px "${font}"`;
  probe.font = css;
  probe.letterSpacing = `${track * size}px`;
  const w = probe.measureText(s).width;
  const cv = makeCanvas((w + pad * 2) * res, size * 1.7 * res);
  const c = cv.getContext('2d')!;
  c.scale(res, res);
  c.font = css;
  c.letterSpacing = `${track * size}px`;
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff';
  c.fillText(s, pad, size * 1.2);
  const p = plane(texture(cv), (cv.width / res) * per, (cv.height / res) * per, 1);
  return {mesh: p, width: w * per};
};

/** a line of copy in the HUD: words resolve from blur, one after another */
const copy = (hud: Scene, s: string, y: number, st: TextStyle, color: V3 = [1, 1, 1]) => {
  const words = s.split(' ').map((w) => type_(w, st));
  const gap = st.size * (0.26 + (st.track ?? -0.045));
  const total = words.reduce((a, w) => a + w.width, 0) + gap * (words.length - 1);
  let x = -total / 2;
  for (const w of words) {
    w.mesh.position.x = x + w.width / 2;
    w.mesh.userData.x = w.mesh.position.x;
    (w.mesh.u.tint.value as Color).setRGB(...color);
    x += w.width + gap;
    hud.add(w.mesh);
  }
  return (t: number, from: number, to: number, stagger = 0.06) =>
    words.forEach(({mesh}, i) => {
      const a = seg(t, from + i * stagger, from + i * stagger + 0.55, easeOutExpo);
      const b = seg(t, to - 0.22, to, easeInOut);
      mesh.visible = a > 0 && b < 1;
      mesh.u.opacity.value = Math.min(1, a * 1.3) * (1 - b);
      mesh.u.blur.value = (1 - a) * 22 + b * 14;
      mesh.position.y = y - (1 - a) * st.size * 0.42 + b * st.size * 0.16;
    });
};
const FINE: TextStyle = {size: 21, weight: 500, track: 0};
const FINE_Y = -478;
const FINE_COL: V3 = [0.34, 0.36, 0.42];

/** numerals / symbols as solid metal */
const metalText = (s: string, height: number, depth: number) => {
  const px = 700;
  const probe = makeCanvas(8, 8).getContext('2d')!;
  const css = `700 ${px}px "Geist"`;
  probe.font = css;
  probe.letterSpacing = `${-0.03 * px}px`;
  const w = probe.measureText(s).width;
  const cv = makeCanvas(w + 160, px * 1.25);
  const c = cv.getContext('2d', {willReadFrequently: true})!;
  c.font = css;
  c.letterSpacing = `${-0.03 * px}px`;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.filter = 'blur(3px)';
  c.fillText(s, 80, cv.height / 2);
  return extrude(cv, {scale: height / px, depth, bevel: (height / px) * 13, step: 3, sigma: 4});
};

export const createFilm = async (canvas: HTMLCanvasElement, resolve: (src: string) => string) => {
  await ensureFonts(resolve);
  const symbol = await loadImage(resolve('brand/real-symbol.svg'));
  const stage = createStage(canvas);
  const cam = new PerspectiveCamera(30, ASPECT, 0.02, 200);
  const white = (() => {
    const c = makeCanvas(8, 8);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 8, 8);
    return texture(c);
  })();
  const look = (o: Partial<Look>): Look => ({...LOOK, ...o});

  // ------------------------------------------------------------ the mark
  const LOGO_W = 3;
  const mark = makeCanvas(1400, 1300);
  const mk = mark.getContext('2d', {willReadFrequently: true})!;
  mk.filter = 'blur(3px)'; // the official file is pixel-traced: melt the staircase before tracing it
  mk.drawImage(symbol, 80, 76.5, 1240, 1147);
  const markScale = LOGO_W / 1240;
  const markGeo = extrude(mark, {scale: markScale, depth: 0.4, bevel: 0.05, step: 3, sigma: 7, bevelSteps: 9});

  // ============================================================ 1 · one line (0–4)
  const line = (() => {
    const scene = new Scene();
    const em = 1;
    const adv = 0.6 * em;
    const cv = makeCanvas(FIRST_LINE.length * 0.6 * 240 + 80, 400);
    const c = cv.getContext('2d')!;
    c.font = '500 240px "Geist Mono"';
    c.fillStyle = '#fff';
    c.fillText(FIRST_LINE, 40, 270);
    const wW = cv.width / 240;
    const hW = cv.height / 240;
    const x0 = 40 / 240;
    const tex = texture(cv);
    const Y = 0.62;
    const parts: Plane[] = [];
    const cursors: Plane[] = [];
    for (const s of [1, -1]) {
      const p = plane(tex, wW, hW, 1);
      p.position.set(wW / 2 - x0, s * Y, 0);
      p.scale.y = s;
      const k = plane(white, 0.07, 1.02, 1);
      k.position.set(0, s * (Y + 0.02), 0.002);
      (k.u.tint.value as Color).setRGB(0.62, 0.7, 1);
      k.u.radius.value = 0.02;
      if (s < 0) p.u.reflY.value = k.u.reflY.value = 0.34;
      parts.push(p);
      cursors.push(k);
      scene.add(p, k);
    }
    const typedAt = (t: number) => TYPED.filter((x) => x <= t).length;
    const end = TYPED[TYPED.length - 1];
    return (t: number): Shot => {
      const n = typedAt(t);
      // smooth head position: glide between key presses
      const last = n ? TYPED[n - 1] : 0;
      const head = n ? n - 1 + seg(t, last, last + 0.07, easeOutCubic) : 0;
      const follow = clamp((t - 0.95) / (end - 0.95), 0, 1) * FIRST_LINE.length;
      const x = follow * adv;
      const pull = seg(t, 1.9, 3.35);
      const dive = seg(t, 3.55, 4, (v) => v * v * v);
      const mid = (FIRST_LINE.length * adv) / 2;
      const dist = lerp(lerp(3.3, 20.5, pull), 11, dive);
      const yaw = lerp(-0.52, -0.05, pull);
      const cx = lerp(x + 0.15, mid, pull);
      const f = pose(cam, [cx + Math.sin(yaw) * dist, Y + lerp(0.22, 0.5, pull), Math.cos(yaw) * dist], [cx, Y - lerp(0.02, 0.25, pull), 0], 30, lerp(-0.035, 0, pull));
      const blink = t < 0.95 ? (t % 0.5 < 0.28 ? 1 : 0.04) : t > end + 0.25 ? ((t - end) % 0.5 < 0.3 ? 1 : 0.04) : 1;
      const enter = hit(t, 3.5, 6);
      parts.forEach((p) => {
        p.u.clipX.value = (x0 + head * adv) / wW;
        p.u.focus.value = f;
        p.u.aperture.value = lerp(0.05, 0.02, pull);
        p.u.taps.value = t < 2.8 ? 3 : 6;
        p.u.gain.value = 0.92 + enter * 2.5;
        p.u.opacity.value = 1 - seg(t, 3.75, 3.98);
      });
      cursors.forEach((k) => {
        k.position.x = head * adv + 0.07;
        k.u.focus.value = f;
        k.u.aperture.value = 0.05;
        k.u.gain.value = 3.2 + enter * 6;
        k.u.opacity.value = blink * seg(t, 0.15, 0.4) * (1 - seg(t, 3.75, 3.98));
      });
      const g = 0.012 + 0.03 * blink * seg(t, 0.1, 0.8) + enter * 0.08;
      return {
        scene,
        camera: cam,
        samples: t < 2.8 ? 10 : 6, // the typing macro moves ~40 px per shutter
        look: look({glow: {x: 0.5, y: 0.42, r: 0.75, rgb: [g * 0.45, g * 0.55, g], haze: 0.8}, bloom: 1.5, streak: 0.05 + enter * 0.4, fade: seg(t, 0, 0.3) * (1 - seg(t, 3.85, 4))}),
      };
    };
  })();

  // ============================================================ 2 · macros of the mark (4–8)
  const tease = (() => {
    const scene = new Scene();
    const m = metal();
    scene.add(new Mesh(markGeo, m.material));
    // [from, to, target from, target to, fov, roll]
    const cams: Array<[V3, V3, V3, V3, number, number]> = [
      [[1.75, -1.35, 1.0], [1.45, -1.15, 1.15], [0.35, -0.1, 0.1], [0.42, 0.02, 0.1], 26, 0.3],
      [[-1.9, 0.75, 0.75], [-1.75, 0.5, 0.95], [-0.75, 0.12, 0.15], [-0.65, 0.12, 0.15], 26, -0.2],
      [[1.2, 1.75, 1.25], [0.85, 1.75, 1.35], [0.85, 0.72, 0.1], [0.72, 0.66, 0.1], 24, -0.12],
      [[0.15, -0.35, 5.2], [0, 0, 7.0], [0, 0, 0], [0, 0, 0], 30, 0],
    ];
    return (t: number): Shot => {
      const i = clamp(Math.floor(t - CUT.tease), 0, 3);
      const u = t - CUT.tease - i;
      const [p0, p1, a0, a1, fov, roll] = cams[i];
      const k = easeOutCubic(clamp(u, 0, 1));
      const f = pose(cam, mix3(p0, p1, k), mix3(a0, a1, k), fov, roll);
      // one long strip light sweeps through, one soft key, one cold rim
      const s = lerp(-3.4, 3.4, i === 3 ? seg(u, 0.05, 0.7) : u);
      const ls: Light[] = [
        {c: [s, 1.4 + s * 0.2, 2.6], u: [0.16, 0.05, 0], v: [-0.6, 2.6, 0], rgb: [1, 0.99, 0.97], power: i === 3 ? 7 : 5.5},
        {c: [-3.4, 2.4, 1.8], u: [0, 0, 0.9], v: [0.3, 1.2, 0], rgb: [0.42, 0.52, 1], power: i === 3 ? 0.7 : 2.6},
        {c: [3.2, -2.6, 1.6], u: [0.9, 0, 0.6], v: [0, 0.35, 0], rgb: [0.3, 0.4, 1], power: i === 3 ? 0.5 : 2.2},
        {c: [0, 4.6, 0.4], u: [2.8, 0, 0], v: [0, 0, 0.5], rgb: [0.9, 0.94, 1], power: 1.5},
      ];
      m.light(ls);
      m.u.rough.value = 0.09;
      m.u.ambient.value = i === 3 ? 0.06 : 0.16;
      const kick = hit(u, 0, 9);
      return {
        scene,
        camera: cam,
        samples: i === 3 ? 6 : 18,
        lens: i === 3 ? 0 : 0.016,
        focus: f * 0.93,
        look: look({glow: {x: 0.5, y: 0.5, r: 0.8, rgb: [0.006, 0.009, 0.022], haze: 0.9}, bloom: 1.1, streak: 0.16, exposure: 1 + kick * 0.5, fade: seg(t, i === 0 ? 4 : 0, i === 0 ? 4.12 : 0.01) * (1 - seg(t, 7.62, 7.78))}),
      };
    };
  })();

  // ============================================================ 3 · "Run every script." + the editor (8–13.5)
  const words = (() => {
    const scene = new Scene();
    const per = 1 / 260;
    const list = ['Run', 'every', 'script.'].map((s) => type_(s, {size: 520, weight: 700, track: -0.05}, per));
    let x = 0;
    const centers: number[] = [];
    const all: Plane[] = [];
    list.forEach((w, i) => {
      const cx = x + w.width / 2;
      centers.push(cx);
      x += w.width + 1.1;
      const geoH = 520 * 1.7 * per;
      // baseline sits just above the floor
      const base = geoH / 2 - 1.2 * 520 * per;
      for (const s of [1, -1]) {
        const p = s > 0 ? w.mesh : plane(w.mesh.u.map.value, (w.mesh.u.size.value as {x: number}).x, geoH, 1);
        p.scale.y = s;
        p.position.set(cx, s * (0.52 - base), -i * 0.9); // descenders clear the floor
        p.u.sheen.value = 0.25;
        if (s < 0) p.u.reflY.value = 0.3;
        p.userData.i = i;
        all.push(p);
        scene.add(p);
      }
    });
    return (t: number): Shot => {
      const a = seg(t, 8.42, 8.72, easeInOut);
      const b = seg(t, 8.92, 9.22, easeInOut);
      const at = (arr: number[]) => lerp(lerp(arr[0], arr[1], a), arr[2], b);
      const drift = (t - 8) * 0.12;
      const cx = at(centers);
      const cz = at([0, -0.9, -1.8]);
      const d = at([5.6, 7.6, 7.4]) - drift * 1.3;
      const f = pose(cam, [cx - 0.9 + drift, 0.75, cz + d], [cx, 0.98, cz], 34, 0.012 * Math.sin(t * 3));
      const moving = (a > 0 && a < 1) || (b > 0 && b < 1);
      all.forEach((p) => {
        const on = [8, 8.5, 9][p.userData.i];
        p.visible = t >= on - 0.12;
        p.u.gain.value = 0.95 + 3.2 * hit(t, on, 11);
        p.u.focus.value = f;
        p.u.aperture.value = moving ? 0 : 0.035; // the shutter is doing the blurring
      });
      const k = hit(t, 8, 6) + 0.7 * hit(t, 8.5, 9) + 0.7 * hit(t, 9, 9);
      return {
        scene,
        camera: cam,
        samples: moving ? 18 : 5,
        look: look({
          glow: {x: 0.5, y: 0.5, r: 0.75, rgb: [0.012 + 0.07 * k, 0.017 + 0.095 * k, 0.06 + 0.3 * k], haze: 0.8},
          bloom: 0.95,
          streak: 0.2 + k * 0.3,
          flash: 0.2 * hit(t, 8, 16),
          hit: hit(t, 8, 9) + 0.35 * hit(t, 8.5, 12) + 0.35 * hit(t, 9, 12),
        }),
      };
    };
  })();

  const editor = (() => {
    const scene = new Scene();
    const hud = new Scene();
    const caption = copy(hud, 'A Real Luau editor.', -402, {size: 62});
    const fine = copy(hud, 'Screen simulated.', FINE_Y, FINE, FINE_COL);
    const tex = texture(drawEditor(symbol));
    const EW = 6.4;
    const S = EW / EDITOR_W;
    const EH = EDITOR_H * S;
    const Y = EH / 2 + 0.28;
    const rig = new Group();
    const wins = [1, -1].map((s) => {
      const p = plane(tex, EW, EH);
      p.position.y = s * Y;
      p.scale.y = s;
      p.u.radius.value = 12 * S;
      if (s < 0) p.u.reflY.value = 0.26;
      p.u.hot.value.set(INJECT.x / EDITOR_W, 1 - INJECT.y / EDITOR_H, 33 * S, 11.5 * S);
      rig.add(p);
      return p;
    });
    // pointer
    const pc = makeCanvas(256, 256);
    const c = pc.getContext('2d')!;
    c.scale(12, 12);
    c.beginPath();
    for (const [x, y] of [[3, 2], [3, 17], [7, 13.4], [9.6, 19.2], [12.2, 18], [9.7, 12.4], [15, 12]]) c.lineTo(x, y);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 1.6;
    c.strokeStyle = '#000';
    c.fillStyle = '#fff';
    c.stroke();
    c.fill();
    const mouse = plane(texture(pc), 0.24, 0.24);
    mouse.renderOrder = 1; // sorted by centre it would land behind the window
    rig.add(mouse);
    scene.add(rig);
    const bx = (INJECT.x - EDITOR_W / 2) * S;
    const by = Y - (INJECT.y - EDITOR_H / 2) * S;
    return (t: number): Shot => {
      const inn = seg(t, 9.5, 10.5, easeOutExpo);
      const slow = seg(t, 9.5, 12.1, (v) => v);
      const whip = seg(t, 12.0, 12.55);
      const push = seg(t, 12.5, 13.5, (v) => v);
      const yaw = lerp(1.0, 0.46, inn) - 0.42 * slow;
      const d = lerp(4.4, 9.9, inn) - slow * 0.8;
      const hero: V3 = [Math.sin(yaw) * d, lerp(0.7, 2.0, inn), Math.cos(yaw) * d];
      const heroAt: V3 = [lerp(0.8, 0, inn), lerp(2.1, 1.74, inn), 0];
      const mp: V3 = [bx - 0.62 + push * 0.1, by - 0.34, 1.75 - push * 0.2];
      const ma: V3 = [bx - 0.1, by - 0.03, 0];
      const f = pose(cam, mix3(hero, mp, whip), mix3(heroAt, ma, whip), lerp(34, 30, whip), lerp(lerp(0.09, 0, inn), -0.06, whip));
      const click = 13;
      const press = hit(t, click, 5);
      wins.forEach((p) => {
        p.u.focus.value = f;
        p.u.aperture.value = lerp(lerp(0.03, 0.012, inn), 0.028, whip);
        p.u.edge.value = 0.8 + 2.2 * hit(t, 9.5, 2) + press * 5;
        p.u.edgePos.value = t < 12.6 ? 0.1 + (t - 9.5) * 0.42 : 0.55 + seg(t, click, click + 0.6, easeOutCubic) * 0.9;
        p.u.hotGain.value = 0.35 * seg(t, 12.5, 12.9) + press * 2.2;
        p.u.gain.value = 1.12;
      });
      const mv = seg(t, 12.3, 12.88, easeInOut);
      const tap = 1 - 0.16 * (t < click ? seg(t, click - 0.08, click) : hit(t, click, 14));
      mouse.visible = t > 12.2;
      mouse.scale.setScalar(tap);
      mouse.position.set(lerp(bx - 1.6, bx + 0.09, mv), lerp(by - 1.1, by - 0.1, mv) + 0.12 * Math.sin(mv * Math.PI), 0.05);
      mouse.u.focus.value = f;
      mouse.u.aperture.value = 0.02;
      caption(t, 10.35, 12.0);
      fine(t, 10.35, 12.0, 0.02);
      const k = hit(t, 9.5, 5);
      return {
        scene,
        hud: t < 12.05 ? hud : undefined,
        camera: cam,
        samples: t < 9.9 || (t > 12 && t < 12.6) ? 10 : 5,
        look: look({
          glow: {x: 0.5, y: lerp(0.62, 0.5, whip), r: 0.72, rgb: [0.028 + 0.09 * k + press * 0.07, 0.036 + 0.11 * k + press * 0.09, 0.125 + 0.3 * k + press * 0.3], haze: 0.8},
          bloom: 1.05,
          streak: 0.12 + press * 0.5,
          hit: hit(t, 9.5, 11) * 0.7 + press * 0.35,
          exposure: 1 + 0.9 * hit(t, 9.5, 12),
        }),
      };
    };
  })();

  // ============================================================ 4 · metal numerals (13.5–15, 18–20)
  const numeral = (s: string, at: number, end: number, line1: string, fineText: string, yaw0: number, height: number) => {
    const scene = new Scene();
    const hud = new Scene();
    const m = metal();
    const body = new Mesh(metalText(s, height, 0.55), m.material);
    body.position.y = 0.35;
    scene.add(body);
    const cap = copy(hud, line1, -330, {size: 84});
    const fine = copy(hud, fineText, FINE_Y, FINE, FINE_COL);
    return (t: number): Shot => {
      const u = t - at;
      const k = seg(t, at, at + 1.1, easeOutExpo);
      body.rotation.y = lerp(yaw0, yaw0 * 0.16, k) - u * 0.05 * Math.sign(yaw0);
      body.rotation.x = lerp(0.35, 0.04, k);
      const f = pose(cam, [0, 0.1, lerp(4.6, 7.6, k) - u * 0.16], [0, 0.0, 0], 32);
      const sw = lerp(-4.6, 4.6, seg(t, at - 0.05, at + 0.95, easeInOut));
      const sw2 = lerp(5, -5, seg(t, at + 0.7, end + 0.2, easeInOut));
      m.light([
        {c: [sw, 1, 3.6], u: [0.35, 0, 0], v: [-0.9, 3.2, 0], rgb: [1, 0.99, 0.97], power: 5},
        {c: [sw2, 0.5, 4.2], u: [0.14, 0, 0], v: [0.7, 3, 0], rgb: [0.85, 0.9, 1], power: 3.4},
        {c: [0, 5.2, 1.6], u: [4, 0, 0], v: [0, 0.4, 1.1], rgb: [0.95, 0.97, 1], power: 2.2},
        {c: [0, 4.05 - u * 0.12, 8], u: [9, 0.9, 0], v: [-0.36, 3.6, 0], rgb: [0.72, 0.78, 1], power: 0.78}, // big overhead bounce: bright top, dark horizon
        {c: [-5, -0.5, 1.4], u: [0, 0, 1.6], v: [0, 2.6, 0], rgb: [0.3, 0.42, 1], power: 2.6},
        {c: [5, -0.8, 1.4], u: [0, 0, 1.6], v: [0, 2.6, 0], rgb: [0.5, 0.45, 1], power: 2.2},
      ]);
      m.u.rough.value = 0.07;
      m.u.ambient.value = 0.3;
      cap(t, at + 0.18, end + 0.4);
      fine(t, at + 0.3, end + 0.4, 0.015);
      const p = hit(t, at, 5);
      return {
        scene,
        hud,
        camera: cam,
        samples: u < 0.5 ? 12 : 6,
        focus: f,
        look: look({
          glow: {x: 0.5, y: 0.58, r: 0.62, rgb: [0.022 + p * 0.1, 0.029 + p * 0.13, 0.11 + p * 0.38], haze: 0.75},
          bloom: 1.1,
          streak: 0.14 + p * 0.3,
          hit: p * 0.8,
          exposure: 1 + 0.6 * hit(t, at, 10),
        }),
      };
    };
  };
  const five = numeral('<5s', CUT.five, CUT.hub, 'From click to injected.', 'Injection speed as listed on projectreal.gg.', -0.75, 2.5);
  const free = numeral('$0', CUT.free, CUT.one, 'Free, with daily keys.', 'A new 24-hour key every 23 hours, unlocked through ad-steps. Plus and Pro plans available.', 0.8, 2.45);

  // ============================================================ 5 · ScriptHub: a wall of scripts lights up (15–18)
  const hub = (() => {
    const scene = new Scene();
    const hud = new Scene();
    const cap = copy(hud, 'ScriptHub, built in.', -4, {size: 128, weight: 600});
    const card = makeCanvas(1040, 720);
    const cc = card.getContext('2d', {willReadFrequently: true})!;
    cc.beginPath();
    cc.roundRect(20, 20, 1000, 680, 70);
    cc.fill();
    const geo = extrude(card, {scale: 0.001, depth: 0.075, bevel: 0.016, step: 18, sigma: 6, bevelSteps: 3});
    const COLS = 27;
    const ROWS = 19;
    const N = COLS * ROWS;
    const m = metal(true);
    const mesh = new InstancedMesh(geo, m.material, N);
    mesh.frustumCulled = false;
    const info = new InstancedBufferAttribute(new Float32Array(N * 2), 2);
    geo.setAttribute('info', info);
    scene.add(mesh);
    const o = new Object3D();
    const r = rng(7);
    const jit = Array.from({length: N}, () => r());
    return (t: number): Shot => {
      const u = t - CUT.hub;
      const settle = seg(t, 15, 17.1, easeInOut);
      const quiet = seg(t, 16.35, 16.9);
      for (let i = 0; i < N; i++) {
        const gx = (i % COLS) - (COLS - 1) / 2;
        const gy = Math.floor(i / COLS) - (ROWS - 1) / 2;
        const x = gx * 1.1;
        const y = gy * 0.78;
        // a wave of flips spreads from lower left, on the beat
        const d = Math.hypot(gx + 6, (gy + 4) * 0.8);
        const flip = seg(u, d * 0.066 + jit[i] * 0.1, d * 0.066 + jit[i] * 0.1 + 0.62, easeInOut);
        const lift = Math.sin(flip * Math.PI);
        const swell = 0.12 * Math.sin(x * 0.8 + y * 0.6 - u * 2.2);
        o.position.set(x, y, lift * 0.55 + swell);
        o.rotation.set(0, Math.PI * (1 - flip), 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        // the middle dims so the copy can sit on it
        const well = (1 - quiet * 0.97 * Math.exp(-((x / 6.2) ** 4) - (y / 1.35) ** 4)) * (1 - 0.6 * settle * smoothstep(3.5, 9, Math.hypot(x, y * 1.5)));
        info.setXY(i, flip * well * (0.55 + 0.45 * jit[i]) * (1 + 1.5 * lift), i);
      }
      mesh.instanceMatrix.needsUpdate = true;
      info.needsUpdate = true;
      const f = pose(cam, mix3([-5.6, -4.6, 2.5], [0, 0, 10.6 - u * 0.25], settle), mix3([-3.7, -1.9, 0], [0, 0, 0], settle), lerp(44, 36, settle), lerp(-0.34, 0, settle));
      m.light([
        {c: [lerp(-9, 9, u / 3), 5, 5], u: [1.2, 0, 0], v: [0, 4, 1], rgb: [0.8, 0.87, 1], power: 3},
        {c: [0, 9, 3], u: [9, 0, 0], v: [0, 0.6, 1.4], rgb: [0.5, 0.6, 1], power: 2.4},
      ]);
      m.u.rough.value = 0.1;
      m.u.ambient.value = 0.12;
      cap(t, 16.45, 18.3, 0.08);
      const p = hit(t, 15, 6);
      return {
        scene,
        hud: t > 16.3 ? hud : undefined,
        camera: cam,
        samples: settle < 0.75 ? 11 : 5,
        lens: settle < 0.75 ? lerp(0.05, 0, settle / 0.75) : 0,
        focus: f * 0.95,
        look: look({glow: {x: 0.5, y: 0.5, r: 0.9, rgb: [0.004, 0.006, 0.026], haze: 0.6}, bloom: 1.5, streak: 0.1 + p * 0.3, hit: p * 0.6, exposure: 1 + 1.2 * hit(t, 15, 9)}),
      };
    };
  })();

  // ============================================================ 6 · one light, then everyone (20–26) and 7 · the lockup (26–30)
  const crowd = (() => {
    const scene = new Scene();
    const hud = new Scene();
    const r = rng(355);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(scatter(mark, USERS, markScale, r), 3));
    const seeds = new Float32Array(USERS * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = r();
    seeds[3] = -0.5; // vertex 0 is the first user
    g.setAttribute('seed', new BufferAttribute(seeds, 4));
    // sum of four uniforms ≈ normal: arm spread and disk thickness
    const gauss = new Float32Array(USERS * 2);
    for (let i = 0; i < gauss.length; i++) gauss[i] = r() + r() + r() + r() - 2;
    g.setAttribute('gauss', new BufferAttribute(gauss, 2));
    const mat = crowdMaterial();
    const pts = new Points(g, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const c1 = copy(hud, 'This is one Real user.', -200, {size: 64});
    const c2 = copy(hud, 'These are the other 354,999.', -372, {size: 74});
    const fine = copy(hud, '355K+ users listed on projectreal.gg. One light each.', FINE_Y, FINE, FINE_COL);
    return {
      points: pts,
      mat,
      shot: (t: number): Shot => {
        const T = t - CUT.one;
        const wide = seg(T, 1.45, 3.1, easeOutCubic);
        const front = seg(T, 3.3, 5.7);
        const spin = 0.35 + (T - 1.5) * 0.3;
        const d = lerp(3.4, 6.7, wide) - 0.55 * Math.max(0, T - 2.2);
        const orbit: V3 = [Math.sin(spin * wide) * d, lerp(0, 2.35, wide), Math.cos(spin * wide) * d];
        const f = pose(cam, mix3(orbit, [0, 0, 7.4 - seg(T, 5, 6, (v) => v) * 0.25], front), [0, lerp(0, -0.25, wide) * (1 - front), 0], lerp(34, 30, front), 0.12 * wide * (1 - front));
        const n = T < 1.4 ? 3 : 5;
        mat.uniforms.T.value = T;
        mat.uniforms.focus.value = f;
        mat.uniforms.aperture.value = lerp(0.05, 0.012, front);
        c1(t, 20.12, 21.42, 0.05);
        c2(t, 21.85, 23.65, 0.06);
        fine(t, 21.95, 23.65, 0.02);
        const b = hit(T, 1.5, 3);
        const charge = seg(T, 4.6, 6, (v) => v * v);
        return {
          scene,
          hud: t < 23.7 ? hud : undefined,
          camera: cam,
          samples: n,
          look: look({
            glow: {x: 0.5, y: 0.5, r: lerp(0.4, 0.9, wide), rgb: [0.003 + 0.004 * wide + b * 0.03 + charge * 0.012, 0.004 + 0.006 * wide + b * 0.04 + charge * 0.018, 0.012 + 0.026 * wide + b * 0.15 + charge * 0.08], haze: 0.85},
            bloom: 1.7 + charge * 0.9,
            streak: 0.14 + b * 0.5 + charge * 0.35,
            hit: b * 0.5,
          }),
        };
      },
    };
  })();

  const finale = (() => {
    const scene = new Scene();
    const m = metal();
    const body = new Mesh(markGeo, m.material);
    scene.add(body);
    const dust = new Points(crowd.points.geometry, crowd.mat);
    dust.frustumCulled = false;
    dust.renderOrder = 2;
    scene.add(dust);
    const word = type_('Real', {size: 420, weight: 600, track: -0.055}, 1 / 385);
    word.mesh.position.z = 0.1;
    scene.add(word.mesh);
    const hud = new Scene();
    const url = copy(hud, 'projectreal.gg', -196, {size: 116, weight: 600});
    const sub = copy(hud, 'Free download for Windows', -304, {size: 42, weight: 500, track: -0.01}, [0.42, 0.45, 0.54]);
    return (t: number): Shot => {
      const T = t - CUT.one;
      const u = t - CUT.logo;
      const slide = seg(t, 26.95, 27.6);
      const small = 0.44;
      const scale = lerp(1, small, slide);
      const gap = 0.3;
      const total = LOGO_W * small + gap + word.width;
      const lx = -total / 2 + (LOGO_W * small) / 2;
      body.scale.setScalar(scale * (1 + 0.05 * hit(t, 26, 7)));
      body.position.set(lerp(0, lx, slide), lerp(0, 0.42, slide), 0);
      body.rotation.y = 0.05 * Math.sin(u * 1.1) * (1 - slide);
      const wr = seg(t, 27.38, 28.05, easeOutExpo);
      const wx = -total / 2 + LOGO_W * small + gap + word.width / 2;
      word.mesh.position.x = wx + (1 - wr) * 0.35;
      word.mesh.position.y = 0.42;
      word.mesh.visible = wr > 0;
      word.mesh.u.opacity.value = wr;
      word.mesh.u.blur.value = (1 - wr) * 26;
      const f = pose(cam, [0, 0, 7.15 - u * 0.09], [0, 0, 0], 30);
      const s1 = lerp(-1.2, 7, seg(t, 25.8, 27.0, easeOutCubic));
      const s2 = lerp(-6, 6, seg(t, 27.7, 29.1));
      const boom = hit(t, 26, 6);
      m.light([
        {c: [s1, 0.8, 3.6], u: [0.9, 0, 0], v: [-1, 3.6, 0], rgb: [1, 0.99, 0.97], power: 5 + 6 * boom},
        {c: [s2, 0.6, 3.4], u: [0.2, 0, 0], v: [-1, 3.6, 0], rgb: [1, 1, 1], power: 4.5},
        {c: [0, 5.4, 2.4], u: [5, 0, 0], v: [0, 0.6, 1.5], rgb: [0.95, 0.97, 1], power: 2},
        {c: [0, lerp(2.2, 1.2, slide), 9], u: [9, 0, 0], v: [0, 4.4, 0], rgb: [0.93, 0.95, 1], power: lerp(0.84, 0.94, slide)}, // reads as the white mark the site uses
        {c: [-5, -1, 1.2], u: [0, 0, 1.8], v: [0, 3, 0], rgb: [0.32, 0.44, 1], power: 3},
        {c: [5.4, -1, 1.2], u: [0, 0, 1.8], v: [0, 3, 0], rgb: [0.55, 0.5, 1], power: 2.6},
      ]);
      m.u.rough.value = 0.12;
      m.u.ambient.value = 0.5;
      m.u.reveal.value = 1;
      crowd.mat.uniforms.T.value = T;
      crowd.mat.uniforms.focus.value = f;
      crowd.mat.uniforms.aperture.value = 0.05;
      dust.visible = u < 2.6;
      url(t, 27.95, 32);
      sub(t, 28.35, 32, 0.04);
      return {
        scene,
        hud,
        camera: cam,
        samples: u < 0.4 || (slide > 0 && slide < 1) ? 10 : 7,
        look: look({
          glow: {x: 0.5, y: 0.54, r: 0.8, rgb: [0.016 + 0.42 * boom, 0.022 + 0.52 * boom, 0.085 + 1.1 * boom], haze: 0.75},
          bloom: 1.15 + boom,
          streak: 0.12 + boom * 0.7,
          flash: 1.5 * hit(t, 26, 20),
          hit: hit(t, 26, 5) * 1.2,
          fade: 1 - seg(t, 29.55, 29.96),
        }),
      };
    };
  })();

  const pick = (t: number) => {
    if (t < CUT.tease) return line;
    if (t < CUT.drop) return tease;
    if (t < CUT.editor) return words;
    if (t < CUT.five) return editor;
    if (t < CUT.hub) return five;
    if (t < CUT.free) return hub;
    if (t < CUT.one) return free;
    if (t < CUT.logo) return crowd.shot;
    return finale;
  };

  return {
    draw: (frame: number, fps: number) => {
      const t = frame / fps;
      stage.render(pick(t + 1e-6), t + 1e-6, 1 / fps);
    },
  };
};

// "In this town" story renderer: three.js world + 2D overlay, one frame per renderFrame(i) call.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 1080, H = 1920;
const PI = Math.PI;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const out = document.createElement('canvas');
out.width = W; out.height = H;
document.body.appendChild(out);
const g2 = out.getContext('2d');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 400);
let root = new THREE.Group();
scene.add(root);

// ---------------------------------------------------------------- helpers
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => 0.5 - 0.5 * Math.cos(PI * clamp01(x));
const seg = (u, a, b) => clamp01((u - a) / (b - a)); // 0..1 progress of u inside [a,b]
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TEX = {};
function canvasTex(key, w, h, draw, repeat) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return (TEX[key] = t);
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const tmat = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...o });
function box(w, h, d, m, r = 0) {
  const geo = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const me = new THREE.Mesh(geo, m);
  me.castShadow = me.receiveShadow = true;
  return me;
}
function mesh(geo, m) { const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; return me; }
function at(obj, x, y, z, parent = root) { obj.position.set(x, y, z); parent.add(obj); return obj; }

// ---------------------------------------------------------------- textures
const noiseFill = (g, w, h, base, amp, n, seed) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * amp})`; g.fillRect(r() * w, r() * h, 2 + r() * 4, 2 + r() * 4); }
};
const brickTex = (rep = [2, 4]) => canvasTex('brick' + rep, 256, 256, (g, w, h) => {
  g.fillStyle = '#bfae9c'; g.fillRect(0, 0, w, h);
  const r = rng(7);
  for (let y = 0, row = 0; y < h; y += 16, row++) for (let x = row % 2 ? -16 : 0; x < w; x += 32) {
    const v = 0.85 + r() * 0.25; g.fillStyle = `rgb(${140 * v | 0},${58 * v | 0},${42 * v | 0})`; g.fillRect(x + 1, y + 1, 30, 14);
  }
}, rep);
const asphaltTex = () => canvasTex('asphalt', 256, 256, (g, w, h) => noiseFill(g, w, h, '#5d6169', 0.18, 2500, 3), [6, 60]);
const woodTex = (rep = [6, 6]) => canvasTex('wood' + rep, 256, 256, (g, w, h) => {
  const r = rng(11);
  for (let x = 0; x < w; x += 32) { const v = 0.85 + r() * 0.25; g.fillStyle = `rgb(${168 * v | 0},${112 * v | 0},${68 * v | 0})`; g.fillRect(x, 0, 32, h); g.fillStyle = 'rgba(60,35,20,0.5)'; g.fillRect(x, 0, 2, h); }
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(90,55,30,0.15)'; g.fillRect(r() * w, r() * h, 1, 20 + r() * 40); }
}, rep);
const grassTex = () => canvasTex('grass', 256, 256, (g, w, h) => noiseFill(g, w, h, '#5f8f3e', 0.2, 4000, 5), [20, 20]);
const stripeTex = (c1, c2) => canvasTex('stripe' + c1 + c2, 64, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(0, i * 8, 64, 8); } });
const nemesTex = () => canvasTex('nemes', 64, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#2f4fa8' : '#e2b440'; g.fillRect(0, i * 8, 64, 8); } });

const FONT = 'Montserrat';
function fitFont(g, text, weight, size, maxW) {
  let s = size;
  do { g.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > maxW && s > 10);
  return s + 2;
}
function boardTex(lines, big = false) {
  return canvasTex('board' + lines.join('|'), 1024, 680, (g, w, h) => {
    g.fillStyle = '#2d5a3c'; g.fillRect(0, 0, w, h);
    const r = rng(lines.join('').length);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.04})`; g.beginPath(); g.ellipse(r() * w, r() * h, 40 + r() * 120, 10 + r() * 30, r(), 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length, lh = big ? 300 : Math.min(170, (h - 60) / n);
    lines.forEach((t, i) => {
      const y = h / 2 + (i - (n - 1) / 2) * lh;
      const s = fitFont(g, t, 900, big ? 220 : (i === 0 && n > 1 ? 110 : 120), w - 120);
      g.font = `900 ${s}px ${FONT}`;
      g.fillStyle = i === 0 && n > 1 ? '#f3d34a' : '#f4f1e4';
      g.fillText(t, w / 2, y);
    });
  });
}
function signTex(key, text, bg, fg, w = 512, h = 512) {
  return canvasTex(key, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ls = text.split('\n');
    ls.forEach((t, i) => { const s = fitFont(g, t, 900, h / (ls.length + 0.6), w * 0.86); g.font = `900 ${s}px ${FONT}`; g.fillText(t, w / 2, h / 2 + (i - (ls.length - 1) / 2) * s * 1.05); });
  });
}
const paintingTex = () => canvasTex('painting', 512, 640, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8fa37c'); sky.addColorStop(0.5, '#6b7b55'); sky.addColorStop(1, '#3f3a26');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#556b4a'; g.beginPath(); g.moveTo(0, 330); g.bezierCurveTo(120, 260, 220, 360, 512, 300); g.lineTo(512, 640); g.lineTo(0, 640); g.fill();
  g.fillStyle = '#2b2118'; g.fillRect(120, 380, 272, 260); // dress
  g.fillStyle = '#3a2a1c'; g.fillRect(150, 120, 212, 250); // hair
  g.fillStyle = '#e0b98a'; g.fillRect(172, 150, 168, 190); // face
  g.fillStyle = '#2a2a2a'; g.fillRect(205, 225, 26, 16); g.fillRect(281, 225, 26, 16); // eyes
  g.strokeStyle = '#7a4a35'; g.lineWidth = 7; g.beginPath(); g.moveTo(222, 300); g.quadraticCurveTo(256, 309, 292, 297); g.stroke(); // the smile? maybe.
  g.strokeStyle = '#5b4426'; g.lineWidth = 22; g.strokeRect(0, 0, w, h);
});
const paperTex = () => canvasTex('paper', 256, 320, (g, w, h) => {
  g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9aa8c4'; for (let y = 60; y < h; y += 26) g.fillRect(20, y, w - 40, 3);
  g.fillStyle = '#d62f2f'; g.font = `900 110px ${FONT}`; g.textAlign = 'center'; g.fillText('A+', w / 2, 140);
});

// ---------------------------------------------------------------- faces
const FACES = {};
function faceTex(expr) {
  if (FACES[expr]) return FACES[expr];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const ink = '#1c1c1c';
  const E = {
    neutral: { eyes: 'dot', brows: [0, 0], mouth: 'line' },
    talk: { eyes: 'dot', brows: [0, 0], mouth: 'open' },
    happy: { eyes: 'dot', brows: [-2, -2], mouth: 'smile' },
    grin: { eyes: 'dot', brows: [-6, -6], mouth: 'grin' },
    sad: { eyes: 'dot', brows: [10, -8], mouth: 'frown' },
    worried: { eyes: 'dot', brows: [12, -8], mouth: 'squiggle' },
    angry: { eyes: 'dot', brows: [-12, 8], mouth: 'frown' },
    shocked: { eyes: 'wide', brows: [-14, -14], mouth: 'o' },
    smug: { eyes: 'half', brows: [4, -10], mouth: 'smirk' },
    determined: { eyes: 'dot', brows: [-9, 6], mouth: 'firm' },
    sleepy: { eyes: 'closed', brows: [0, 0], mouth: 'frown' },
  }[expr];
  g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = 128 + side * 42, y = 118;
    if (E.eyes === 'wide') {
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 19, 23, 0, 0, 7); g.fill();
      g.lineWidth = 4; g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(x, y + 2, 8, 0, 7); g.fill();
    } else if (E.eyes === 'closed') {
      g.lineWidth = 6; g.beginPath(); g.arc(x, y - 4, 12, 0.2, PI - 0.2); g.stroke();
    } else {
      g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, 11, E.eyes === 'half' ? 8 : 15, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 3, y - 5, 4, 0, 7); g.fill();
      if (E.eyes === 'half') { g.fillStyle = ink; g.fillRect(x - 13, y - 12, 26, 6); }
    }
    // brows: [outer offset, inner offset]
    const [outer, inner] = E.brows;
    g.lineWidth = 7; g.beginPath();
    g.moveTo(x + side * 20, y - 38 + outer); g.lineTo(x - side * 18, y - 38 + inner); g.stroke();
  }
  g.lineWidth = 6; g.beginPath();
  const my = 178;
  switch (E.mouth) {
    case 'line': g.moveTo(112, my); g.lineTo(144, my); g.stroke(); break;
    case 'firm': g.moveTo(106, my); g.lineTo(150, my - 2); g.stroke(); break;
    case 'open': g.fillStyle = '#4a1d1d'; g.ellipse(128, my, 18, 14, 0, 0, 7); g.fill(); g.stroke(); break;
    case 'smile': g.arc(128, my - 18, 26, 0.35, PI - 0.35); g.stroke(); break;
    case 'grin': g.fillStyle = '#4a1d1d'; g.moveTo(96, my - 10); g.quadraticCurveTo(128, my + 40, 160, my - 10); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(104, my - 9, 48, 9); break;
    case 'frown': g.arc(128, my + 22, 22, PI + 0.5, -0.5); g.stroke(); break;
    case 'squiggle': g.lineWidth = 5; g.moveTo(102, my); for (let i = 1; i <= 6; i++) g.lineTo(102 + i * 9, my + (i % 2 ? -7 : 5)); g.stroke(); break;
    case 'o': g.fillStyle = '#4a1d1d'; g.ellipse(128, my + 4, 13, 18, 0, 0, 7); g.fill(); g.stroke(); break;
    case 'smirk': g.moveTo(108, my + 2); g.quadraticCurveTo(140, my + 6, 154, my - 12); g.stroke(); break;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (FACES[expr] = t);
}

// ---------------------------------------------------------------- characters
function makeChar(o = {}) {
  const c = new THREE.Group();
  const skin = mat(o.skin || '#f0c896', { roughness: 0.7 });
  const shirt = o.stripes ? tmat(stripeTex(...o.stripes)) : mat(o.shirt || '#3d5a80');
  const pants = mat(o.pants || '#262f45');
  const shoe = mat('#1b1b1d');

  const torso = at(box(2, 2, 1, shirt, 0.08), 0, 3, 0, c);
  if (o.hoodie) {
    const dark = mat(new THREE.Color(o.shirt).multiplyScalar(0.8));
    at(box(1.2, 0.5, 0.06, dark), 0, -0.55, 0.51, torso);
    for (const s of [-1, 1]) at(box(0.06, 0.6, 0.06, mat('#e8e8e8')), s * 0.25, 0.55, 0.53, torso);
  }
  if (o.sash) { const s = at(box(0.35, 2.6, 0.06, mat(o.sash)), 0, 0, 0.52, torso); s.rotation.z = 0.7; }
  if (o.collar) at(box(1.6, 0.35, 1.05, mat(o.collar, { metalness: 0.5, roughness: 0.4 })), 0, 0.85, 0, torso);
  if (o.buttons) for (let i = 0; i < 3; i++) at(mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#e6c35a', { metalness: 0.6 })), 0, 0.55 - i * 0.45, 0.52, torso);
  if (o.backpack) at(box(1.6, 1.8, 0.6, mat(o.backpack), 0.12), 0, 0, -0.75, torso);

  const arm = (side) => {
    const p = at(new THREE.Group(), side * 1.5, 3.88, 0, c);
    at(box(0.98, 1.5, 0.98, o.bareArms ? skin : shirt, 0.06), 0, -0.68, 0, p);
    at(box(0.96, 0.5, 0.96, skin, 0.08), 0, -1.68, 0, p);
    return p;
  };
  const leg = (side) => {
    const p = at(new THREE.Group(), side * 0.5, 2, 0, c);
    at(box(0.98, 1.72, 0.98, pants, 0.05), 0, -0.86, 0, p);
    at(box(1.0, 0.3, 1.06, shoe, 0.06), 0, -1.85, 0.03, p);
    return p;
  };
  const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
  const head = at(new THREE.Group(), 0, 4, 0, c);
  at(box(1.3, 1.3, 1.3, skin, 0.2), 0, 0.68, 0, head);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex(o.expr || 'neutral'), transparent: true, roughness: 0.7 });
  const face = at(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), faceMat), 0, 0.66, 0.652, head);

  hair(head, o.hair, o.hairColor || '#3a2a1e');
  for (const a of o.acc || []) ACC[a](head);
  c.userData = { armL, armR, legL, legR, head, torso, face, expr: o.expr || 'neutral' };
  return c;
}
function setExpr(c, e) { if (c.userData.expr !== e) { c.userData.expr = e; c.userData.face.material.map = faceTex(e); } }
function pose(c, p) {
  const u = c.userData;
  for (const k of ['armL', 'armR', 'legL', 'legR', 'head']) if (p[k]) u[k].rotation.set(...p[k]);
}
function sit(c) { pose(c, { legL: [-PI / 2, 0, 0], legR: [-PI / 2, 0, 0], armL: [-1.0, 0, 0], armR: [-1.0, 0, 0] }); }
function walk(c, t, speed = 1) {
  const s = Math.sin(t * 6 * speed) * 0.55;
  pose(c, { legL: [s, 0, 0], legR: [-s, 0, 0], armL: [-s * 0.8, 0, 0], armR: [s * 0.8, 0, 0] });
  c.userData.torso.position.y = 3 + Math.abs(Math.cos(t * 6 * speed)) * 0.08;
}
function breathe(c, t) { c.userData.head.position.y = 4 + Math.sin(t * 2.2) * 0.03; }
function hand(c, side = 'R') { const g = new THREE.Group(); g.position.set(0, -1.85, 0); c.userData['arm' + side].add(g); return g; }

function hair(head, type, color) {
  if (!type) return;
  const m = mat(color, { roughness: 0.9 });
  const top = 0.68 + 0.65;
  if (type === 'short' || type === 'messy' || type === 'long' || type === 'bob') {
    at(box(1.42, 0.38, 1.42, m, 0.12), 0, top + 0.02, -0.02, head);
    at(box(1.42, 0.95, 0.3, m, 0.08), 0, 0.98, -0.6, head);
    at(box(1.42, type === 'bob' ? 0.42 : 0.28, 0.22, m, 0.06), 0, top - (type === 'bob' ? 0.2 : 0.12), 0.62, head);
  }
  if (type === 'messy') {
    const r = rng(4);
    for (let i = 0; i < 9; i++) { const s = at(mesh(new THREE.ConeGeometry(0.2, 0.55, 5), m), (r() - 0.5) * 1.2, top + 0.2, (r() - 0.5) * 1.2, head); s.rotation.set((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2); }
  }
  if (type === 'long') {
    at(box(1.5, 2.3, 0.32, m, 0.1), 0, 0.15, -0.62, head);
    for (const s of [-1, 1]) at(box(0.26, 1.9, 1.0, m, 0.08), s * 0.72, 0.4, 0.05, head);
  }
  if (type === 'ponytail') {
    at(box(1.42, 0.38, 1.42, m, 0.12), 0, top + 0.02, -0.02, head);
    at(box(1.42, 0.95, 0.3, m, 0.08), 0, 0.98, -0.6, head);
    at(box(0.5, 1.4, 0.5, m, 0.2), 0, 0.6, -0.95, head);
  }
  if (type === 'bob') for (const s of [-1, 1]) at(box(0.24, 1.15, 1.42, m, 0.08), s * 0.74, 0.62, -0.02, head);
  if (type === 'wild') {
    const r = rng(9);
    for (let i = 0; i < 34; i++) {
      const a = r() * PI * 2, up = r();
      at(mesh(new THREE.IcosahedronGeometry(0.24 + r() * 0.16, 0), m), Math.cos(a) * (0.55 + r() * 0.35), 0.75 + up * 0.85, Math.min(0.15, Math.sin(a) * (0.5 + r() * 0.3) - 0.25), head);
    }
  }
  if (type === 'sides') for (const s of [-1, 1]) at(box(0.3, 0.6, 1.0, m, 0.1), s * 0.7, 0.95, -0.15, head);
}

const gold = () => mat('#d9a93a', { metalness: 0.65, roughness: 0.35 });
const ACC = {
  helmet(h) {
    at(mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.75, 20), gold()), 0, 1.2, 0, h);
    for (const s of [-1, 1]) at(box(0.12, 0.7, 0.55, gold()), s * 0.72, 0.72, 0.28, h);
    at(box(0.22, 0.6, 1.6, mat('#c4262b'), 0.1), 0, 1.8, -0.05, h);
  },
  bicorne(h) {
    const m = mat('#141416');
    const hat = mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.32, 24, 1, false, -PI / 2, PI), m);
    hat.rotation.set(-PI / 2, PI / 2, 0); at(hat, 0, 1.32, 0, h);
    at(box(2.3, 0.2, 0.34, mat('#c9a13d', { metalness: 0.5 })), 0, 1.37, 0, h);
    [['#c4262b', 0.26], ['#f2f2f2', 0.18], ['#2c4fa3', 0.1]].forEach(([c, r], i) => { const ck = mesh(new THREE.CylinderGeometry(r, r, 0.05, 16), mat(c)); ck.rotation.z = PI / 2; at(ck, 0.2 + i * 0.03, 1.75, 0, h).rotation.set(0, 0, PI / 2); });
  },
  glasses(h) {
    const m = mat('#222');
    for (const s of [-1, 1]) at(mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 16), m), s * 0.27, 0.87, 0.68, h);
    at(box(0.15, 0.04, 0.04, m), 0, 0.89, 0.68, h);
  },
  mustacheWhite(h) { at(box(0.6, 0.1, 0.08, mat('#eeeeee'), 0.04), 0, 0.55, 0.68, h); },
  mustacheGrey(h) { at(box(0.48, 0.09, 0.08, mat('#9a9a9a'), 0.04), 0, 0.55, 0.68, h); },
  nemes(h) {
    const s = tmat(nemesTex());
    at(box(1.5, 0.45, 1.5, s, 0.12), 0, 1.38, -0.02, h);
    at(box(1.42, 0.16, 1.44, gold()), 0, 1.15, 0, h);
    for (const sd of [-1, 1]) at(box(0.32, 1.7, 0.7, s, 0.06), sd * 0.78, 0.35, 0.15, h);
    at(box(1.5, 1.6, 0.3, s, 0.06), 0, 0.5, -0.66, h);
    at(box(0.16, 0.36, 0.14, gold()), 0, 1.35, 0.78, h);
  },
  beret(h) {
    const b = at(mesh(new THREE.CylinderGeometry(0.82, 0.78, 0.22, 20), mat('#7a1f2b')), 0.15, 1.42, 0, h);
    b.rotation.z = -0.22;
    at(mesh(new THREE.SphereGeometry(0.08, 8, 6), mat('#7a1f2b')), 0.15, 1.58, 0, h);
  },
  laurel(h) {
    const m = mat('#4f8a3a');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      if (Math.abs(Math.sin(a)) > 0.92 && Math.sin(a) > 0) continue; // gap at the front
      const l = at(box(0.3, 0.1, 0.16, m), Math.sin(a) * 0.74, 1.22 + (i % 2) * 0.06, Math.cos(a) * 0.74, h);
      l.rotation.y = a; l.rotation.z = 0.5;
    }
  },
  rainhood(h) { at(box(1.5, 0.45, 1.5, mat('#e8b923', { roughness: 0.4 }), 0.18), 0, 1.4, -0.08, h); at(box(1.5, 1.3, 0.3, mat('#e8b923', { roughness: 0.4 }), 0.1), 0, 0.8, -0.68, h); },
};

const PROPS = {
  sword() { const g = new THREE.Group(); at(box(0.2, 2.8, 0.08, mat('#cfd6de', { metalness: 0.8, roughness: 0.25 })), 0, -1.7, 0.2, g); at(box(0.9, 0.16, 0.24, gold()), 0, -0.25, 0.2, g); return g; },
  apple() { const g = new THREE.Group(); at(mesh(new THREE.SphereGeometry(0.32, 14, 10), mat('#c8202a', { roughness: 0.45 })), 0, 0, 0, g); at(box(0.05, 0.2, 0.05, mat('#4a3020')), 0, 0.36, 0, g); return g; },
  brush() { const g = new THREE.Group(); const s = at(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), mat('#8a5a2c')), 0, -0.55, 0.3, g); s.rotation.x = 0.4; at(box(0.12, 0.25, 0.12, mat('#b7322e')), 0, -1.2, 0.58, g); return g; },
  chalk() { const g = new THREE.Group(); at(box(0.12, 0.4, 0.12, mat('#ffffff')), 0, -0.3, 0.2, g); return g; },
  clipboard() { const g = new THREE.Group(); const b = at(box(0.9, 1.2, 0.08, mat('#8b5a2b')), 0, -0.3, 0.45, g); at(box(0.75, 1.0, 0.02, mat('#f4f1e8')), 0, 0, 0.05, b); b.rotation.x = -0.9; return g; },
  pencil() { const g = new THREE.Group(); at(mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6), mat('#f2c230')), 0, -0.6, 0.15, g); at(mesh(new THREE.ConeGeometry(0.08, 0.3, 6), mat('#e8c9a0')), 0, -1.3, 0.15, g).rotation.x = PI; return g; },
  leafFan() { const g = new THREE.Group(); at(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat('#6b4a2a')), 0, -1.1, 0.2, g); const l = at(mesh(new THREE.SphereGeometry(0.9, 10, 8), mat('#3f8a3c')), 0, -2.6, 0.2, g); l.scale.set(1, 1.3, 0.12); return g; },
  book() { const g = new THREE.Group(); at(box(0.9, 1.1, 0.2, mat('#2f4f7a')), 0, -0.3, 0.5, g).rotation.x = -1.1; return g; },
};

// ---------------------------------------------------------------- environment pieces
let rain = null, sun = null;
function sky(color, near, far) { scene.background = new THREE.Color(color); scene.fog = near ? new THREE.Fog(color, near, far) : null; }
function lights({ hemi = ['#c4d0e0', '#3c4048', 1.5], dir = ['#e6ecf4', 1.3], pos = [12, 30, 18], area = 30 } = {}) {
  at(new THREE.HemisphereLight(...hemi), 0, 0, 0);
  sun = new THREE.DirectionalLight(...dir);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 1, far: 120 });
  sun.shadow.bias = -0.0005;
  sun.userData.offset = new THREE.Vector3(...pos);
  root.add(sun); root.add(sun.target);
}
function addRain(n = 3500) {
  const r = rng(21);
  const pos = new Float32Array(n * 6), seeds = [];
  for (let i = 0; i < n; i++) seeds.push([r() * 34 - 17, r() * 26, -r() * 45 + 6, 0.8 + r() * 0.4]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#d6e1f0', transparent: true, opacity: 0.55, fog: false }));
  rain.frustumCulled = false;
  rain.userData.seeds = seeds;
  root.add(rain);
}
function updateRain(t) {
  if (!rain) return;
  const p = rain.geometry.attributes.position.array, cp = camera.position;
  rain.userData.seeds.forEach(([x, y0, z, sp], i) => {
    const y = ((y0 - t * 28 * sp) % 26 + 26) % 26;
    const X = cp.x + x, Z = cp.z + z;
    p.set([X, y, Z, X + 0.08, y + 0.75, Z], i * 6);
  });
  rain.geometry.attributes.position.needsUpdate = true;
}
function tree(x, z, s = 1, palette = ['#d9822b', '#c9691f', '#e0a23a', '#b8561c'], seed = 1) {
  const r = rng(seed), g = at(new THREE.Group(), x, 0, z);
  at(box(0.7 * s, 6 * s, 0.7 * s, mat('#5b3f2a')), 0, 3 * s, 0, g);
  for (let i = 0; i < 9; i++) at(mesh(new THREE.IcosahedronGeometry((1.3 + r() * 0.9) * s, 0), mat(palette[i % palette.length])), (r() - 0.5) * 3 * s, (6.2 + r() * 2.4) * s, (r() - 0.5) * 3 * s, g).rotation.set(r(), r(), r());
  return g;
}
function lamp(x, z, side) {
  const m = mat('#2c3036', { metalness: 0.4 });
  at(mesh(new THREE.CylinderGeometry(0.12, 0.16, 8, 8), m), x, 4, z);
  at(box(1.6, 0.15, 0.15, m), x - side * 0.8, 8, z);
  at(box(0.6, 0.35, 0.5, mat('#ffe2a6', { emissive: '#ffcf7a', emissiveIntensity: 1.2 })), x - side * 1.5, 7.8, z);
}
function building(x, z, w, h, d, seed, side) {
  const r = rng(seed);
  const painted = r() < 0.35;
  const m = painted ? mat(['#c7b79c', '#9fb0b8', '#b98d6e'][seed % 3]) : tmat(brickTex([Math.max(1, w / 6) | 0, Math.max(1, h / 5) | 0]));
  at(box(d, h, w, m), x, h / 2, z);
  const fx = x - side * (d / 2 + 0.05);
  const glass = mat('#273548', { roughness: 0.2, metalness: 0.3 }), frame = mat('#e9e4da');
  for (let y = 3.5; y < h - 1.5; y += 3.6) for (let wz = -w / 2 + 1.8; wz < w / 2 - 1; wz += 3) {
    const lit = r() < 0.25;
    at(box(0.12, 2.0, 1.5, frame), fx, y, z + wz);
    at(box(0.14, 1.75, 1.25, lit ? mat('#ffd58a', { emissive: '#ffbf6a', emissiveIntensity: 0.7 }) : glass), fx - side * 0.02, y, z + wz);
  }
}
function streetSet({ seed = 1, treeCount = true } = {}) {
  sky('#8e98a8', 18, 95);
  lights({ pos: [14, 30, 10] });
  const road = mesh(new THREE.PlaneGeometry(14, 220), tmat(asphaltTex(), { roughness: 0.38, metalness: 0.12, color: '#868a92' }));
  road.rotation.x = -PI / 2; at(road, 0, 0, -80);
  const dash = mat('#e8c547');
  for (let z = 14; z > -170; z -= 6) at(box(0.25, 0.02, 2.6, dash), 0, 0.01, z);
  const r = rng(seed);
  for (const s of [-1, 1]) {
    at(box(5, 0.35, 220, mat('#a6a9ae')), s * 9.5, 0.17, -80);
    at(box(0.3, 0.38, 220, mat('#d2d4d7')), s * 7.1, 0.19, -80);
    for (let z = 16, i = 0; z > -110; i++) { const w = 8 + r() * 6, h = 10 + r() * 14; building(s * 16, z - w / 2, w, h, 8, seed * 100 + i * 2 + (s > 0 ? 1 : 0), s); z -= w + 0.6; }
    for (let z = 10; z > -100; z -= 16) lamp(s * 8.2, z, s);
    if (treeCount) for (let z = 2; z > -100; z -= 16) tree(s * 9.6, z, 0.85, undefined, (z * 7 + s * 3) | 0);
  }
  addRain();
}
function classroom({ board = ['RULE #1'], bigBoard = false, wall = '#e7dcc2', desks = true, rows = [-6, -0.5, 5], cols = [-5.5, 0, 5.5], students = true, skip = [], studentExpr = null, studentTurn = 0 } = {}) {
  sky('#20242c');
  lights({ hemi: ['#fff3dd', '#6b5a48', 1.4], dir: ['#fff1dc', 1.6], pos: [-10, 22, 14], area: 22 });
  at(new THREE.PointLight('#ffe7c4', 30, 40), 0, 10, -2);
  const floor = mesh(new THREE.PlaneGeometry(30, 30), tmat(woodTex([5, 5])));
  floor.rotation.x = -PI / 2; at(floor, 0, 0, -2);
  const wm = mat(wall), trim = mat('#8b6a4a');
  at(box(30, 12, 0.4, wm), 0, 6, -14.2);
  at(box(30, 12, 0.4, wm), 0, 6, 12);
  at(box(0.4, 12, 28, wm), -12.2, 6, -2);
  at(box(0.4, 12, 28, wm), 12.2, 6, -2);
  at(box(30, 2.6, 0.5, trim), 0, 1.3, -14);
  at(box(0.5, 2.6, 28, trim), -12, 1.3, -2); at(box(0.5, 2.6, 28, trim), 12, 1.3, -2);
  at(box(30, 0.4, 28, mat('#f1ece1')), 0, 12, -2);
  // windows on the left wall with the rainy sky behind
  for (const z of [-7, 1]) {
    at(box(0.3, 5.2, 5.4, mat('#f0ebe0')), -11.95, 6.6, z);
    at(box(0.32, 4.6, 4.8, mat('#9fb3c8', { emissive: '#8ea6c0', emissiveIntensity: 0.6 })), -11.9, 6.6, z);
    at(box(0.36, 4.6, 0.15, mat('#f0ebe0')), -11.88, 6.6, z);
  }
  // board
  at(box(10.1, 6.9, 0.3, trim), 0, 6.8, -13.95);
  const b = at(mesh(new THREE.PlaneGeometry(9.5, 6.3), tmat(boardTex(board, bigBoard), { roughness: 0.95 })), 0, 6.8, -13.78);
  b.receiveShadow = true;
  at(box(10.1, 0.18, 0.5, trim), 0, 3.4, -13.7);
  // clock
  at(mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 24), mat('#fafafa')), 8.5, 10.3, -13.9).rotation.x = PI / 2;
  if (!desks) return [];
  const kids = [];
  const looks = KID_LOOKS;
  let k = 0;
  rows.forEach((z) => cols.forEach((x) => {
    const id = k++;
    if (skip.includes(id)) return;
    desk(x, z);
    if (students) {
      const kid = at(makeChar({ ...looks[id % looks.length], expr: studentExpr || looks[id % looks.length].expr }), x, -0.4, z + 1.4);
      kid.rotation.y = PI;
      sit(kid);
      kid.userData.head.rotation.y = studentTurn * (x > 0 ? -1 : 1) * 0.0 + studentTurn;
      kids.push(kid);
    }
  }));
  return kids;
}
function desk(x, z) {
  const w = mat('#b98a55'), m = mat('#3b3f46', { metalness: 0.4 });
  at(box(3.3, 0.22, 2.1, w, 0.04), x, 2.4, z);
  for (const sx of [-1.45, 1.45]) for (const sz of [-0.85, 0.85]) at(box(0.14, 2.3, 0.14, m), x + sx, 1.15, z + sz);
  at(box(2.2, 0.18, 1.6, w, 0.04), x, 1.55, z + 1.5);
  at(box(2.2, 1.8, 0.16, w, 0.04), x, 2.4, z + 2.3);
  for (const sx of [-0.9, 0.9]) at(box(0.12, 1.5, 0.12, m), x + sx, 0.75, z + 1.5);
}
function busStopSet() {
  sky('#8e98a8', 18, 80);
  lights({ pos: [14, 30, 12] });
  const road = mesh(new THREE.PlaneGeometry(80, 40), tmat(asphaltTex(), { roughness: 0.38, metalness: 0.12, color: '#868a92' }));
  road.rotation.x = -PI / 2; at(road, 0, 0, 14);
  at(box(80, 0.35, 8, mat('#a6a9ae')), 0, 0.17, -1);
  at(box(80, 0.38, 0.3, mat('#d2d4d7')), 0, 0.19, 3);
  const bw = at(box(40, 18, 4, tmat(brickTex([7, 4]))), 0, 9, -7);
  bw.castShadow = false;
  for (const x of [-12, -6, 6, 12]) for (const y of [4, 10]) { at(box(2.2, 2.8, 0.2, mat('#e9e4da')), x, y, -4.95); at(box(1.9, 2.5, 0.25, mat('#273548', { roughness: 0.2 })), x, y, -4.9); }
  // sign + bench
  at(mesh(new THREE.CylinderGeometry(0.1, 0.1, 8, 8), mat('#5d6168', { metalness: 0.4 })), 3.5, 4, -1);
  at(mesh(new THREE.PlaneGeometry(2.4, 2.4), tmat(signTex('bus', 'BUS\nSTOP', '#2457a8', '#ffffff'))), 3.5, 7, -0.92);
  at(box(2.5, 2.5, 0.12, mat('#1d3f80')), 3.5, 7, -1.0);
  const w = mat('#8a5c35');
  at(box(5, 0.25, 1.4, w), -3, 1.6, -2.6); at(box(5, 1.2, 0.2, w), -3, 2.5, -3.3);
  for (const x of [-5, -1]) at(box(0.2, 1.4, 1.2, mat('#3b3f46')), x, 0.9, -2.6);
  tree(-9, -3, 0.9, undefined, 5); tree(10, -3, 0.9, undefined, 8);
  lamp(8, 0, 1);
  addRain();
}
function parkSet() {
  sky('#a7b9cc', 30, 110);
  lights({ hemi: ['#dfe9f4', '#4d5a3a', 1.6], dir: ['#fff4dc', 1.7], pos: [-14, 30, 18], area: 26 });
  const gr = mesh(new THREE.PlaneGeometry(200, 200), tmat(grassTex()));
  gr.rotation.x = -PI / 2; at(gr, 0, 0, -40);
  const r = rng(3);
  const t = tree(0, -5, 1.6, ['#4e8a3a', '#3f7a30', '#5e9a44', '#447f34'], 13);
  const appleM = mat('#c8202a', { roughness: 0.45 });
  for (let i = 0; i < 12; i++) at(mesh(new THREE.SphereGeometry(0.3, 10, 8), appleM), (r() - 0.5) * 6, 9 + r() * 3.5, (r() - 0.5) * 4 + 1.5, t);
  for (let i = 0; i < 8; i++) tree(-30 + i * 9 + r() * 3, -40 - r() * 15, 1.2, ['#4e8a3a', '#3f7a30', '#5e9a44'], 30 + i);
  for (let i = 0; i < 8; i++) building(-40 + i * 11, -75, 10, 12 + r() * 14, 8, 50 + i, 1);
}

// kids' looks, reused around the classroom (generic, nobody in particular)
const KID_LOOKS = [
  { shirt: '#c0533a', pants: '#2a3350', hair: 'short', hairColor: '#2a1d14' },
  { stripes: ['#d8d0c0', '#3e7a8c'], pants: '#28324a', hair: 'ponytail', hairColor: '#7a4a22' },
  { shirt: '#5a8f4e', pants: '#30302f', hair: 'messy', hairColor: '#e0c060' },
  { shirt: '#7b5ea8', pants: '#2b2b3a', hair: 'bob', hairColor: '#141414' },
  { shirt: '#e0a43c', pants: '#3a3a40', hair: 'short', hairColor: '#5a3a20' },
  { stripes: ['#f2f2f2', '#c43b3b'], pants: '#2a3350', hair: 'messy', hairColor: '#1a1a1a' },
  { shirt: '#3d7fb8', pants: '#1f2533', hair: 'long', hairColor: '#b5541c' },
  { shirt: '#9b3d5c', pants: '#2a2a35', hair: 'short', hairColor: '#c9a27a' },
  { shirt: '#4c9a8a', pants: '#2e3340', hair: 'ponytail', hairColor: '#2a1d14' },
];
const LOOK = {
  teacher: { shirt: '#4f7a4a', pants: '#5a4632', hair: 'sides', hairColor: '#d8d8d8', acc: ['glasses', 'mustacheGrey'] },
  alexander: { shirt: '#a8322d', pants: '#3a2a20', acc: ['helmet'], expr: 'grin' },
  albert: { shirt: '#7b6a58', pants: '#3b3631', hair: 'wild', hairColor: '#f2f2f2', acc: ['mustacheWhite'], expr: 'smug' },
  napoleon: { shirt: '#24407a', pants: '#e9e4d8', hair: 'short', hairColor: '#3a2a1e', acc: ['bicorne'], buttons: true, expr: 'angry' },
  cleopatra: { shirt: '#f2efe6', pants: '#e3d6b8', hair: 'bob', hairColor: '#111', acc: ['nemes'], collar: '#d9a93a', expr: 'smug' },
  isaac: { shirt: '#6b4a2f', pants: '#2e2620', hair: 'long', hairColor: '#8f8170', expr: 'neutral' },
  leonardo: { shirt: '#4b5e3a', pants: '#3a2e24', hair: 'short', hairColor: '#7a5a3a', acc: ['beret'], expr: 'smug' },
  julius: { shirt: '#f2f0ea', pants: '#d8d2c2', hair: 'short', hairColor: '#4a3a2a', acc: ['laurel'], sash: '#6b2a7a', expr: 'worried' },
  brutus: { shirt: '#3a3a3f', pants: '#22232a', hair: 'messy', hairColor: '#1b1b1b', expr: 'smug' },
  kevin: { shirt: '#4d6189', pants: '#1f2430', hair: 'messy', hairColor: '#1c1c22', hoodie: true, backpack: '#2f5f7a', expr: 'neutral' },
  raincoat: { shirt: '#e8b923', pants: '#2a3350', hair: 'short', hairColor: '#3a2a1e', acc: ['rainhood'], expr: 'neutral' },
};

// ---------------------------------------------------------------- shots
// each returns { cam: {from,to,look,lookTo?,fov?}, update(t,u) }
const C = (o) => makeChar(o);
const SHOTS = {
  streetWide() {
    streetSet({ seed: 2 });
    const crowd = [[0, LOOK.raincoat], [-3.5, KID_LOOKS[0]], [3.2, KID_LOOKS[6]], [-1.6, KID_LOOKS[2]], [2, KID_LOOKS[4]]]
      .map(([x, l], i) => at(C(l), x, 0, -6 - i * 3.5));
    return {
      cam: { from: [0.5, 2.2, 14], to: [0.3, 2.6, 9], look: [0, 4.2, -10] },
      update(t) { crowd.forEach((c, i) => { walk(c, t + i * 0.3, 0.8); c.position.z = -6 - i * 3.5 + t * 2.2; }); },
    };
  },
  streetFace() {
    streetSet({ seed: 2 });
    const k = at(C(LOOK.raincoat), 0, 0, 0);
    at(C(KID_LOOKS[0]), -3.5, 0, -6); at(C(KID_LOOKS[6]), 3, 0, -8);
    return {
      cam: { from: [0.6, 4.9, 4.6], to: [0.4, 4.85, 3.4], look: [0, 4.75, 0] },
      update(t, u) { breathe(k, t); k.userData.head.rotation.x = -ease(seg(u, 0.2, 0.6)) * 0.35; setExpr(k, u < 0.45 ? 'neutral' : 'worried'); },
    };
  },
  boardRule1() {
    classroom({ board: ['RULE #1', 'YOUR NAME =', 'YOUR HISTORY PRIME'] });
    const t1 = at(C(LOOK.teacher), 8.2, 0, -11.8); t1.rotation.y = -0.6;
    pose(t1, { armR: [-1.6, 0, 0.5] });
    return { cam: { from: [0, 6.4, 11], to: [0, 6.7, 3], look: [0, 6.6, -14], fov: 55 }, update(t) { breathe(t1, t); } };
  },
  teacherCall() {
    classroom({ board: ['ROLL CALL'] });
    const t1 = at(C(LOOK.teacher), 3, 0, -11); t1.rotation.y = 0.15;
    pose(t1, { armL: [-1.3, 0, 0] });
    hand(t1, 'L').add(PROPS.clipboard());
    return {
      talk: t1,
      cam: { from: [2.2, 5.0, -3.5], to: [2.5, 5.0, -5.3], look: [3, 4.7, -11] },
      update(t) { breathe(t1, t); },
    };
  },
  alexander() {
    const kids = classroom({ board: ['MATH TEST', 'TODAY'], rows: [-6], cols: [-5.5, 5.5] });
    desk(0, -2.5);
    const a = at(C(LOOK.alexander), 0, 2.51, -2.5);
    hand(a, 'R').add(PROPS.sword());
    kids.forEach((k, i) => { k.userData.head.rotation.y = i ? -2.4 : 2.4; setExpr(k, 'shocked'); });
    return {
      cam: { from: [2.4, 2.6, 8.5], to: [1.6, 2.5, 5.4], look: [0, 7.6, -3] },
      update(t, u) {
        breathe(a, t);
        const raise = ease(seg(u, 0.05, 0.35));
        pose(a, { armR: [lerp(-0.2, -2.9, raise), 0, 0.15], armL: [0, 0, -0.5 * raise] });
        a.rotation.y = Math.sin(t * 2) * 0.1;
      },
    };
  },
  classScared() {
    const kids = classroom({ board: ['MATH TEST'], studentExpr: 'shocked' });
    kids.forEach((k, i) => setExpr(k, ['shocked', 'worried', 'shocked', 'worried'][i % 4]));
    return {
      cam: { from: [-1, 5.2, -11.5], to: [-0.6, 5, -9.6], look: [0, 3.4, 3] },
      update(t) { kids.forEach((k, i) => { k.userData.head.rotation.z = Math.sin(t * 25 + i) * 0.03; k.rotation.x = -0.08; }); },
    };
  },
  albert() {
    const kids = classroom({ board: ['PHYSICS TEST', '4 SECONDS LEFT'], skip: [1] });
    desk(0, -6);
    const a = at(C(LOOK.albert), 0, -0.4, -4.6); a.rotation.y = PI; sit(a);
    at(mesh(new THREE.PlaneGeometry(0.9, 1.15), tmat(paperTex())), -0.5, 2.53, -5.8).rotation.set(-PI / 2, 0, PI + 0.2);
    kids.forEach((k) => setExpr(k, 'worried'));
    return {
      cam: { from: [1.2, 5.2, -13.3], to: [0.5, 5.0, -11.8], look: [0, 4.3, -4.6] },
      update(t, u) { breathe(a, t); pose(a, { armR: [-1.0 - ease(seg(u, 0.4, 0.55)) * 0.9, 0, 0.3 * ease(seg(u, 0.4, 0.55))] }); },
    };
  },
  albertBoard() {
    classroom({ board: ['E = mc²'], bigBoard: true, desks: false });
    const a = at(C(LOOK.albert), -2.2, 0, -12.4); a.rotation.y = PI - 0.3;
    hand(a, 'R').add(PROPS.chalk());
    const t1 = at(C(LOOK.teacher), 6.5, 0, -8.5); t1.rotation.y = -2.2; setExpr(t1, 'shocked');
    return {
      cam: { from: [5.5, 5.8, 3], to: [4, 5.8, 0], look: [-0.8, 6.2, -14] },
      update(t, u) {
        breathe(t1, t);
        pose(a, { armR: [-2.3 + Math.sin(t * 9) * 0.15, 0, 0.2] });
        a.userData.head.rotation.y = -ease(seg(u, 0.55, 0.75)) * 2.2;
        setExpr(a, u > 0.62 ? 'smug' : 'neutral');
      },
    };
  },
  napoleon() {
    classroom({ board: ['PLEASE', 'SIT DOWN'], rows: [-6], cols: [-5.5, 5.5] });
    const w = mat('#b98a55');
    at(box(2.2, 0.18, 1.6, w, 0.04), 0, 1.55, -2.5);
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.6, 0.6]) at(box(0.12, 1.5, 0.12, mat('#3b3f46')), sx, 0.75, -2.5 + sz);
    const n = at(C(LOOK.napoleon), 0, 1.65, -2.5);
    pose(n, { armR: [-1.1, 0, 0.9], armL: [0.1, 0, -0.25] });
    const t1 = at(C(LOOK.teacher), 5, 0, -11); t1.rotation.y = -0.4; setExpr(t1, 'angry');
    return {
      cam: { from: [1.6, 2.2, 7], to: [1.0, 2.4, 3.6], look: [0, 6.3, -3] },
      update(t) { breathe(n, t); breathe(t1, t); pose(t1, { armR: [-1.4 + Math.sin(t * 6) * 0.3, 0, 0] }); },
    };
  },
  cleopatra() {
    classroom({ board: ["TODAY'S MENU:", 'PIZZA', 'BY ROYAL ORDER'], wall: '#cfe3dc', desks: false });
    const g = gold();
    at(box(3, 0.4, 2.2, g, 0.08), 0, 1.6, -8); at(box(3, 4.6, 0.4, g, 0.08), 0, 3.6, -9.1);
    for (const s of [-1, 1]) { at(box(0.4, 2.4, 2.2, g, 0.08), s * 1.5, 2.2, -8); at(box(0.2, 1.5, 0.2, g), s * 1.3, 0.75, -8); }
    for (const s of [-1, 1]) { const tb = mat('#d6d2c4'); at(box(3, 0.2, 10, tb), s * 7, 2.5, -2); at(box(0.3, 2.4, 0.3, tb), s * 7, 1.2, -2); }
    const c = at(C(LOOK.cleopatra), 0, -0.2, -8.2); sit(c); pose(c, { armL: [-0.4, 0, -0.2], armR: [-0.4, 0, 0.2] });
    const fans = [-3, 3].map((x) => { const f = at(C(KID_LOOKS[x < 0 ? 4 : 7]), x, 0, -8.5); f.rotation.y = x < 0 ? 0.5 : -0.5; hand(f, 'R').add(PROPS.leafFan()); setExpr(f, 'sleepy'); return f; });
    const sub = at(C(KID_LOOKS[2]), 3.4, 0, -6.4); sub.rotation.y = -2.2; sub.userData.torso.rotation.x = 0; pose(sub, { armL: [-1.4, 0, 0], armR: [-1.4, 0, 0], head: [0.4, 0, 0] });
    const slice = mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 3), mat('#f0b43c')); hand(sub, 'R').add(slice); slice.position.set(-0.5, -0.2, 0.3);
    return {
      cam: { from: [0, 4.8, 9], to: [0, 4.8, 1.5], look: [0, 5.4, -8.2] },
      update(t) { breathe(c, t); fans.forEach((f, i) => pose(f, { armR: [-2.4 + Math.sin(t * 5 + i * 2) * 0.35, 0, 0] })); },
    };
  },
  isaac() {
    parkSet();
    const i = at(C(LOOK.isaac), 0, -1.48, -2.8);
    pose(i, { legL: [-PI / 2, 0, 0], legR: [-PI / 2, 0, 0], armL: [-0.9, 0, 0], armR: [-0.9, 0, 0] });
    hand(i, 'L').add(PROPS.book());
    const apple = at(PROPS.apple(), 0, 14, -2.8);
    const bulb = at(mesh(new THREE.SphereGeometry(0.4, 14, 10), mat('#ffe680', { emissive: '#ffd54a', emissiveIntensity: 1.5 })), 0.2, 5.6, -2.8);
    const headTop = -1.48 + 4 + 1.38;
    return {
      cam: { from: [0.6, 3.4, 7], to: [0.3, 3.2, 4], look: [0, 3.4, -2.8] },
      update(t, u) {
        breathe(i, t);
        const fall = seg(u, 0.32, 0.5);
        if (u < 0.5) apple.position.set(0, lerp(14, headTop, fall * fall), -2.8);
        else { const b = u - 0.5; apple.position.set(b * 9, headTop + b * 9 - b * b * 60 > 0.3 ? headTop + b * 9 - b * b * 60 : 0.3, -2.8 + b * 4); }
        setExpr(i, u < 0.5 ? 'neutral' : u < 0.66 ? 'shocked' : 'grin');
        i.userData.head.rotation.x = u > 0.5 && u < 0.56 ? 0.25 : 0;
        bulb.visible = u > 0.68;
        bulb.scale.setScalar(1 + Math.sin(t * 10) * 0.05);
      },
    };
  },
  gravityBoard() {
    const kids = classroom({ board: ['HOMEWORK:', 'GRAVITY', '(THANKS ISAAC)'] });
    kids.forEach((k, i) => { k.userData.head.rotation.x = 0.35; k.rotation.x = 0.06 * (i % 2); });
    return { cam: { from: [-1, 6.2, 11], to: [0, 6.6, 3], look: [0, 6.6, -14], fov: 55 }, update() {} };
  },
  leonardo() {
    classroom({ board: ['ART CLASS'], desks: false });
    const m = mat('#7a5230');
    for (const [x, rz] of [[-1.4, -0.12], [1.4, 0.12]]) at(box(0.2, 7, 0.2, m), x, 3.5, -4.3).rotation.z = rz;
    at(box(3.4, 0.2, 0.5, m), 0, 2.4, -4.1);
    const p = at(box(3.2, 4, 0.12, tmat(paintingTex())), 0, 4.6, -4.0);
    p.rotation.x = -0.08;
    p.material = [m, m, m, m, tmat(paintingTex()), m];
    const l = at(C(LOOK.leonardo), 2.9, 0, -4.8); l.rotation.y = -0.7;
    hand(l, 'R').add(PROPS.brush());
    const model = at(C({ ...KID_LOOKS[1], hair: 'long', hairColor: '#3a2a1c', shirt: '#2b2118', stripes: null }), -5.5, -0.4, -10);
    sit(model); setExpr(model, 'neutral');
    const chair = mat('#b98a55'); at(box(2.2, 0.18, 1.6, chair), -5.5, 1.55, -10);
    return {
      cam: { from: [1.6, 5, 8.5], to: [0.8, 4.8, 4], look: [0.6, 4.5, -4.5] },
      update(t) { breathe(l, t); pose(l, { armR: [-1.6 + Math.sin(t * 7) * 0.2, 0, 0.3] }); },
    };
  },
  julius() {
    const kids = classroom({ board: ['HISTORY', 'TEST'], skip: [1, 4] });
    desk(0, -6); desk(0, -0.5);
    const j = at(C(LOOK.julius), 0, -0.4, -4.6); j.rotation.y = PI; sit(j);
    const b = at(C(LOOK.brutus), 0, -0.4, 0.9); b.rotation.y = PI; sit(b);
    hand(b, 'R').add(PROPS.pencil());
    const plate = at(mesh(new THREE.PlaneGeometry(1.8, 0.5), tmat(signTex('brutus', 'BRUTUS', '#f4f1e8', '#222', 512, 140))), 0, 2.85, -1.42);
    plate.rotation.y = PI;
    kids.forEach((k) => setExpr(k, 'neutral'));
    return {
      cam: { from: [0.8, 5.2, -13.4], to: [0.4, 5.0, -11.8], look: [0, 4.3, -3] },
      update(t, u) {
        breathe(j, t);
        j.userData.head.rotation.y = PI * 0 + (u > 0.35 && u < 0.7 ? 0.9 * ease(seg(u, 0.35, 0.45)) : 0);
        pose(b, { armR: [-1.5, 0, 0] });
      },
    };
  },
  brutus() {
    classroom({ board: ['HISTORY', 'TEST'], skip: [1, 4] });
    desk(0, -6); desk(0, -0.5);
    const j = at(C(LOOK.julius), 0, -0.4, -4.6); j.rotation.y = PI; sit(j);
    const b = at(C(LOOK.brutus), 0, -0.4, 0.9); b.rotation.y = PI; sit(b);
    hand(b, 'R').add(PROPS.pencil());
    return {
      cam: { from: [-3.6, 4.9, -4.4], to: [-3.0, 4.8, -3.6], look: [0, 4.4, 1.0] },
      update(t, u) { breathe(b, t); pose(b, { armR: [-1.4 - Math.sin(t * 3) * 0.2, 0, 0] }); setExpr(j, 'worried'); j.userData.head.rotation.y = 0.9; },
    };
  },
  busStopWide() {
    busStopSet();
    const k = at(C(LOOK.kevin), -0.5, 0.35, -1.6);
    return { cam: { from: [4, 3.6, 13], to: [2.6, 3.8, 8.5], look: [0, 4, -2] }, update(t) { breathe(k, t); } };
  },
  busStopClose() {
    busStopSet();
    const k = at(C({ ...LOOK.kevin, expr: 'sad' }), -0.5, 0.35, -1.6);
    return { cam: { from: [-0.2, 5.1, 3.8], to: [-0.3, 5.05, 2.6], look: [-0.5, 5.0, -1.6] }, update(t) { breathe(k, t); k.userData.head.rotation.x = 0.15; } };
  },
  kevinIntro() {
    classroom({ board: ['WELCOME', 'KEVIN'] });
    const k = at(C(LOOK.kevin), -2.5, 0, -10.5);
    const t1 = at(C(LOOK.teacher), 3, 0, -11); t1.rotation.y = -0.5; pose(t1, { armR: [-1.2, 0, 0.6] });
    return { cam: { from: [-1, 5.2, 0], to: [-1.6, 5, -4.5], look: [-1.5, 4.6, -11] }, update(t, u) { breathe(k, t); breathe(t1, t); setExpr(k, u < 0.6 ? 'neutral' : 'worried'); } };
  },
  classStare() {
    const kids = classroom({ board: ['WELCOME', 'KEVIN'] });
    kids.forEach((k, i) => setExpr(k, i % 3 === 1 ? 'shocked' : 'neutral'));
    return {
      cam: { from: [-2.5, 5, -10], to: [-2.2, 4.9, -8.2], look: [0, 3.6, 3] },
      update(t, u) { kids.forEach((k) => { k.userData.head.rotation.y = 0; k.userData.head.rotation.x = -0.05 * ease(u); }); },
    };
  },
  kevinSad() {
    classroom({ board: ['WELCOME', 'KEVIN'] });
    const k = at(C({ ...LOOK.kevin, expr: 'worried' }), -2.5, 0, -10.5);
    return { cam: { from: [-2.4, 4.95, -5.8], to: [-2.45, 4.9, -6.9], look: [-2.5, 4.6, -10.5] }, update(t) { breathe(k, t); k.userData.head.rotation.x = 0.12; } };
  },
  kevinDetermined() {
    classroom({ board: ['WELCOME', 'KEVIN'] });
    const k = at(C(LOOK.kevin), -2.5, 0, -10.5);
    return {
      cam: { from: [-2.4, 4.9, -6.2], to: [-2.48, 4.8, -7.7], look: [-2.5, 4.62, -10.5] },
      update(t, u) { breathe(k, t); k.userData.head.rotation.x = lerp(0.15, -0.05, ease(seg(u, 0.3, 0.5))); setExpr(k, u < 0.35 ? 'sad' : 'determined'); },
    };
  },
  kevinStreet() {
    streetSet({ seed: 5 });
    const k = at(C({ ...LOOK.kevin, expr: 'determined' }), 0, 0, -2);
    return {
      cam: { from: [0.4, 3.2, 8], to: [0.4, 3.6, 10.5], look: [0, 4.5, -4] },
      update(t) { walk(k, t, 1); k.position.z = -2 + t * 2.4; camera.position.z += 0; },
    };
  },
  boardRule2() {
    const kids = classroom({ board: ['RULE #2', 'NO HISTORY PRIME?', 'BECOME ONE.'], skip: [4] });
    const k = at(C(LOOK.kevin), 0, -0.4, 0.9); k.rotation.y = PI; sit(k); desk(0, -0.5);
    return { cam: { from: [0.3, 6.4, 12], to: [0, 6.7, 3.5], look: [0, 6.6, -14], fov: 55 }, update() {} };
  },
};

// ---------------------------------------------------------------- overlay
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function drawCard(card, u) {
  const a = seg(u, 0.04, 0.12), b = seg(u, 0.34, 0.42);
  if (a <= 0) return;
  const pop = (p) => (p < 1 ? 1 + Math.sin(p * PI) * 0.12 : 1) * Math.min(1, p * 3);
  g2.save();
  g2.translate(W / 2, 330);
  const s = pop(a); g2.scale(s, s);
  g2.globalAlpha = Math.min(1, a * 2);
  roundRect(g2, -430, -150, 860, 330, 26); g2.fillStyle = '#6b4a2c'; g2.fill();
  roundRect(g2, -408, -128, 816, 286, 14); g2.fillStyle = '#2d5a3c'; g2.fill();
  g2.textAlign = 'center'; g2.textBaseline = 'middle';
  let fs = fitFont(g2, card[0], 900, 96, 740);
  g2.font = `900 ${fs}px ${FONT}`; g2.fillStyle = '#f4f1e4';
  g2.fillText(card[0], 0, -62);
  if (b > 0) {
    g2.font = `900 64px ${FONT}`; g2.fillStyle = '#f4f1e4'; g2.fillText('↓', 0, 6);
    g2.save(); const sb = pop(b); g2.translate(0, 86); g2.scale(sb, sb);
    fs = fitFont(g2, card[1], 900, 84, 760);
    g2.font = `900 ${fs}px ${FONT}`; g2.fillStyle = card[1] === '???' ? '#ff5a4a' : '#f3d34a';
    g2.fillText(card[1], 0, 0); g2.restore();
  }
  g2.restore();
}
function drawSubs(line, lt) {
  const words = line.vo.replace(/\.\.\./g, '…').split(/\s+/);
  const chunks = [];
  for (let i = 0; i < words.length; i += 3) chunks.push(words.slice(i, i + 3));
  const total = line.vo.length;
  let acc = 0, ci = -1, wi = -1;
  const p = lt / line.voDur;
  if (p > 1.15) return;
  outer: for (let c = 0; c < chunks.length; c++) for (let w = 0; w < chunks[c].length; w++) {
    acc += chunks[c][w].length + 1;
    if (acc / total >= Math.min(p, 0.999)) { ci = c; wi = w; break outer; }
  }
  if (ci < 0) { ci = chunks.length - 1; wi = 99; }
  const ws = chunks[ci].map((w) => w.toUpperCase());
  g2.save();
  g2.textBaseline = 'middle'; g2.lineJoin = 'round';
  const fs = fitFont(g2, ws.join(' '), 900, 86, W - 140);
  g2.font = `900 ${fs}px ${FONT}`;
  const full = g2.measureText(ws.join(' ')).width;
  let x = W / 2 - full / 2;
  const y = 1430;
  ws.forEach((w, i) => {
    const ww = g2.measureText(w).width;
    g2.lineWidth = 16; g2.strokeStyle = '#000'; g2.strokeText(w, x, y);
    g2.fillStyle = i === wi ? '#f6d33c' : '#ffffff'; g2.fillText(w, x, y);
    x += ww + g2.measureText(' ').width;
  });
  g2.restore();
}
function drawHook(t) {
  if (t > 3.0) return;
  const a = Math.min(1, t * 4) * (t > 2.7 ? (3.0 - t) / 0.3 : 1);
  g2.save(); g2.globalAlpha = a; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round';
  ['IN THIS TOWN,', 'YOUR NAME = YOUR', 'HISTORY PRIME'].forEach((s, i) => {
    g2.font = `900 ${i === 2 ? 100 : 74}px ${FONT}`;
    g2.lineWidth = 14; g2.strokeStyle = '#000'; g2.strokeText(s, W / 2, 300 + i * 100);
    g2.fillStyle = i === 2 ? '#f6d33c' : '#fff'; g2.fillText(s, W / 2, 300 + i * 100);
  });
  g2.restore();
}
function vignette() {
  const gr = g2.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.45)');
  g2.fillStyle = gr; g2.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- timeline driver
let TL, current = null, shot = null;
function clear() {
  rain = null; sun = null;
  root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
  scene.remove(root); root = new THREE.Group(); scene.add(root);
}
function find(t) {
  for (const line of TL.lines) for (const s of line.shots) if (t < s.start + s.dur) return { line, s };
  const line = TL.lines.at(-1); return { line, s: line.shots.at(-1) };
}
function setCam(c, u, t) {
  const k = ease(u);
  const from = c.from, to = c.to;
  camera.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k), lerp(from[2], to[2], k));
  camera.position.x += Math.sin(t * 1.3) * 0.03; camera.position.y += Math.sin(t * 1.7) * 0.025; // handheld drift
  const lk = c.lookTo || c.look;
  camera.lookAt(lerp(c.look[0], lk[0], k), lerp(c.look[1], lk[1], k), lerp(c.look[2], lk[2], k));
  camera.fov = c.fov || 52; camera.updateProjectionMatrix();
}
window.renderFrame = (i) => {
  const t = i / TL.fps;
  const { line, s } = find(t);
  const key = s.n + '@' + s.start;
  if (current !== key) { clear(); shot = SHOTS[s.n](); current = key; }
  const st = t - s.start, u = clamp01(st / s.dur);
  setCam(shot.cam, u, t);
  shot.update(st, u);
  if (shot.talk) setExpr(shot.talk, t - line.start < line.voDur && Math.floor(st * 9) % 2 === 0 ? 'talk' : 'neutral');
  if (sun) { const tg = new THREE.Vector3(); camera.getWorldDirection(tg).multiplyScalar(8).add(camera.position); sun.target.position.copy(tg); sun.position.copy(tg).add(sun.userData.offset); }
  updateRain(t);
  renderer.render(scene, camera);
  g2.drawImage(renderer.domElement, 0, 0);
  vignette();
  if (s.card) drawCard(s.card, u);
  if (i === 0 || t < 3.1) drawHook(t);
  drawSubs(line, t - line.start);
  // fade in at the start and out at the end
  const fade = Math.max(clamp01(1 - t / 0.4), clamp01((t - (TL.duration - 0.8)) / 0.8));
  if (fade > 0) { g2.fillStyle = `rgba(0,0,0,${fade})`; g2.fillRect(0, 0, W, H); }
  return out.toDataURL('image/jpeg', 0.92);
};

const font = new FontFace(FONT, 'url(node_modules/@fontsource/montserrat/files/montserrat-latin-900-normal.woff2)', { weight: '900' });
document.fonts.add(await font.load());
TL = await (await fetch('timeline.json')).json();
window.TL = TL;
window.ready = true;

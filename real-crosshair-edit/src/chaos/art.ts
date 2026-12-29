// Everything in the chaos edit that is drawn rather than simulated. Black, white, one coral, one cyan.
import {rng} from '../film/mesh';
import {makeCanvas} from '../film/shots';

export const CORAL = '#ff7a55';
export const CYAN = '#4fd8f5';
const TAU = Math.PI * 2;
const ctx = (w: number, h: number) => {
  const cv = makeCanvas(w, h);
  return {cv, c: cv.getContext('2d', {willReadFrequently: true})!};
};
/** film dirt over whatever is already painted */
const dirt = (c: CanvasRenderingContext2D, seed: number, amount = 0.16) => {
  const {width: w, height: h} = c.canvas;
  const r = rng(seed);
  c.save();
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 260; i++) {
    c.globalAlpha = amount * r();
    c.fillStyle = r() < 0.5 ? '#000' : '#fff';
    const s = r() ** 5 * w * 0.05 + 0.6;
    c.beginPath();
    c.ellipse(r() * w, r() * h, s, s * (0.15 + r() * 0.6), r() * 3, 0, TAU);
    c.fill();
  }
  c.lineWidth = 1;
  c.strokeStyle = '#fff';
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = amount * r();
    const [x, y, a] = [r() * w, r() * h, r() * TAU];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * w * 0.12, y + Math.sin(a) * w * 0.12);
    c.stroke();
  }
  c.restore();
};

// ------------------------------------------------------------------ heads
const KNOT =
  'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z';
export const knot = (size = 900) => {
  const {cv, c} = ctx(size, size);
  c.scale(size / 28, size / 28);
  c.translate(2, 2);
  const p = new Path2D(KNOT);
  c.lineJoin = 'round';
  c.fillStyle = c.strokeStyle = '#f7f7f5';
  c.lineWidth = 3.2;
  c.stroke(p);
  c.beginPath();
  c.arc(12, 12, 9, 0, TAU);
  c.fill();
  c.fillStyle = c.strokeStyle = '#060607';
  c.lineWidth = 0.42;
  c.fill(p);
  c.stroke(p);
  dirt(c, 3, 0.09);
  return cv;
};
export const starburst = (size = 900) => {
  const {cv, c} = ctx(size, size);
  c.translate(size / 2, size / 2);
  const r = rng(12);
  const rays = Array.from({length: 12}, (_, i) => ({a: (i / 12) * TAU + (r() - 0.5) * 0.17, l: size * (0.4 + 0.045 * r()), w: size * (0.03 + 0.007 * r())}));
  c.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (const {a, l, w} of rays) {
      c.save();
      c.rotate(a);
      c.beginPath();
      c.moveTo(0, -w * 0.62);
      c.lineTo(l * 0.96, -w);
      c.lineTo(l, -w * 0.3);
      c.lineTo(l * 0.985, w * 0.9);
      c.lineTo(0, w * 0.62);
      c.closePath();
      c.fillStyle = c.strokeStyle = pass ? CORAL : '#fffdf8';
      c.lineWidth = pass ? size * 0.008 : size * 0.05;
      c.stroke();
      c.fill();
      c.restore();
    }
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  dirt(c, 8, 0.07);
  return cv;
};

// --------------------------------------------------------------- hardware
export const rackFront = (seed: number) => {
  const {cv, c} = ctx(512, 1024);
  const r = rng(seed);
  c.fillStyle = '#1d1f24';
  c.fillRect(0, 0, 512, 1024);
  for (let y = 18; y < 990; ) {
    const h = [38, 38, 58, 76][Math.floor(r() * 4)];
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#8b8f99');
    g.addColorStop(0.12, '#565a64');
    g.addColorStop(1, '#2c2f36');
    c.fillStyle = g;
    c.fillRect(22, y, 468, h - 6);
    c.fillStyle = '#0a0b0d';
    const kind = r();
    if (kind < 0.55) for (let x = 40; x < 372; x += 42) c.fillRect(x, y + 7, 36, h - 20);
    else if (kind < 0.8) for (let x = 40; x < 380; x += 9) c.fillRect(x, y + 8, 5, h - 22);
    else c.fillRect(40, y + 8, 330, h - 22);
    for (let x = 398; x < 470; x += 14) {
      c.fillStyle = r() < 0.55 ? CYAN : r() < 0.2 ? CORAL : '#33363d';
      c.fillRect(x, y + h / 2 - 7, 7, 7);
    }
    c.fillStyle = '#c9ccd4';
    c.fillRect(27, y + 6, 5, 5);
    c.fillRect(27, y + h - 18, 5, 5);
    y += h;
  }
  c.strokeStyle = '#b9bdc7';
  c.lineWidth = 12;
  c.strokeRect(6, 6, 500, 1012);
  dirt(c, seed + 1);
  return cv;
};
export const rackSide = () => {
  const {cv, c} = ctx(256, 512);
  c.fillStyle = '#4b4f59';
  c.fillRect(0, 0, 256, 512);
  c.fillStyle = '#17181c';
  for (let y = 24; y < 490; y += 11) for (let x = 24 + ((y / 11) % 2) * 5; x < 232; x += 11) c.fillRect(x, y, 6, 6);
  c.strokeStyle = '#8f939d';
  c.lineWidth = 8;
  c.strokeRect(4, 4, 248, 504);
  return cv;
};
export const fan = () => {
  const {cv, c} = ctx(420, 420);
  c.translate(210, 210);
  c.fillStyle = '#0b0c0f';
  c.beginPath();
  c.arc(0, 0, 204, 0, TAU);
  c.fill();
  for (let i = 0; i < 11; i++) {
    c.save();
    c.rotate((i / 11) * TAU);
    const g = c.createLinearGradient(0, -40, 60, 30);
    g.addColorStop(0, '#dcdfe6');
    g.addColorStop(1, '#3a3d46');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(38, -12);
    c.quadraticCurveTo(120, -74, 190, -34);
    c.quadraticCurveTo(140, 4, 42, 20);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#e9ebf0';
  c.beginPath();
  c.arc(0, 0, 48, 0, TAU);
  c.fill();
  c.fillStyle = '#101115';
  c.beginPath();
  c.arc(0, 0, 38, 0, TAU);
  c.fill();
  c.strokeStyle = '#9da1ab';
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, 0, 204, 0, TAU);
  c.stroke();
  return cv;
};
export const gpu = () => {
  const {cv, c} = ctx(1300, 480);
  c.fillStyle = '#26282e';
  c.beginPath();
  c.roundRect(40, 10, 1240, 430, 34);
  c.fill();
  c.strokeStyle = '#c4c8d2';
  c.lineWidth = 9;
  c.stroke();
  c.fillStyle = '#3f434c';
  for (let x = 70; x < 1260; x += 26) c.fillRect(x, 26, 12, 398);
  c.fillStyle = '#d6a72e';
  for (let x = 300; x < 820; x += 17) c.fillRect(x, 440, 11, 34);
  c.fillStyle = '#d9dce3';
  c.fillRect(8, 0, 26, 480);
  dirt(c, 21);
  return cv;
};

// --------------------------------------------------------------- screens
export const monitor = (i: number) => {
  const {cv, c} = ctx(720, 480);
  const r = rng(40 + i);
  const invert = i % 5 === 2;
  c.fillStyle = '#0c0d10';
  c.fillRect(0, 0, 720, 480);
  c.fillStyle = invert ? '#e9e9e4' : '#191b21';
  c.fillRect(20, 20, 680, 440);
  const ink = invert ? '#0b0b0d' : '#e9ecf2';
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = 7;
  c.lineJoin = 'round';
  const label = ['LOSS', 'TEMP', 'HOPE', 'UPTIME', 'SANITY', 'POWER', 'TRUST', 'FANS', 'EXITS', 'PULSE', 'COFFEE', 'TIME'][i % 12];
  c.font = '500 34px "Geist Mono"';
  c.fillText(label, 48, 74);
  c.textAlign = 'right';
  c.fillStyle = i % 3 === 0 ? CORAL : ink;
  c.fillText(['NaN', '999°', '0%', '0:00', '-12', 'MAX', 'null', 'STOP', '0', 'FLAT', 'EMPTY', 'UP'][i % 12], 672, 74);
  c.textAlign = 'left';
  if (i % 3 === 1) for (let k = 0; k < 14; k++) (c.fillStyle = ink), c.fillRect(50 + k * 45, 430 - 300 * r() ** 0.7, 30, 400);
  else if (i % 3 === 2) {
    c.font = '400 240px "Anton"';
    c.textAlign = 'center';
    c.fillStyle = invert ? '#0b0b0d' : CORAL;
    c.fillText(['ERR', '!!!', 'RUN', 'NO'][Math.floor(i / 3) % 4], 360, 370);
  } else {
    c.beginPath();
    for (let k = 0; k <= 60; k++) {
      const u = k / 60;
      const y = 130 + 270 * (u < 0.55 ? 0.15 * Math.sin(u * 30) + 0.12 * r() : Math.min(1, (u - 0.55) * 3.4 + 0.12 * r()));
      if (k) c.lineTo(50 + u * 620, y);
      else c.moveTo(50, y);
    }
    c.stroke();
    c.globalAlpha = 0.25;
    c.lineWidth = 2;
    for (let y = 120; y < 440; y += 40) c.strokeRect(50, y, 620, 0.1);
  }
  c.globalAlpha = 1;
  c.fillStyle = '#c5c9d3';
  c.fillRect(0, 0, 720, 9);
  c.fillRect(0, 471, 720, 9);
  c.fillRect(0, 0, 9, 480);
  c.fillRect(711, 0, 9, 480);
  dirt(c, 60 + i, 0.1);
  return cv;
};
/** the same word, over and over, the way a terminal panics */
export const wall = (words: string[], ink: string) => {
  const {cv, c} = ctx(1600, 1600);
  c.font = '500 62px "Geist Mono"';
  c.fillStyle = ink;
  for (let y = 0; y < 22; y++) for (let x = 0; x < 8; x++) c.fillText(words[(x + y * 3) % words.length], x * 250 - (y % 2) * 120, 60 + y * 76);
  return cv;
};
export const stars = (seed: number, n: number) => {
  const {cv, c} = ctx(1600, 1600);
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = 0.9 + r() ** 7 * 9;
    const [x, y] = [r() * 1600, r() * 1600];
    c.fillStyle = `rgba(255,255,255,${0.25 + 0.75 * r()})`;
    c.beginPath();
    c.arc(x, y, s * 0.6, 0, TAU);
    c.fill();
    if (s > 5) {
      c.beginPath();
      for (let k = 0; k < 8; k++) c.lineTo(x + Math.cos((k * TAU) / 8) * (k % 2 ? s * 0.5 : s * 4), y + Math.sin((k * TAU) / 8) * (k % 2 ? s * 0.5 : s * 4));
      c.fill();
    }
  }
  return cv;
};

export const eye = () => {
  const S = 1500;
  const {cv, c} = ctx(S, S);
  const r = rng(5);
  const m = S / 2;
  let g = c.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#3b3c40');
  g.addColorStop(0.5, '#8d8e92');
  g.addColorStop(1, '#2e2f33');
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  // skin: fine wrinkles following the lid
  c.lineWidth = 3;
  for (let i = 0; i < 60; i++) {
    c.strokeStyle = `rgba(0,0,0,${0.05 + 0.16 * r()})`;
    const o = 40 + i * 11;
    c.beginPath();
    c.moveTo(-60, m + (r() - 0.5) * 20);
    c.quadraticCurveTo(m, m - 640 - o + r() * 14, S + 60, m + (r() - 0.5) * 20);
    c.moveTo(-60, m);
    c.quadraticCurveTo(m, m + 600 + o, S + 60, m);
    c.stroke();
  }
  const lid = () => {
    c.beginPath();
    c.moveTo(30, m + 40);
    c.quadraticCurveTo(m * 0.9, m - 860, S - 30, m - 20);
    c.quadraticCurveTo(m * 1.1, m + 800, 30, m + 40);
  };
  c.save();
  lid();
  c.clip();
  g = c.createRadialGradient(m, m, 200, m, m, 760);
  g.addColorStop(0, '#f2f2ee');
  g.addColorStop(0.72, '#b9babd');
  g.addColorStop(1, '#3a3b3f');
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
  const R = 440;
  c.fillStyle = '#08080a';
  c.beginPath();
  c.arc(m, m, R + 16, 0, TAU);
  c.fill();
  c.save();
  c.translate(m, m);
  for (let i = 0; i < 1500; i++) {
    const a = r() * TAU;
    const l0 = 150 + r() * 60;
    const l1 = R * (0.62 + 0.38 * r());
    const v = Math.floor(60 + 190 * r() ** 1.6);
    c.strokeStyle = `rgba(${v},${v},${v + 4},.55)`;
    c.lineWidth = 1 + 3.4 * r();
    const b = a + (r() - 0.5) * 0.16;
    c.beginPath();
    c.moveTo(Math.cos(a) * l0, Math.sin(a) * l0);
    c.quadraticCurveTo(Math.cos(b) * (l0 + l1) * 0.5, Math.sin(b) * (l0 + l1) * 0.5, Math.cos(a + (r() - 0.5) * 0.05) * l1, Math.sin(a) * l1);
    c.stroke();
  }
  // traces: the iris is a circuit board
  c.strokeStyle = c.fillStyle = '#fbfbf8';
  c.lineWidth = 5;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU + (r() - 0.5) * 0.06;
    const l = R * (0.66 + 0.28 * r());
    const k = a + (r() - 0.5) * 0.2;
    c.beginPath();
    c.moveTo(Math.cos(a) * 160, Math.sin(a) * 160);
    c.lineTo(Math.cos(a) * l * 0.66, Math.sin(a) * l * 0.66);
    c.lineTo(Math.cos(k) * l, Math.sin(k) * l);
    c.stroke();
    c.beginPath();
    c.arc(Math.cos(k) * l, Math.sin(k) * l, 9, 0, TAU);
    c.fill();
  }
  g = c.createRadialGradient(0, 0, R * 0.7, 0, 0, R + 10);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.85)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, R + 10, 0, TAU);
  c.fill();
  c.fillStyle = '#030304';
  c.beginPath();
  c.arc(0, 0, 178, 0, TAU);
  c.fill();
  c.fillStyle = '#e8e8e4';
  c.font = '500 190px "Geist Mono"';
  c.textAlign = 'center';
  c.fillText('>_', 0, 50);
  c.fillStyle = 'rgba(255,255,255,.93)';
  c.save();
  c.rotate(0.2);
  c.fillRect(170, -330, 120, 150);
  c.fillRect(206, -160, 60, 34);
  c.restore();
  c.restore();
  // shadow under the upper lid
  g = c.createLinearGradient(0, m - 460, 0, m - 120);
  g.addColorStop(0, 'rgba(0,0,0,.92)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, S, m);
  c.restore();
  c.strokeStyle = '#060607';
  c.lineWidth = 26;
  lid();
  c.stroke();
  c.lineCap = 'round';
  for (let i = 0; i < 76; i++) {
    const u = 0.04 + (0.92 * i) / 75;
    const up = i % 4 !== 3;
    const q = (a: number, b: number, d: number) => (1 - u) ** 2 * a + 2 * u * (1 - u) * b + u * u * d;
    const x = up ? q(30, m * 0.9, S - 30) : q(S - 30, m * 1.1, 30);
    const y = up ? q(m + 40, m - 860, m - 20) : q(m - 20, m + 800, m + 40);
    const a = (up ? -Math.PI / 2 : Math.PI / 2) + (x / S - 0.5) * (up ? 1.5 : -1.1) + (r() - 0.5) * 0.25;
    const l = (up ? 150 : 80) * (0.6 + 0.6 * r());
    c.lineWidth = up ? 9 : 5;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.4, x + Math.cos(a + (x / S - 0.5) * 0.6) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  dirt(c, 14, 0.08);
  return cv;
};

// ---------------------------------------------------------------- plates
/** the danger dial */
export const dial = () => {
  const S = 1500;
  const {cv, c} = ctx(S, S);
  c.translate(S / 2, S / 2);
  const words = ['CALM', 'WARM', 'HOT', 'BAD', 'WORSE', 'RUN'];
  c.fillStyle = '#ecebe6';
  c.beginPath();
  c.arc(0, 0, 740, 0, TAU);
  c.fill();
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i % 2 ? '#0d0d0f' : i % 6 === 4 ? '#8a8b90' : '#ecebe6';
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 725, (i / 12) * TAU - TAU / 24, ((i + 1) / 12) * TAU - TAU / 24);
    c.fill();
    c.save();
    c.rotate((i / 12) * TAU);
    c.translate(0, -560);
    c.font = '400 150px "Anton"';
    c.textAlign = 'center';
    c.fillStyle = (i + 9) % 2 ? '#ecebe6' : '#0d0d0f';
    c.fillText(words[i % 6], 0, 50);
    c.restore();
  }
  for (const [r0, r1, n, col] of [[740, 700, 120, '#0d0d0f'], [430, 385, 90, '#ecebe6']] as Array<[number, number, number, string]>) {
    if (r0 < 500) {
      c.fillStyle = '#0d0d0f';
      c.beginPath();
      c.arc(0, 0, 440, 0, TAU);
      c.fill();
    }
    c.strokeStyle = col;
    for (let i = 0; i < n; i++) {
      c.lineWidth = i % 5 ? 4 : 9;
      const a = (i / n) * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      c.stroke();
    }
  }
  c.strokeStyle = '#ecebe6';
  c.lineWidth = 10;
  for (const r of [735, 380, 250, 236]) {
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  dirt(c, 31, 0.2);
  return cv;
};
/** what he falls through: one plate per beat */
export const plate = (i: number) => {
  const S = 1400;
  const {cv, c} = ctx(S, S);
  const light = i % 2 === 0;
  const bg = light ? '#e8e7e2' : '#121317';
  const ink = light ? '#0e0f12' : '#e8e7e2';
  c.fillStyle = bg;
  c.fillRect(0, 0, S, S);
  c.strokeStyle = c.fillStyle = ink;
  c.translate(S / 2, S / 2);
  if (i === 0 || i === 2) {
    c.globalAlpha = 0.16;
    c.lineWidth = 3;
    for (let k = -7; k <= 7; k++) (c.strokeRect(k * 100, -S, 0.1, S * 2), c.strokeRect(-S, k * 100, S * 2, 0.1));
    c.globalAlpha = 1;
    for (const [r, w] of [[640, 14], [600, 4], [440, 34], [300, 6], [150, 22]]) {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    c.font = '400 120px "Anton"';
    c.textAlign = 'center';
    for (let k = 0; k < 12; k++) {
      c.save();
      c.rotate((k / 12) * TAU);
      c.fillText(i ? ['GPU', 'NaN', 'LR', '404'][k % 4] : String(k || 12), 0, -475);
      c.fillRect(-5, -640, 10, 40);
      c.restore();
    }
    c.rotate(0.6);
    c.fillRect(-9, -420, 18, 470);
    c.rotate(1.9);
    c.fillRect(-14, -270, 28, 310);
  } else {
    c.rotate(-0.5);
    for (let k = -9; k < 10; k++) c.fillRect(k * 170, -S, 85, S * 2);
    c.rotate(0.5);
    c.fillStyle = i === 1 ? CORAL : bg;
    c.fillRect(-S, -190, S * 2, 380);
    c.fillStyle = i === 1 ? '#0e0f12' : ink;
    c.font = '400 330px "Anton"';
    c.textAlign = 'center';
    c.fillText(i === 1 ? 'DANGER' : 'NO EXIT', 0, 125);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  dirt(c, 50 + i, 0.24);
  return cv;
};
/** aged paper with half-erased notes */
export const paper = () => {
  const {cv, c} = ctx(1500, 1500);
  const g = c.createRadialGradient(750, 700, 100, 750, 750, 1000);
  g.addColorStop(0, '#d9d3c2');
  g.addColorStop(1, '#6d685a');
  c.fillStyle = g;
  c.fillRect(0, 0, 1500, 1500);
  c.fillStyle = 'rgba(10,10,10,.34)';
  c.font = '500 40px "Geist Mono"';
  const L = ['while (true) {', '  try { breathe(); }', '  catch { scream(); }', '}', 'temperature = 9000', 'fans.speed = MAX', '// do not touch', 'if (fire) more(fire);', 'exit(); // no exit', 'heat += heat;'];
  for (let i = 0; i < 26; i++) c.fillText(L[i % L.length], 60 + ((i * 397) % 760), 80 + i * 56);
  dirt(c, 71, 0.3);
  return cv;
};
/** gilt frame with a brass plaque; the middle is empty */
export const frame = () => {
  const {cv, c} = ctx(900, 1200);
  const band = (o: number, w: number, a: string, b: string) => {
    const g = c.createLinearGradient(0, 0, 900, 1200);
    g.addColorStop(0, a);
    g.addColorStop(0.5, b);
    g.addColorStop(1, a);
    c.strokeStyle = g;
    c.lineWidth = w;
    c.strokeRect(o, o, 900 - o * 2, 1200 - o * 2);
  };
  band(26, 52, '#7a5510', '#ffd15c');
  band(56, 8, '#fff0b8', '#a87716');
  band(8, 10, '#ffe59a', '#8a6212');
  c.fillStyle = '#e8b23a';
  c.fillRect(170, 1050, 560, 92);
  c.strokeStyle = '#5b3f0a';
  c.lineWidth = 5;
  c.strokeRect(180, 1060, 540, 72);
  c.fillStyle = '#1b1204';
  c.font = '400 52px "Anton"';
  c.textAlign = 'center';
  c.letterSpacing = '2px';
  c.fillText('EMPLOYEE OF THE MONTH', 450, 1115);
  dirt(c, 91, 0.12);
  return cv;
};
/** boxes and arrows behind the giant */
export const diagram = () => {
  const {cv, c} = ctx(1500, 1500);
  c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.17)';
  c.lineWidth = 4;
  c.font = '500 40px "Geist Mono"';
  c.textAlign = 'center';
  const L = ['Panic', 'Add & Yell', 'Feed Fire', 'Add & Yell', 'Self Destruct', 'Multi-Head Ache'];
  for (const x of [330, 790, 1240]) for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.roundRect(x - 190, 130 + i * 215, 380, 110, 16);
    c.stroke();
    c.fillText(L[(i + x) % 6], x, 198 + i * 215);
    if (i) c.fillRect(x - 2, 130 + i * 215 - 105, 4, 105);
  }
  return cv;
};

// ------------------------------------------------------------------ type
export const word = (s: string, ink = '#f4f3ee', px = 420) => {
  const probe = makeCanvas(8, 8).getContext('2d')!;
  probe.font = `400 ${px}px "Anton"`;
  probe.letterSpacing = `${px * 0.035}px`;
  const w = probe.measureText(s).width;
  const {cv, c} = ctx(w + px * 0.12, px * 1.16);
  c.font = `400 ${px}px "Anton"`;
  c.letterSpacing = `${px * 0.035}px`;
  c.fillStyle = ink;
  c.fillText(s, px * 0.06, px * 1.01);
  // worn letterpress: bites out of the ink
  const r = rng(s.length + 90);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 150; i++) {
    c.beginPath();
    c.ellipse(r() * cv.width, r() * cv.height, 1 + r() ** 4 * 16, 1 + r() ** 4 * 5, r() * 3, 0, TAU);
    c.fill();
  }
  return cv;
};
export const caption = (s: string) => {
  const probe = makeCanvas(8, 8).getContext('2d')!;
  const font = 'italic 700 56px "Montserrat"';
  probe.font = font;
  const {cv, c} = ctx(probe.measureText(s).width + 64, 96);
  c.fillStyle = '#050506';
  c.fillRect(0, 0, cv.width, cv.height);
  c.font = font;
  c.fillStyle = '#fbfbf8';
  c.fillText(s, 32, 68);
  return cv;
};
/** targeting corners and a tag */
export const bracket = (tag: string, ink: string) => {
  const {cv, c} = ctx(600, 700);
  c.strokeStyle = c.fillStyle = ink;
  c.lineWidth = 12;
  for (const [x, y, a, b] of [[12, 90, 1, 1], [588, 90, -1, 1], [12, 688, 1, -1], [588, 688, -1, -1]]) {
    c.beginPath();
    c.moveTo(x + a * 90, y);
    c.lineTo(x, y);
    c.lineTo(x, y + b * 90);
    c.stroke();
  }
  c.font = '500 62px "Geist Mono"';
  c.fillText(tag, 8, 58);
  return cv;
};

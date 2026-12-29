// Renders every pose in POSES to <outdir>/<name>.png + anchors.json.  node figures.cjs outdir [scale] [name…]
const {chromium} = require('playwright'), fs = require('fs'), path = require('path');
const down = [0, -1, 0];
const POSES = {
  // head-on bust, for the desk and the opening push
  bust: {w: 1400, h: 1000, half: 0.33, ta: [0, 0.46, 0], upper: [[-0.30, -1, 0.10], [0.30, -1, 0.10]], fore: [[0.10, -1, 0.35], [-0.10, -1, 0.35]]},
  // presents whatever is floating over his open palm
  offer: {w: 1300, h: 1300, half: 0.62, ta: [0.16, 0.18, 0], chest: [14, 0, 0], pelvis: [8, 0, 0], upper: [[-0.32, -1, 0.05], [0.62, -0.80, 0.25]], fore: [[0.95, 0.12, 0.62], [0.92, 0.30, 0.35]], hand: [[[0.95, 0.15, 0.3], [0.1, 0.5, 1]], [[0.95, 0.12, 0.2], [0, 1, 0.12]]], curl: [[0.35, 0.3], [0.10, 0.0]], spread: [[0.05, 0], [0.12, 0]]},
  // straightens his tie while the world ends
  tie: {w: 1100, h: 1300, half: 0.55, ta: [0, 0.26, 0], chest: [-10, 0, 2], pelvis: [-6, 0, 0], upper: [[-0.34, -1, 0.02], [0.55, -0.92, 0.22]], fore: [[-0.10, -1, 0.10], [-0.86, 0.62, 0.62]], hand: [[[-0.05, -1, 0.1], [0.9, 0, -0.3]], [[-0.62, 0.72, 0.1], [-0.35, -0.2, -1]]], curl: [[0.45, 0.4], [0.75, 0.7]]},
  // free fall, limbs everywhere
  fall: {w: 1500, h: 1500, half: 1.10, ta: [0, 0.04, 0], chest: [8, 8, -6], pelvis: [4, -4, 5], upper: [[-1, 0.55, 0.15], [1, 0.30, 0.25]], fore: [[-0.65, 1, 0.25], [0.85, 0.75, 0.3]], hand: [[[-0.5, 1, 0.1], [0.2, 0, 1]], [[0.8, 0.8, 0.1], [-0.1, 0, 1]]], curl: [[0.12, 0], [0.12, 0]], spread: [[0.24, 0], [0.24, 0]], thigh: [[-0.62, -1, 0.35], [0.42, -1, 0.10]], shin: [[-0.30, -1, -0.35], [0.62, -0.82, -0.45]], foot: [[-30, 35, -10], [35, 40, 20]]},
  // "what did you expect" — tiny, standing on a giant palm
  shrug: {w: 1120, h: 1400, half: 0.96, ta: [0, -0.24, 0], upper: [[-0.55, -1, 0.10], [0.55, -1, 0.10]], fore: [[-1, 0.42, 0.30], [1, 0.42, 0.30]], hand: [[[-1, 0.10, 0.2], [0, 1, 0.35]], [[1, 0.10, 0.2], [0, 1, 0.35]]], curl: [[0.10, 0], [0.10, 0]], spread: [[0.15, 0], [0.15, 0]]},
  // doubled over
  bent: {w: 1100, h: 1500, half: 0.92, ta: [-0.10, -0.26, 0], chest: [-48, 50, 0], pelvis: [-42, 12, 0], upper: [[0.02, -1, 0.35], [0.05, -1, 0.10]], fore: [[0.35, 0.10, 0.6], [-0.35, -0.10, 0.75]], hand: [[[0.6, -0.1, 0.5], [0, 0.3, -1]], [[-0.7, -0.1, 0.4], [0, 0.3, -1]]], curl: [[0.6, 0.5], [0.6, 0.5]], thigh: [[-0.12, -1, 0.16], [0.14, -1, 0.10]], shin: [[0.0, -1, -0.10], [0.05, -1, -0.12]], foot: [[-48, 0, 0], [-30, 0, 0]]},
  // the giant: shirt sleeves, palm up
  giant: {w: 1500, h: 1300, half: 0.52, ta: [-0.24, 0.24, 0], shirtOnly: 1, chest: [-12, 0, 0], pelvis: [-8, 0, 0], upper: [[-0.62, -0.95, 0.20], [0.35, -1, 0.05]], fore: [[-1, 0.42, 0.34], [0.1, -1, 0.3]], hand: [[[-1, 0.04, 0.10], [0, 1, 0.16]], []], curl: [[0.10, 0], [0.3, 0.3]], spread: [[0.05, 0], [0.1, 0]]},
  // the portrait: hand to chin
  think: {w: 1100, h: 1000, half: 0.40, ta: [0, 0.38, 0], chest: [12, 0, 0], upper: [[-0.35, -1, 0.25], [0.42, -1, 0.42]], fore: [[0.95, -0.05, 0.7], [-0.62, 1, 0.30]], hand: [[[1, 0.1, 0.2], [0, 0.4, -1]], [[-0.40, 0.95, 0.1], [-0.6, -0.1, -0.5]]], curl: [[0.4, 0.3], [0.85, 0.5]]},
  // …and the same hand closed
  crush: {w: 1500, h: 1300, half: 0.52, ta: [-0.24, 0.24, 0], shirtOnly: 1, chest: [-12, 0, 0], pelvis: [-8, 0, 0], upper: [[-0.62, -0.95, 0.20], [0.35, -1, 0.05]], fore: [[-1, 0.42, 0.34], [0.1, -1, 0.3]], hand: [[[-0.80, 0.55, 0.15], [0.35, 0.55, 0.75]], []], curl: [[0.98, 0.95], [0.3, 0.3]], spread: [[0, 0], [0.1, 0]]},
  // palm to the lens
  palm: {w: 1000, h: 1300, half: 0.165, aimHand: 1, ta: [0.0, 0.035, 0], upper: [[-0.3, -1, 0], [0.9, -0.55, 0.3]], fore: [[0, -1, 0.1], [0.14, 1, 0.45]], hand: [[], [[0.05, 1, 0.10], [0, -0.05, 1]]], curl: [[0.3, 0.3], [0.07, 0.0]], spread: [[0.1, 0], [0.16, 0]]},
};
(async () => {
  const [out, scale = '1', ...names] = process.argv.slice(2); fs.mkdirSync(out, {recursive: true});
  const b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}); const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => /error/i.test(m.type()) && console.log(m.text().slice(0, 1500)));
  await p.goto('file://' + path.join(__dirname, 'figures.html')); const file = path.join(out, 'anchors.json'); 
  for (const n of names.length ? names : Object.keys(POSES)) { const o = POSES[n], t = Date.now(); const r = await p.evaluate((o) => window.shoot(o), {...o, w: Math.round(o.w * scale), h: Math.round(o.h * scale)}); fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; fs.writeFileSync(path.join(out, n + '.json'), JSON.stringify(r)); console.log(n, Date.now() - t, 'ms', JSON.stringify(r)); }
  await b.close();
})();

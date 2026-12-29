// The Real editor window, redrawn as vectors from the official screenshot
// (public/brand/real-editor.webp, 1125 px wide) so it survives macro shots.
// Coordinates are the screenshot's, at 1000 units wide.
import {FIRST_LINE} from './cues';

export const EDITOR_W = 1000;
export const EDITOR_H = 603;
/** centre of the Inject button, editor units */
export const INJECT = {x: 957, y: 100};

const KW = '#569cd6';
const ID = '#9cdcfe';
const STR = '#ce9178';
const COM = '#6a9955';
const NUM = '#b5cea8';
const P1 = '#ffd700';
const TXT = '#d4d4d4';

const CODE = [
  FIRST_LINE,
  'print("Hello, world.")',
  '',
  'local Players = game:GetService("Players")',
  'local Lighting = game:GetService("Lighting")',
  '',
  'local function greet(player)',
  '    print(player.DisplayName .. " joined")',
  'end',
  '',
  'for _, player in Players:GetPlayers() do',
  '    greet(player)',
  'end',
  '',
  'Players.PlayerAdded:Connect(greet)',
  '',
  'while task.wait(1) do',
  '    Lighting.ClockTime += 0.05',
  'end',
  '',
  'return greet',
];

const paint = (line: string): Array<[string, string]> => {
  if (line.startsWith('--')) return [[line, COM]];
  const out: Array<[string, string]> = [];
  for (const m of line.matchAll(/"[^"]*"|\d+(?:\.\d+)?|[A-Za-z_]\w*|\s+|[^\s\w"]/g)) {
    const w = m[0];
    const c = w[0] === '"' ? STR : /^\d/.test(w) ? NUM : /^(local|function|end|for|in|do|while|return)$/.test(w) ? KW : /^[()]$/.test(w) ? P1 : /^\w/.test(w) ? ID : TXT;
    out.push([w, c]);
  }
  return out;
};

export const drawEditor = (symbol: HTMLImageElement, k = 4.4): HTMLCanvasElement => {
  const cv = document.createElement('canvas');
  cv.width = Math.round(EDITOR_W * k);
  cv.height = Math.round(EDITOR_H * k);
  const c = cv.getContext('2d')!;
  c.scale(k, k);
  c.textBaseline = 'middle';
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const text = (s: string, x: number, y: number, size = 11, color = '#c9cbd1', weight = 500, align: CanvasTextAlign = 'left', family = 'Geist') => {
    c.font = `${weight} ${size}px "${family}"`;
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y);
  };
  const line = (pts: number[], color = '#a9acb5', w = 1.3) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[i], pts[i + 1]);
    c.stroke();
  };
  const ring = (x: number, y: number, r: number, color = '#a9acb5', w = 1.3) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
  };

  const G = '#c3c6ce';
  const icon: Record<string, (x: number, y: number) => void> = {
    'Cloud Scripts': (x, y) => {
      c.strokeStyle = G;
      c.lineWidth = 1.25;
      c.beginPath();
      c.arc(x - 2.8, y + 1.4, 2.7, Math.PI / 2, Math.PI * 1.45);
      c.arc(x + 0.4, y - 0.9, 3.4, Math.PI * 1.08, Math.PI * 1.86);
      c.arc(x + 3.6, y + 1.7, 2.4, Math.PI * 1.5, Math.PI / 2);
      c.closePath();
      c.stroke();
    },
    Scripts: (x, y) => {
      line([x - 4, y - 5, x + 1.6, y - 5, x + 4.2, y - 2.4, x + 4.2, y + 5, x - 4, y + 5, x - 4, y - 5], G, 1.2);
      line([x - 1.8, y - 0.6, x + 2, y - 0.6], G, 1.1);
      line([x - 1.8, y + 2, x + 1, y + 2], G, 1.1);
    },
    'Auto-Execute': (x, y) => {
      c.strokeStyle = G;
      c.lineWidth = 1.3;
      c.beginPath();
      c.arc(x, y, 4.4, -0.35, Math.PI * 1.62);
      c.stroke();
      line([x + 4.4, y - 5, x + 4.2, y - 1.4, x + 0.8, y - 1.9], G, 1.3);
    },
    Gists: (x, y) => {
      ring(x - 2.8, y - 3.4, 1.5, G, 1.2);
      ring(x - 2.8, y + 3.6, 1.5, G, 1.2);
      ring(x + 3, y - 2, 1.5, G, 1.2);
      line([x - 2.8, y - 1.8, x - 2.8, y + 2], G, 1.2);
      line([x + 3, y - 0.4, x + 2, y + 1.2, x - 2.6, y + 1.8], G, 1.2);
    },
    Clear: (x, y) => {
      line([x - 4, y + 1, x + 1, y - 4, x + 4.2, y - 0.8, x - 0.8, y + 4, x - 1.4, y + 4, x - 4, y + 1], G, 1.1);
      line([x - 1.6, y - 1.4, x + 1.6, y + 1.8], G, 1.1);
    },
    Open: (x, y) => line([x - 4.4, y + 3.6, x - 4.4, y - 3.6, x - 1.4, y - 3.6, x - 0.2, y - 2.2, x + 3, y - 2.2, x + 3, y - 0.4, x - 2.8, y - 0.4, x - 4.4, y + 3.6, x + 3, y + 3.6, x + 4.6, y - 0.4, x + 3, y - 0.4], G, 1.1),
    Save: (x, y) => {
      line([x - 3.9, y - 4, x + 2.2, y - 4, x + 4, y - 2.2, x + 4, y + 4, x - 3.9, y + 4, x - 3.9, y - 4], G, 1.1);
      line([x - 1.9, y + 4, x - 1.9, y + 0.8, x + 2, y + 0.8, x + 2, y + 4], G, 1);
      line([x - 1.6, y - 4, x - 1.6, y - 2, x + 1.4, y - 2], G, 1);
    },
    Copy: (x, y) => {
      line([x - 1.6, y - 1.6, x + 4.2, y - 1.6, x + 4.2, y + 4.2, x - 1.6, y + 4.2, x - 1.6, y - 1.6], G, 1.1);
      line([x - 3.2, y + 1.8, x - 4, y + 1.8, x - 4, y - 4, x + 1.8, y - 4, x + 1.8, y - 3.2], G, 1.1);
    },
    Clients: (x, y) => {
      line([x - 2.4, y - 4.6, x + 4.4, y - 2.6, x + 2.4, y + 4.4, x - 4.4, y + 2.4, x - 2.4, y - 4.6], G, 1.2);
      line([x - 0.7, y - 1.1, x + 1.1, y - 0.6, x + 0.6, y + 1.2, x - 1.2, y + 0.7, x - 0.7, y - 1.1], G, 1.1);
    },
  };

  c.fillStyle = '#0c0d10';
  c.fillRect(0, 0, EDITOR_W, EDITOR_H);
  // title bar
  c.drawImage(symbol, 14, 14.5, 20, 18.5);
  text('Real', 42, 24.5, 17, '#ffffff', 700);
  line([433, 23, 440, 17, 447, 23], '#a9acb5');
  line([435, 22, 435, 29, 445, 29, 445, 22]);
  line([467, 19, 463, 23, 467, 27], '#fff', 1.5);
  line([475, 19, 479, 23, 475, 27], '#fff', 1.5);
  line([472.5, 18, 469.5, 28], '#fff', 1.5);
  box(460, 33.5, 22, 1.6, 0.8, '#fff');
  ring(501, 23, 6);
  line([495, 23, 507, 23]);
  c.beginPath();
  c.ellipse(501, 23, 2.6, 6, 0, 0, 7);
  c.stroke();
  line([528, 17, 537.5, 19.5, 535, 29, 525.5, 26.5, 528, 17]);
  for (let a = 0; a < 8; a++) line([561 + 4.6 * Math.cos((a * Math.PI) / 4), 23 + 4.6 * Math.sin((a * Math.PI) / 4), 561 + 6.2 * Math.cos((a * Math.PI) / 4), 23 + 6.2 * Math.sin((a * Math.PI) / 4)], '#a9acb5', 1.7);
  ring(561, 23, 4.3);
  ring(561, 23, 1.5, '#a9acb5', 1.1);
  line([911, 24, 918, 24]);
  line([943, 21, 950, 21, 950, 28, 943, 28, 943, 21]);
  line([976, 21, 982, 27]);
  line([982, 21, 976, 27]);
  // sidebar
  text('Explorer', 14, 68, 15.5, '#ffffff', 700);
  line([155, 64, 151, 68, 155, 72]);
  for (let a = 0; a < 8; a++) line([178 + 3.8 * Math.cos((a * Math.PI) / 4), 68 + 3.8 * Math.sin((a * Math.PI) / 4), 178 + 5 * Math.cos((a * Math.PI) / 4), 68 + 5 * Math.sin((a * Math.PI) / 4)], '#a9acb5', 1.4);
  ring(178, 68, 3.5, '#a9acb5', 1.1);
  ring(178, 68, 1.2, '#a9acb5', 1);
  box(8, 88, 184, 27, 7, '#15171b');
  ring(22, 100.5, 3.6);
  line([24.8, 103.3, 27, 105.5]);
  text('Search files...', 35, 101.5, 10.8, '#8b8e97');
  (
    [
      ['Cloud Scripts', '21', 144],
      ['Scripts', '130', 176],
      ['Auto-Execute', '', 208],
      ['Gists', '', 240],
    ] as Array<[string, string, number]>
  ).forEach(([label, n, y]) => {
    line([11, y - 3, 14, y, 11, y + 3], '#7d808a', 1.1);
    icon[label](30.5, y);
    text(label, 44, y + 0.5, 11.2, '#dfe1e6', 600);
    if (n) {
      box(170 - n.length * 2, y - 8, 12 + n.length * 4, 16, 5, '#17191e');
      text(n, 176, y + 0.5, 9, '#c9cbd1', 600, 'center');
    }
  });
  // editor panel
  box(200, 50, 820, 575, 9, '#101114');
  line([218, 66, 221.5, 69.5, 225, 66]);
  box(240, 54, 125, 40, 7, '#17191d');
  line([251, 65, 251, 74, 258, 74, 258, 68, 255, 65, 251, 65], '#e8e9ec', 1.1);
  text('Real', 264, 69.8, 11, '#ffffff', 600);
  line([351, 67, 356, 72], '#8b8e97', 1.1);
  line([356, 67, 351, 72], '#8b8e97', 1.1);
  line([379, 69.5, 386, 69.5]);
  line([382.5, 66, 382.5, 73]);
  line([967, 65, 977, 65, 977, 74, 967, 74, 967, 65], '#a9acb5', 1.1);
  line([972, 65, 972, 74], '#a9acb5', 1.1);
  box(206, 86, 786, 29, 8, '#191b20');
  c.fillStyle = '#e8e9ec';
  c.beginPath();
  c.moveTo(218, 96.5);
  c.lineTo(225.5, 100.8);
  c.lineTo(218, 105);
  c.fill();
  (
    [
      ['Execute', 232],
      ['Clear', 304],
      ['Open', 363],
      ['Save', 421],
      ['Copy', 479],
      ['Clients', 537],
    ] as Array<[string, number]>
  ).forEach(([label, x], i) => {
    if (i) icon[label](x - 9.5, 100.6);
    text(label, x, 101, 11, '#d6d8de', 500);
  });
  line([935, 105, 936, 101.5, 941.5, 96, 944, 98.5, 938.5, 104, 935, 105], '#e8e9ec', 1.2);
  text('Inject', 949, 101, 11, '#f2f3f5', 600);
  // code + minimap
  const mono = '13.2px "Geist Mono"';
  CODE.forEach((l, i) => {
    const y = 148 + i * 18.7;
    if (y > 552) return;
    text(String(i + 1), 240, y, 12.4, i === 0 ? '#c6c8ce' : '#666a73', 400, 'right', 'Geist Mono');
    let x = 249;
    c.textAlign = 'left';
    for (const [w, col] of paint(l)) {
      c.font = `${col === COM ? 'italic ' : ''}400 ${mono}`;
      c.fillStyle = col;
      c.fillText(w, x, y);
      x += c.measureText(w).width;
    }
  });
  for (let r = 0; r < 8; r++) {
    CODE.forEach((l, i) => {
      let x = 927;
      for (const [w, col] of paint(l)) {
        c.globalAlpha = 0.5;
        c.fillStyle = col;
        if (w.trim()) c.fillRect(x, 126 + (r * CODE.length + i) * 2.3, w.length * 1.4, 1.3);
        x += w.length * 1.4;
      }
    });
  }
  c.globalAlpha = 1;
  // panel tabs + status bar
  c.fillStyle = '#101114';
  c.fillRect(200, 556, 800, 28);
  line([200, 556, 1000, 556], '#1e2026', 1);
  box(586, 559, 30, 2.6, 1.3, '#5a5d66');
  line([220, 568, 220, 575, 227, 575], '#a9acb5', 1.1);
  line([223, 572, 228, 567], '#a9acb5', 1.1);
  text('Problems', 249, 571.5, 9.8, '#a9acb5', 500);
  text('Roblox Output', 310, 571.5, 9.8, '#a9acb5', 500);
  text('Terminal', 394, 571.5, 9.8, '#ffffff', 600);
  box(394, 580, 40, 1.4, 0.7, '#fff');
  c.fillStyle = '#6d717b';
  c.beginPath();
  c.arc(905, 571.5, 2, 0, 7);
  c.fill();
  text('Not injected', 911, 571.5, 9.8, '#a9acb5', 500);
  c.fillStyle = '#0c0d10';
  c.fillRect(0, 584, EDITOR_W, 19);
  text('Real', 222, 594, 9.5, '#a9acb5', 500);
  text('Ln 1, Col 27', 789, 594, 9.5, '#c9cbd1', 500);
  text('Spaces: 4', 864, 594, 9.5, '#c9cbd1', 500);
  text('UTF-8', 924, 594, 9.5, '#c9cbd1', 500);
  text('Luau', 969, 594, 9.5, '#c9cbd1', 500);
  return cv;
};

"""Turns raw figure renders into printed cut-outs: halftone screen, contrast, hand-cut white edge.
   python print.py <renders dir (2x)> <public/chaos>   needs numpy, scipy, pillow"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, label

src, out = Path(sys.argv[1]), Path(sys.argv[2])
rng = np.random.default_rng(7)
anchors = {}
for f in sorted(src.glob('*.png')):
    im = Image.open(f).convert('RGBA')
    w, h = im.width // 2, im.height // 2
    a = np.asarray(im, float) / 255
    a[..., :3] *= a[..., 3:]
    a = a.reshape(h, 2, w, 2, 4).mean((1, 3))
    alpha = a[..., 3]
    parts, _ = label(alpha > 0)
    alpha = alpha * (parts == np.bincount(parts[alpha > 0]).argmax())  # drop scraps of the body at the frame edge
    l = a[..., 0] / np.maximum(alpha, 1e-3)
    l = np.clip((l - 0.10) / 0.80, 0, 1)
    l = l + 0.35 * (l * l * (3 - 2 * l) - l)
    l += 0.35 * (l - gaussian_filter(l * alpha, 12) / np.maximum(gaussian_filter(alpha, 12), 1e-3))  # local contrast, like a pushed print
    p = h * 0.0052
    y, x = np.mgrid[0:h, 0:w]
    u, v = (x + y) / p * np.pi / 1.4142, (x - y) / p * np.pi / 1.4142
    l = np.clip(l + 0.17 * np.cos(u) * np.cos(v) * 4 * np.clip(l, 0.05, 1) * (1.02 - np.clip(l, 0, 1)), 0, 1)
    l = np.clip(l + rng.normal(0, 0.022, l.shape), 0, 1)
    wob = gaussian_filter(rng.normal(0, 1, (h, w)), 9)
    edge = h * 0.0062 * (1 + 0.45 * wob / wob.std() * 0.6)
    d = distance_transform_edt(alpha < 0.5)
    cover = np.clip(edge - d + 0.5, 0, 1)
    rgb = l * alpha + 0.97 * (1 - alpha)
    Image.fromarray(np.dstack([np.round(255 * np.clip(q, 0, 1)).astype(np.uint8) for q in (rgb, rgb, rgb, cover)])).save(out / f'{f.stem}.webp', quality=88, method=4)
    anchors[f.stem] = {**json.loads((src / f'{f.stem}.json').read_text()), 'aspect': w / h}
(out / 'anchors.json').write_text(json.dumps(anchors))

"""Cut a green-screen sprite sheet into pixel-art frames.
python slice.py <raw.png> <outname> <pose,pose,...> [flip indices e.g. 2]
Writes ../assets/<outname>.png (horizontal strip, frames bottom-aligned) + ../assets/<outname>.json
"""
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage

src, outname, poses = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
flip = set(int(x) for x in sys.argv[4].split(',')) if len(sys.argv) > 4 and sys.argv[4] else set()
SCALE = int(os.environ.get('SCALE', '4'))  # source pixel-art grid ~4px

im = np.asarray(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bg = (g > 120) & (g > r + 40) & (g > b + 40)  # green screen
im = im.copy(); mx = np.maximum(r, b); spill = g > mx + 15
im[..., 1] = np.where(spill, mx + 15, g)  # despill green fringe
fg = ~bg
# drop dark ground shadows (low, flat strips) by removing tiny components later
fg = ndimage.binary_opening(fg, iterations=2)
lab, n = ndimage.label(fg)
sizes = ndimage.sum(fg, lab, range(1, n + 1))
keep = np.zeros(n + 1, bool); keep[1:] = sizes > 3000
mask = keep[lab]
mask = ndimage.binary_closing(mask, iterations=3)
mask = ndimage.binary_fill_holes(mask)
# group columns into figures
cols = mask.any(0)
spans, x = [], 0
W = mask.shape[1]
while x < W:
    if cols[x]:
        s = x
        while x < W and cols[x]: x += 1
        spans.append([s, x])
    else: x += 1
# merge spans separated by tiny gaps
merged = []
for s in spans:
    if merged and s[0] - merged[-1][1] < 12: merged[-1][1] = s[1]
    else: merged.append(s)
merged = [s for s in merged if s[1] - s[0] > 40]
print('found', len(merged), 'figures for', len(poses), 'poses')
N = len(poses)
if len(merged) == N:
    figs = []
    for s, e in merged:
        fm = np.zeros_like(mask); fm[:, s:e] = mask[:, s:e]; figs.append(fm)
else:
    # figures touch: cut at the emptiest column near each expected boundary (sheets are evenly spaced),
    # give each blob to the slot holding most of it; split only blobs that are big on both sides of a cut
    prof = ndimage.uniform_filter1d(mask.sum(0).astype(float), 15)
    xs = np.where(mask.any(0))[0]; x0, x1 = xs[0], xs[-1] + 1; slot = (x1 - x0) / N
    cuts = []
    for k in range(1, N):
        c = x0 + k * slot; a, b = int(c - .35 * slot), int(c + .35 * slot)
        cuts.append(a + int(np.argmin(prof[a:b])))
    bounds = [0] + cuts + [W]
    lab2, n2 = ndimage.label(mask)
    figs = [np.zeros_like(mask) for _ in range(N)]
    for i in range(1, n2 + 1):
        comp = lab2 == i; colsum = comp.sum(0); tot = colsum.sum()
        mass = [colsum[bounds[k]:bounds[k + 1]].sum() for k in range(N)]
        big = [k for k in range(N) if mass[k] > .15 * tot]
        if len(big) <= 1:
            figs[int(np.argmax(mass))] |= comp
        else:
            for k in range(N):
                part = comp.copy(); part[:, :bounds[k]] = False; part[:, bounds[k + 1]:] = False
                figs[k] |= part
    print('split at columns', cuts)
frames = []
for i, fm in enumerate(figs):
    cs = np.where(fm.any(0))[0]; rows = np.where(fm.any(1))[0]
    if not len(cs): continue
    s, e = cs[0], cs[-1] + 1
    m = fm[:, s:e]
    y0, y1 = rows[0], rows[-1] + 1
    rgba = np.dstack([im[y0:y1, s:e], (m[y0:y1] * 255)]).astype(np.uint8)
    fr = Image.fromarray(rgba, 'RGBA')
    fr = fr.resize((max(1, fr.width // SCALE), max(1, fr.height // SCALE)), Image.NEAREST)
    a = np.asarray(fr)[..., 3]
    fr.putalpha(Image.fromarray(((a > 128) * 255).astype(np.uint8)))
    if i in flip: fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
    frames.append(fr)
# palette-quantize all frames together for a cohesive look
Hh = max(f.height for f in frames); Ww = sum(f.width for f in frames) + 2 * len(frames)
strip = Image.new('RGBA', (Ww, Hh), (0, 0, 0, 0))
meta, x = {}, 0
for p, f in zip(poses, frames):
    strip.paste(f, (x, Hh - f.height))
    meta[p] = {"x": x, "y": Hh - f.height, "w": f.width, "h": f.height}
    x += f.width + 2
alpha = strip.getchannel('A')
q = strip.convert('RGB').quantize(int(os.environ.get('PAL', '24')), method=Image.MEDIANCUT).convert('RGBA')
q.putalpha(alpha)
OUT = os.environ.get('OUT', '../assets')
os.makedirs(OUT, exist_ok=True)
q.save(f'{OUT}/{outname}.png')
json.dump(meta, open(f'{OUT}/{outname}.json', 'w'))
print(meta)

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
SCALE = 4  # source pixel-art grid ~4px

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
frames = []
for i, (s, e) in enumerate(merged[:len(poses)]):
    m = mask[:, s:e]; rows = np.where(m.any(1))[0]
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
q = strip.convert('RGB').quantize(24, method=Image.MEDIANCUT).convert('RGBA')
q.putalpha(alpha)
os.makedirs('../assets', exist_ok=True)
q.save(f'../assets/{outname}.png')
json.dump(meta, open(f'../assets/{outname}.json', 'w'))
print(meta)

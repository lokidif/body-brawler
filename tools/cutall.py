"""Cut every figure out of green-screen pose sheets, to choose from afterwards (same keying and scaling as moves_prep.py).
python cutall.py <id> <raw glob> [...]   ->  raw/cut/<id>/<sheet>_<n>.png (n = 1.. left to right) and raw/cut/<id>.png,
a labelled overview of all of them. The first figure of each sheet is scaled to H pixels (env, default 112; sheet E,
which has no guard stance, to HE = 104) and the rest of that sheet keep the same scale.
"""
import glob, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

cid, pats = sys.argv[1], sys.argv[2:]
H, HE = float(os.environ.get('H', 112)), float(os.environ.get('HE', 104))
out = f'raw/cut/{cid}'; os.makedirs(out, exist_ok=True)
rows = []
for src in sorted(sum((glob.glob(p) for p in pats), [])):
    tag = os.path.basename(src)[:-4].split('_', 2)[-1]                     # e.g. A_1301
    im = np.asarray(Image.open(src).convert('RGB')).astype(int)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    bg = (g > 50) & (g > r + 25) & (g > b + 25)
    im = im.copy(); mx = np.maximum(r, b); im[..., 1] = np.where(g > mx + 15, mx + 15, g)
    fg = ndimage.binary_opening(~bg, iterations=2)
    lab, k = ndimage.label(fg)
    sizes = ndimage.sum(fg, lab, range(1, k + 1))
    big = [i + 1 for i in range(k) if sizes[i] > 6000]
    if not big: continue
    cents = {i: ndimage.center_of_mass(fg, lab, i) for i in big}
    figs = {i: lab == i for i in big}
    for j in range(k):                                                     # crumbs go to the nearest figure
        if j + 1 in big or sizes[j] < 150: continue
        c = ndimage.center_of_mass(fg, lab, j + 1)
        near = min(big, key=lambda i: (cents[i][0] - c[0]) ** 2 + (cents[i][1] - c[1]) ** 2)
        figs[near] |= lab == j + 1
    big.sort(key=lambda i: cents[i][1])
    frames = []
    for i in big:
        m = ndimage.binary_fill_holes(ndimage.binary_closing(figs[i], iterations=2)) & ~bg
        ys, xs = np.where(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        frames.append(Image.fromarray(np.dstack([im[y0:y1, x0:x1], m[y0:y1, x0:x1] * 255]).astype(np.uint8), 'RGBA'))
    f = (HE if tag.startswith('E_') else H) / frames[0].height
    row = []
    for n, fr in enumerate(frames, 1):
        w, h = max(1, round(fr.width * f)), max(1, round(fr.height * f))
        col = fr.convert('RGB').resize((w, h), Image.BOX)
        a = fr.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
        q = col.quantize(64, method=Image.MEDIANCUT).convert('RGBA'); q.putalpha(a)
        q.save(f'{out}/{tag}_{n}.png'); row.append((f'{tag}_{n}', q))
    rows.append(row)
# overview: one row per sheet, every figure labelled
cw = max(sum(q.width + 30 for _, q in row) for row in rows); rh = max(max(q.height for _, q in row) for row in rows) + 16
ov = Image.new('RGB', (cw, rh * len(rows)), (40, 44, 52)); d = ImageDraw.Draw(ov)
for y, row in enumerate(rows):
    x = 4
    for name, q in row:
        ov.paste(q, (x, y * rh + rh - q.height), q); d.text((x, y * rh + 1), name, fill=(255, 235, 120)); x += q.width + 30
ov.save(f'raw/cut/{cid}.png'); print(f'raw/cut/{cid}.png', ov.size, sum(len(r) for r in rows), 'figures')

"""Cut the hit / fly / down / getup poses out of a green-screen sheet.
Figures may overlap in x (a flying body above a lying one), so this labels 2D blobs instead of columns.
python hurt_prep.py <raw.png> <id>   ->  ../storyboard/img/<id>_{hit,fly,down,getup}.png + <id>_hurt.png (strip)
The frames get the same pixel scale as <id>_idle.png, so world size follows pixel size in the demo.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, cid = sys.argv[1], sys.argv[2]
OUT = '../storyboard/img'
POSES = ['hit', 'fly', 'down', 'getup']

im = np.asarray(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bg = (g > 50) & (g > r + 25) & (g > b + 25)        # any green-dominant pixel, so ground shadows go too
im = im.copy(); mx = np.maximum(r, b)
im[..., 1] = np.where(g > mx + 15, mx + 15, g)      # despill
fg = ndimage.binary_opening(~bg, iterations=2)
lab, n = ndimage.label(fg)
sizes = ndimage.sum(fg, lab, range(1, n + 1))
order = np.argsort(sizes)[::-1]
big = [i + 1 for i in order[:4]]
assert all(sizes[i - 1] > 8000 for i in big), f'expected 4 figures, sizes {sorted(sizes)[-6:]}'
cents = {i: ndimage.center_of_mass(fg, lab, i) for i in big}
figs = {i: lab == i for i in big}
for j in order[4:]:                                  # loose bits (hands, hair, bolts) join the nearest figure
    if sizes[j] < 150: continue
    c = ndimage.center_of_mass(fg, lab, j + 1)
    near = min(big, key=lambda i: (cents[i][0] - c[0]) ** 2 + (cents[i][1] - c[1]) ** 2)
    figs[near] |= lab == j + 1
big.sort(key=lambda i: cents[i][1])                  # left to right = pose order

def crop(m):
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=2)) & ~bg  # real green gaps stay open
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return Image.fromarray(np.dstack([im[y0:y1, x0:x1], m[y0:y1, x0:x1] * 255]).astype(np.uint8), 'RGBA')

frames = [crop(figs[i]) for i in big]
idle_h = Image.open(f'{OUT}/{cid}_idle.png').height
f = idle_h * 0.96 / frames[0].height                 # the reeling pose stands almost upright
out = []
for fr in frames:
    w, h = max(1, round(fr.width * f)), max(1, round(fr.height * f))
    col = fr.convert('RGB').resize((w, h), Image.BOX)
    a = fr.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    col.putalpha(a); out.append(col)

# one shared 64-colour palette, like the other fighters
Hh = max(o.height for o in out); Ww = sum(o.width for o in out) + 4 * len(out)
strip = Image.new('RGBA', (Ww, Hh)); x = 0; boxes = []
for o in out:
    strip.paste(o, (x, Hh - o.height)); boxes.append((x, Hh - o.height, x + o.width, Hh)); x += o.width + 4
alpha = strip.getchannel('A')
q = strip.convert('RGB').quantize(64, method=Image.MEDIANCUT).convert('RGBA'); q.putalpha(alpha)
q.save(f'{OUT}/{cid}_hurt.png')
for p, bx in zip(POSES, boxes):
    q.crop(bx).save(f'{OUT}/{cid}_{p}.png')
print(cid, 'scale', round(f, 3), {p: o.size for p, o in zip(POSES, out)})

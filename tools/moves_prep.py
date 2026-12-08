"""Cut extra fighter poses out of a green-screen sheet for the game.
python moves_prep.py <raw.png> <id> <name,name,...>
  one name per figure, left to right; '-' skips a figure, a trailing ':m' mirrors it (pose drawn facing left).
The first figure (a guard stance) is scaled to 0.95 x the idle height, the rest keep that scale.
Env: F=<factor> sets the scale directly; H=<pixels> scales the first figure to that height (new fighters without a
storyboard idle); OUT=<dir> writes elsewhere.
Writes ../assets/zb/<id>_<name>.png
"""
import os, sys
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

src, cid, names = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
OUT = os.environ.get('OUT', '../assets/zb'); os.makedirs(OUT, exist_ok=True)
n = len(names)
im = np.asarray(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bg = (g > 50) & (g > r + 25) & (g > b + 25)
im = im.copy(); mx = np.maximum(r, b)
im[..., 1] = np.where(g > mx + 15, mx + 15, g)
fg = ndimage.binary_opening(~bg, iterations=2)
lab, k = ndimage.label(fg)
sizes = ndimage.sum(fg, lab, range(1, k + 1))
order = np.argsort(sizes)[::-1]
big = [i + 1 for i in order[:n]]
assert all(sizes[i - 1] > 6000 for i in big), f'expected {n} figures, sizes {sorted(sizes)[-n - 2:]}'
cents = {i: ndimage.center_of_mass(fg, lab, i) for i in big}
figs = {i: lab == i for i in big}
for j in order[n:]:
    if sizes[j] < 150: continue
    c = ndimage.center_of_mass(fg, lab, j + 1)
    near = min(big, key=lambda i: (cents[i][0] - c[0]) ** 2 + (cents[i][1] - c[1]) ** 2)
    figs[near] |= lab == j + 1
big.sort(key=lambda i: cents[i][1])

def crop(m):
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=2)) & ~bg
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return Image.fromarray(np.dstack([im[y0:y1, x0:x1], m[y0:y1, x0:x1] * 255]).astype(np.uint8), 'RGBA')

frames = [crop(figs[i]) for i in big]
if os.environ.get('F'): f = float(os.environ['F'])
elif os.environ.get('H'): f = float(os.environ['H']) / frames[0].height
else: f = Image.open(f"../storyboard/img/{os.environ.get('IDLE', cid)}_idle.png").height * 0.95 / frames[0].height
print('scale', round(f, 4))
out = []
for fr in frames:
    w, h = max(1, round(fr.width * f)), max(1, round(fr.height * f))
    col = fr.convert('RGB').resize((w, h), Image.BOX)
    a = fr.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    col.putalpha(a); out.append(col)
Hh = max(o.height for o in out); Ww = sum(o.width for o in out) + 4 * len(out)
strip = Image.new('RGBA', (Ww, Hh)); x = 0; boxes = []
for o in out:
    strip.paste(o, (x, Hh - o.height)); boxes.append((x, Hh - o.height, x + o.width, Hh)); x += o.width + 4
alpha = strip.getchannel('A')
q = strip.convert('RGB').quantize(64, method=Image.MEDIANCUT).convert('RGBA'); q.putalpha(alpha)
for name, bx in zip(names, boxes):
    if name == '-': continue
    fr = q.crop(bx)
    if name.endswith(':m'): name = name[:-2]; fr = ImageOps.mirror(fr)
    fr.save(f'{OUT}/{cid}_{name}.png'); print(cid, name, fr.size)

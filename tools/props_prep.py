"""Cut breakable props out of a green-screen sheet, at the fighters' pixel density.
python props_prep.py <raw.png> <name,name,...> <height_px>
  one name per object, left to right; '-' skips one. The first object is scaled to height_px, the rest keep that scale.
Writes ../assets/zb/<name>.png
python props_prep.py --holo <raw.png> <name> <width_px>    (glowing art on black: crop and shrink, no alpha)
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = '../assets/zb'
if sys.argv[1] == '--holo':
    src, name, w = sys.argv[2], sys.argv[3], int(sys.argv[4])
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(int)
    ys, xs = np.where(a.max(-1) > 40)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    im = im.resize((w, round(im.height * w / im.width)), Image.BOX).quantize(48, method=Image.Quantize.MEDIANCUT).convert('RGB')
    im.save(f'{OUT}/{name}.png'); print(name, im.size); sys.exit()

src, names, target = sys.argv[1], sys.argv[2].split(','), int(sys.argv[3])
im = np.asarray(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bg = (g > 50) & (g > r + 22) & (g > b + 22)
im = im.copy(); mx = np.maximum(r, b)
im[..., 1] = np.where(g > mx + 15, mx + 15, g)      # no green fringe left on the edges
fg = ndimage.binary_opening(~bg, iterations=2)
fg[:, :6] = fg[:, -6:] = fg[:6] = False
fg[fg.mean(1) > 0.6] = False                         # rows of ground running across the sheet would glue the objects together
lab, k = ndimage.label(fg)
sizes = ndimage.sum(fg, lab, range(1, k + 1))
for i, sl in enumerate(ndimage.find_objects(lab)):   # a ground strip running across the sheet is not an object
    if sl[1].stop - sl[1].start > fg.shape[1] * 0.5: sizes[i] = 0
n = len(names)
order = np.argsort(sizes)[::-1]
big = sorted([i + 1 for i in order[:n]], key=lambda i: ndimage.center_of_mass(fg, lab, i)[1])
figs = {i: lab == i for i in big}
cents = {i: ndimage.center_of_mass(fg, lab, i) for i in big}
for j in order[n:]:                                  # loose bits (sparks, a falling can) join the nearest object
    if sizes[j] < 40: continue
    c = ndimage.center_of_mass(fg, lab, j + 1)
    near = min(big, key=lambda i: abs(cents[i][1] - c[1]))
    if abs(cents[near][1] - c[1]) < im.shape[1] / (2 * n): figs[near] |= lab == j + 1
def crop(m):
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=2)) & ~bg
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return Image.fromarray(np.dstack([im[y0:y1, x0:x1], m[y0:y1, x0:x1] * 255]).astype(np.uint8), 'RGBA')
frames = [crop(figs[i]) for i in big]
f = target / frames[0].height
for name, fr in zip(names, frames):
    if name == '-': continue
    w, h = max(1, round(fr.width * f)), max(1, round(fr.height * f))
    col = fr.convert('RGB').resize((w, h), Image.BOX)
    a = fr.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    q = col.quantize(48, method=Image.Quantize.FASTOCTREE).convert('RGBA'); q.putalpha(a)
    q.save(f'{OUT}/{name}.png'); print(name, q.size)

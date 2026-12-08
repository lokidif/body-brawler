"""Close see-through gaps inside a keyed prop (the back wall of a stall, a screen that was keyed away).
python fill_holes.py <png> [--screen] [--min N]
Every hole fully enclosed by the prop gets a dark interior in the prop's own colours, a little darker towards the top
(shade under a roof); --screen fills them as glowing cyan screens instead. Gaps open to the outside stay transparent.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

path = sys.argv[1]
screen = '--screen' in sys.argv
mn = int(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 15
a = np.asarray(Image.open(path).convert('RGBA')).copy()
m = a[..., 3] > 0
holes = ndimage.binary_fill_holes(m) & ~m
lab, n = ndimage.label(holes)
done = 0
for i, sl in enumerate(ndimage.find_objects(lab), 1):
    comp = lab == i
    if comp.sum() < mn: continue
    ring = ndimage.binary_dilation(comp, iterations=2) & m
    base = np.median(a[ring][:, :3], 0)
    ys = np.arange(sl[0].start, sl[0].stop)
    k = (ys - ys[0]) / max(1, len(ys) - 1)                       # 0 at the top of the hole, 1 at the bottom
    if screen:
        col = np.array([[40, 205, 215]]) * (0.75 + 0.25 * np.round(k * 2)[:, None] / 2)
    else:
        col = base[None] * (0.22 + 0.12 * np.round(k * 2)[:, None] / 2) + np.array([[4, 6, 14]])   # 3 flat bands
    for j, y in enumerate(ys):
        row = comp[y]
        a[y, row, :3] = np.clip(col[j], 0, 255); a[y, row, 3] = 255
    done += int(comp.sum())
Image.fromarray(a, 'RGBA').save(path)
print(path, 'filled', done, 'px')

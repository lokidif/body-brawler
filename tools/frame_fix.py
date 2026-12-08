"""Small touch-ups for cut fighter frames in ../assets/zb.
python frame_fix.py unwhite <frame>            drop pale background bits (gradient leftovers) and trim
python frame_fix.py scale <frame> <factor>     resize one frame (pixel-exact, nearest)
python frame_fix.py match <frame> <ref_frame>  move the frame's colours to the reference frame's palette
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

Z = '../assets/zb/'
cmd, name = sys.argv[1], sys.argv[2]
im = Image.open(Z + name + '.png').convert('RGBA')
a = np.asarray(im).astype(float)

def trim(arr):
    ys, xs = np.where(arr[..., 3] > 0)
    return arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

if cmd == 'unwhite':
    rgb = a[..., :3]; mx, mn = rgb.max(2), rgb.min(2)
    pale = (a[..., 3] > 0) & (mn > 150) & (mx - mn < 70)        # whitish / mint, unlike the fighter's dark clothes
    lab, k = ndimage.label(pale)
    big = [i for i in range(1, k + 1) if (lab == i).sum() > 40]
    for i in big: a[lab == i, 3] = 0
    keep = a[..., 3] > 0                                       # then drop crumbs no longer attached to the figure
    lab, k = ndimage.label(keep)
    if k > 1:
        sizes = ndimage.sum(keep, lab, range(1, k + 1))
        a[(lab != np.argmax(sizes) + 1) & (lab > 0) & ~np.isin(lab, np.where(sizes > 60)[0] + 1), 3] = 0
    out = Image.fromarray(trim(a).astype(np.uint8), 'RGBA')
elif cmd == 'scale':
    f = float(sys.argv[3])
    out = im.resize((round(im.width * f), round(im.height * f)), Image.NEAREST)
elif cmd == 'match':
    ref = np.asarray(Image.open(Z + sys.argv[3] + '.png').convert('RGBA')).astype(float)
    def lab_(x):  # cheap opponent-colour space is enough for a mean/std transfer
        r, g, b = x[..., 0], x[..., 1], x[..., 2]
        return np.stack([(r + g + b) / 3, r - g, (r + g) / 2 - b], -1)
    def rgb_(l):
        L, A, B = l[..., 0], l[..., 1], l[..., 2]
        b = L + (A * 0) - 2 * B / 3; r = L + A / 2 + B / 3; g = L - A / 2 + B / 3
        return np.stack([r, g, b], -1)
    glow = a[..., :3].min(2) > 185                             # energy flashes and highlights keep their own colour
    m, mr = (a[..., 3] > 0) & ~glow, (ref[..., 3] > 0) & (ref[..., :3].min(2) <= 185)
    s, t = lab_(a[..., :3]), lab_(ref[..., :3])
    for c in range(3):
        sm, ss = s[m, c].mean(), s[m, c].std() + 1e-6
        tm, ts = t[mr, c].mean(), t[mr, c].std() + 1e-6
        s[..., c] = (s[..., c] - sm) * (ts / ss) + tm
    a[..., :3] = np.where(glow[..., None], a[..., :3], np.clip(rgb_(s), 0, 255))
    out = Image.fromarray(a.astype(np.uint8), 'RGBA')
out.save(Z + name + '.png'); print(name, im.size, '->', out.size)

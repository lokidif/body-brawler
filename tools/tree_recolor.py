"""Plaza tree: turn most of the red under-glow into green leaves and brown bark, keep a warm hint and the lantern.
python tree_recolor.py   (reads ../storyboard/img/st/plaza_tree.png, writes ../assets/st/plaza_tree.png)
"""
import numpy as np
from PIL import Image
import colorsys

src = Image.open('../storyboard/img/st/plaza_tree.png').convert('RGBA')
a = np.asarray(src).astype(float) / 255
H, W = a.shape[:2]
rgb = a[..., :3]
mx, mn = rgb.max(-1), rgb.min(-1)
v, s = mx, np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
hue = np.zeros_like(v)
d = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
red = ((hue < 0.09) | (hue > 0.92)) & (s > 0.3)
lantern = (hue > 0.05) & (hue < 0.17) & (v > 0.8)
red &= ~lantern
ys = np.repeat(np.arange(H)[:, None] / H, W, 1)
canopy = ys < 0.58
out = rgb.copy()
for y, x in zip(*np.where(red)):
    h0, s0, v0 = hue[y, x], s[y, x], v[y, x]
    if canopy[y, x]:
        nh, ns, nv = 0.40, s0 * 0.55, v0 * 0.62          # lit leaves: muted green, darker than the glow was
    else:
        k = min(1, (ys[y, x] - 0.58) / 0.3)               # bark: brown, a little warmth left low on the trunk
        nh, ns, nv = 0.05 + 0.02 * (1 - k), s0 * (0.5 + 0.15 * k), v0 * 0.6
    out[y, x] = colorsys.hsv_to_rgb(nh, ns, nv)
res = np.dstack([out, a[..., 3:]])
Image.fromarray((res * 255).round().astype(np.uint8), 'RGBA').save('../assets/st/plaza_tree.png')
print('ok', int(red.sum()), 'pixels recoloured')

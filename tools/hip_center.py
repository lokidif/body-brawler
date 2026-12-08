"""Pad fighter frames so the hips sit in the middle of the picture: the sprite is drawn centred on its picture, so
frames whose hips sit off-centre make the fighter hop sideways when the pictures change (walk <-> walk2).
python hip_center.py <id> [frame ...]      default frames: idle walk walk2 back back2
The hip centre is the mean x of the opaque pixels 40-50 % up the figure, as world.js legInfo() measures it.
"""
import sys
import numpy as np
from PIL import Image

Z = '../assets/zb/'
cid, frames = sys.argv[1], sys.argv[2:] or ['idle', 'walk', 'walk2', 'back', 'back2']
for f in frames:
    im = Image.open(f'{Z}{cid}_{f}.png').convert('RGBA'); a = np.asarray(im)
    h, w = a.shape[:2]
    band = a[round(h * 0.5):round(h * 0.6), :, 3] > 0
    xs = np.where(band.any(0))[0]
    if not len(xs): print(f, 'no hips found'); continue
    hip = (xs.min() + xs.max()) / 2
    off = round(2 * hip) - w                      # columns to add: on the right if the hips are left of centre
    if abs(off) < 2: print(f, 'ok', im.size); continue
    out = Image.new('RGBA', (w + abs(off), h))
    out.paste(im, (abs(off) if off < 0 else 0, 0))
    out.save(f'{Z}{cid}_{f}.png'); print(f, im.size, '->', out.size, 'hip at', hip)

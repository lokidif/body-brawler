"""Key the green-screen stage layers, cut prop states, export the redesigned fighters, write layout.js."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

OUT = '../storyboard/img'
os.makedirs(OUT, exist_ok=True)

def key(src, w=768):
    im = np.asarray(Image.open(src).convert('RGB')).astype(int)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    bg = (g > 90) & (g > r + 30) & (g > b + 30)
    fg = ndimage.binary_opening(~bg, iterations=1)
    lab, n = ndimage.label(fg)
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool); keep[1:] = sizes > 400
    fg = keep[lab]
    mx = np.maximum(r, b); im = im.copy(); im[..., 1] = np.where(g > mx + 12, mx + 12, g)  # despill
    rgba = np.dstack([im, fg * 255]).astype(np.uint8)
    out = Image.fromarray(rgba, 'RGBA')
    h = round(out.height * w / out.width)
    col = out.convert('RGB').resize((w, h), Image.BOX)
    a = out.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    col.putalpha(a)
    return col

far = Image.open('raw/ly_far_502.png').convert('RGB').filter(ImageFilter.GaussianBlur(1.6)).resize((768, 432), Image.BOX)
far.save(f'{OUT}/ly_far.jpg', quality=88)
mid, floor, front = key('raw/ly_mid_501.png'), key('raw/ly_floor_502.png'), key('raw/ly_front_601.png')
mid.save(f'{OUT}/ly_mid.png'); floor.save(f'{OUT}/ly_floor.png'); front.save(f'{OUT}/ly_front.png')

# walkway deck: first row (from the top) that is solid across the middle of the image
A = np.asarray(floor.getchannel('A')) > 0
midcols = A[:, int(A.shape[1] * .3):int(A.shape[1] * .7)]
frac = midcols.mean(1)
deck = int(np.argmax(frac > 0.92))
floor_top = deck / A.shape[0]

# flat fallback image (no parallax), used before WebGL starts or if it cannot
flat = far.convert('RGBA')
for l in (mid, floor, front): flat.alpha_composite(l)
flat.convert('RGB').save(f'{OUT}/plaza_flat.jpg', quality=88)

# prop states: 3 per sheet
env = dict(os.environ, OUT=OUT, SCALE='4', PAL='64')
for name, src in [('cabinet', 'raw/pp_cabinet.png'), ('crates', 'raw/pp_crates.png')]:
    subprocess.run([sys.executable, 'slice.py', src, name + '_sheet', 's0,s1,s2', ''], env=env, capture_output=True)
    sh = Image.open(f'{OUT}/{name}_sheet.png'); meta = json.load(open(f'{OUT}/{name}_sheet.json'))
    for i, (k, m) in enumerate(meta.items()):
        sh.crop((m['x'], m['y'], m['x'] + m['w'], m['y'] + m['h'])).save(f'{OUT}/{name}_{i}.png')
    os.remove(f'{OUT}/{name}_sheet.png'); os.remove(f'{OUT}/{name}_sheet.json')

# redesigned fighters
for cid, src, poses in [('nova', 'raw/ch2_nova_701.png', 'idle,walk,crouch,punch,kick,special'),
                        ('luxe', 'raw/ch2_luxe_703.png', 'idle,walk,crouch,punch,stand,special')]:
    r = subprocess.run([sys.executable, 'slice.py', src, cid + '_strip', poses, ''], env=env, capture_output=True, text=True)
    print(cid, (r.stdout or r.stderr).splitlines()[0])
    strip = Image.open(f'{OUT}/{cid}_strip.png'); meta = json.load(open(f'{OUT}/{cid}_strip.json'))
    for pose, m in meta.items():
        strip.crop((m['x'], m['y'], m['x'] + m['w'], m['y'] + m['h'])).save(f'{OUT}/{cid}_{pose}.png')
    os.remove(f'{OUT}/{cid}_strip.json')

layout = {'floorTop': round(floor_top, 4), 'ventX': 0.775, 'ventY': 0.6, 'midVentX': 0.8, 'midVentY': 0.55,
          'cabinetX': 7.6, 'cratesX': -7.6}
open('../storyboard/layout.js', 'w').write('export const L = ' + json.dumps(layout) + ';\n')
print('layout', layout)

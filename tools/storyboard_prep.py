"""Turn chosen ComfyUI outputs into web assets for storyboard/img."""
import json, os, subprocess, sys
from PIL import Image

OUT = '../storyboard/img'
os.makedirs(OUT, exist_ok=True)
env = dict(os.environ, OUT=OUT, SCALE='4')

# chosen sheets: (raw file, poses in left-to-right order, frames to mirror)
CHARS = {
    'nova':   ('raw/ch_nova_202.png',   'idle,walk,crouch,punch,special,stand', ''),
    'rix':    ('raw/ch_rix_202.png',    'idle,walk,crouch,punch,kick,special', ''),
    'hollis': ('raw/ch_hollis_202.png', 'idle,walk,crouch,punch,crossbow,special', ''),
    'luxe':   ('raw/ch_luxe_201.png',   'idle,walk,crouch,punch,sing,special', ''),
}
for cid, (src, poses, flip) in CHARS.items():
    r = subprocess.run([sys.executable, 'slice.py', src, cid + '_strip', poses, flip], env=env, capture_output=True, text=True)
    print(cid, r.stdout.splitlines()[0] if r.stdout else r.stderr[-400:])
    strip = Image.open(f'{OUT}/{cid}_strip.png')
    meta = json.load(open(f'{OUT}/{cid}_strip.json'))
    for pose, m in meta.items():
        strip.crop((m['x'], m['y'], m['x'] + m['w'], m['y'] + m['h'])).save(f'{OUT}/{cid}_{pose}.png')
    os.remove(f'{OUT}/{cid}_strip.json')

# props: crop away ground shadows first
for name, src, crop_h in [('car', 'raw/pr_ship_433.png', 440), ('drone', 'raw/pr_drone_422.png', 400)]:
    im = Image.open(src)
    im.crop((0, 0, im.width, crop_h)).save(f'raw/_{name}_crop.png')
    subprocess.run([sys.executable, 'slice.py', f'raw/_{name}_crop.png', name, 'a', ''], env=dict(env, SCALE='3'), capture_output=True)
    os.remove(f'{OUT}/{name}.json')

for name, src in [('stage_plaza', 'raw/st_plaza_101.png'), ('stage_rooftop', 'raw/st_rooftop_101.png'), ('stage_market', 'raw/st_market_101.png')]:
    Image.open(src).convert('RGB').save(f'{OUT}/{name}.jpg', quality=86)
for cid, src in [('nova', 'raw/pt_nova.png'), ('rix', 'raw/pt_rix_312.png'), ('hollis', 'raw/pt_hollis.png'), ('luxe', 'raw/pt_luxe.png')]:
    Image.open(src).convert('RGB').resize((384, 384), Image.LANCZOS).save(f'{OUT}/pt_{cid}.jpg', quality=88)

print(sorted(os.listdir(OUT)))

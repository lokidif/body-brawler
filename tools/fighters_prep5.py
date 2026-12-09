"""Put the round-5 fighters (Kruemel, Oma Wok, Kanal-9, Regent) together from the figures cutall.py cut out.
python fighters_prep5.py [id ...]       copies raw/cut/<id>/<pick>.png to ../assets/zb/<id>_<frame>.png, makes the
                                        96 x 96 select portrait pt_<id>.jpg, and raw/check_<id>.png with all frames
python fighters_prep5.py --portraits    only the portraits (the frames stay as hip_center.py left them)
PICK says which cut figure is which frame (looked up on the raw/cut/<id>.png and <id>2.png overviews); ':m' mirrors a figure drawn
facing left, ':w' runs frame_fix.py unwhite on it (drops a drawn-in flash or arrow next to the figure), ':c0.6' keeps only the left
60 % of its columns (a blast drawn beyond the hand).
"""
import os, shutil, subprocess, sys
from PIL import Image, ImageOps

FRAMES = ['idle', 'walk', 'walk2', 'crouch', 'block', 'punch', 'kick', 'jump', 'airkick', 'hit', 'fly', 'down', 'getup', 'win',
          'grab', 'throw', 'special', 'hack', 'ult', 'back', 'back2', 'cpunch', 'sweep']
PICK = {
  'oma': dict(idle='A_1301_1', walk='A_1301_2', walk2='A_1302_2', crouch='A_1301_3', block='J_1302_3', punch='B_1302_2', kick='B_1302_3:m',
              jump='B_1302_4', airkick='C_1302_2', hit='E_1301_1', fly='E_1302_2', down='E_1301_3', getup='E_1302_4', win='F_1302_4',
              grab='C_1302_3', throw='G_1302_3', special='D_1301_1:c0.82', hack='D_1301_2', ult='D_1302_4', back='K_1301_3', back2='K_1301_4',
              cpunch='J_1302_4:m', sweep='K_1301_2'),
  'kruemel': dict(idle='A_1311_1', walk='A_1311_2', walk2='A_1311_3', crouch='A_1311_4', block='K_1311_3', punch='B_1311_2', kick='B_1311_3',
                  jump='H_1311_2', airkick='C_1311_2', hit='E_1311_1', fly='E_1311_2', down='E_1311_3', getup='J_1311_2', win='F_1311_4',
                  grab='G_1311_2', throw='G_1311_4', special='D_1311_2:c0.78', hack='D_1311_3', ult='D_1311_4', back='F_1311_2', back2='F_1311_2',
                  cpunch='K_1311_4', sweep='K_1311_2'),
  'regent': dict(idle='A_1302_1', walk='A_1302_2', walk2='A_1302_2', crouch='A_1302_3', block='F_1302_2', punch='B_1302_2', kick='B_1302_3',
                 jump='B_1302_4', airkick='C_1302_2', hit='E_1302_1', fly='E_1302_2', down='E_1302_3', getup='K_1302_2', win='F_1302_4',
                 grab='G_1302_2', throw='G_1302_4', special='D_1302_2:c0.58', hack='D_1302_3', ult='D_1302_4', back='K_1302_3', back2='K_1302_3',
                 cpunch='J_1302_2', sweep='K_1301_2'),
  'kanal': dict(idle='A_1301_1', walk='A_1301_2', walk2='A_1301_3', crouch='A_1302_4', block='J_1302_3', punch='B_1302_2', kick='B_1301_3',
                jump='B_1302_4', airkick='C_1302_2', hit='E_1301_1', fly='E_1302_2', down='E_1302_3', getup='E_1302_4', win='F_1302_4',
                grab='C_1302_3', throw='G_1302_3', special='D_1301_2:w:m', hack='D_1302_3', ult='D_1302_4', back='K_1301_3', back2='K_1301_4',
                cpunch='J_1302_4:m', sweep='K_1302_2'),
}
PORTRAIT = { 'kruemel': 'pt5_kruemel_1321', 'oma': 'pt5_oma_1321', 'kanal': 'pt5_kanal_1321', 'regent': 'pt5_regent_1321' }
Z = '../assets/zb'

def portrait(cid):                                 # select portraits are 96 x 96 jpg, like the first four
    im = Image.open(f'raw/{PORTRAIT[cid]}.png').convert('RGB')
    s = min(im.size); im = im.crop(((im.width - s) // 2, 0, (im.width + s) // 2, s)).resize((96, 96), Image.LANCZOS)
    im.save(f'{Z}/pt_{cid}.jpg', quality=90); print(cid, 'portrait')

def build(cid):                                    # note: run hip_center.py afterwards, this writes the raw cut frames
    for frame, pick in PICK[cid].items():
        name, *flags = pick.split(':')
        im = Image.open(f'raw/cut/{cid}/{name}.png' if os.path.exists(f'raw/cut/{cid}/{name}.png') else f'raw/cut/{cid}2/{name}.png').convert('RGBA')
        if 'm' in flags: im = ImageOps.mirror(im)
        for fl in flags:                           # ':c0.6' keeps the left 60 % of the columns (a drawn-in blast beyond the hand goes)
            if fl.startswith('c'):
                im = im.crop((0, 0, round(im.width * float(fl[1:])), im.height)); im = im.crop(im.getbbox())
        im.save(f'{Z}/{cid}_{frame}.png')
        if 'w' in flags: subprocess.run([sys.executable, 'frame_fix.py', 'unwhite', f'{cid}_{frame}'], check=True)
    missing = [f for f in FRAMES if f not in PICK[cid]]
    if missing: print(cid, 'MISSING', missing)
    if cid in PORTRAIT: portrait(cid)
    fr = [(f, Image.open(f'{Z}/{cid}_{f}.png')) for f in FRAMES if f in PICK[cid]]
    sheet = Image.new('RGBA', (sum(i.width for _, i in fr) + 8 * len(fr), max(i.height for _, i in fr) + 12), (40, 44, 52, 255))
    from PIL import ImageDraw
    d = ImageDraw.Draw(sheet); x = 0
    for f, i in fr: sheet.alpha_composite(i, (x, sheet.height - i.height)); d.text((x, 0), f, fill=(255, 235, 120)); x += i.width + 8
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(f'raw/check_{cid}.png')
    print(cid, 'done', len(fr), 'frames', [(f, i.size) for f, i in fr if f in ('idle', 'walk', 'walk2', 'fly', 'down')])

if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    ids = [a for a in sys.argv[1:] if not a.startswith('--')] or list(PICK)
    for cid in ids: portrait(cid) if '--portraits' in sys.argv else build(cid)

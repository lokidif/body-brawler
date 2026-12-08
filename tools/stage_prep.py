"""Prepare the side-scrolling stages: far panoramas, keyed mid layers, tileable grounds, back strips and props.
Every prop gets the fighters' pixel density (world units per sprite pixel), so a stall drawn 3 m tall is
twice a fighter's height and its pixels match theirs. Writes ../storyboard/img/st/* and ../storyboard/stages.js
python stage_prep.py [stage ...]
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

OUT = '../storyboard/img/st'
os.makedirs(OUT, exist_ok=True)
UPP = 3.6 / 118            # world units per sprite pixel: a fighter is 3.6 units (1.8 m) and ~118 px tall

# world heights in units (2 units = 1 m)
STAGES = {
    'plaza': dict(far='sg_far_plaza', mid=['ly_mid_501', 'ly_mid_502'], ground='sg_gr_plaza',
                  rail=('sp_plaza_rail', 2.3),
                  props=dict(tree=('ly_floor_502', 11, dict(box=(0, 0, 620, 600), cut=[(120, 455, 203, 562), (150, 553, 172, 600)])), stall=('sp_plaza_stall', 6.4), vending=('sp_plaza_vending', 4.2),
                             lamp=('sp_plaza_lamp', 10), bench=('sp_plaza_bench', 1.9))),
    'roof': dict(far='sg_far_roof', mid=['sg_mid_roof'], ground='sg_gr_roof',
                 rail=('sp_roof_rail', 2.1),
                 props=dict(bar=('sp_roof_bar', 6.6), tank=('sp_roof_tank', 9.5), ac=('sp_roof_ac', 4.2),
                            dish=('sp_roof_dish', 11), shed=('sp_roof_shed', 6.2))),
    'market': dict(far='sg_far_market', mid=['sg_mid_market'], ground='sg_gr_market',
                   rail=('sp_mkt_rail', 6.5),
                   props=dict(food=('sp_mkt_food', 6.6), tech=('sp_mkt_tech', 6.2), pillar=('sp_mkt_pillar', 24),
                              lanterns=('sp_mkt_lanterns', 7.5), barrels=('sp_mkt_barrels', 5.5, {'teal': True}))),
    # shrine terrace: a big blossoming tree behind the wall (sky seen through the canopy is cut out, so light shines through)
    'sakura': dict(far='sg_far_sakura', mid=['sg_mid_sakura'], ground='sg_gr_sakura',
                   rail=('sp_sak_rail', 2.4),
                   props=dict(tree=('sp_sak_tree', 17, dict(box=(370, 630, 1130, 1212), holes=True)),
                              tree2=('sp_sak_tree2', 9.5, dict(box=(150, 330, 880, 1030), strict=True)),
                              torii=('sp_sak_torii', 11, dict(box=(0, 0, 1280, 985), min_frac=0.002)),
                              lantern=('sp_sak_lantern', 4.2), kiosk=('sp_sak_kiosk', 6.2, dict(box=(420, 200, 885, 860))))),
}

def load(name):
    return np.asarray(Image.open(f'raw/{name}.png').convert('RGB')).astype(int)

def keyed(im, min_frac=0.02, erode=1, strict=False, teal=False, holes=False):
    """Green-screen key with a hard, clean edge: no green or cyan fringe left on railings and thin parts.
    strict: also drop dark teal (green screen seen in the shadow between thin bars), for railings and walls.
    teal: inside the outline only drop screen green, keep teal glass and neon (blue well above the screen's)"""
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    bg = (g > 50) & (g > r + 25) & (g > b + 25)
    if holes: bg |= (b > 140) & (b > r + 25) & (g > 80)          # pale sky / cyan seen through a canopy
    if strict: bg |= (g > 40) & (g > r + 18) & (g > b - 12)
    bg[:12, :] = bg[-12:, :] = True; bg[:, :12] = bg[:, -12:] = True   # frame lines some generations draw
    fg = ndimage.binary_opening(~bg, iterations=2)
    lab, n = ndimage.label(fg)
    if n == 0: raise SystemExit('nothing left after keying')
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool); keep[1:] = sizes > max(150, min_frac * sizes.max())
    for i, sl in enumerate(ndimage.find_objects(lab)):    # thin frame lines: huge box, almost empty inside
        bh, bw = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if bh * bw > 0.3 * im.shape[0] * im.shape[1] and sizes[i] < 0.06 * bh * bw: keep[i + 1] = False
    if not keep.any(): raise SystemExit('only a frame found')
    m = keep[lab]
    m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=2)) & ~(bg & (b < g * 0.55) if teal else bg)
    if erode: m = ndimage.binary_erosion(m, iterations=erode)
    mx = np.maximum(r, b)
    g2 = np.where(g > mx + 12, mx + 12, g)                       # inside: keep teal neon, cap green
    edge = m & ~ndimage.binary_erosion(m, iterations=5)
    g2 = np.where(edge, np.minimum(g2, (r + b) // 2 + 4), g2)    # edge band: neutral, no cyan rim
    out = im.copy(); out[..., 1] = g2
    return out, m

def crop(im, m):
    ys, xs = np.where(m)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return Image.fromarray(np.dstack([im[y0:y1, x0:x1], m[y0:y1, x0:x1] * 255]).astype(np.uint8), 'RGBA')

def shrink(rgba, h_world, colors=64, method=Image.Quantize.MEDIANCUT):
    """Scale to the fighters' pixel density, hard alpha, shared palette."""
    th = max(8, round(h_world / UPP))
    f = min(1.0, th / rgba.height)
    w, h = max(1, round(rgba.width * f)), max(1, round(rgba.height * f))
    col = rgba.convert('RGB').resize((w, h), Image.BOX)
    a = rgba.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    q = col.quantize(colors, method=method).convert('RGBA'); q.putalpha(a)
    return q

def prep(key, cfg):
    meta = {'props': {}}
    far = Image.open(f"raw/{cfg['far']}.png").convert('RGB').filter(ImageFilter.GaussianBlur(1.3))
    far = far.resize((1152, round(1152 * far.height / far.width)), Image.BOX)
    far.save(f'{OUT}/{key}_far.jpg', quality=86)
    meta['far'] = dict(src=f'img/st/{key}_far.jpg', aspect=round(far.width / far.height, 4))
    meta['mid'] = []
    for i, name in enumerate(cfg['mid']):
        im, m = keyed(load(name), min_frac=0.0, erode=1)
        rgba = Image.fromarray(np.dstack([im, m * 255]).astype(np.uint8), 'RGBA')
        w = 768; h = round(rgba.height * w / rgba.width)
        col = rgba.convert('RGB').resize((w, h), Image.BOX)
        a = rgba.getchannel('A').resize((w, h), Image.BOX).point(lambda v: 255 if v > 127 else 0)
        col.putalpha(a); col.save(f'{OUT}/{key}_mid{i}.png')
        meta['mid'].append(dict(src=f'img/st/{key}_mid{i}.png', aspect=round(w / h, 4)))
    gr = Image.open(f"raw/{cfg['ground']}.png").convert('RGB').resize((256, 256), Image.BOX)
    gr.quantize(48, method=Image.MEDIANCUT).convert('RGB').save(f'{OUT}/{key}_ground.png')
    meta['ground'] = f'img/st/{key}_ground.png'
    name, hw = cfg['rail']
    im, m = keyed(load(name), min_frac=0.0, strict=True)
    q = shrink(crop(im, m), hw)
    q.save(f'{OUT}/{key}_rail.png')
    meta['rail'] = dict(src=f'img/st/{key}_rail.png', h=hw, aspect=round(q.width / q.height, 4))
    for pk, (name, hw, *opt) in cfg['props'].items():
        src = load(name)
        o = opt[0] if opt else {}
        if 'box' in o:                            # a prop cut out of a bigger picture (the old plaza tree)
            x0, y0, x1, y1 = o['box']; src = src[y0:y1, x0:x1].copy()
            for a, b, c, d in opt[0].get('cut', []): src[b - y0:d - y0, a - x0:c - x0] = (0, 200, 0)
            pad = np.zeros((src.shape[0] + 32, src.shape[1] + 32, 3), int); pad[...] = (0, 200, 0)
            pad[16:-16, 16:-16] = src; src = pad        # keep the cut edges clear of the forced key border
        im, m = keyed(src, teal=o.get('teal', False), strict=o.get('strict', False), holes=o.get('holes', False),
                      min_frac=o.get('min_frac', 0.02))
        # octree keeps small bright spots (the tree's lantern) that median cut folds into the big teal canopy
        q = shrink(crop(im, m), hw, 128, Image.Quantize.FASTOCTREE) if 'box' in o else shrink(crop(im, m), hw)
        q.save(f'{OUT}/{key}_{pk}.png')
        meta['props'][pk] = dict(src=f'img/st/{key}_{pk}.png', h=hw, aspect=round(q.width / q.height, 4))
    return meta

if __name__ == '__main__':
    path = '../storyboard/stages.js'
    old = {}
    if os.path.exists(path):
        old = json.loads(open(path).read().split('=', 1)[1].rstrip().rstrip(';'))
    for key in (sys.argv[1:] or STAGES):
        old[key] = prep(key, STAGES[key])
        print(key, 'ok', {k: (v['aspect'] if isinstance(v, dict) and 'aspect' in v else '') for k, v in old[key]['props'].items()})
    open(path, 'w').write('export const ASSETS = ' + json.dumps(old) + ';\n')

"""Contact sheet of generated pose sheets: python contact.py <out.jpg> <cols> <glob> [<glob> ...]
Each glob is one column (e.g. one seed), rows follow the sorted file names."""
import sys, glob, os
from PIL import Image, ImageDraw
out, cols, pats = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
lists = [sorted(glob.glob(p)) for p in pats]
W, H = int(os.environ.get('CW', 640)), int(os.environ.get('CH', 192))
rows = max(len(l) for l in lists)
sheet = Image.new('RGB', (W * len(lists), H * rows), 'black'); d = ImageDraw.Draw(sheet)
for c, l in enumerate(lists):
    for r, n in enumerate(l):
        sheet.paste(Image.open(n).convert('RGB').resize((W, H), Image.LANCZOS), (c * W, r * H))
        d.text((c * W + 4, r * H + 2), os.path.basename(n)[:-4], fill='white')
sheet.save(out, quality=85); print(out, sheet.size)

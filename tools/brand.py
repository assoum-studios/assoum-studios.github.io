"""One-off: builds the logo variants, favicons and the site share image
from assets/brand/src/logo-original.webp (transparent PNG/WebP).
Run: python3 tools/brand.py   (needs Pillow + numpy)"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(ROOT, 'assets', 'brand')
src = Image.open(os.path.join(B, 'src', 'logo-original.webp')).convert('RGBA')
a = np.asarray(src)
alpha = a[..., 3] > 20
rows = alpha.any(axis=1)
segs, start = [], None
for i, v in enumerate(rows):
    if v and start is None: start = i
    if not v and start is not None: segs.append((start, i - 1)); start = None
(m0, m1), (w0, w1), (s0, s1) = segs[0], segs[1], segs[-1]
cols = np.where(alpha.any(axis=0))[0]
x0, x1 = cols.min(), cols.max()
NIGHT = (23, 22, 58)

def save(img, name, width):
    h = round(img.height * width / img.width)
    img.resize((width, h), Image.LANCZOS).save(os.path.join(B, name), optimize=True)
    print(name, width, h)

full = src.crop((x0, m0, x1 + 1, s1 + 1))
save(full, 'logo.png', 640)
mark = src.crop((x0, m0, x1 + 1, m1 + 1))
mc = np.asarray(mark); mcols = np.where((mc[..., 3] > 20).any(axis=0))[0]
mark = mark.crop((mcols.min(), 0, mcols.max() + 1, mark.height))
save(mark, 'logo-mark.png', 560)
# light version: wordmark "ASSOUM" turned white
arr = np.array(src)
arr[w0:w1 + 1, :, :3] = 255
light = Image.fromarray(arr).crop((x0, m0, x1 + 1, s1 + 1))
save(light, 'logo-light.png', 640)

def square_icon(size, pad=0.16, radius=0.22, bg=NIGHT):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * radius), fill=bg + (255,))
    w = int(size * (1 - 2 * pad)); h = round(mark.height * w / mark.width)
    m = mark.resize((w, h), Image.LANCZOS)
    im.alpha_composite(m, ((size - w) // 2, (size - h) // 2))
    return im

square_icon(512).save(os.path.join(ROOT, 'assets', 'brand', 'icon-512.png'), optimize=True)
square_icon(192).save(os.path.join(ROOT, 'assets', 'brand', 'icon-192.png'), optimize=True)
square_icon(32, pad=0.08, radius=0.2).save(os.path.join(ROOT, 'favicon-32.png'), optimize=True)
# apple touch: full-bleed, no transparency
at = Image.new('RGB', (180, 180), NIGHT)
w = 132; h = round(mark.height * w / mark.width)
at.paste(mark.resize((w, h), Image.LANCZOS), ((180 - w) // 2, (180 - h) // 2), mark.resize((w, h), Image.LANCZOS))
at.save(os.path.join(ROOT, 'apple-touch-icon.png'), optimize=True)
ico = square_icon(256, pad=0.08, radius=0.2)
ico.save(os.path.join(ROOT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])

# 1200x630 share image: light logo on the deep indigo hero gradient
W, H = 1200, 630
og = Image.new('RGB', (W, H), NIGHT)
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((W * .5 - 520, H * .5 - 380, W * .5 + 520, H * .5 + 380), fill=(42, 40, 120, 255))
glow = glow.filter(ImageFilter.GaussianBlur(120))
og.paste(glow, (0, 0), glow)
lw = 520; lh = round(light.height * lw / light.width)
L = light.resize((lw, lh), Image.LANCZOS)
og.paste(L, ((W - lw) // 2, (H - lh) // 2), L)
og.save(os.path.join(B, 'og-image.png'), optimize=True)
print('og-image.png', W, H)

# WebP copies used on the pages (smaller than PNG)
for n in ('logo', 'logo-mark', 'logo-light'):
    Image.open(os.path.join(B, n + '.png')).save(os.path.join(B, n + '.webp'), quality=90, method=6)

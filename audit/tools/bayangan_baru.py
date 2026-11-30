# bayangan_baru.py in out [lebar_faktor] — buang bayangan bawaan, lalu gambar
# bayangan oval kecil lembut di bawah kaki, DI DALAM kanvas (ukuran file sama).
import sys, colorsys
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1], sys.argv[2]
faktor = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
badan = len(sys.argv) > 4 and sys.argv[4] == 'badan'
im = Image.open(src).convert('RGBA'); W, H = im.size; px = im.load()
bb = im.getbbox(); top, bot = bb[1], bb[3]
for y in range(top + int((bot - top) * 0.55), H):
    for x in range(W):
        r, g, b, a = px[x, y]
        if a == 0: continue
        _, l, s = colorsys.rgb_to_hls(r/255, g/255, b/255)
        if a < 235 and (s < 0.35 or l < 0.35): px[x, y] = (r, g, b, 0)
# kaki = baris terbawah yang opaque
kaki = max(y for y in range(H) for x in range(0, W, 2) if px[x, y][3] > 200)
xs = [x for y in range(max(0, kaki - int(H*0.04)), kaki+1) for x in range(W) if px[x, y][3] > 200]
x0, x1 = (bb[0], bb[2]) if badan else (min(xs), max(xs))
lebar = (x1 - x0) * 0.8 * faktor if badan else max((x1 - x0) * 1.1, (bb[2]-bb[0]) * 0.42) * faktor
tinggi = lebar * 0.13
cx, cy = (x0 + x1) / 2, kaki - tinggi * 0.15
blur = tinggi * 0.45
ruang = H - (cy + tinggi/2)
if ruang < blur * 1.2:  # nggak muat di kanvas -> kecilin
    tinggi = max(4, (H - kaki) * 0.9); lebar = tinggi / 0.13 * 0.8; blur = tinggi * 0.35; cy = kaki
lapis = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ImageDraw.Draw(lapis).ellipse([cx-lebar/2, cy-tinggi/2, cx+lebar/2, cy+tinggi/2], fill=(70, 55, 40, 70))
lapis = lapis.filter(ImageFilter.GaussianBlur(blur))
hasil = Image.alpha_composite(lapis, im)
hasil.save(out, 'WEBP', quality=92, method=6)
print(src, f'oval {lebar:.0f}x{tinggi:.0f} di y={cy:.0f}/{H}')

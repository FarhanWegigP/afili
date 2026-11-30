# hapus_bayangan.py in out — buang bayangan lantai bawaan (piksel semi-transparan,
# abu/gelap, nggak jenuh, di bawah badan). Badan & properti (opaque) aman.
import sys, colorsys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGBA'); w,h=im.size; px=im.load()
bb=im.getbbox(); top,bot=bb[1],bb[3]
mulai=top+int((bot-top)*0.55)
n=0
for y in range(mulai,h):
    for x in range(w):
        r,g,b,a=px[x,y]
        if a==0: continue
        hh,l,s=colorsys.rgb_to_hls(r/255,g/255,b/255)
        if a<235 and (s<0.35 or l<0.35):
            px[x,y]=(r,g,b,0); n+=1
im.save(sys.argv[2], 'WEBP', quality=92, method=6)
print(sys.argv[1], 'dibuang', n)

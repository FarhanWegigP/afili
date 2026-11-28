# sheet.py out.png img... -> contact sheet 4 kolom, lebar 300
import sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
W=300; ims=[]
for f in files:
    im=Image.open(f).convert('RGB'); ims.append((f, im.resize((W, int(im.height*W/im.width)))))
cols=min(4,len(ims)); rows=(len(ims)+cols-1)//cols; H=max(i.height for _,i in ims)+24
s=Image.new('RGB',(cols*(W+8),rows*H),'white'); d=ImageDraw.Draw(s)
for k,(f,im) in enumerate(ims):
    x=(k%cols)*(W+8); y=(k//cols)*H; s.paste(im,(x,y+20)); d.text((x+4,y+4),f.split('/')[-1],fill='black')
s.save(out)

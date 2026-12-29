"""grid.py <out> <cols> <width of each> <pics…>: many pictures on one sheet, each with its name"""
import sys
from PIL import Image, ImageDraw
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); ns=sys.argv[4:]
ims=[]
for n in ns:
    try: i=Image.open(f'/home/claude/checks/pics/{n}.png').convert('RGB')
    except Exception: continue
    ims.append((n,i.resize((w,int(i.height*w/i.width)),Image.LANCZOS)))
h=max(i.height for _,i in ims)+22; rows=(len(ims)+cols-1)//cols
o=Image.new('RGB',(cols*(w+12)+12,rows*(h+10)+10),(110,110,110)); d=ImageDraw.Draw(o)
for k,(n,i) in enumerate(ims):
    x=12+(k%cols)*(w+12); y=10+(k//cols)*(h+10); d.text((x,y),n,fill=(255,255,255)); o.paste(i,(x,y+16))
o.save(f'/home/claude/checks/pics/{out}.png'); print(o.size)

import sys
from PIL import Image
out=sys.argv[1]; ims=[Image.open(f'/home/claude/checks/pics/{n}.png').convert('RGB') for n in sys.argv[2:]]
w=sum(i.width for i in ims)+20*(len(ims)-1); h=max(i.height for i in ims)
o=Image.new('RGB',(w,h),(120,120,120)); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+20
k=min(1,2000/o.width); o=o.resize((int(o.width*k),int(o.height*k))); o.save(f'/home/claude/checks/pics/{out}.png')

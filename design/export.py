import os
from PIL import Image, ImageEnhance
H=os.path.dirname(os.path.abspath(__file__))+'/';A=H+'renders/';G=H+'../src/demos/fieldline/img/';P=H+'../src/demos/porch-and-pipe/img/';os.makedirs(P,exist_ok=True)
def sv(im,p,w=None,q=80):
    if w: im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(p,'WEBP',quality=q,method=6); print(p.split('/')[-1],im.size,os.path.getsize(p)//1024,'KB')
def op(n):
    im=ImageEnhance.Brightness(Image.open(A+n).convert('RGB')).enhance(1.0 if n=='pipe.png' else 1.07); return im
im=op('pipe.png'); sv(im,P+'valve.webp',1500,78); w,h=im.size; ch=int(w*640/900*.86); x0=int(w*.0); cw=int(ch*900/640); sv(im.crop((int(w*.08),int(h*.30),int(w*.08)+int(h*.62*900/640),int(h*.92))),P+'valve-phone.webp',900,78)
im=op('table_hero.png').resize((1760,990)); sv(im.crop((0,60,1760,960)),G+'garden-hero.webp',None,78); sv(im.crop((0,60,1760,960)),G+'garden-hero-900.webp',900,78); sv(im.crop((180,60,1080,960)),G+'garden-hero-phone.webp',None,76)
for a,b in (('court','courtyard'),('table','table'),('terrace','terraces')):
    i=op(a+'_wide.png'); sv(i,G+b+'.webp',None,78); sv(i,G+b+'-800.webp',800,78); sv(op(a+'_detail.png'),G+b+'-detail.webp',None,76)

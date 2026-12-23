# Turns the transparent street renders into the web images. python street-export.py <renders folder> <src/img folder>
import sys
from PIL import Image
src, out = sys.argv[1].rstrip('/')+'/', sys.argv[2].rstrip('/')+'/'
def flat(name, bg):
    i = Image.open(src+name+'.png').convert('RGBA'); c = Image.new('RGBA', i.size, (bg,)*3+(255,)); c.alpha_composite(i); c = c.convert('RGB')
    return c
def save(im, name, w, q):
    im = im if im.width == w else im.resize((w, round(im.height*w/im.width)), Image.LANCZOS); im.save(out+name+'.webp', quality=q, method=6); print(name, im.size)
d = flat('day-wide', 255); save(d, 'street-day', 2560, 82); save(d, 'street-day-1440', 1440, 84)
save(flat('day-phone', 255), 'street-day-phone', 1080, 82)
n = flat('night-wide', 0); save(n, 'street-night', 2400, 80); save(n, 'street-night-1440', 1440, 82)
save(flat('night-shop', 0), 'shop-night', 1200, 82)

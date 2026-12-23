"""Build the atelier interface textures and import its original illustrations."""
from pathlib import Path
from math import sin, hypot
from random import Random
from PIL import Image, ImageDraw, ImageOps, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'art/source'
OUT = ROOT / 'assets/resources/art'


def save(image, path):
    dest = OUT / (path + '.png')
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, optimize=True)


def rounded_distance(x, y, w, h, margin, radius):
    dx = abs(x - (w-1)/2) - (w/2 - margin - radius)
    dy = abs(y - (h-1)/2) - (h/2 - margin - radius)
    return hypot(max(0, dx), max(0, dy)) + min(0, max(dx,dy)) - radius


def timber(size, color, margin, radius, opening=0):
    w, h = size
    image = Image.new('RGBA', size)
    pixels = image.load()
    rng = Random(381)
    for y in range(h):
        for x in range(w):
            edge = rounded_distance(x,y,w,h,margin,radius)
            cut = rounded_distance(x,y,w,h,opening,max(8,radius*.64)) if opening else 100
            if edge > .5 or cut < -.5:
                continue
            grain = sin(y*.21+x*.006+sin(x*.018)*1.7)*4 + sin(y*.056+sin(x*.011))*5
            grain += sin(y*.61+sin(x*.034)*2.1)*1.4 + rng.gauss(0,1.7)
            light = 14 - 17*y/h - 8*x/w
            bevel = max(0, 1 + edge/12) * (25 if y < h*.5 else -41)
            bevel += max(0, 1-cut/15) * (-32 if y < h*.5 else 20)
            alpha = round(255 * min(1, max(0, .5-edge), max(0, .5+cut)))
            pixels[x,y] = tuple(round(max(0,min(255,c+light+grain+bevel))) for c in color)+(alpha,)
    return image


save(timber((1024,1024),(163,112,67),3,49,43),'boards/atelier-frame')
save(timber((512,192),(214,167,108),2,43),'buttons/atelier-oak')
save(timber((512,192),(49,93,74),2,43),'buttons/atelier-sage')

jar = Image.new('RGBA',(256,384))
d = ImageDraw.Draw(jar)
d.rounded_rectangle((17,91,238,361),49,fill=(215,241,235,42),outline=(94,121,110,180),width=4)
d.rounded_rectangle((26,101,229,354),42,outline=(255,255,239,173),width=6)
d.arc((27,286,228,349),12,166,fill=(245,255,248,198),width=7)
d.rounded_rectangle((36,125,49,270),7,fill=(255,255,245,145))
d.rounded_rectangle((207,138,214,279),4,fill=(255,255,245,105))
d.rounded_rectangle((39,71,218,111),14,fill=(215,238,228,126),outline=(111,137,117,145),width=3)
jar.alpha_composite(timber((210,73),(188,128,72),2,24),(23,27))
save(jar,'bottles/atelier-glass')

INK = '#fff0cd'
for name in ('undo','hint','paint','shuffle'):
    icon=Image.new('RGBA',(256,256))
    d=ImageDraw.Draw(icon)
    if name == 'undo':
        d.arc((63,76,207,199),267,535,fill=INK,width=19)
        d.polygon(((44,112),(104,70),(99,139)),fill=INK)
    elif name == 'hint':
        d.ellipse((72,43,185,156),outline=INK,width=17)
        d.line(((94,141),(105,172),(151,172),(165,141)),fill=INK,width=15,joint='curve')
        d.rounded_rectangle((105,184,151,201),8,fill=INK)
    elif name == 'paint':
        d.line(((68,185),(169,83)),fill=INK,width=34)
        d.ellipse((147,49,199,101),fill=INK)
        d.polygon(((53,205),(66,163),(97,193)), fill=INK)
        d.line(((121,91),(167,137)),fill=INK,width=14)
    else:
        for y, direction in ((92,1),(162,-1)):
            d.rounded_rectangle((48,y-8,204,y+8),8,fill=INK)
            x=204 if direction>0 else 48
            d.polygon(((x+15*direction,y),(x-23*direction,y-28),(x-23*direction,y+28)),fill=INK)
    save(icon,'icons/'+name)

for source, dest, size in (
    ('backgrounds/atelier-v2.png','backgrounds/atelier',(1080,2400)),
    ('decorations/cover-v2.png','paintings/atelier-cover',(1024,768)),
):
    if (ART/source).exists():
        image = ImageOps.fit(Image.open(ART/source).convert('RGB'),size,Image.Resampling.LANCZOS)
        sharpened = image.filter(ImageFilter.UnsharpMask(radius=1,percent=30,threshold=3))
        save(sharpened.quantize(colors=192,method=Image.Quantize.MEDIANCUT),dest)

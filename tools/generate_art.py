"""Generate replaceable, original sand-tile textures (requires Pillow)."""
from math import cos, hypot, pi, sin
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "assets/resources/textures"
ROOT.mkdir(parents=True, exist_ok=True)
N = 160
PALETTE = (
    ("red", (240,100,100)), ("yellow", (255,211,78)), ("blue", (82,159,233)),
    ("green", (101,198,133)), ("orange", (255,152,77)), ("purple", (172,131,223)),
)


def star(cx, cy, r, points, inner):
    return [(cx + cos(i*pi/points-pi/2)*r*(1 if i%2==0 else inner),
             cy + sin(i*pi/points-pi/2)*r*(1 if i%2==0 else inner))
            for i in range(points*2)]


def symbol(draw, name, cx, cy, ink):
    if name == "red":
        heart = [(cx+1.45*16*sin(t*pi/30)**3, cy-1.42*(13*cos(t*pi/30)-5*cos(2*t*pi/30)-2*cos(3*t*pi/30)-cos(4*t*pi/30)))
                 for t in range(61)]
        draw.polygon(heart, fill=ink)
    elif name == "yellow":
        draw.polygon(star(cx, cy, 29, 12, .67), fill=ink)
        draw.ellipse((cx-13, cy-13, cx+13, cy+13), fill=ink)
    elif name == "blue":
        draw.polygon([(cx,cy-27),(cx-17,cy-3),(cx-18,cy+8),(cx-11,cy+18),
                      (cx,cy+23),(cx+13,cy+18),(cx+19,cy+6),(cx+15,cy-4)], fill=ink)
    elif name == "green":
        draw.polygon([(cx-26,cy+17),(cx-20,cy-1),(cx-5,cy-14),(cx+27,cy-19),
                      (cx+20,cy+3),(cx+5,cy+17),(cx-9,cy+22)], fill=ink)
        draw.line((cx-28,cy+23,cx+17,cy-13), fill=(77,126,84,240), width=3)
    elif name == "orange":
        for i in range(5):
            a = i*2*pi/5-pi/2
            x,y = cx+cos(a)*15,cy+sin(a)*15
            draw.ellipse((x-10,y-10,x+10,y+10), fill=ink)
    else:
        draw.polygon(star(cx, cy, 27, 5, .5), fill=ink)


def tile(name, rgb):
    rng = Random(name)
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).rounded_rectangle((9,7,150,144), radius=31, fill=255)
    shadow = Image.new("L", (N, N), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((9,17,151,152), radius=31, fill=175)
    canvas = Image.new("RGBA", (N,N), (99,59,38,0))
    canvas.putalpha(shadow.filter(ImageFilter.GaussianBlur(3)))
    front = Image.new("RGBA", (N,N))
    px = front.load()
    mask_px = mask.load()
    for y in range(N):
        for x in range(N):
            if not mask_px[x,y]:
                continue
            noise = rng.gauss(0,9)
            light = 24*(1-x/N) + 25*(1-y/N) - 22
            bevel = -21 if y > 137 else 10 if y < 14 else 0
            px[x,y] = tuple(int(max(0,min(255,c+noise+light+bevel))) for c in rgb) + (255,)
    canvas.alpha_composite(front)
    grit = Image.new("RGBA", (N,N))
    grain = ImageDraw.Draw(grit)
    for _ in range(225):
        x,y = rng.randrange(9,151), rng.randrange(7,146)
        if mask_px[x,y]:
            size = rng.choice((.5, .8, 1.2, 1.8))
            grain.ellipse((x,y,x+size*2,y+size*2), fill=rng.choice(((255,247,211,89),(81,53,34,60))))
    symbol(grain, name, 80, 78, tuple(int(c*.69) for c in rgb)+(215,))
    symbol(grain, name, 79, 74, tuple(int(c+(255-c)*.73) for c in rgb)+(235,))
    canvas.alpha_composite(grit)
    canvas.save(ROOT / ("tile-"+name+".png"), optimize=True)


for label, tint in PALETTE:
    tile(label,tint)

"""Cut the two original sheets and derive indexed color and region maps together."""
import base64
from pathlib import Path
from colorsys import rgb_to_hsv, hsv_to_rgb
from PIL import Image, ImageColor, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art/source/paintings'
FIRST = Image.open(SOURCE/'spring-summer.png').convert('RGB')
SECOND = Image.open(SOURCE/'autumn-winter.png').convert('RGB')
BOUNDS = [
    (3,3,624,412), (630,3,1251,412), (3,419,624,831), (630,419,1251,831),
    (3,839,624,1251), (630,839,1251,1251), (3,3,765,508), (771,3,1533,501),
    (3,516,765,1021), (771,509,1533,1021),
]
KEYS = ['sun','sky,clouds','flowers,sun','tree,sun','water,fish','butterfly,flowers',
        'sky,sun,ground,flowers,butterfly','sky,tree,ground,flowers,deer',
        'sky,water,sun,house','sky,sun,ground,flowers,cat,butterfly']


# Names map to the six sand pigments in core/Palette.ts. Unrequested
# pigments and neutral details are printed on the backing (mask 0).
PIGMENTS = dict(sun=2,sky=3,clouds=2,tree=4,water=3,flowers=1,ground=4,
                fish=5,cat=5,house=5,deer=5,butterfly=6)
COLORS = ['#eee6da','#F06464','#FFD34E','#529FE9','#65C685','#FF984D','#AC83DF']


def grade(level, x, y, rgb):
    # Bring warm highlights and olive foliage into the playable palette
    # without flattening the original sand grain or value gradients.
    h,s,v = rgb_to_hsv(*rgb)
    h *= 360
    if level == 2 and y < 80 and s < .13 and v > 190:
        h,s = 48,.36
    elif level in (1,7,9,10) and y < 60 and 27 < h < 44 and v > 195 and s > .26:
        h = 45
    elif level in (7,8,10) and 54 < h < 88 and y > 50:
        h,s = 86 + (h-54)*.6, max(.34,s)
    elif level == 6 and y > 58 and 313 < h < 345:
        h = 342 + (h-313)*.4
    elif level == 10 and x < 58 and 25 < y < 64 and 270 < h < 335:
        h,s = 278 + (h-270)*.45,max(.42,s)
    else:
        return rgb
    return tuple(round(c) for c in hsv_to_rgb(h/360,s,v))


def pigment(rgb):
    h,s,v = rgb_to_hsv(*rgb)
    if s < .16 or v < 48:
        return 0
    h *= 360
    if h < 15 or h >= 333: return 1
    if h < 41: return 5
    if h < 66: return 2
    if h < 172: return 4
    if h < 250: return 3
    return 6


def in_subject(level, name, x, y):
    # Separate subjects from similarly colored props and distant scenery.
    if name == 'sun' and level in (1,7,9,10):
        cx,cy,r = {1:(130,53,61),7:(82,30,16),9:(211,17,16),10:(202,13,14)}[level]
        return (x-cx)**2 + (y-cy)**2 <= r*r and y < 60
    if name == 'clouds': return y < 80
    if name == 'sky': return y < 88
    if name == 'cat': return 47 < x < 223 and 37 < y < 143 and (y > 65 or x < 145)
    if name == 'deer': return 57 < x < 187 and 42 < y < 139
    if name == 'fish': return 25 < x < 194 and 29 < y < 140
    if name == 'house': return x < 126 and 22 < y < 126
    if name == 'butterfly':
        if level == 10: return x < 58 and 20 < y < 65
        return 106 < x < 217 and y < 93
    if name == 'flowers' and level == 6: return y > 55 and (x < 132 or y > 104)
    return True


def partition(indexed, level, names):
    palette = indexed.getpalette()
    lookup = [pigment(palette[i:i+3]) for i in range(0,len(palette),3)]
    pixels = bytes(lookup[i] for i in indexed.tobytes())
    regions = {PIGMENTS[name]: i for i,name in enumerate(names,1)}
    ids = bytearray(240*160)
    for cell in range(len(ids)):
        y,x = divmod(cell,240)
        at = y*960 + x*2
        color = pixels[at]
        # A simulated grain reveals four texels. Keep mixed edges on the
        # backing so no grain can expose even one texel of another pigment.
        if not color or not (color == pixels[at+1] == pixels[at+480] == pixels[at+481]):
            continue
        if level == 8 and color == 4:
            ids[cell] = 2 if y < 107 else 3
        elif level == 9 and color == 3:
            ids[cell] = 1 if y < 80 else 2
        elif color in regions:
            region = regions[color]
            if level > 10 or in_subject(level,names[region-1],x,y):
                ids[cell] = region
    mask = Image.frombytes('L',(240,160),bytes(ids))
    assert set(ids) == set(range(len(names)+1)), (level,mask.histogram()[:7])
    return mask


def build():
    entries = []
    proof = Image.new('RGB',(960,1760))
    sheets = [Image.open(SOURCE/f'terms-{season}.png').convert('RGB') for season in ('spring','summer')]
    terms = ['sky,ground,flowers','water,ground,sun','ground,sun,flowers','sky,sun,flowers',
             'water,ground,flowers','ground,sky,flowers','flowers,water,cat','sky,sun,flowers',
             'ground,water,sun','water,ground,flowers,fish','sky,ground,flowers','sky,sun,ground,flowers']
    cells = [(x+2,y+2,x+625,y+416) for y in (0,418,836) for x in (0,627)]
    for level, (bounds,key) in enumerate(zip(BOUNDS+cells*2,KEYS+terms),1):
        source = (FIRST if level <= 6 else SECOND) if level<=10 else sheets[(level-11)//6]
        painting = ImageOps.fit(source.crop(bounds),(480,320),Image.Resampling.LANCZOS)
        painting.putdata([grade(level,i%480//2,i//960,color)
                          for i,color in enumerate(painting.get_flattened_data())])
        indexed = painting.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
        mask = partition(indexed,level,key.split(','))
        proof.paste(indexed.convert('RGB').resize((240,160)),((level-1)%2*240,(level-1)//2*160))
        palette = [ImageColor.getrgb(COLORS[i]) for i in [0]+[PIGMENTS[k] for k in key.split(',')]]
        mask_rgb = Image.new('RGB',mask.size)
        mask_rgb.putdata([palette[n] for n in mask.tobytes()])
        proof.paste(mask_rgb,(480+(level-1)%2*240,(level-1)//2*160))
        payload = bytes(indexed.getpalette()) + mask.tobytes() + indexed.tobytes()
        encoded = base64.b64encode(payload).decode('ascii')
        lookup = key if level<=10 else f'term-{level}'
        entries.append(f"    '{lookup}': '{encoded}',")
    proof.save(ROOT/'art/previews/seasons.png',optimize=True)
    dest = ROOT/'assets/scripts/core/SeasonData.ts'
    dest.write_text('// Generated by tools/seasonal_art.py\nexport const PAINTINGS: Record<string, string> = {\n' +
                    '\n'.join(entries) + '\n};\n',encoding='utf8')


if __name__ == '__main__':
    build()

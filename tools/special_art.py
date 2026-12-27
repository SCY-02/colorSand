"""Cut the transparent master and pack six 256px sculptures per kind."""
from colorsys import rgb_to_hsv, hsv_to_rgb
from pathlib import Path
from PIL import Image, ImageFilter

ART = Path(__file__).resolve().parents[1] / 'art'
KINDS = ('row','column','cross','burst','rainbow')
# Hue, saturation and value controls in core/Palette.ts order.
DYES = [(355,.85,1), (47,.93,1.12), (205,.78,1.02),
        (143,.77,.94), (25,.92,1.08), (269,.66,.99)]


def cut(source, index):
    x,y = index % 2 * 627, index // 2 * 627
    im = source.crop((x,y,x+627,y+627))
    alpha = im.getchannel('A').point(lambda a: max(0,min(255,(a-45)*1.4)))
    im.putalpha(alpha)
    im = im.crop(alpha.point(lambda a:255 if a>132 else 0).getbbox())
    im.thumbnail((234,230),Image.Resampling.LANCZOS)
    return im


def dye(im, params):
    hue,saturation,gain = params
    result = im.copy()
    pixels = result.load()
    for y in range(result.height):
        for x in range(result.width):
            r,g,b,a = pixels[x,y]
            if not a or r <= max(g,b):
                continue
            h,s,v = rgb_to_hsv(r,g,b)
            # Preserve the rope, gold seams, highlights and rainbow ribbon.
            weight = max(0,min(1,(22-min(h,1-h)*360)/10,s*5))
            if weight:
                target = hsv_to_rgb(hue/360,s*saturation,min(255,(v*.90+24)*gain))
                pixels[x,y] = tuple(round(c+(d-c)*weight) for c,d in zip((r,g,b),target))+(a,)
    return result


def sculpture(body):
    tile = Image.new('RGBA',(256,256))
    xy = ((256-body.width)//2,(256-body.height)//2-4)
    tile.paste(body,xy)
    shadow = Image.new('RGBA',tile.size,'#39190700')
    alpha = tile.getchannel('A').filter(ImageFilter.GaussianBlur(4)).point(lambda p:p*.65)
    shadow.paste('#391907',(2,7,258,263),alpha)
    return Image.alpha_composite(shadow,tile)


def build_specials(dest, previews):
    master = Image.open(ART/'source/blocks/special-sculptures.png').convert('RGBA')
    assert master.size == (1254,1254)
    rocket,cross,burst,rainbow = [cut(master,i) for i in range(4)]
    # Diagonal reflection keeps upper-left illumination on the upright rocket.
    bodies = [rocket,rocket.transpose(Image.Transpose.TRANSPOSE),cross,burst,rainbow]
    sheet = Image.new('RGB',(5*128,6*128),'#533b2a')
    for col,(kind,body) in enumerate(zip(KINDS,bodies)):
        atlas = Image.new('RGBA',(768,512))
        for i,params in enumerate(DYES):
            tile = sculpture(dye(body,params))
            atlas.paste(tile,(i%3*256,i//3*256))
        atlas = atlas.quantize(colors=256,method=Image.Quantize.FASTOCTREE)
        palette = atlas.getpalette('RGBA')
        palette[3::4] = [0 if a < 6 else 255 if a > 248 else a for a in palette[3::4]]
        atlas.putpalette(palette,'RGBA')
        atlas.save(dest/f'special-{kind}.png',optimize=True)
        for i in range(6):
            x,y = i%3*256,i//3*256
            tile = atlas.crop((x,y,x+256,y+256)).convert('RGBA')
            assert tile.getpixel((0,0))[3] == 0 and tile.getpixel((128,128))[3] > 245
            icon = tile.resize((128,128),Image.Resampling.LANCZOS)
            sheet.paste(icon,(col*128,i*128),icon)
    sheet.save(previews/'special-tiles.png')


if __name__ == '__main__':
    build_specials(ART.parent/'assets/resources/art/blocks',ART/'previews')

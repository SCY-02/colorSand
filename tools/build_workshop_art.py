"""Deterministic production assets. Run npm run art; requires Pillow.
All region outputs derive from the actual game's partition, with nearest-neighbor
resampling for IDs. Source and preview images never enter the resources bundle.
"""
import json
import math
from special_art import build_specials
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'art'
OUT = ROOT / 'assets/resources/art'
for category in ('backgrounds', 'blocks', 'boards', 'bottles', 'buttons', 'icons', 'paintings', 'masks', 'effects'):
    (OUT / category).mkdir(parents=True, exist_ok=True)
    (ART / 'source' / category).mkdir(parents=True, exist_ok=True)
for category in ('concepts', 'references', 'prompts', 'previews'):
    (ART / category).mkdir(parents=True, exist_ok=True)

def wood(size, frame=False):
    w,h = size
    rng = Random(812)
    image = Image.new('RGBA', size)
    p = image.load()
    for y in range(h):
        for x in range(w):
            grain = math.sin(y*.15 + 2*math.sin(x*.012)) * 3 + math.sin(y*.047+x*.003)*4 + rng.gauss(0,1.2)
            light = 10*(1-x/w) + 9*(1-y/h)
            p[x,y] = tuple(int(max(0,min(255,c+grain+light))) for c in (211,176,132))+(255,)
    mask=Image.new('L',size)
    d=ImageDraw.Draw(mask)
    d.rounded_rectangle((1,1,w-2,h-2),radius=min(w,h)//16,fill=255)
    if frame:
        d.rounded_rectangle((w*.045,h*.045,w*.955,h*.955),radius=22,fill=0)
    image.putalpha(mask)
    d=ImageDraw.Draw(image)
    d.rounded_rectangle((4,4,w-5,h-5),radius=min(w,h)//16,outline=(255,237,199,170),width=3)
    return image

wood((1080,2400)).save(OUT/'backgrounds/workshop.png',optimize=True)
wood((1024,1024),True).save(OUT/'boards/oak-frame.png',optimize=True)
wood((512,192)).save(OUT/'buttons/oak-button.png',optimize=True)

report=[]
for path in sorted((ART/'source/paintings').glob('level-*.json')):
    data=json.loads(path.read_text(encoding='utf8'))
    size=(data['width'],data['height'])
    ids=Image.frombytes('L',size,bytes(data['mask'])).resize((1024,768),Image.Resampling.NEAREST)
    dest=ART/'source/paintings'/path.stem
    dest.mkdir(exist_ok=True)
    for field,name in (('base','outline'),('color','complete')):
        im=Image.frombytes('RGBA',size,bytes(data[field])).resize((1024,768),Image.Resampling.NEAREST)
        im.save(dest/(name+'.png'),optimize=True)
        if field=='color':
            thumbnail=im.resize((256,192),Image.Resampling.LANCZOS)
            thumbnail.save(dest/'thumbnail.png',optimize=True)
            thumbnail.save(OUT/'paintings'/f'study-{data["level"]["id"]}.png',optimize=True)
    ids.save(dest/'region-ids.png',optimize=True)
    areas=[]
    union=Image.new('L',ids.size)
    for i,region in enumerate(data['level']['regions'],1):
        mask=ids.point(lambda v: 255 if v==i else 0)
        area=mask.histogram()[255]
        assert area>0, f'Empty region: {path} / {region}'
        assert ImageChops.multiply(union,mask).getbbox() is None, 'Overlapping masks'
        union=ImageChops.lighter(union,mask)
        mask.save(dest/f'mask-{i:02}-{region["id"]}.png',optimize=True)
        areas.append(dict(region,maskId=i,area=area))
    expected=ids.point(lambda v:255 if v else 0)
    assert ImageChops.difference(union,expected).getbbox() is None, 'Missing region'
    config=dict(data['level'],width=1024,height=768,regions=areas,backgroundId=0)
    (dest/'level.json').write_text(json.dumps(config,ensure_ascii=False,indent=2),encoding='utf8')
    report.append(dict(level=data['level']['id'],regions=len(areas),covered=sum(r['area'] for r in areas)))

# Runtime continues to generate painting pixels directly; exports are authoring deliverables.
samples=[]
reference=ART/'references/material-samples-v1.png'
grit=None
if reference.exists():
    # Interior of the red sand face: excludes backdrop, silhouette and cast shadow.
    grit=ImageOps.grayscale(Image.open(reference).crop((150,180,390,300))).resize((256,256),Image.Resampling.LANCZOS)
for name in ('red','yellow','blue','green','orange','purple'):
    src=ROOT/f'assets/resources/textures/tile-{name}.png'
    im=Image.open(src).convert('RGBA').resize((256,256),Image.Resampling.LANCZOS)
    if grit is not None:
        alpha=im.getchannel('A')
        relief=Image.merge('RGB',(grit,grit,grit))
        relief=ImageOps.autocontrast(relief).point(lambda v:int(175+v*80/255))
        shaded=ImageChops.multiply(im.convert('RGB'),relief).convert('RGBA')
        im=Image.blend(im,shaded,.55)
        im.putalpha(alpha)
    assert im.getextrema()[3][0]==0 and im.getbbox(), 'Invalid tile alpha'
    im.save(OUT/f'blocks/sand-{name}.png',optimize=True)
    samples.append(im)
sheet=Image.new('RGB',(768,512),'#f4ead8')
for i,im in enumerate(samples):sheet.paste(im,(i%3*256,i//3*256),im)
sheet.save(ART/'previews/sand-palette.png',optimize=True)
build_specials(OUT/'blocks',ART/'previews')
(ART/'previews/validation.json').write_text(json.dumps(report,indent=2),encoding='utf8')
manifest=[]
for p in OUT.rglob('*.png'):
    im=Image.open(p)
    source = 'art/source/blocks/special-sculptures.png' if p.name.startswith('special-') else 'deterministic workshop pipeline; blocks use shared AI sand relief'
    manifest.append(dict(path=p.relative_to(ROOT).as_posix(),size=list(im.size),bytes=p.stat().st_size,source=source,light='upper left',purpose=p.parent.name))
(ART/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf8')
print(f'Validated {len(report)} paintings and {len(manifest)} runtime textures')

"""Run with the upstream ZCOOLKuaiLe-Regular.ttf from google/fonts/ofl/zcoolkuaile."""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont


def straighten(glyph):
    """Reduce the wobble of long, near-axis strokes without flattening diagonals."""
    points = glyph.coordinates
    start = 0
    edges = []
    for end in glyph.endPtsOfContours:
        for i in range(start, end + 1):
            j = start if i == end else i + 1
            x, y = points[i]
            dx, dy = points[j][0] - x, points[j][1] - y
            if abs(dx) > 90 and abs(dy) < abs(dx) * .19:
                edges.append((i, j, 1, dx))
            elif abs(dy) > 90 and abs(dx) < abs(dy) * .19:
                edges.append((i, j, 0, dy))
        start = end + 1

    # Estimate the horizontal and vertical slant independently per character.
    for axis in (0, 1):
        strokes = [(points[j][axis] - points[i][axis], length)
                   for i, j, a, length in edges if a == axis]
        slope = sum(d * length for d, length in strokes) / (90000 + sum(length ** 2 for _, length in strokes))
        center = (min(p[1-axis] for p in points) + max(p[1-axis] for p in points)) / 2
        for i, point in enumerate(points):
            xy = list(point)
            xy[axis] -= round(max(-.09, min(.09, slope)) * (point[1-axis] - center))
            points[i] = tuple(xy)

    # Limit local corrections to protect narrow counters and rounded corners.
    for i, j, axis, _ in edges:
        a, b = list(points[i]), list(points[j])
        delta = max(-16, min(16, round((b[axis] - a[axis]) * .4)))
        a[axis] += delta
        b[axis] -= delta
        points[i], points[j] = tuple(a), tuple(b)


font = TTFont(sys.argv[1])
paths = [*Path("assets/scripts").rglob("*.ts"), Path("tools/trials.html")]
chars = set().union(*(set(path.read_text(encoding="utf8")) for path in paths))
# Tool counters use a system font for infinity.
chars = {c for c in chars if c.isprintable() or c == "　"} - {"∞"}
missing = {c for c in chars if ord(c) not in font.getBestCmap()}
if missing:
    raise ValueError(f"Missing characters: {missing}")
options = subset.Options()
options.name_IDs = ["*"]
options.hinting = False
builder = subset.Subsetter(options)
builder.populate(text="".join(sorted(chars)))
builder.subset(font)
for code, name in font.getBestCmap().items():
    if 0x4E00 <= code <= 0x9FFF or 48 <= code <= 57:
        glyph = font["glyf"][name]
        straighten(glyph)
        glyph.recalcBounds(font["glyf"])
        font["hmtx"][name] = (font["hmtx"][name][0], glyph.xMin)

names = {1: "Sand Rounded", 3: "SandRounded-Regular-1.0", 4: "Sand Rounded Regular",
         6: "SandRounded-Regular", 10: "Upright game subset derived from ZCOOL KuaiLe"}
for entry in font["name"].names:
    if entry.nameID in names:
        entry.string = names[entry.nameID].encode(entry.getEncoding())
font["name"].setName(Path("art/KuaiLe-OFL.txt").read_text(encoding="utf8"), 13, 3, 1, 1033)
font.save("assets/resources/KuaiLe.ttf")

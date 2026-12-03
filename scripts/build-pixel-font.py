#!/usr/bin/env python3
"""Builds src/assets/pn-pixel.woff, the UI font, from the same 5x7 pixel glyphs the town name uses.

Capitals, digits and punctuation are read from src/pixel/font.ts so the two stay identical.
Lowercase letters and a few extra marks are drawn here. Every cell is a whole square, 100 units wide
(8 cells to the em), so at font-size 8px, 16px, 24px (multiples of 8) each cell is a whole number of pixels.

Run: python3 scripts/build-pixel-font.py   (needs fonttools)
"""
import re, sys, pathlib
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = pathlib.Path(__file__).resolve().parent.parent
CELL = 100          # font units per cell
BASE = 7            # rows above the baseline (cap height)

# --- glyphs from font.ts (rows start at the cap top, 7 rows) -------------------------------------
src = (ROOT / "src/pixel/font.ts").read_text()
body = src[src.index("const G"):src.index("for (const [k, rows]")]
glyphs = {}   # char -> (top_row, rows)
for m in re.finditer(r'(?:"((?:[^"\\]|\\.)+)"|([A-Z])):\s*\[([^\]]*)\]', body):
    key = m.group(1) or m.group(2)
    rows = re.findall(r'"([.#]*)"', m.group(3))
    if len(rows) == 7:
        glyphs[key] = (0, rows)

# --- extra glyphs: (top_row, rows). Row 0 is the cap top, row 7 is the first row below the baseline.
X = {
  "a": (2, [".###.", "....#", ".####", "#...#", ".####"]),
  "b": (0, ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."]),
  "c": (2, [".###.", "#...#", "#....", "#...#", ".###."]),
  "d": (0, ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"]),
  "e": (2, [".###.", "#...#", "#####", "#....", ".###."]),
  "f": (0, [".##", "#..", "###", "#..", "#..", "#..", "#.."]),
  "g": (2, [".####", "#...#", "#...#", "#...#", ".####", "....#", ".###."]),
  "h": (0, ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"]),
  "i": (0, ["#", ".", "#", "#", "#", "#", "#"]),
  "j": (0, ["..#", "...", "..#", "..#", "..#", "..#", "..#", "..#", "##."]),
  "k": (0, ["#...", "#...", "#..#", "#.#.", "##..", "#.#.", "#..#"]),
  "l": (0, ["#", "#", "#", "#", "#", "#", "#"]),
  "m": (2, ["##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"]),
  "n": (2, ["####.", "#...#", "#...#", "#...#", "#...#"]),
  "o": (2, [".###.", "#...#", "#...#", "#...#", ".###."]),
  "p": (2, ["####.", "#...#", "#...#", "#...#", "####.", "#....", "#...."]),
  "q": (2, [".####", "#...#", "#...#", "#...#", ".####", "....#", "....#"]),
  "r": (2, ["#.##", "##..", "#...", "#...", "#..."]),
  "s": (2, [".####", "#....", ".###.", "....#", "####."]),
  "t": (1, [".#.", "###", ".#.", ".#.", ".#.", ".##"]),
  "u": (2, ["#...#", "#...#", "#...#", "#...#", ".####"]),
  "v": (2, ["#...#", "#...#", "#...#", ".#.#.", "..#.."]),
  "w": (2, ["#...#", "#...#", "#.#.#", "#.#.#", ".#.#."]),
  "x": (2, ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"]),
  "y": (2, ["#...#", "#...#", "#...#", "#...#", ".####", "....#", ".###."]),
  "z": (2, ["#####", "...#.", "..#..", ".#...", "#####"]),
  "-": (4, ["###"]),
  "+": (3, [".#.", "###", ".#."]),
  "=": (3, ["###", "...", "###"]),
  "(": (0, [".#", "#.", "#.", "#.", "#.", "#.", ".#"]),
  ")": (0, ["#.", ".#", ".#", ".#", ".#", ".#", "#."]),
  "%": (0, ["##..#", "##.#.", "...#.", "..#..", ".#...", ".#.##", "#..##"]),
  "#": (0, [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."]),
  "&": (0, [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"]),
  "@": (0, [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".####"]),
  "\"": (0, ["#.#", "#.#"]),
  ";": (2, ["#", ".", ".", ".", "#", "#", "#"]),
  "_": (7, ["#####"]),
  "<": (2, ["..#", ".#.", "#..", ".#.", "..#"]),
  ">": (2, ["#..", ".#.", "..#", ".#.", "#.."]),
  "*": (1, [".#.#.", "..#..", "#####", "..#..", ".#.#."]),
  "×": (2, ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"]),
  "’": (0, ["#", "#"]),
  "•": (3, [".#.", "###", ".#."]),
}
for k, v in X.items():
    glyphs[k] = v
glyphs["'"] = glyphs.get("'", (0, ["#", "#", ".", ".", ".", ".", "."]))

for k, (top, rows) in glyphs.items():
    w = max(len(r) for r in rows)
    assert all(len(r) == w for r in rows), f"glyph {k!r} rows differ in width"
    assert top + len(rows) <= 9, f"glyph {k!r} too tall"

# --- build ------------------------------------------------------------------------------------
def make_glyph(top, rows):
    pen = TTGlyphPen(None)
    for r, row in enumerate(rows):
        y_top = (BASE - (top + r) + 1) * CELL
        y_bot = y_top - CELL
        x = 0
        while x < len(row):
            if row[x] == "#":
                x2 = x
                while x2 < len(row) and row[x2] == "#":
                    x2 += 1
                pen.moveTo((x * CELL, y_bot)); pen.lineTo((x * CELL, y_top))
                pen.lineTo((x2 * CELL, y_top)); pen.lineTo((x2 * CELL, y_bot)); pen.closePath()
                x = x2
            else:
                x += 1
    return pen.glyph()

order = [".notdef", "space"]
cmap = {32: "space", 160: "space"}
glyph_objs = {}
adv = {}
empty = TTGlyphPen(None).glyph()
glyph_objs[".notdef"] = make_glyph(0, ["#####", "#...#", "#...#", "#...#", "#...#", "#...#", "#####"])
adv[".notdef"] = 6 * CELL
glyph_objs["space"] = empty
adv["space"] = 3 * CELL
for ch, (top, rows) in sorted(glyphs.items()):
    if ch == " ":
        continue
    # UI numbers are proportional. The narrow 1 has empty columns in its
    # five-cell source grid; those must not become extra gaps in amounts.
    if ch.isdecimal():
        ink_columns = [x for x in range(len(rows[0])) if any(row[x] == "#" for row in rows)]
        rows = [row[min(ink_columns):max(ink_columns) + 1] for row in rows]
    name = "uni%04X" % ord(ch)
    order.append(name)
    cmap[ord(ch)] = name
    glyph_objs[name] = make_glyph(top, rows)
    adv[name] = (max(len(r) for r in rows) + 1) * CELL

fb = FontBuilder(8 * CELL, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyph_objs)
fb.setupHorizontalMetrics({n: (adv[n], 0) for n in order})
fb.setupHorizontalHeader(ascent=8 * CELL, descent=-2 * CELL, lineGap=0)
fb.setupNameTable({"familyName": "PN Pixel", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=8 * CELL, sTypoDescender=-2 * CELL, sTypoLineGap=0, usWinAscent=8 * CELL, usWinDescent=2 * CELL, sxHeight=5 * CELL, sCapHeight=7 * CELL)
fb.setupPost()
fb.font.flavor = "woff"
out = ROOT / "src/assets/pn-pixel.woff"
out.parent.mkdir(parents=True, exist_ok=True)
fb.save(str(out))
print(f"wrote {out.relative_to(ROOT)} with {len(glyphs)} glyphs")

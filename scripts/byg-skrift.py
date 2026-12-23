#!/usr/bin/env python3
"""Makes statisk/skrift/lexend.woff2 from the full Lexend file: only the weights and letters the site uses.

    python3 -m venv /tmp/font && /tmp/font/bin/pip install --only-binary :all: fonttools==4.69.1 brotli==1.2.1
    /tmp/font/bin/python scripts/byg-skrift.py

Only needed when a page gets a new character; tests/nyt/site.test.mjs fails when a page uses one the font lacks.
"""
import os
import pathlib

os.environ["SOURCE_DATE_EPOCH"] = "0"  # the font's own timestamp, so the same input gives the same file

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs/nyt-design/f/lexend-latin-wght-normal.woff2"
TARGET = ROOT / "statisk/skrift/lexend.woff2"

# Every letter of the eight languages, also those no page uses today, so a new word never falls back to another font.
LETTERS = "ÆØÅæøåÄÖÜäöüßÀÂÇÈÉÊËÎÏÔŒÙÛàâçèéêëîïôœùûÿÁÍÑÓÚáíñóúÌÒìò"
SIGNS = "\u00a0¡¿«»“”„‘’‚–—…·°©−×"
WEIGHTS = (400, 700)

font = TTFont(SOURCE)
options = subset.Options()
options.layout_features = ["kern", "liga", "mark", "mkmk", "ccmp", "locl", "tnum"]
options.hinting = False
options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # keeps the copyright and the licence in the file
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=[ord(c) for c in set(map(chr, range(32, 127))) | set(LETTERS + SIGNS)])
subsetter.subset(font)
font = instancer.instantiateVariableFont(font, {"wght": WEIGHTS})
missing = [c for c in LETTERS + SIGNS if ord(c) not in font.getBestCmap()]
if missing:
    raise SystemExit(f"Lexend has no {' '.join(missing)}")
font.flavor = "woff2"
TARGET.parent.mkdir(parents=True, exist_ok=True)
font.save(TARGET, reorderTables=True)
print(f"{TARGET.relative_to(ROOT)}: {TARGET.stat().st_size} bytes, {len(font.getBestCmap())} characters")

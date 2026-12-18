#!/usr/bin/env python3
"""Build Lumen's small offline science-font subsets from pinned Google Fonts sources.

Requires Python 3.11+, fonttools, and brotli:
    python -m pip install fonttools brotli
    python scripts/build_science_fonts.py

The script downloads only from api.github.com. For an offline rebuild, pass
--source-dir containing the three upstream TTF files and two OFL.txt files.
No font is fetched during the web app's build or runtime.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import tempfile
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "fonts"
PIN = "f8656d9819bfc7754f09a597410c58825a5efcfc"
API = "https://api.github.com/repos/google/fonts/contents"
FONTS = {
    "NotoSans-Variable.ttf": "ofl/notosans/NotoSans%5Bwdth,wght%5D.ttf",
    "NotoSansMath-Regular.ttf": "ofl/notosansmath/NotoSansMath-Regular.ttf",
}
LICENSES = {
    "NotoSans-OFL.txt": "ofl/notosans/OFL.txt",
    "NotoSansMath-OFL.txt": "ofl/notosansmath/OFL.txt",
}


def download(relative: str, destination: Path) -> None:
    request = urllib.request.Request(
        f"{API}/{relative}?ref={PIN}",
        headers={"Accept": "application/vnd.github.raw", "User-Agent": "Lumen-font-builder"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        destination.write_bytes(response.read())


def source_characters() -> set[int]:
    """Include every non-ASCII character currently shipped in UI/source data."""
    characters = {0x2192}  # Guard the equation arrow even if notation changes.
    for pattern in ("*.ts", "*.tsx", "*.css", "*.json"):
        for path in (ROOT / "src").rglob(pattern):
            characters.update(ord(char) for char in path.read_text(encoding="utf-8") if ord(char) > 127)
    return characters


def make_subset(source: Path, destination: Path, codepoints: set[int], variable: bool = False) -> None:
    font = TTFont(source)
    cmap = font.getBestCmap() or {}
    supported = sorted(char for char in codepoints if char in cmap)
    if not supported:
        raise RuntimeError(f"No requested characters are supported by {source.name}")
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    options.notdef_outline = True
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=supported)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(destination)
    check = TTFont(destination).getBestCmap() or {}
    missing = set(supported) - set(check)
    if missing:
        raise RuntimeError(f"Subset verification failed for {destination.name}: {sorted(missing)}")
    print(f"{destination.relative_to(ROOT)}: {len(supported)} characters, {destination.stat().st_size:,} bytes")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Offline directory containing upstream TTF/OFL files")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    characters = source_characters()

    with tempfile.TemporaryDirectory(prefix="lumen-fonts-") as temporary:
        cache = args.source_dir or Path(temporary)
        if args.source_dir:
            cache.mkdir(parents=True, exist_ok=True)
        for filename, relative in {**FONTS, **LICENSES}.items():
            path = cache / filename
            if not path.exists():
                download(relative, path)

        # ASCII stays in the math face so equations have one consistent base style.
        make_subset(cache / "NotoSansMath-Regular.ttf", OUT / "lumen-science-math.woff2", characters | set(range(0x20, 0x7F)))
        make_subset(cache / "NotoSans-Variable.ttf", OUT / "lumen-science-text.woff2", characters, variable=True)
        for filename in LICENSES:
            (OUT / filename).write_bytes((cache / filename).read_bytes())

    math_cmap = TTFont(OUT / "lumen-science-math.woff2").getBestCmap() or {}
    text_cmap = TTFont(OUT / "lumen-science-text.woff2").getBestCmap() or {}
    for char in (0x2192, 0x2261):
        assert char in math_cmap, f"U+{char:04X} missing from math subset"
    for char in (0x207B, 0x2080, 0x2082, 0x2084, 0x0394, 0x03BE):
        assert char in text_cmap, f"U+{char:04X} missing from text subset"
    print("Verified: arrow, triple bond, subscript four, superscript minus, subscripts, Greek Delta, and Greek xi.")


if __name__ == "__main__":
    main()

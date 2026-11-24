"""Render synthetic homework worksheets to PNG for the photographed entry route (C4).

The homework-helper held-out harness uploads a picture of each case's
worksheet through the same route a learner's photograph takes. This renders
that picture: printed-style text on a white page. Synthetic text only.

It is a clean rendered page, not a camera photograph: no handwriting, skew,
shadow or glare. Those conditions are covered by the homework OCR fixtures
(ml/evals/homework_ocr) and by device capture, which this harness does not
reach.

Usage (the harness calls it; it reads a JSON list on stdin):

    echo '[{"id": "case-1", "text": "1. What is 8 + 9?"}]' | \
        python render_worksheet.py --out-dir /tmp/worksheets

Prints a JSON object {id: file name} on stdout.
"""

from __future__ import annotations

import argparse
import json
import sys
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PAGE_WIDTH = 1000
MARGIN = 60
FONT_SIZE = 30
LINE_HEIGHT = 44
WRAP_COLUMNS = 54


def render(text: str) -> Image.Image:
    font = ImageFont.load_default(size=FONT_SIZE)
    lines: list[str] = []
    for raw in text.split("\n"):
        wrapped = textwrap.wrap(raw, width=WRAP_COLUMNS) or [""]
        lines.extend(wrapped)
    height = MARGIN * 2 + LINE_HEIGHT * max(1, len(lines))
    image = Image.new("RGB", (PAGE_WIDTH, height), "white")
    draw = ImageDraw.Draw(image)
    for index, line in enumerate(lines):
        draw.text((MARGIN, MARGIN + index * LINE_HEIGHT), line, fill="black", font=font)
    return image


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    jobs = json.load(sys.stdin)
    written: dict[str, str] = {}
    for index, job in enumerate(jobs):
        name = f"worksheet-{index:04d}.png"
        render(str(job["text"])).save(out_dir / name, format="PNG", optimize=True)
        written[str(job["id"])] = name
    json.dump(written, sys.stdout)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

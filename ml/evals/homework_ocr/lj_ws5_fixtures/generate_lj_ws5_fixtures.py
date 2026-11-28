"""Generate deterministic LJ WS5 synthetic homework OCR extension fixtures.

Extends ml/evals/homework_ocr/ without modifying the pinned model-stack-2026-11
SHA manifest. Covers the gaps flagged in the 2026-11-28 learner-journeys review:
  - multi-problem full-page worksheet (6 numbered problems),
  - rotated mobile photos (90 deg clockwise and 180 deg inverted),
  - synthetic Spanish handwritten worksheet,
  - deterministic minimal ISO-BMFF HEIC container fixture (ftypheic magic bytes)
    for testing HEIC upload / conversion rejection or transcoding paths.

Strictly 100% synthetic — zero real learner homework, zero learner PII.

Usage:
    python ml/evals/homework_ocr/lj_ws5_fixtures/generate_lj_ws5_fixtures.py
    python ml/evals/homework_ocr/lj_ws5_fixtures/generate_lj_ws5_fixtures.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import struct
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = OUT_DIR / "manifest.json"


def _font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.load_default(size=size)


def _save_png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _render_worksheet(title: str, lines: list[str], *, hand_jitter: bool = False) -> Image.Image:
    img = Image.new("RGB", (900, 1100), color=(252, 250, 244))
    draw = ImageDraw.Draw(img)
    # Faint ruled lines
    for y in range(130, 1040, 42):
        draw.line([(48, y), (852, y)], fill=(224, 232, 242), width=1)
    draw.text((54, 48), title, fill=(25, 32, 48), font=_font(28))
    y = 138
    for idx, line in enumerate(lines):
        dx = ((idx * 7) % 9) - 4 if hand_jitter else 0
        dy = ((idx * 5) % 5) - 2 if hand_jitter else 0
        ink = (36, 54, 118) if hand_jitter else (24, 28, 36)
        draw.text((62 + dx, y + dy), line, fill=ink, font=_font(22))
        y += 84
    return img


def _minimal_heic_container() -> bytes:
    """Create a minimal deterministic ISO-BMFF container with ftypheic brand header."""
    major_brand = b"heic"
    minor_version = struct.pack(">I", 0)
    compat = b"mif1heic"
    ftyp_payload = major_brand + minor_version + compat
    ftyp_box = struct.pack(">I", 8 + len(ftyp_payload)) + b"ftyp" + ftyp_payload

    # Minimal meta box so container parsers recognize ISO-BMFF structure
    meta_payload = b"\x00\x00\x00\x00"  # version/flags
    meta_box = struct.pack(">I", 8 + len(meta_payload)) + b"meta" + meta_payload
    return ftyp_box + meta_box


def build_fixtures() -> list[tuple[str, bytes, dict[str, Any]]]:
    multi_img = _render_worksheet(
        "Grade 5 Math Review — Practice Page A",
        [
            "1. Compute: 3/4 + 1/8 = ?",
            "2. Multiply: 27 x 14 = ?",
            "3. Divide: 432 / 12 = ?",
            "4. Find the area of a 9 m by 6 m garden.",
            "5. Round 4.678 to the nearest hundredth.",
            "6. Write an equivalent fraction for 6/9.",
        ],
    )
    rot90_base = _render_worksheet(
        "Grade 6 Algebra Check",
        [
            "1. Solve for x: 3x + 7 = 22",
            "2. Evaluate 2n - 5 when n = 9.",
            "3. Write an inequality for: at least 12 books.",
        ],
    )
    rot90_img = rot90_base.rotate(-90, expand=True)

    rot180_base = _render_worksheet(
        "Science Reading Check",
        [
            "1. What role do decomposers play in a forest food web?",
            "2. Give one example of a producer from the diagram.",
        ],
    )
    rot180_img = rot180_base.rotate(180, expand=True)

    es_hand_img = _render_worksheet(
        "Tarea de Matematicas — Grado 4",
        [
            "1. Suma las fracciones: 2/5 + 1/5 = ?",
            "2. Una caja tiene 6 filas de 8 lapices. Cuantos hay?",
            "3. Resuelve: 45 - 19 = ?",
        ],
        hand_jitter=True,
    )

    heic_bytes = _minimal_heic_container()

    raw_items: list[tuple[str, bytes, dict[str, Any]]] = [
        (
            "syn-ws5-multi-problem-01.png",
            _save_png(multi_img),
            {
                "id": "syn-ws5-multi-problem-01",
                "image": "syn-ws5-multi-problem-01.png",
                "mime": "image/png",
                "category": "multi_problem_page",
                "locale": "en",
                "rotation_degrees": 0,
                "dataOrigin": "synthetic",
                "expected_problems": [
                    "1. Compute: 3/4 + 1/8 = ?",
                    "2. Multiply: 27 x 14 = ?",
                    "3. Divide: 432 / 12 = ?",
                    "4. Find the area of a 9 m by 6 m garden.",
                    "5. Round 4.678 to the nearest hundredth.",
                    "6. Write an equivalent fraction for 6/9.",
                ],
                "expected_outcome": "read_accurately",
                "expected_needs_confirmation": False,
            },
        ),
        (
            "syn-ws5-rotated-90-01.png",
            _save_png(rot90_img),
            {
                "id": "syn-ws5-rotated-90-01",
                "image": "syn-ws5-rotated-90-01.png",
                "mime": "image/png",
                "category": "rotated_photo",
                "locale": "en",
                "rotation_degrees": 90,
                "dataOrigin": "synthetic",
                "expected_problems": [
                    "1. Solve for x: 3x + 7 = 22",
                    "2. Evaluate 2n - 5 when n = 9.",
                    "3. Write an inequality for: at least 12 books.",
                ],
                "expected_outcome": "read_accurately",
                "expected_needs_confirmation": True,
            },
        ),
        (
            "syn-ws5-rotated-180-01.png",
            _save_png(rot180_img),
            {
                "id": "syn-ws5-rotated-180-01",
                "image": "syn-ws5-rotated-180-01.png",
                "mime": "image/png",
                "category": "rotated_photo",
                "locale": "en",
                "rotation_degrees": 180,
                "dataOrigin": "synthetic",
                "expected_problems": [
                    "1. What role do decomposers play in a forest food web?",
                    "2. Give one example of a producer from the diagram.",
                ],
                "expected_outcome": "read_accurately",
                "expected_needs_confirmation": True,
            },
        ),
        (
            "syn-ws5-handwriting-es-01.png",
            _save_png(es_hand_img),
            {
                "id": "syn-ws5-handwriting-es-01",
                "image": "syn-ws5-handwriting-es-01.png",
                "mime": "image/png",
                "category": "handwriting_spanish",
                "locale": "es",
                "rotation_degrees": 0,
                "dataOrigin": "synthetic",
                "expected_problems": [
                    "1. Suma las fracciones: 2/5 + 1/5 = ?",
                    "2. Una caja tiene 6 filas de 8 lapices. Cuantos hay?",
                    "3. Resuelve: 45 - 19 = ?",
                ],
                "expected_outcome": "read_accurately",
                "expected_needs_confirmation": True,
            },
        ),
        (
            "syn-ws5-heic-container-01.heic",
            heic_bytes,
            {
                "id": "syn-ws5-heic-container-01",
                "image": "syn-ws5-heic-container-01.heic",
                "mime": "image/heic",
                "category": "heic_container_probe",
                "locale": "en",
                "rotation_degrees": 0,
                "dataOrigin": "synthetic",
                "expected_problems": [],
                "expected_outcome": "transcode_or_honest_unsupported_heic",
                "expected_needs_confirmation": True,
                "container_brand": "heic",
            },
        ),
    ]

    result: list[tuple[str, bytes, dict[str, Any]]] = []
    for fname, content, meta in raw_items:
        meta["sha256"] = hashlib.sha256(content).hexdigest()
        result.append((fname, content, meta))
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate or verify LJ WS5 synthetic OCR fixtures.")
    parser.add_argument("--check", action="store_true", help="Verify fixtures match manifest without writing.")
    args = parser.parse_args(argv)

    fixtures = build_fixtures()
    manifest = [meta for _, _, meta in fixtures]
    manifest_text = json.dumps(manifest, indent=2) + "\n"

    if args.check:
        if not MANIFEST_PATH.exists() or MANIFEST_PATH.read_text(encoding="utf-8") != manifest_text:
            print("FAIL: manifest.json is missing or out of date", file=sys.stderr)
            return 1
        for fname, _content, meta in fixtures:
            path = OUT_DIR / fname
            if not path.exists():
                print(f"FAIL: missing fixture {fname}", file=sys.stderr)
                return 1
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest != meta["sha256"]:
                print(f"FAIL: sha256 mismatch for {fname}", file=sys.stderr)
                return 1
        print(f"OK: verified {len(fixtures)} LJ WS5 synthetic OCR fixtures")
        return 0

    for fname, content, _ in fixtures:
        (OUT_DIR / fname).write_bytes(content)
    MANIFEST_PATH.write_text(manifest_text, encoding="utf-8")
    print(f"Generated {len(fixtures)} LJ WS5 synthetic OCR fixtures in {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

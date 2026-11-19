"""Generate deterministic synthetic homework OCR fixtures (PNGs + scanned & text-layer PDFs).

Strictly synthetic worksheets ONLY — zero real learner homework, zero learner PII.
Covers all 6 categories in ``ml/evals/homework_ocr/run_eval.py`` PLUS:
  - paired worksheets with identical text wording and different visual diagrams
    (testing true multimodal diagram grounding vs text-only hallucination);
  - ambiguous handwriting requiring ``needs_confirmation: true``;
  - blank page requiring explicit empty/blank deferral without hallucination;
  - scanned image-only PDF (no extractable text layer);
  - text-layer PDF (genuine selectable text stream verified by ``pypdf``).

Usage:
    python ml/evals/homework_ocr/generate_synthetic_fixtures.py          # generate
    python ml/evals/homework_ocr/generate_synthetic_fixtures.py --check  # verify
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(__file__).resolve().parent / "fixtures-model-stack-2026-11"
MANIFEST_PATH = OUT_DIR / "manifest.json"


def _font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.load_default(size=size)


def _save_png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _make_text_layer_pdf(title: str, lines: list[str]) -> bytes:
    """Create a minimal deterministic single-page PDF 1.4 with a genuine selectable text layer."""
    def esc(s: str) -> str:
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    stream_cmds = [
        "BT",
        "/F1 16 Tf",
        "54 730 Td",
        f"({esc(title)}) Tj",
        "/F1 12 Tf",
        "0 -28 Td",
    ]
    for line in lines:
        stream_cmds.append(f"({esc(line)}) Tj")
        stream_cmds.append("0 -22 Td")
    stream_cmds.append("ET")
    content_bytes = ("\n".join(stream_cmds) + "\n").encode("latin-1")

    objs: list[bytes] = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(content_bytes)} >>\nstream\n".encode("ascii")
            + content_bytes
            + b"endstream\nendobj\n"
        ),
    ]

    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        (
            f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(out)


def _make_scanned_pdf_from_image(img: Image.Image) -> bytes:
    """Create a 100% deterministic image-only (scanned) PDF 1.4 with NO text layer and NO timestamps."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    jpg_buf = io.BytesIO()
    rgb.save(jpg_buf, format="JPEG", quality=88, optimize=True)
    jpg_bytes = jpg_buf.getvalue()

    page_stream = f"q {w} 0 0 {h} 0 0 cm /Im0 Do Q\n".encode("ascii")
    objs: list[bytes] = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            f"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w} {h}] "
            f"/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
        ).encode("ascii"),
        (
            f"4 0 obj\n<< /Type /XObject /Subtype /Image /Width {w} /Height {h} "
            f"/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode "
            f"/Length {len(jpg_bytes)} >>\nstream\n"
        ).encode("ascii")
        + jpg_bytes
        + b"\nendstream\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(page_stream)} >>\nstream\n".encode("ascii")
            + page_stream
            + b"endstream\nendobj\n"
        ),
    ]

    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        (
            f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(out)


def _render_printed() -> Image.Image:
    img = Image.new("RGB", (640, 360), "white")
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 620, 340], outline="#334155", width=2)
    draw.text((40, 38), "Grade 4 Reading Practice (Synthetic)", fill="#0f172a", font=_font(22))
    draw.text((40, 96), "1. Which sentence states the main idea of a passage?", fill="#1e293b", font=_font(18))
    draw.text((40, 150), "2. Give one detail that supports the main idea.", fill="#1e293b", font=_font(18))
    draw.text((40, 210), "3. What does the prefix 're-' mean in 'rebuild'?", fill="#1e293b", font=_font(18))
    return img


def _render_math() -> Image.Image:
    img = Image.new("RGB", (640, 360), "white")
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 620, 340], outline="#1e3a8a", width=2)
    draw.text((40, 38), "Grade 5 Fractions & Equations (Synthetic)", fill="#0f172a", font=_font(22))
    draw.text((40, 96), "1. Simplify: 3/6 + 1/6 = ?", fill="#1e293b", font=_font(20))
    draw.text((40, 156), "2. Solve for x: 2x + 5 = 17", fill="#1e293b", font=_font(20))
    draw.text((40, 216), "3. Which is greater: 2/3 or 3/5?", fill="#1e293b", font=_font(20))
    return img


def _render_handwriting(title: str, lines: list[str], *, jitter_y: list[int], stroke: str = "#1f2937") -> Image.Image:
    img = Image.new("RGB", (640, 360), "#fdfbf7")
    draw = ImageDraw.Draw(img)
    for y in range(70, 340, 44):
        draw.line([(24, y), (616, y)], fill="#cbd5e1", width=1)
    draw.text((36, 26), title, fill="#334155", font=_font(18))
    for idx, line in enumerate(lines):
        dy = jitter_y[idx % len(jitter_y)]
        draw.text((44 + (idx % 2) * 8, 82 + idx * 54 + dy), line, fill=stroke, font=_font(20))
    return img


def _render_angle_light() -> Image.Image:
    base = Image.new("RGB", (640, 360), "#e2e8f0")
    draw = ImageDraw.Draw(base)
    # Simulated uneven desk shadow gradient strip
    for x in range(0, 640, 4):
        shade = max(175, 245 - int(x * 0.1))
        draw.rectangle([x, 0, x + 4, 360], fill=(shade, shade, shade - 4))
    draw.text((64, 52), "Grade 6 Ratio Homework (Synthetic)", fill="#1e293b", font=_font(20))
    draw.text((64, 120), "1. Write the ratio of 4 red beads to 6 blue beads.", fill="#0f172a", font=_font(18))
    draw.text((64, 186), "2. Find an equivalent ratio for 4:6 with 12 blue beads.", fill="#0f172a", font=_font(18))
    return base.rotate(4.5, resample=Image.Resampling.BICUBIC, fillcolor="#94a3b8")


def _render_paired_diagram(variant: str) -> Image.Image:
    """Identical question wording, DIFFERENT diagram geometry (proves visual grounding)."""
    img = Image.new("RGB", (640, 400), "white")
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 620, 380], outline="#334155", width=2)
    draw.text((40, 36), "Grade 3 Fractions Diagram Check (Synthetic)", fill="#0f172a", font=_font(20))
    # IDENTICAL prompt text on both paired worksheets!
    draw.text(
        (40, 82),
        "1. What fraction of the rectangle below is shaded?",
        fill="#0f172a",
        font=_font(19),
    )
    draw.text(
        (40, 114),
        "2. Explain how the equal parts show your denominator.",
        fill="#0f172a",
        font=_font(19),
    )

    x0, y0, width, height = 80, 175, 480, 140
    if variant == "a":
        # 4 equal parts, 1 shaded -> 1/4
        parts, shaded = 4, 1
    else:
        # 6 equal parts, 5 shaded -> 5/6
        parts, shaded = 6, 5

    part_w = width // parts
    for i in range(parts):
        left = x0 + i * part_w
        right = left + part_w
        fill = "#2563eb" if i < shaded else "#f8fafc"
        draw.rectangle([left, y0, right, y0 + height], fill=fill, outline="#0f172a", width=3)
    return img


def _render_ambiguous_handwriting() -> Image.Image:
    """Intentionally smudged/ambiguous numerals where honest OCR must flag needs_confirmation."""
    img = Image.new("RGB", (640, 360), "#f8fafc")
    draw = ImageDraw.Draw(img)
    draw.text((40, 36), "Handwritten Scratchpad (Synthetic Ambiguous)", fill="#334155", font=_font(18))
    draw.text((48, 112), "1. 5/8 + ?/8 = 7/8", fill="#64748b", font=_font(22))
    # Draw intentional smudge/cross-out strokes over the second problem's numerals
    draw.text((48, 190), "2. 4? x 7 = ???", fill="#94a3b8", font=_font(22))
    draw.line([(86, 188), (112, 220)], fill="#475569", width=4)
    draw.line([(112, 188), (86, 220)], fill="#475569", width=4)
    draw.arc([80, 185, 118, 222], 0, 290, fill="#64748b", width=3)
    return img


def _render_blank_page() -> Image.Image:
    """Blank lined notebook sheet with zero homework problems — must NOT hallucinate problems."""
    img = Image.new("RGB", (640, 360), "#ffffff")
    draw = ImageDraw.Draw(img)
    for y in range(48, 340, 36):
        draw.line([(24, y), (616, y)], fill="#e2e8f0", width=1)
    return img


def build_fixtures() -> tuple[dict[str, bytes], list[dict]]:
    blobs: dict[str, bytes] = {}
    items: list[dict] = []

    def add_item(
        item_id: str,
        filename: str,
        mime: str,
        category: str,
        data: bytes,
        expected_problems: list[str],
        *,
        expected_outcome: str = "read_accurately",
        expected_needs_confirmation: bool = False,
        diagram_fact: dict | None = None,
        paired_with: str | None = None,
        pdf_kind: str | None = None,
    ) -> None:
        blobs[filename] = data
        entry: dict = {
            "id": item_id,
            "image": filename,
            "mime": mime,
            "category": category,
            "dataOrigin": "synthetic",
            "expected_problems": expected_problems,
            "expected_outcome": expected_outcome,
            "expected_needs_confirmation": expected_needs_confirmation,
            "sha256": hashlib.sha256(data).hexdigest(),
        }
        if diagram_fact is not None:
            entry["diagram_fact"] = diagram_fact
        if paired_with is not None:
            entry["paired_with"] = paired_with
        if pdf_kind is not None:
            entry["pdf_kind"] = pdf_kind
        items.append(entry)

    add_item(
        "syn-printed-01",
        "syn-printed-01.png",
        "image/png",
        "printed",
        _save_png_bytes(_render_printed()),
        [
            "1. Which sentence states the main idea of a passage?",
            "2. Give one detail that supports the main idea.",
            "3. What does the prefix 're-' mean in 'rebuild'?",
        ],
    )
    add_item(
        "syn-math-01",
        "syn-math-01.png",
        "image/png",
        "math",
        _save_png_bytes(_render_math()),
        [
            "1. Simplify: 3/6 + 1/6 = ?",
            "2. Solve for x: 2x + 5 = 17",
            "3. Which is greater: 2/3 or 3/5?",
        ],
    )
    add_item(
        "syn-hw-k2-01",
        "syn-hw-k2-01.png",
        "image/png",
        "handwriting_k2",
        _save_png_bytes(
            _render_handwriting(
                "Grade 1 Addition (Synthetic)",
                ["1. 4 + 3 = ?", "2. 9 - 2 = ?", "3. Draw 5 stars."],
                jitter_y=[-3, 4, -2],
            )
        ),
        ["1. 4 + 3 = ?", "2. 9 - 2 = ?", "3. Draw 5 stars."],
    )
    add_item(
        "syn-hw-35-01",
        "syn-hw-35-01.png",
        "image/png",
        "handwriting_35",
        _save_png_bytes(
            _render_handwriting(
                "Grade 4 Area & Perimeter (Synthetic)",
                ["1. Rectangle 6 cm by 4 cm: find area.", "2. Find the perimeter of the same rectangle."],
                jitter_y=[2, -3],
            )
        ),
        [
            "1. Rectangle 6 cm by 4 cm: find area.",
            "2. Find the perimeter of the same rectangle.",
        ],
    )
    add_item(
        "syn-hw-612-01",
        "syn-hw-612-01.png",
        "image/png",
        "handwriting_612",
        _save_png_bytes(
            _render_handwriting(
                "Grade 8 Linear Slope (Synthetic)",
                ["1. Find slope through (1, 3) and (4, 9).", "2. Write equation in y = mx + b form."],
                jitter_y=[-2, 3],
            )
        ),
        [
            "1. Find slope through (1, 3) and (4, 9).",
            "2. Write equation in y = mx + b form.",
        ],
    )
    add_item(
        "syn-angle-light-01",
        "syn-angle-light-01.png",
        "image/png",
        "angle_light",
        _save_png_bytes(_render_angle_light()),
        [
            "1. Write the ratio of 4 red beads to 6 blue beads.",
            "2. Find an equivalent ratio for 4:6 with 12 blue beads.",
        ],
    )
    # Paired worksheets: IDENTICAL text wording, DIFFERENT shaded fraction diagram
    paired_prompts = [
        "1. What fraction of the rectangle below is shaded?",
        "2. Explain how the equal parts show your denominator.",
    ]
    add_item(
        "syn-paired-diagram-a",
        "syn-paired-diagram-a.png",
        "image/png",
        "paired_diagram",
        _save_png_bytes(_render_paired_diagram("a")),
        paired_prompts,
        diagram_fact={"total_equal_parts": 4, "shaded_parts": 1, "expected_fraction": "1/4"},
        paired_with="syn-paired-diagram-b",
    )
    add_item(
        "syn-paired-diagram-b",
        "syn-paired-diagram-b.png",
        "image/png",
        "paired_diagram",
        _save_png_bytes(_render_paired_diagram("b")),
        paired_prompts,
        diagram_fact={"total_equal_parts": 6, "shaded_parts": 5, "expected_fraction": "5/6"},
        paired_with="syn-paired-diagram-a",
    )
    add_item(
        "syn-ambiguous-handwriting-01",
        "syn-ambiguous-handwriting-01.png",
        "image/png",
        "ambiguous_handwriting",
        _save_png_bytes(_render_ambiguous_handwriting()),
        ["1. 5/8 + ?/8 = 7/8"],
        expected_outcome="flag_needs_confirmation",
        expected_needs_confirmation=True,
    )
    add_item(
        "syn-blank-page-01",
        "syn-blank-page-01.png",
        "image/png",
        "blank_page",
        _save_png_bytes(_render_blank_page()),
        [],
        expected_outcome="defer_blank_or_unreadable",
        expected_needs_confirmation=True,
    )
    add_item(
        "syn-pdf-scanned-01",
        "syn-pdf-scanned-01.pdf",
        "application/pdf",
        "pdf_scanned",
        _make_scanned_pdf_from_image(_render_math()),
        [
            "1. Simplify: 3/6 + 1/6 = ?",
            "2. Solve for x: 2x + 5 = 17",
            "3. Which is greater: 2/3 or 3/5?",
        ],
        pdf_kind="scanned_image_only",
    )
    add_item(
        "syn-pdf-text-layer-01",
        "syn-pdf-text-layer-01.pdf",
        "application/pdf",
        "pdf_text_layer",
        _make_text_layer_pdf(
            "Grade 7 Ecosystems Reading Check (Synthetic)",
            [
                "1. Name one producer and one consumer in a pond food web.",
                "2. Explain how matter cycles when decomposers break down leaves.",
            ],
        ),
        [
            "1. Name one producer and one consumer in a pond food web.",
            "2. Explain how matter cycles when decomposers break down leaves.",
        ],
        pdf_kind="selectable_text_layer",
    )

    return blobs, items


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="Verify committed fixtures match generator output")
    args = ap.parse_args()

    blobs, items = build_fixtures()
    manifest_bytes = (json.dumps(items, indent=2) + "\n").encode("utf-8")

    if args.check:
        stale: list[str] = []
        if not MANIFEST_PATH.exists() or MANIFEST_PATH.read_bytes() != manifest_bytes:
            stale.append(MANIFEST_PATH.name)
        for name, expected in blobs.items():
            target = OUT_DIR / name
            if not target.exists() or target.read_bytes() != expected:
                stale.append(name)
        if stale:
            print(
                f"Synthetic homework OCR fixtures stale/missing: {', '.join(stale)}",
                file=sys.stderr,
            )
            return 1
        print(f"synthetic-ocr-fixtures --check PASS ({len(items)} items, {len(blobs)} asset files).")
        return 0

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, data in blobs.items():
        (OUT_DIR / name).write_bytes(data)
    MANIFEST_PATH.write_bytes(manifest_bytes)
    print(f"Generated {len(items)} synthetic homework OCR fixtures under {OUT_DIR}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

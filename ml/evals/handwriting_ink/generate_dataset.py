#!/usr/bin/env python3
"""Generate deterministic synthetic handwriting & math-ink evaluation dataset (LJ WS7).

100% synthetic vector stroke sequences matching `aivo.handwriting-read/1`:
  {"strokes": [{"tool": "pen", "points": [{"x": ..., "y": ..., "t": ...}]}]}

Zero real student data. Deterministic across runs (`--check` verifies the committed
`dataset.json` matches the generator byte-for-byte).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path
from typing import Any

OUT_PATH = Path(__file__).resolve().parent / "dataset.json"

# Normalized 0..1 polyline glyphs for synthetic handwriting generation.
GLYPHS: dict[str, list[list[tuple[float, float]]]] = {
    "0": [[(0.5, 0.05), (0.85, 0.25), (0.85, 0.75), (0.5, 0.95), (0.15, 0.75), (0.15, 0.25), (0.5, 0.05)]],
    "1": [[(0.35, 0.2), (0.55, 0.05), (0.55, 0.95)]],
    "2": [[(0.15, 0.25), (0.45, 0.05), (0.85, 0.22), (0.8, 0.45), (0.15, 0.95), (0.9, 0.95)]],
    "3": [[(0.18, 0.15), (0.78, 0.12), (0.82, 0.35), (0.42, 0.48), (0.84, 0.65), (0.78, 0.92), (0.18, 0.88)]],
    "4": [[(0.68, 0.95), (0.68, 0.08), (0.15, 0.62), (0.9, 0.62)]],
    "5": [[(0.82, 0.1), (0.2, 0.1), (0.18, 0.45), (0.76, 0.48), (0.84, 0.75), (0.55, 0.95), (0.16, 0.88)]],
    "6": [[(0.75, 0.12), (0.35, 0.18), (0.15, 0.55), (0.25, 0.92), (0.76, 0.9), (0.82, 0.6), (0.2, 0.56)]],
    "7": [[(0.15, 0.1), (0.88, 0.1), (0.4, 0.95)]],
    "8": [[(0.5, 0.48), (0.2, 0.28), (0.5, 0.08), (0.8, 0.28), (0.5, 0.48), (0.18, 0.72), (0.5, 0.94), (0.82, 0.72), (0.5, 0.48)]],
    "9": [[(0.8, 0.32), (0.5, 0.08), (0.18, 0.28), (0.24, 0.52), (0.78, 0.48), (0.8, 0.32), (0.75, 0.95)]],
    "+": [[(0.5, 0.2), (0.5, 0.8)], [(0.2, 0.5), (0.8, 0.5)]],
    "-": [[(0.18, 0.5), (0.82, 0.5)]],
    "=": [[(0.18, 0.38), (0.82, 0.38)], [(0.18, 0.64), (0.82, 0.64)]],
    "/": [[(0.82, 0.1), (0.18, 0.9)]],
    "x": [[(0.2, 0.25), (0.8, 0.85)], [(0.8, 0.25), (0.2, 0.85)]],
    "y": [[(0.2, 0.25), (0.52, 0.62)], [(0.82, 0.25), (0.35, 0.95)]],
    "a": [[(0.78, 0.4), (0.45, 0.32), (0.18, 0.55), (0.45, 0.88), (0.78, 0.72), (0.78, 0.36), (0.84, 0.9)]],
    "b": [[(0.2, 0.08), (0.2, 0.92)], [(0.2, 0.5), (0.75, 0.46), (0.8, 0.75), (0.2, 0.88)]],
    "c": [[(0.8, 0.36), (0.42, 0.3), (0.18, 0.58), (0.45, 0.88), (0.82, 0.82)]],
    "d": [[(0.78, 0.08), (0.78, 0.92)], [(0.78, 0.52), (0.25, 0.46), (0.2, 0.76), (0.78, 0.88)]],
    "e": [[(0.2, 0.6), (0.82, 0.58), (0.76, 0.36), (0.42, 0.32), (0.18, 0.6), (0.45, 0.88), (0.82, 0.84)]],
    "g": [[(0.76, 0.38), (0.4, 0.34), (0.2, 0.58), (0.45, 0.8), (0.76, 0.72), (0.76, 0.38), (0.74, 0.98), (0.32, 0.98)]],
    "h": [[(0.2, 0.08), (0.2, 0.92)], [(0.2, 0.52), (0.58, 0.4), (0.78, 0.58), (0.78, 0.92)]],
    "i": [[(0.5, 0.38), (0.5, 0.9)], [(0.48, 0.16), (0.52, 0.18)]],
    "l": [[(0.48, 0.08), (0.48, 0.92)]],
    "m": [[(0.12, 0.9), (0.14, 0.38), (0.42, 0.44), (0.48, 0.9), (0.5, 0.44), (0.78, 0.42), (0.84, 0.9)]],
    "n": [[(0.2, 0.9), (0.22, 0.38), (0.68, 0.42), (0.78, 0.9)]],
    "o": [[(0.5, 0.34), (0.82, 0.55), (0.5, 0.88), (0.18, 0.58), (0.5, 0.34)]],
    "p": [[(0.22, 0.36), (0.22, 0.98)], [(0.22, 0.44), (0.76, 0.42), (0.8, 0.7), (0.22, 0.78)]],
    "r": [[(0.24, 0.9), (0.24, 0.38), (0.58, 0.38), (0.78, 0.48)]],
    "s": [[(0.78, 0.36), (0.35, 0.34), (0.22, 0.52), (0.76, 0.66), (0.76, 0.84), (0.2, 0.88)]],
    "t": [[(0.48, 0.12), (0.48, 0.9)], [(0.2, 0.38), (0.78, 0.38)]],
    "u": [[(0.2, 0.38), (0.24, 0.84), (0.64, 0.86), (0.78, 0.38), (0.8, 0.9)]],
    "v": [[(0.18, 0.38), (0.5, 0.88), (0.82, 0.38)]],
    "w": [[(0.12, 0.38), (0.32, 0.88), (0.5, 0.5), (0.68, 0.88), (0.88, 0.38)]],
    "z": [[(0.2, 0.38), (0.8, 0.38), (0.2, 0.88), (0.82, 0.88)]],
    "á": [[(0.78, 0.4), (0.45, 0.32), (0.18, 0.55), (0.45, 0.88), (0.78, 0.72), (0.78, 0.36), (0.84, 0.9)], [(0.42, 0.18), (0.66, 0.06)]],
    "ó": [[(0.5, 0.34), (0.82, 0.55), (0.5, 0.88), (0.18, 0.58), (0.5, 0.34)], [(0.42, 0.18), (0.66, 0.06)]],
    "ñ": [[(0.2, 0.9), (0.22, 0.38), (0.68, 0.42), (0.78, 0.9)], [(0.24, 0.16), (0.46, 0.1), (0.62, 0.18), (0.78, 0.12)]],
}

CASES: list[dict[str, Any]] = [
    # K-2 digits & tracing (en + es)
    {"id": "hw-k2-01", "ageBand": "k2", "locale": "en", "subject": "math", "itemType": "digit", "expectedText": "4", "jitter": 3.5, "tool": "pen"},
    {"id": "hw-k2-02", "ageBand": "k2", "locale": "en", "subject": "math", "itemType": "digit", "expectedText": "7", "jitter": 4.0, "tool": "pen"},
    {"id": "hw-k2-03", "ageBand": "k2", "locale": "es", "subject": "math", "itemType": "digit", "expectedText": "8", "jitter": 3.8, "tool": "pen"},
    {"id": "hw-k2-04", "ageBand": "k2", "locale": "en", "subject": "math", "itemType": "arithmetic", "expectedText": "3+2=5", "jitter": 3.2, "tool": "pen"},
    {"id": "hw-k2-05", "ageBand": "k2", "locale": "en", "subject": "ela", "itemType": "short_word", "expectedText": "cat", "jitter": 3.5, "tool": "pen"},
    {"id": "hw-k2-06", "ageBand": "k2", "locale": "es", "subject": "ela", "itemType": "short_word", "expectedText": "sol", "jitter": 3.4, "tool": "pen"},
    # 3-5 arithmetic, fractions, short words, diagram labels
    {"id": "hw-35-01", "ageBand": "3-5", "locale": "en", "subject": "math", "itemType": "arithmetic", "expectedText": "24+18=42", "jitter": 2.4, "tool": "pen"},
    {"id": "hw-35-02", "ageBand": "3-5", "locale": "en", "subject": "math", "itemType": "fraction", "expectedText": "3/4", "expectedLatex": "\\frac{3}{4}", "jitter": 2.5, "tool": "pen"},
    {"id": "hw-35-03", "ageBand": "3-5", "locale": "es", "subject": "math", "itemType": "fraction", "expectedText": "2/5", "expectedLatex": "\\frac{2}{5}", "jitter": 2.6, "tool": "pen"},
    {"id": "hw-35-04", "ageBand": "3-5", "locale": "en", "subject": "math", "itemType": "fraction", "expectedText": "1/2+1/4=3/4", "jitter": 2.3, "tool": "pen"},
    {"id": "hw-35-05", "ageBand": "3-5", "locale": "en", "subject": "science", "itemType": "diagram_label", "expectedText": "rain", "jitter": 2.2, "tool": "pen"},
    {"id": "hw-35-06", "ageBand": "3-5", "locale": "es", "subject": "science", "itemType": "diagram_label", "expectedText": "agua", "jitter": 2.2, "tool": "pen"},
    {"id": "hw-35-07", "ageBand": "3-5", "locale": "es", "subject": "ela", "itemType": "short_word", "expectedText": "niño", "jitter": 2.5, "tool": "pen"},
    # 6-8 algebra, negative/multi-step expressions, science/geo labels
    {"id": "hw-68-01", "ageBand": "6-8", "locale": "en", "subject": "math", "itemType": "algebra", "expectedText": "2x+3=11", "jitter": 1.8, "tool": "pen"},
    {"id": "hw-68-02", "ageBand": "6-8", "locale": "en", "subject": "math", "itemType": "algebra", "expectedText": "x=4", "jitter": 1.7, "tool": "pen"},
    {"id": "hw-68-03", "ageBand": "6-8", "locale": "es", "subject": "math", "itemType": "algebra", "expectedText": "3x-6=9", "jitter": 1.9, "tool": "pen"},
    {"id": "hw-68-04", "ageBand": "6-8", "locale": "en", "subject": "math", "itemType": "fraction", "expectedText": "5/8", "expectedLatex": "\\frac{5}{8}", "jitter": 1.8, "tool": "pen"},
    {"id": "hw-68-05", "ageBand": "6-8", "locale": "en", "subject": "science", "itemType": "diagram_label", "expectedText": "cell", "jitter": 1.7, "tool": "pen"},
    {"id": "hw-68-06", "ageBand": "6-8", "locale": "es", "subject": "geography", "itemType": "diagram_label", "expectedText": "mapa", "jitter": 1.9, "tool": "pen"},
    {"id": "hw-68-07", "ageBand": "6-8", "locale": "es", "subject": "ela", "itemType": "short_word", "expectedText": "razón", "jitter": 1.8, "tool": "pen"},
    # 9-12 linear equations, expressions, labels, Spanish accented terms
    {"id": "hw-912-01", "ageBand": "9-12", "locale": "en", "subject": "math", "itemType": "algebra", "expectedText": "y=2x+5", "jitter": 1.4, "tool": "pen"},
    {"id": "hw-912-02", "ageBand": "9-12", "locale": "en", "subject": "math", "itemType": "algebra", "expectedText": "4x-7=17", "jitter": 1.5, "tool": "pen"},
    {"id": "hw-912-03", "ageBand": "9-12", "locale": "es", "subject": "math", "itemType": "algebra", "expectedText": "y=3x-1", "jitter": 1.4, "tool": "pen"},
    {"id": "hw-912-04", "ageBand": "9-12", "locale": "en", "subject": "math", "itemType": "fraction", "expectedText": "7/12", "expectedLatex": "\\frac{7}{12}", "jitter": 1.4, "tool": "pen"},
    {"id": "hw-912-05", "ageBand": "9-12", "locale": "en", "subject": "science", "itemType": "diagram_label", "expectedText": "wave", "jitter": 1.3, "tool": "pen"},
    {"id": "hw-912-06", "ageBand": "9-12", "locale": "es", "subject": "science", "itemType": "diagram_label", "expectedText": "átomo", "jitter": 1.5, "tool": "pen"},
    {"id": "hw-912-07", "ageBand": "9-12", "locale": "en", "subject": "ela", "itemType": "short_word", "expectedText": "claim", "jitter": 1.4, "tool": "pen"},
    {"id": "hw-912-08", "ageBand": "9-12", "locale": "es", "subject": "ela", "itemType": "short_word", "expectedText": "tema", "jitter": 1.4, "tool": "pen"},
]


def _deterministic_noise(seed_key: str, idx: int, scale: float) -> float:
    digest = hashlib.sha256(f"{seed_key}:{idx}".encode()).digest()
    val = int.from_bytes(digest[:4], "big") / 0xFFFFFFFF
    return round((val * 2.0 - 1.0) * scale, 2)


def _interpolate_polyline(
    pts: list[tuple[float, float]],
    origin_x: float,
    origin_y: float,
    char_w: float,
    char_h: float,
    jitter: float,
    seed_key: str,
    t_start: int,
) -> tuple[list[dict[str, float | int]], int]:
    out: list[dict[str, float | int]] = []
    t = t_start
    idx = 0
    for seg_i in range(len(pts) - 1):
        x0, y0 = pts[seg_i]
        x1, y1 = pts[seg_i + 1]
        steps = 4
        for s in range(steps):
            frac = s / steps
            px = origin_x + (x0 + (x1 - x0) * frac) * char_w
            py = origin_y + (y0 + (y1 - y0) * frac) * char_h
            jx = _deterministic_noise(seed_key, idx * 2, jitter)
            jy = _deterministic_noise(seed_key, idx * 2 + 1, jitter)
            out.append({"x": round(px + jx, 2), "y": round(py + jy, 2), "t": t})
            t += 16
            idx += 1
    end_x, end_y = pts[-1]
    out.append(
        {
            "x": round(origin_x + end_x * char_w, 2),
            "y": round(origin_y + end_y * char_h, 2),
            "t": t,
        }
    )
    return out, t + 40


def render_text_to_strokes(case: dict[str, Any]) -> list[dict[str, Any]]:
    text = str(case["expectedText"]).lower()
    jitter = float(case["jitter"])
    tool = str(case["tool"])
    char_w = 42.0 if case["ageBand"] == "k2" else 34.0
    char_h = 68.0 if case["ageBand"] == "k2" else 54.0
    gap = 12.0
    cursor_x = 32.0
    baseline_y = 60.0
    t = 0
    strokes: list[dict[str, Any]] = []

    for ci, ch in enumerate(text):
        polylines = GLYPHS.get(ch)
        if not polylines:
            # Deterministic fallback loop for any unmapped symbol.
            polylines = [[(0.2, 0.2), (0.8, 0.2), (0.8, 0.8), (0.2, 0.8), (0.2, 0.2)]]
        for pi, poly in enumerate(polylines):
            seed_key = f"{case['id']}:{ci}:{pi}:{ch}"
            pts, t = _interpolate_polyline(
                poly,
                cursor_x,
                baseline_y + round(math.sin(ci) * 1.5, 2),
                char_w,
                char_h,
                jitter,
                seed_key,
                t,
            )
            strokes.append({"tool": tool, "points": pts})
        cursor_x += char_w + gap
    return strokes


def build_dataset() -> dict[str, Any]:
    cases_out: list[dict[str, Any]] = []
    for case in CASES:
        strokes = render_text_to_strokes(case)
        entry: dict[str, Any] = {
            "id": case["id"],
            "ageBand": case["ageBand"],
            "locale": case["locale"],
            "subject": case["subject"],
            "itemType": case["itemType"],
            "expectedText": case["expectedText"],
            "synthetic": True,
            "request": {
                "schema": "aivo.handwriting-read/1",
                "subject": case["subject"],
                "locale": case["locale"],
                "strokes": strokes,
            },
        }
        if "expectedLatex" in case:
            entry["expectedLatex"] = case["expectedLatex"]
        cases_out.append(entry)

    payload: dict[str, Any] = {
        "dataset": "lj-ws7-handwriting-ink-synthetic",
        "version": 1,
        "requestSchema": "aivo.handwriting-read/1",
        "syntheticOnly": True,
        "containsRealStudentData": False,
        "caseCount": len(cases_out),
        "cases": cases_out,
    }
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify committed dataset.json matches generator output")
    args = parser.parse_args(argv)

    rendered = json.dumps(build_dataset(), indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if not OUT_PATH.exists():
            print(f"Missing {OUT_PATH}", file=sys.stderr)
            return 1
        current = OUT_PATH.read_text(encoding="utf-8")
        if current != rendered:
            print(f"Drift detected in {OUT_PATH}; rerun generate_dataset.py", file=sys.stderr)
            return 1
        print(f"OK: {OUT_PATH.name} matches deterministic generator ({len(CASES)} synthetic cases)")
        return 0

    OUT_PATH.write_text(rendered, encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({len(CASES)} synthetic cases)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

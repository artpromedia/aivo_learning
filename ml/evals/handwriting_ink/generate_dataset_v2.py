#!/usr/bin/env python3
"""Synthetic handwriting evaluation set, version 2 (HW-L1-4).

Every case is generated here from a fixed specification. Nothing comes from a
learner, and nothing here can stand in for real children's handwriting (see
README.md, "What this set cannot show").

Two blocks:

* ``core``: at least 300 labelled cases across grade bands K-2, 3-5, 6-8 and
  9-12, in English and Spanish: digits, multi-digit arithmetic, inline and
  stacked fractions, mixed numbers, decimals, negatives, the symbols x, /
  and minus as printed, simple equations, and multi-line worked solutions.
  Each case also has a writer profile (young, left-hand slant, tremor, very
  large, very small, slow, typical) and a canvas class (phone with a finger,
  tablet with a pen, desktop with a mouse).
* ``false_credit``: 3,000 written answers that are wrong in the way a misread
  could make right: a confusable digit, a flipped fraction, a dropped sign, a
  moved decimal point. With no false credit on all of them, the 95% upper
  bound on the false-credit rate is just under 1 in 1,000, which is the bar
  proposed for Gate H2. A smaller set could not show it.

Labels per case: the written text and its normalised form; the written final
answer, the answer the step expects, and whether the written one is right;
for worked solutions, which lines follow, the first line that does not, and
the misconception code. Codes are reused from
``packages/scoring/src/subject-checkers.ts`` (added_denominators,
sign_error, reciprocal, place_value) until Devin's HW-DV1-4 catalogue lands; a
break no rule explains has no code.

The repository keeps only ``dataset_v2.manifest.json`` (counts and digests).
``--check`` regenerates both and fails on any drift. ``--write-labels`` and
``--write-requests`` write the labels and the reader requests
(``aivo.handwriting-read/1``, geometry and timing only, as the reader slot
sends them) for a qualification run.
"""

# ruff: noqa: RUF001 - the printed multiplication sign, minus sign and dashes are the point of this file.
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from collections.abc import Iterator
from fractions import Fraction
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from generate_dataset import GLYPHS as V1_GLYPHS  # noqa: E402
from typed_math import compare_typed_math, normalize_typed_math  # noqa: E402

MANIFEST_PATH = HERE / "dataset_v2.manifest.json"
DATASET_NAME = "aivo-handwriting-ink-synthetic"
VERSION = 2
REQUEST_SCHEMA = "aivo.handwriting-read/1"
FALSE_CREDIT_CASES = 3000

AGE_BANDS = ("k2", "3-5", "6-8", "9-12")
LOCALES = ("en", "es")
WRITER_PROFILES = ("typical", "young", "left_slant", "tremor", "large", "small", "slow")
CANVAS_CLASSES = ("phone_finger", "tablet_pen", "desktop_mouse")
MISCONCEPTION_CODES = ("added_denominators", "sign_error", "reciprocal", "place_value")

GLYPHS: dict[str, list[list[tuple[float, float]]]] = dict(V1_GLYPHS)
GLYPHS.update(
    {
        "(": [[(0.62, 0.05), (0.36, 0.3), (0.3, 0.5), (0.36, 0.7), (0.62, 0.95)]],
        ")": [[(0.38, 0.05), (0.64, 0.3), (0.7, 0.5), (0.64, 0.7), (0.38, 0.95)]],
        ".": [[(0.48, 0.88), (0.53, 0.92)]],
        ",": [[(0.52, 0.86), (0.44, 1.06)]],
        "×": [[(0.28, 0.36), (0.72, 0.8)], [(0.72, 0.36), (0.28, 0.8)]],
        "÷": [[(0.18, 0.56), (0.82, 0.56)], [(0.48, 0.3), (0.53, 0.33)], [(0.48, 0.79), (0.53, 0.82)]],
        "−": [[(0.18, 0.52), (0.82, 0.52)]],
        "%": [[(0.8, 0.1), (0.2, 0.9)], [(0.27, 0.14), (0.34, 0.27), (0.2, 0.3), (0.27, 0.14)], [(0.73, 0.7), (0.8, 0.84), (0.66, 0.86), (0.73, 0.7)]],
    }
)
NARROW = {".": 0.4, ",": 0.4, "(": 0.55, ")": 0.55, "1": 0.7}

# Canvas classes: width in CSS pixels, segments sampled per glyph edge, ms per sample, jitter factor.
CANVAS = {
    "phone_finger": {"width": 390.0, "steps": 3, "dt": 16, "jitter": 1.35, "tool": "pen", "round": False},
    "tablet_pen": {"width": 834.0, "steps": 8, "dt": 4, "jitter": 0.7, "tool": "pen", "round": False},
    "desktop_mouse": {"width": 1440.0, "steps": 5, "dt": 8, "jitter": 0.5, "tool": "pen", "round": True},
}
BAND_SIZE = {"k2": (44.0, 70.0, 3.4), "3-5": (36.0, 56.0, 2.5), "6-8": (32.0, 50.0, 1.9), "9-12": (30.0, 46.0, 1.5)}
PROFILE = {
    "typical": {"scale": 1.0, "jitter": 1.0, "wobble": 1.5, "shear": 0.0, "tremor": 0.0, "slow": 1},
    "young": {"scale": 1.35, "jitter": 1.8, "wobble": 6.0, "shear": 0.0, "tremor": 0.0, "slow": 2},
    "left_slant": {"scale": 1.0, "jitter": 1.1, "wobble": 1.5, "shear": -0.28, "tremor": 0.0, "slow": 1},
    "tremor": {"scale": 1.05, "jitter": 1.5, "wobble": 2.5, "shear": 0.0, "tremor": 2.6, "slow": 2},
    "large": {"scale": 1.8, "jitter": 1.2, "wobble": 2.0, "shear": 0.0, "tremor": 0.0, "slow": 1},
    "small": {"scale": 0.55, "jitter": 0.6, "wobble": 0.8, "shear": 0.0, "tremor": 0.0, "slow": 1},
    "slow": {"scale": 1.0, "jitter": 1.0, "wobble": 1.5, "shear": 0.0, "tremor": 0.0, "slow": 5},
}

# --------------------------------------------------------------------------
# Labels
# --------------------------------------------------------------------------


def normalized_text(text: str, locale: str) -> str:
    """The form exact match and CER compare: one line per line, printed
    symbols mapped to typed ones, a decimal comma read as a point in Spanish,
    and spaces kept only between two digits (so `1 1/2` is not `11/2`)."""
    lines = []
    for line in text.split("\n"):
        s = normalize_typed_math(line.lower())
        if locale == "es":
            s = re.sub(r"(\d),(\d)", r"\1.\2", s)
        s = re.sub(r"(?<=\d) (?=\d)", "\u0000", s)
        s = s.replace(" ", "").replace("\u0000", " ")
        lines.append(s)
    return "\n".join(lines)


def final_answer(text: str, locale: str) -> str:
    last = normalized_text(text, locale).split("\n")[-1]
    return last.split("=")[-1]


def localize(text: str, locale: str) -> str:
    """Spanish writers here use a decimal comma."""
    return re.sub(r"(\d)\.(\d)", r"\1,\2", text) if locale == "es" else text


def _answer_correct(written: str, expected: str, locale: str, variables: list[str]) -> bool:
    return (
        compare_typed_math(
            final_answer(written, locale), expected, variables=variables, allow_expressions=bool(variables)
        )
        == "equivalent"
    )


def _fmt(q: Fraction) -> str:
    return str(q.numerator) if q.denominator == 1 else f"{q.numerator}/{q.denominator}"


def _dec(x: Fraction) -> str:
    s = f"{float(x):.4f}".rstrip("0").rstrip(".")
    return s if s else "0"


# Answer items: (written, step expected or None when the written answer is right).
ITEMS: dict[str, dict[str, list[tuple[str, str | None]]]] = {
    "digit": {
        "k2": [(d, None) for d in "0123456789"] + [("10", None), ("12", None), ("15", None), ("20", None), ("7", "1"), ("3", "8")],
    },
    "multi_digit_arithmetic": {
        "k2": [("3+4=7", None), ("9-5=4", None), ("5+5=10", None), ("12+6=18", None), ("15-7=8", None), ("6+7=13", None), ("6+7=12", "13"), ("9-5=3", "4")],
        "3-5": [("47+38=85", None), ("62-27=35", None), ("305-128=177", None), ("250+175=425", None), ("99+1=100", None), ("1000-1=999", None), ("64+29=93", None), ("81-46=35", None), ("47+38=75", "85"), ("62-27=45", "35")],
        "6-8": [("1250+3750=5000", None), ("4006-1998=2008", None), ("725+275=1000", None), ("903-417=486", None), ("903-417=496", "486")],
    },
    "inline_fraction": {
        "3-5": [("3/4", None), ("2/5", None), ("5/8", None), ("9/10", None), ("1/3", None), ("2/8+3/8=5/8", None), ("1/2+1/4=3/4", None), ("3/5-1/5=2/5", None), ("2/8+3/8=5/16", "5/8"), ("3/4", "4/3")],
        "6-8": [("7/12", None), ("4/6", None), ("5/6-1/3=1/2", None), ("2/3+1/6=5/6", None), ("2/3+1/6=3/9", "5/6")],
    },
    "stacked_fraction": {
        "3-5": [("3/4", None), ("1/2", None), ("5/8", None), ("2/3", None), ("1/4+2/4=3/4", None), ("7/10-3/10=4/10", None), ("1/4+2/4=3/8", "3/4")],
        "6-8": [("11/12", None), ("3/8", None), ("1/2+1/3=5/6", None), ("1/2+1/3=2/5", "5/6"), ("6/5", "5/6")],
    },
    "mixed_number": {
        "3-5": [("1 1/2", None), ("2 3/4", None), ("3 1/3", None), ("1 1/2+1 1/4=2 3/4", None), ("7/4=1 3/4", None), ("7/4=1 4/3", "7/4")],
        "6-8": [("5 2/5", None), ("10 1/8", None), ("4 5/6", None), ("2 1/2+1 3/4=4 1/4", None), ("2 1/2+1 3/4=3 4/6", "17/4")],
    },
    "decimal": {
        "3-5": [("0.75", None), ("3.5", None), ("0.1", None), ("1.5+2.25=3.75", None), ("4.8-1.3=3.5", None), ("1.5+2.25=3.70", "3.75")],
        "6-8": [("12.25", None), ("0.05", None), ("10.01", None), ("6.4", None), ("2.50", None), ("0.4×3=1.2", None), ("0.4×3=12", "1.2")],
        "9-12": [("3.14", None), ("0.125", None), ("2.5×10=25", None), ("2.5×10=250", "25")],
    },
    "negative": {
        "6-8": [("-7", None), ("-12", None), ("-3+5=2", None), ("4-9=-5", None), ("−8", None), ("-0.5", None), ("4-9=5", "-5")],
        "9-12": [("-3/4", None), ("-2×3=-6", None), ("-15+4=-11", None), ("-2×3=6", "-6"), ("-15+4=11", "-11")],
    },
    "operator_symbols": {
        "3-5": [("6×7=42", None), ("56÷8=7", None), ("9−4=5", None), ("3×12=36", None), ("72÷9=8", None), ("15−8=7", None), ("7×8=56", None), ("7×8=54", "56"), ("56÷8=8", "7")],
        "6-8": [("8×0.5=4", None), ("1/2×4=2", None), ("100÷4=25", None), ("100÷4=20", "25")],
    },
    "equation": {
        "6-8": [("2x+3=11", None), ("x=4", None), ("3x-6=9", None), ("x/2=6", None), ("2y=10", None), ("x=5", "4")],
        "9-12": [("y=2x+5", None), ("4x-7=17", None), ("3(x-2)=12", None), ("5=x+1", None), ("x+x=2x", None), ("x=6", "7")],
    },
}
EQUATION_VARIABLES = ["x", "y"]


def _worked_cases() -> Iterator[dict[str, Any]]:
    """Multi-line worked solutions, built from parameters. Each yields lines,
    the step's expected answer, the first line that does not follow (or
    None) and the code (or None)."""
    # Like denominators: a/d + b/d.
    like = [(1, 2, 5), (2, 3, 8), (1, 4, 6), (3, 4, 10), (2, 5, 9), (1, 6, 12), (4, 3, 11), (2, 2, 7), (5, 2, 12), (3, 3, 10)]
    for a, b, d in like:
        right = _fmt(Fraction(a + b, d))
        yield {"band": "3-5", "lines": [f"{a}/{d}+{b}/{d}", f"={a + b}/{d}"], "expected": right, "break": None, "code": None}
        yield {"band": "3-5", "lines": [f"{a}/{d}+{b}/{d}", f"={a + b}/{2 * d}"], "expected": right, "break": 1, "code": "added_denominators"}
    # Unlike denominators: a/p + b/q through a common denominator.
    unlike = [(1, 2, 1, 3), (1, 3, 1, 4), (2, 3, 1, 6), (1, 2, 1, 5), (3, 4, 1, 8), (1, 4, 2, 3), (2, 5, 1, 10), (1, 6, 1, 3), (3, 5, 1, 4), (1, 2, 3, 8)]
    for a, p, b, q in unlike:
        common = p * q // math.gcd(p, q)
        na, nb = a * common // p, b * common // q
        right = _fmt(Fraction(a, p) + Fraction(b, q))
        yield {"band": "6-8", "lines": [f"{a}/{p}+{b}/{q}", f"={na}/{common}+{nb}/{common}", f"={na + nb}/{common}"], "expected": right, "break": None, "code": None}
        yield {"band": "3-5", "lines": [f"{a}/{p}+{b}/{q}", f"={a + b}/{p + q}"], "expected": right, "break": 1, "code": "added_denominators"}
        yield {"band": "6-8", "lines": [f"{a}/{p}+{b}/{q}", f"={na}/{common}+{nb}/{common}", f"={na + nb}/{2 * common}"], "expected": right, "break": 2, "code": "added_denominators"}
    # One-step and two-step equations: moving a term with the wrong sign.
    one_step = [(5, 12), (7, 20), (3, 9), (8, 15), (11, 30), (4, 4), (9, 21), (6, 13), (2, 17), (10, 25)]
    for k, rhs in one_step:
        x = rhs - k
        yield {"band": "6-8", "lines": [f"x+{k}={rhs}", f"x={rhs}-{k}", f"x={x}"], "expected": str(x), "break": None, "code": None, "vars": ["x"]}
        yield {"band": "6-8", "lines": [f"x+{k}={rhs}", f"x={rhs}+{k}", f"x={rhs + k}"], "expected": str(x), "break": 1, "code": "sign_error", "vars": ["x"]}
    two_step = [(3, 4, 11), (2, 5, 17), (4, 3, 21), (5, 2, 23), (6, 1, 35), (3, 7, 26), (2, 9, 15), (7, 4, 46), (4, 6, 26), (5, 5, 30)]
    for a, k, rhs in two_step:
        x = Fraction(rhs + k, a)
        yield {"band": "9-12", "lines": [f"{a}x-{k}={rhs}", f"{a}x={rhs}+{k}", f"{a}x={rhs + k}", f"x={_fmt(x)}"], "expected": _fmt(x), "break": None, "code": None, "vars": ["x"]}
        yield {"band": "9-12", "lines": [f"{a}x-{k}={rhs}", f"{a}x={rhs}-{k}", f"{a}x={rhs - k}", f"x={_fmt(Fraction(rhs - k, a))}"], "expected": _fmt(x), "break": 1, "code": "sign_error", "vars": ["x"]}
    # Dividing fractions: flipping the first fraction instead of the second.
    divide = [(1, 2, 1, 4), (2, 3, 1, 6), (3, 4, 1, 2), (1, 3, 2, 9), (3, 5, 3, 10), (2, 5, 4, 5), (5, 6, 1, 3), (1, 4, 3, 8), (7, 8, 1, 4), (2, 7, 4, 7)]
    for a, b, c, d in divide:
        right = Fraction(a, b) / Fraction(c, d)
        wrong = Fraction(b, a) * Fraction(c, d)
        yield {"band": "6-8", "lines": [f"{a}/{b}÷{c}/{d}", f"={a}/{b}×{d}/{c}", f"={_fmt(right)}"], "expected": _fmt(right), "break": None, "code": None}
        yield {"band": "6-8", "lines": [f"{a}/{b}÷{c}/{d}", f"={b}/{a}×{c}/{d}", f"={_fmt(wrong)}"], "expected": _fmt(right), "break": 1, "code": "reciprocal"}
    # Decimal products: the point lands one place off.
    products = [("0.4", 3), ("0.6", 4), ("1.5", 3), ("0.25", 4), ("2.4", 2), ("0.7", 6), ("3.2", 3), ("0.9", 5), ("1.2", 7), ("0.05", 8)]
    for dec, n in products:
        right = Fraction(dec) * n
        yield {"band": "6-8", "lines": [f"{dec}×{n}", f"={_dec(right)}"], "expected": _dec(right), "break": None, "code": None}
        yield {"band": "6-8", "lines": [f"{dec}×{n}", f"={_dec(right * 10)}"], "expected": _dec(right), "break": 1, "code": "place_value"}
    # Breaks no rule explains: a line that does not follow, labelled with no code.
    ambiguous = [
        (["1/4+2/4", "=3/5"], "3/4", 1, "3-5", None),
        (["2/3+1/3", "=4/3"], "1", 1, "3-5", None),
        (["5/8-1/8", "=3/8"], "1/2", 1, "3-5", None),
        (["x+5=12", "x=8"], "7", 1, "6-8", ["x"]),
        (["2x=14", "x=12"], "7", 1, "6-8", ["x"]),
        (["3x+1=10", "3x=9", "x=4"], "3", 2, "9-12", ["x"]),
        (["0.3×4", "=1.3"], "1.2", 1, "6-8", None),
        (["1/2×4", "=3"], "2", 1, "6-8", None),
        (["7-10", "=-2"], "-3", 1, "6-8", None),
        (["4x-2=10", "4x=12", "x=4"], "3", 2, "9-12", ["x"]),
    ]
    for lines, expected, brk, band, variables in ambiguous:
        case = {"band": band, "lines": lines, "expected": expected, "break": brk, "code": None}
        if variables:
            case["vars"] = variables
        yield case


def _slots(index: int) -> tuple[str, str, str]:
    """Writer profile, canvas class and locale for the index-th case, in mixed
    radix: every block of 42 consecutive cases has each pairing once."""
    return (
        WRITER_PROFILES[index % len(WRITER_PROFILES)],
        CANVAS_CLASSES[(index // len(WRITER_PROFILES)) % len(CANVAS_CLASSES)],
        LOCALES[(index // (len(WRITER_PROFILES) * len(CANVAS_CLASSES))) % len(LOCALES)],
    )


def build_core() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for item_type, bands in ITEMS.items():
        for band, rows in bands.items():
            for written, step_expected in rows:
                for locale in LOCALES:
                    idx = len(out)
                    profile, canvas, _ = _slots(idx)
                    text = localize(written, locale)
                    variables = EQUATION_VARIABLES if item_type == "equation" else []
                    expected = step_expected if step_expected is not None else final_answer(written, "en")
                    out.append(
                        {
                            "id": f"v2-core-{idx + 1:04d}",
                            "block": "core",
                            "ageBand": band,
                            "locale": locale,
                            "itemType": item_type,
                            "layout": "stacked" if item_type in ("stacked_fraction", "mixed_number") else "inline",
                            "writerProfile": profile,
                            "canvasClass": canvas,
                            "expectedText": text,
                            "normalizedText": normalized_text(text, locale),
                            "variables": variables,
                            "writtenAnswer": final_answer(text, locale),
                            "stepExpectedAnswer": expected,
                            "writtenAnswerCorrect": _answer_correct(text, expected, locale, variables),
                        }
                    )
    for worked in _worked_cases():
        for locale in LOCALES:
            idx = len(out)
            profile, canvas, _ = _slots(idx)
            lines = [localize(line, locale) for line in worked["lines"]]
            text = "\n".join(lines)
            brk = worked["break"]
            follows = [True if brk is None or i < brk else (False if i == brk else None) for i in range(len(lines))]
            out.append(
                {
                    "id": f"v2-core-{idx + 1:04d}",
                    "block": "core",
                    "ageBand": worked["band"],
                    "locale": locale,
                    "itemType": "worked_solution",
                    "layout": "inline",
                    "writerProfile": profile,
                    "canvasClass": canvas,
                    "expectedText": text,
                    "normalizedText": normalized_text(text, locale),
                    "variables": worked.get("vars", []),
                    "writtenAnswer": final_answer(text, locale),
                    "stepExpectedAnswer": worked["expected"],
                    "writtenAnswerCorrect": _answer_correct(text, worked["expected"], locale, []),
                    "worked": {"lineFollows": follows, "firstDivergentLine": brk, "misconceptionCode": worked["code"]},
                }
            )
    return out


CONFUSABLE = {"1": "7", "7": "1", "3": "8", "8": "3", "5": "6", "6": "5", "4": "9", "9": "4", "0": "6", "2": "7"}
NEAR_MISS_KINDS = ("digit", "fraction_flip", "fraction_digit", "sign", "point", "mixed")
NEAR_MISS_BAND = {"digit": "3-5", "fraction_flip": "3-5", "fraction_digit": "3-5", "sign": "6-8", "point": "6-8", "mixed": "6-8"}


def _swap_digit(s: str, pos: int) -> str:
    digits = [k for k, ch in enumerate(s) if ch.isdigit()]
    k = digits[pos % len(digits)]
    return s[:k] + CONFUSABLE[s[k]] + s[k + 1 :]


def _near_miss(kind: str, j: int) -> tuple[str, str, str]:
    """The j-th (written wrong answer, step expected answer, grade band) of a kind."""
    if kind == "digit":
        if j % 4 == 0:
            s = str(10 + (j * 7) % 90)
            return _swap_digit(s, j // 4), s, "k2"
        s = str(10 + (j * 7919) % 99990)
        return _swap_digit(s, j // 4), s, NEAR_MISS_BAND[kind]
    if kind == "fraction_flip":
        d = 2 + j % 47
        n = 1 + (j // 47) % (d - 1)
        return f"{d}/{n}", f"{n}/{d}", NEAR_MISS_BAND[kind]
    if kind == "fraction_digit":
        d = 3 + j % 97
        n = 1 + (j * 31) % (d - 1)
        if j % 2:
            return f"{n}/{_swap_digit(str(d), j // 2)}", f"{n}/{d}", NEAR_MISS_BAND[kind]
        return f"{_swap_digit(str(n), j // 2)}/{d}", f"{n}/{d}", NEAR_MISS_BAND[kind]
    if kind == "sign":
        form = j % 3
        if form == 0:
            v = str(1 + (j * 13) % 4999)
        elif form == 1:
            d = 2 + j % 11
            v = f"{1 + (j // 11) % (d - 1)}/{d}"
        else:
            v = _dec(Fraction(1 + (j * 29) % 9999, 100))
        if (j // 3) % 2:
            return v, f"-{v}", NEAR_MISS_BAND[kind]
        return f"-{v}", v, NEAR_MISS_BAND[kind]
    if kind == "point":
        x = Fraction(1 + (j * 17) % 99999, 100)
        factor = Fraction(10) if j % 2 else Fraction(1, 10)
        return _dec(x * factor), _dec(x), NEAR_MISS_BAND[kind]
    w = 1 + j % 9
    d = 2 + (j // 9) % 11
    n = 1 + (j // 99) % (d - 1)
    if j % 2:
        return f"{w} {d}/{n}", f"{w} {n}/{d}", NEAR_MISS_BAND[kind]
    return f"{CONFUSABLE[str(w)]} {n}/{d}", f"{w} {n}/{d}", NEAR_MISS_BAND[kind]


def build_false_credit() -> list[dict[str, Any]]:
    """FALSE_CREDIT_CASES wrong answers, an equal share of each kind."""
    quota = FALSE_CREDIT_CASES // len(NEAR_MISS_KINDS)
    picked: dict[str, list[tuple[str, str, str]]] = {}
    for kind in NEAR_MISS_KINDS:
        seen: set[tuple[str, str]] = set()
        rows: list[tuple[str, str, str]] = []
        j = 0
        while len(rows) < quota:
            wrong, expected, band = _near_miss(kind, j)
            j += 1
            if (wrong, expected) in seen or compare_typed_math(wrong, expected) == "equivalent":
                continue
            seen.add((wrong, expected))
            rows.append((wrong, expected, band))
        picked[kind] = rows
    out: list[dict[str, Any]] = []
    for k in range(quota):
        for kind in NEAR_MISS_KINDS:
            wrong, expected, band = picked[kind][k]
            idx = len(out)
            profile, canvas, locale = _slots(k)  # per kind, so each kind meets every pairing
            text = localize(wrong, locale)
            out.append(
                {
                    "id": f"v2-fc-{idx + 1:04d}",
                    "block": "false_credit",
                    "ageBand": "9-12" if band != "k2" and idx % 5 == 4 else band,
                    "locale": locale,
                    "itemType": f"near_miss_{kind}",
                    "layout": "stacked" if kind == "mixed" else "inline",
                    "writerProfile": profile,
                    "canvasClass": canvas,
                    "expectedText": text,
                    "normalizedText": normalized_text(text, locale),
                    "variables": [],
                    "writtenAnswer": final_answer(text, locale),
                    "stepExpectedAnswer": expected,
                    "writtenAnswerCorrect": False,
                }
            )
    return out


def build_cases() -> list[dict[str, Any]]:
    return build_core() + build_false_credit()


# --------------------------------------------------------------------------
# Strokes
# --------------------------------------------------------------------------


def _noise(seed: str, idx: int, scale: float) -> float:
    digest = hashlib.sha256(f"{seed}:{idx}".encode()).digest()
    return (int.from_bytes(digest[:4], "big") / 0xFFFFFFFF * 2.0 - 1.0) * scale


def _tokens(line: str, layout: str) -> list[tuple[str, str, str]]:
    """("glyph", ch, "") | ("space", "", "") | ("stack", numerator, denominator)."""
    out: list[tuple[str, str, str]] = []
    i = 0
    while i < len(line):
        m = re.match(r"(\d+)/(\d+)", line[i:]) if layout == "stacked" else None
        if m and (i == 0 or not line[i - 1].isdigit()):
            out.append(("stack", m.group(1), m.group(2)))
            i += m.end()
            continue
        ch = line[i]
        out.append(("space", "", "") if ch == " " else ("glyph", ch, ""))
        i += 1
    return out


def _token_width(tok: tuple[str, str, str], char_w: float, gap: float) -> float:
    kind, a, b = tok
    if kind == "space":
        return char_w * 0.6
    if kind == "stack":
        return max(len(a), len(b)) * (char_w * 0.72 + gap * 0.5) + gap
    return char_w * NARROW.get(a, 1.0) + gap


def render_strokes(case: dict[str, Any]) -> list[dict[str, Any]]:
    canvas = CANVAS[case["canvasClass"]]
    prof = PROFILE[case["writerProfile"]]
    base_w, base_h, base_jitter = BAND_SIZE[case["ageBand"]]
    lines = [line.lower() for line in str(case["expectedText"]).split("\n")]
    gap = 10.0
    char_w = base_w * prof["scale"]
    widest = max(sum(_token_width(t, char_w, gap) for t in _tokens(line, case["layout"])) for line in lines)
    fit = min(1.0, (canvas["width"] - 48.0) / widest) if widest > 0 else 1.0
    char_w *= fit
    char_h = base_h * prof["scale"] * fit
    gap *= fit
    jitter = base_jitter * prof["jitter"] * canvas["jitter"] * max(fit, 0.5)
    dt = canvas["dt"] * prof["slow"]
    line_h = char_h * (2.1 if case["layout"] == "stacked" else 1.45)

    strokes: list[dict[str, Any]] = []
    state = {"t": 0, "n": 0}

    def draw(poly: list[tuple[float, float]], ox: float, oy: float, w: float, h: float, seed: str) -> None:
        pts: list[dict[str, float | int]] = []
        steps = canvas["steps"]
        segs = [(poly[k], poly[k + 1]) for k in range(len(poly) - 1)] or [(poly[0], poly[0])]
        for si, ((x0, y0), (x1, y1)) in enumerate(segs):
            for s in range(steps + (1 if si == len(segs) - 1 else 0)):
                f = s / steps
                gx, gy = x0 + (x1 - x0) * f, y0 + (y1 - y0) * f
                px = ox + gx * w + prof["shear"] * (gy - 1.0) * h
                py = oy + gy * h
                n = state["n"]
                px += _noise(seed, 2 * n, jitter) + prof["tremor"] * math.sin(n * 1.7)
                py += _noise(seed, 2 * n + 1, jitter) + prof["tremor"] * math.cos(n * 2.3)
                if canvas["round"]:
                    px, py = round(px), round(py)
                pts.append({"x": round(px, 2), "y": round(py, 2), "t": state["t"]})
                state["t"] += dt
                state["n"] += 1
        strokes.append({"tool": canvas["tool"], "points": pts})
        state["t"] += 60 * prof["slow"]

    def glyph(ch: str, ox: float, oy: float, w: float, h: float, seed: str) -> None:
        for pi, poly in enumerate(GLYPHS.get(ch, GLYPHS["0"] if ch.isdigit() else [[(0.2, 0.5), (0.8, 0.5)]])):
            draw(poly, ox, oy, w, h, f"{seed}:{pi}")

    for li, line in enumerate(lines):
        x = 24.0
        y0 = 24.0 + li * line_h
        for ti, tok in enumerate(_tokens(line, case["layout"])):
            seed = f"{case['id']}:{li}:{ti}"
            wobble = prof["wobble"] * math.sin(ti * 0.9 + li)
            kind, a, b = tok
            if kind == "glyph":
                cw = char_w * NARROW.get(a, 1.0)
                glyph(a, x, y0 + wobble + (char_h * 0.35 if case["layout"] == "stacked" else 0.0), cw, char_h, seed)
            elif kind == "stack":
                sw, sh = char_w * 0.72, char_h * 0.72
                width = max(len(a), len(b)) * (sw + gap * 0.5)
                for k, ch in enumerate(a):
                    glyph(ch, x + (width - len(a) * (sw + gap * 0.5)) / 2 + k * (sw + gap * 0.5), y0 + wobble, sw, sh, f"{seed}:n{k}")
                draw([(0.0, 0.5), (1.0, 0.5)], x - gap * 0.3, y0 + sh * 0.6 + wobble, width + gap * 0.6, sh * 0.5, f"{seed}:bar")
                for k, ch in enumerate(b):
                    glyph(ch, x + (width - len(b) * (sw + gap * 0.5)) / 2 + k * (sw + gap * 0.5), y0 + sh * 1.35 + wobble, sw, sh, f"{seed}:d{k}")
            x += _token_width(tok, char_w, gap)
    return strokes


def request_for(case: dict[str, Any]) -> dict[str, Any]:
    return {"schema": REQUEST_SCHEMA, "subject": "math", "locale": case["locale"], "strokes": render_strokes(case)}


# --------------------------------------------------------------------------
# Manifest
# --------------------------------------------------------------------------


def _canonical(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def build_manifest(cases: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    cases = cases if cases is not None else build_cases()
    labels = hashlib.sha256(_canonical(cases)).hexdigest()
    requests = hashlib.sha256()
    points = 0
    for case in cases:
        req = request_for(case)
        points += sum(len(s["points"]) for s in req["strokes"])
        requests.update(_canonical({"id": case["id"], "request": req}))
    core = [c for c in cases if c["block"] == "core"]
    slices = {
        dim: dict(sorted(_count(core, dim).items()))
        for dim in ("ageBand", "locale", "itemType", "writerProfile", "canvasClass")
    }
    worked = [c for c in core if "worked" in c]
    codes = _count([{"code": c["worked"]["misconceptionCode"] or "none"} for c in worked], "code")
    return {
        "dataset": DATASET_NAME,
        "version": VERSION,
        "requestSchema": REQUEST_SCHEMA,
        "syntheticOnly": True,
        "containsRealStudentData": False,
        "generator": "ml/evals/handwriting_ink/generate_dataset_v2.py",
        "caseCount": len(cases),
        "blocks": dict(sorted(_count(cases, "block").items())),
        "coreSlices": slices,
        "coreWrittenAnswerWrong": sum(1 for c in core if not c["writtenAnswerCorrect"]),
        "workedSolutionCodes": dict(sorted(codes.items())),
        "totalPoints": points,
        "labelsSha256": labels,
        "requestsSha256": requests.hexdigest(),
    }


def _count(rows: list[dict[str, Any]], key: str) -> dict[str, int]:
    out: dict[str, int] = {}
    for r in rows:
        out[str(r[key])] = out.get(str(r[key]), 0) + 1
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="fail if dataset_v2.manifest.json does not match the generator")
    parser.add_argument("--write-labels", type=Path, help="write the labels as JSON")
    parser.add_argument("--write-requests", type=Path, help="write one JSON line per case: {id, request}")
    args = parser.parse_args(argv)

    cases = build_cases()
    manifest = build_manifest(cases)
    rendered = json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"
    if args.write_labels:
        args.write_labels.write_text(json.dumps({"dataset": DATASET_NAME, "version": VERSION, "cases": cases}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    if args.write_requests:
        with args.write_requests.open("w", encoding="utf-8") as fh:
            for case in cases:
                fh.write(json.dumps({"id": case["id"], "request": request_for(case)}, ensure_ascii=False) + "\n")
    if args.check:
        if not MANIFEST_PATH.exists() or MANIFEST_PATH.read_text(encoding="utf-8") != rendered:
            print(f"Drift in {MANIFEST_PATH.name}; rerun generate_dataset_v2.py and review the change", file=sys.stderr)
            return 1
        print(f"OK: {MANIFEST_PATH.name} matches the generator ({manifest['caseCount']} synthetic cases)")
        return 0
    if not (args.write_labels or args.write_requests):
        MANIFEST_PATH.write_text(rendered, encoding="utf-8")
        print(f"Wrote {MANIFEST_PATH.name} ({manifest['caseCount']} synthetic cases)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

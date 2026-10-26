"""BX08 item 2 (contract A.1) — the preview band is relative to the CHILD.

``next_delivery_band`` previews one step ahead of the child's delivery level
in the subject, capped at enrolled grade + 1; enrolled + 1 appears only when
no delivery level is stored (and ``basis`` says so). ``canonical_subject_key``
is the Python twin of packages/scoring ``canonicalSubjectKey`` — the parity
test parses the TypeScript alias table so the two can never drift.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from brain_svc.services.pacing_engine import (
    SUBJECT_KEY_ALIASES,
    canonical_subject_key,
    next_delivery_band,
    normalize_delivery_level,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
DELIVERY_LEVEL_TS = REPO_ROOT / "packages" / "scoring" / "src" / "delivery-level.ts"

# Contract A.1 test vectors (both brain areas assert these).
VECTORS = [
    ({"math": "3"}, "Mathematics", "5", "4", "3", False, "delivery_level"),
    ({"math": "5"}, "math", "5", "6", "5", False, "delivery_level"),
    ({"math": "7"}, "math", "5", "6", "7", True, "delivery_level"),
    ({"math": "PRE_K"}, "math", "K", "K", "PRE_K", False, "delivery_level"),
    ({"reading": "2"}, "Reading & Writing", "4", "3", "2", False, "delivery_level"),
    ({}, "science", "5", "6", None, False, "enrolled_grade_assumed"),
    ({"math": "12"}, "math", "12", None, "12", False, "terminal"),
    ({"math": "3"}, "math", None, None, "3", False, "unresolvable"),
]


@pytest.mark.parametrize(
    ("levels", "subject", "enrolled", "band", "delivery", "capped", "basis"), VECTORS
)
def test_contract_vectors(levels, subject, enrolled, band, delivery, capped, basis):
    out = next_delivery_band(levels, subject, enrolled)
    assert out["previewBand"] == band
    assert out["deliveryLevel"] == delivery
    assert out["capped"] is capped
    assert out["basis"] == basis
    # Both values are always recorded (item 2: provenance records both).
    assert set(out) == {
        "subjectKey", "previewBand", "deliveryLevel", "enrolledGrade", "capped", "basis",
    }


def test_grade5_child_at_math_delivery3_previews_grade4_not_grade6():
    out = next_delivery_band({"math": "3", "reading": "5"}, "math", "Grade 5")
    assert out == {
        "subjectKey": "math",
        "previewBand": "4",
        "deliveryLevel": "3",
        "enrolledGrade": "5",
        "capped": False,
        "basis": "delivery_level",
    }
    # Per subject: the same child previews grade 6 in reading.
    assert next_delivery_band({"math": "3", "reading": "5"}, "reading", "5")["previewBand"] == "6"


def test_enrolled_grade_plus_one_only_when_no_delivery_level_is_stored():
    assert next_delivery_band(None, "math", "5")["basis"] == "enrolled_grade_assumed"
    assert next_delivery_band({"math": "garbage"}, "math", "5")["basis"] == "enrolled_grade_assumed"
    assert next_delivery_band({"math": "ADULT"}, "math", "5")["previewBand"] == "6"


def test_non_canonical_stored_keys_still_match():
    # delivery_levels keys are canonical, but a legacy display-name key must
    # not silently fall back to the enrolled grade.
    assert next_delivery_band({"Mathematics": "2"}, "math", "4")["previewBand"] == "3"


def test_unparseable_enrolled_grade_never_guesses():
    out = next_delivery_band({"math": "3"}, "math", "college")
    assert out["previewBand"] is None and out["basis"] == "unresolvable"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("3", "3"), (3, "3"), ("K", "K"), ("0", "K"), ("pre-k", "PRE_K"), ("PRE_K", "PRE_K"),
     ("grade 7", "7"), ("13", None), ("ADULT", None), (None, None), (True, None)],
)
def test_normalize_delivery_level(raw, expected):
    assert normalize_delivery_level(raw) == expected


def _ts_alias_table() -> dict[str, str]:
    src = DELIVERY_LEVEL_TS.read_text(encoding="utf-8")
    m = re.search(
        r"const SUBJECT_KEY_ALIASES: Record<string, string> = \{(.*?)\n\};", src, re.S
    )
    assert m, "SUBJECT_KEY_ALIASES not found in delivery-level.ts"
    table: dict[str, str] = {}
    for raw_line in m.group(1).splitlines():
        line = raw_line.split("//", 1)[0].strip()
        if not line:
            continue
        entry = re.fullmatch(r'(?:"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*:\s*"([^"]+)",?', line)
        assert entry, f"unparsed alias line: {line!r}"
        table[entry.group(1) or entry.group(2)] = entry.group(3)
    return table


def test_alias_table_is_the_exact_twin_of_the_typescript_table():
    ts = _ts_alias_table()
    assert len(ts) > 40
    assert ts == SUBJECT_KEY_ALIASES
    for key, value in ts.items():
        assert canonical_subject_key(key) == value


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Reading & Writing", "reading"),
        ("Executive Function & Life Skills", "life-skills"),
        ("Mathematics", "math"),
        ("social_studies", "social-studies"),
        ("pe_health", "physical-education"),
        ("Social-Emotional Learning", "social"),
        ("Arts & Crafts", "arts-and-crafts"),
        ("  ", None),
        (None, None),
    ],
)
def test_canonical_subject_key_matches_ts_semantics(raw, expected):
    assert canonical_subject_key(raw) == expected

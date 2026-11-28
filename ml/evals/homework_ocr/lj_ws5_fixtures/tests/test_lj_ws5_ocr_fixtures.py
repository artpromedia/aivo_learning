"""Tests for LJ WS5 synthetic homework OCR extension fixtures."""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

FIXTURE_DIR = Path(__file__).resolve().parents[1]
MANIFEST_PATH = FIXTURE_DIR / "manifest.json"


def test_lj_ws5_ocr_fixtures_manifest_hashes_and_categories() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    categories = {row["category"] for row in manifest}
    assert {
        "multi_problem_page",
        "rotated_photo",
        "handwriting_spanish",
        "heic_container_probe",
    }.issubset(categories)

    for row in manifest:
        assert row["dataOrigin"] == "synthetic"
        fixture_path = FIXTURE_DIR / row["image"]
        assert fixture_path.exists(), f"Missing fixture {fixture_path}"
        digest = hashlib.sha256(fixture_path.read_bytes()).hexdigest()
        assert digest == row["sha256"], f"SHA256 mismatch for {row['image']}"

    heic = (FIXTURE_DIR / "syn-ws5-heic-container-01.heic").read_bytes()
    assert heic[4:12] == b"ftypheic"


def test_lj_ws5_ocr_generator_check_when_pillow_available() -> None:
    try:
        import PIL  # noqa: F401
    except ImportError:
        return
    if str(FIXTURE_DIR) not in sys.path:
        sys.path.insert(0, str(FIXTURE_DIR))
    from generate_lj_ws5_fixtures import main

    assert main(["--check"]) == 0

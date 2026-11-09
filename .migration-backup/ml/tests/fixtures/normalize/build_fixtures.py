"""Deterministic builder for the CC-25 normalization golden fixtures.

    python ml/tests/fixtures/normalize/build_fixtures.py          # (re)write
    python ml/tests/fixtures/normalize/build_fixtures.py --check  # verify, exit 1 on drift

Writes ``raw/curriculum-guide.pdf`` (a hand-assembled three-page PDF:
running header/footer on pages 1-2, an image-only page 3) and the
SYNTHETIC training-source cards under ``source-cards/`` whose
``retrievalEvidence.contentSha256`` is the sha256 of the raw fixture
bytes — the binding the pipeline verifies. Every host is
``*.example.invalid``; every digest of an evidence object is derived from
its URI; ``automation.issues`` / ``suggestedClassification`` are computed
with the CC-11 rules so ``source_cards.py validate --strict`` accepts them.
No decision events are committed: tests sign decisions with a test key.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
ML_ROOT = HERE.parents[2]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.source_cards import card_issues, suggest_classification  # noqa: E402

if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
from golden import FIXTURE_MEDIA, golden_view  # noqa: E402

GOLDEN = HERE / "expected"

RAW = HERE / "raw"
CARDS = HERE / "source-cards"
NOW = "2026-09-01T00:00:00Z"
RETRIEVED = "2026-08-30T10:15:00Z"
HOST = "https://fixture.example.invalid"


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# ── PDF ──────────────────────────────────────────────────────────────


def build_pdf(pages: list[list[str]], image_pages: set[int]) -> bytes:
    """Minimal PDF 1.4: Helvetica text pages; ``image_pages`` (1-based)
    draw a 1x1 gray image XObject and carry no text."""
    objs: list[bytes] = []
    n = len(pages)
    kids = " ".join(f"{5 + 2 * i} 0 R" for i in range(n))
    objs.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objs.append(f"<< /Type /Pages /Kids [{kids}] /Count {n} >>".encode())
    objs.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    image = b"\x80"
    objs.append(
        b"<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray "
        b"/BitsPerComponent 8 /Length %d >>\nstream\n" % len(image) + image + b"\nendstream"
    )
    for i, lines in enumerate(pages, start=1):
        page_no = 5 + 2 * (i - 1)
        content_no = page_no + 1
        if i in image_pages:
            resources = b"/Resources << /XObject << /Im1 4 0 R >> >>"
            stream = b"q 200 0 0 200 100 500 cm /Im1 Do Q"
        else:
            resources = b"/Resources << /Font << /F1 3 0 R >> >>"
            parts = ["BT /F1 12 Tf 72 720 Td 14 TL"]
            for line in lines:
                escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
                parts.append(f"({escaped}) Tj T*")
            parts.append("ET")
            stream = "\n".join(parts).encode("latin-1")
        objs.append(
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents %d 0 R %s >>"
            % (content_no, resources)
        )
        objs.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = []
    for number, obj in enumerate(objs, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n".encode()
    out += b"0000000000 65535 f \n"
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


PDF_PAGES: list[list[str]] = [
    [
        "Fixture Curriculum Guide - Draft 2024",
        "1. Purpose",
        "This guide explains how the fixture standards are organised for teachers.",
        "Each standard has a code, a statement, a strand and, where stated, a grade.",
        "Page 1 of 3",
    ],
    [
        "Fixture Curriculum Guide - Draft 2024",
        "2. Reading a code",
        "The code FX.M.1.NF.1 names mathematics, grade 1, number and fractions.",
        "Codes are never invented by tooling; a missing grade stays missing.",
        "Page 2 of 3",
    ],
    [],
]


# ── Cards ────────────────────────────────────────────────────────────

LICENCES: dict[str, dict[str, Any]] = {
    "CC-BY-4.0": {
        "name": "Creative Commons Attribution 4.0 International",
        "url": "https://creativecommons.org/licenses/by/4.0/",
        "commercialUse": "permitted",
        "modelTraining": "permitted",
        "redistribution": "permitted",
        "attribution": "required",
        "attributionText": "Fixture OER Collective, CC BY 4.0 (synthetic fixture).",
        "shareAlike": "does_not_apply",
        "noDerivatives": "does_not_apply",
        "trademarkRestrictions": "does_not_apply",
    },
    "OGL-UK-3.0": {
        "name": "Open Government Licence v3.0",
        "url": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "commercialUse": "permitted",
        "modelTraining": "permitted",
        "redistribution": "permitted",
        "attribution": "required",
        "attributionText": "Contains public sector information licensed under the Open Government Licence v3.0 (synthetic fixture).",
        "shareAlike": "does_not_apply",
        "noDerivatives": "does_not_apply",
        "trademarkRestrictions": "does_not_apply",
    },
    "public-domain": {
        "name": "Public domain (synthetic fixture)",
        "url": f"{HOST}/licences/public-domain",
        "commercialUse": "permitted",
        "modelTraining": "permitted",
        "redistribution": "permitted",
        "attribution": "not_required",
        "shareAlike": "does_not_apply",
        "noDerivatives": "does_not_apply",
        "trademarkRestrictions": "does_not_apply",
    },
    "custom-terms": {
        "name": "All rights reserved (photographer)",
        "url": f"{HOST}/licences/photo-terms",
        "commercialUse": "prohibited",
        "modelTraining": "prohibited",
        "redistribution": "prohibited",
        "attribution": "required",
        "shareAlike": "does_not_apply",
        "noDerivatives": "applies",
        "trademarkRestrictions": "does_not_apply",
    },
    "CC-BY-ND-4.0": {
        "name": "Creative Commons Attribution-NoDerivatives 4.0",
        "url": "https://creativecommons.org/licenses/by-nd/4.0/",
        "commercialUse": "permitted",
        "modelTraining": "prohibited",
        "redistribution": "permitted",
        "attribution": "required",
        "shareAlike": "does_not_apply",
        "noDerivatives": "applies",
        "trademarkRestrictions": "does_not_apply",
    },
}


def evidence_ref(kind: str, name: str) -> dict[str, str]:
    uri = f"s3://aivo-rights-evidence-fixture/{kind}/{name}"
    return {"uri": uri, "sha256": sha256_text(uri)}


def make_card(
    source_id: str,
    version: str,
    level: str,
    title: str,
    licence_identifier: str,
    content_sha256: str,
    media_type: str,
    content_length: int,
    authority: dict[str, str],
    parent: tuple[str, str] | None = None,
    asset_url: str | None = None,
    third_party: list[dict[str, str]] | None = None,
    discovered_by: str = "CC-25-fixture-builder",
) -> dict[str, Any]:
    licence = dict(LICENCES[licence_identifier])
    card: dict[str, Any] = {
        "cardContractVersion": "1.0.0",
        "sourceId": source_id,
        "version": version,
        "level": level,
        "title": title,
        "authority": authority,
        "rightsOwner": "Fixture Rights Owner (synthetic)",
        "jurisdictionPath": ["ZZ"],
        "language": "en",
        "sourceUrl": f"{HOST}/{source_id}",
        "retrievalEvidence": {
            "retrievedAtUtc": RETRIEVED,
            "httpStatus": 200,
            "finalUrl": f"{HOST}/{source_id}",
            "contentSha256": content_sha256,
            "contentLength": content_length,
            "mediaType": media_type,
            "evidenceObjectRef": evidence_ref("retrieval", source_id),
        },
        "licence": {
            "identifier": licence_identifier,
            "name": licence.pop("name"),
            "url": licence.pop("url"),
            "snapshot": {
                "sha256": sha256_text(f"licence-text:{licence_identifier}"),
                "retrievedAtUtc": "2026-08-30T10:15:05Z",
                "evidenceObjectRef": evidence_ref("licence", licence_identifier.lower()),
            },
            "termsEffectiveFrom": "2024-09-01",
            **licence,
            "robotsOrApiTerms": {
                "status": "does_not_apply",
                "url": f"{HOST}/robots.txt",
                "snapshotSha256": sha256_text("robots:fixture"),
            },
        },
        "privacy": {"childData": "none", "personalData": "none"},
        "thirdPartyExclusions": list(third_party or []),
        "automation": {
            "extractor": "cc-25-fixture-builder/1",
            "extractedAtUtc": "2026-08-30T10:16:00Z",
            "discoveredBy": discovered_by,
            "suggestedClassification": "REJECTED",
            "issues": [],
        },
        "review": {},
        "decisions": [],
    }
    if parent is not None:
        card["parentSourceId"], card["parentVersion"] = parent
    if level != "collection":
        card["assetUrl"] = asset_url or f"{HOST}/assets/{source_id}"
    card["automation"]["issues"] = card_issues(card, NOW)
    card["automation"]["suggestedClassification"] = suggest_classification(card, NOW)
    return card


OER_AUTHORITY = {"name": "Fixture OER Collective (synthetic)", "kind": "open_educational_publisher"}
STD_AUTHORITY = {"name": "Fixture Standards Authority (synthetic)", "kind": "curriculum_agency"}
PD_AUTHORITY = {
    "name": "Fixture Public Domain Archive (synthetic)",
    "kind": "nonprofit_organization",
}
BAKERY_URL = f"{HOST}/assets/bakery.jpg"


def raw_digest(name: str) -> tuple[str, int]:
    data = (RAW / name).read_bytes()
    return hashlib.sha256(data).hexdigest(), len(data)


def build_cards() -> dict[str, dict[str, Any]]:
    cards: dict[str, dict[str, Any]] = {}
    empty = hashlib.sha256(b"").hexdigest()
    cards["fx-oer-collection"] = make_card(
        "fx-oer-collection",
        "2026-01",
        "collection",
        "Fixture OER lessons (synthetic)",
        "CC-BY-4.0",
        empty,
        "text/html",
        0,
        OER_AUTHORITY,
    )
    sha, size = raw_digest("fractions-lesson.html")
    cards["fx-oer-fractions-lesson"] = make_card(
        "fx-oer-fractions-lesson",
        "2026-01",
        "document",
        "Fractions: parts of a whole (synthetic)",
        "CC-BY-4.0",
        sha,
        "text/html",
        size,
        OER_AUTHORITY,
        parent=("fx-oer-collection", "2026-01"),
        asset_url=f"{HOST}/lessons/fractions.html",
        third_party=[
            {
                "description": "Bakery photograph (stock image, all rights reserved)",
                "scope": f"url:{BAKERY_URL}",
                "licenceIdentifier": "custom-terms",
                "status": "excluded",
            },
            {
                "description": "Guest poem contributed by a third party (no licence granted)",
                "scope": "section:Guest poem",
                "status": "excluded",
            },
        ],
    )
    cards["fx-oer-fractions-lesson-bakery-photo"] = make_card(
        "fx-oer-fractions-lesson-bakery-photo",
        "2026-01",
        "embedded_asset",
        "Bakery photograph (third-party, all rights reserved)",
        "custom-terms",
        sha256_text("fixture-photo-bytes"),
        "image/jpeg",
        4096,
        OER_AUTHORITY,
        parent=("fx-oer-fractions-lesson", "2026-01"),
        asset_url=BAKERY_URL,
    )
    cards["fx-standards-authority"] = make_card(
        "fx-standards-authority",
        "2024-09-01",
        "collection",
        "Fixture Mathematics Standards, 2024 edition (synthetic)",
        "OGL-UK-3.0",
        empty,
        "application/json",
        0,
        STD_AUTHORITY,
    )
    for name, media in (
        ("standards.json", "application/json"),
        ("standards.xml", "application/xml"),
        ("standards.csv", "text/csv"),
    ):
        sha, size = raw_digest(name)
        sid = "fx-standards-" + name.rsplit(".", 1)[1]
        cards[sid] = make_card(
            sid,
            "2024-09-01",
            "document",
            f"Fixture standards export ({name})",
            "OGL-UK-3.0",
            sha,
            media,
            size,
            STD_AUTHORITY,
            parent=("fx-standards-authority", "2024-09-01"),
            asset_url=f"{HOST}/exports/{name}",
        )
    sha, size = raw_digest("gutenberg-style.txt")
    cards["fx-pd-gutenberg-style"] = make_card(
        "fx-pd-gutenberg-style",
        "2000-01-01",
        "document",
        "The Fixture Reader (synthetic PD text)",
        "public-domain",
        sha,
        "text/plain",
        size,
        PD_AUTHORITY,
        asset_url=f"{HOST}/texts/fixture-reader.txt",
    )
    sha, size = raw_digest("ocr-scan.txt")
    cards["fx-ocr-scan"] = make_card(
        "fx-ocr-scan",
        "2024-09-01",
        "document",
        "Fixture curriculum guide (OCR scan, synthetic)",
        "CC-BY-4.0",
        sha,
        "text/plain",
        size,
        OER_AUTHORITY,
        asset_url=f"{HOST}/scans/guide-ocr.txt",
    )
    sha, size = raw_digest("curriculum-guide.pdf")
    cards["fx-pdf-guide"] = make_card(
        "fx-pdf-guide",
        "2024-09-01",
        "document",
        "Fixture curriculum guide (PDF, synthetic)",
        "CC-BY-4.0",
        sha,
        "application/pdf",
        size,
        OER_AUTHORITY,
        asset_url=f"{HOST}/guides/curriculum-guide.pdf",
    )
    sha, size = raw_digest("reference-only-standards.json")
    cards["fx-ref-only-standards"] = make_card(
        "fx-ref-only-standards",
        "2025-01-01",
        "document",
        "Fixture reference-only standards (ND licence, synthetic)",
        "CC-BY-ND-4.0",
        sha,
        "application/json",
        size,
        STD_AUTHORITY,
        asset_url=f"{HOST}/exports/reference-only.json",
    )
    return cards


def build_reference_only_json() -> str:
    data = json.loads((RAW / "standards.json").read_text(encoding="utf-8"))
    data["title"] = "Fixture Reference-Only Standards (ND licence), 2025 edition"
    data["authority"] = "fx-ref-only-authority"

    def rename(node: dict[str, Any]) -> None:
        node["code"] = node["code"].replace("FX.M.", "FXR.M.")
        for child in node.get("children", []):
            rename(child)

    for standard in data["standards"]:
        rename(standard)
    return json.dumps(data, indent=2) + "\n"


def artifacts() -> dict[Path, bytes]:
    out: dict[Path, bytes] = {}
    out[RAW / "curriculum-guide.pdf"] = build_pdf(PDF_PAGES, {3})
    out[RAW / "reference-only-standards.json"] = build_reference_only_json().encode("utf-8")
    # cards need the raw bytes on disk to digest them: written in two phases
    return out


def main(argv: list[str]) -> int:
    check = "--check" in argv
    drift: list[str] = []
    for path, data in artifacts().items():
        if check:
            if not path.exists() or path.read_bytes() != data:
                drift.append(str(path.relative_to(HERE)))
        else:
            path.write_bytes(data)
    if not check:
        CARDS.mkdir(exist_ok=True)
    for source_id, card in build_cards().items():
        path = CARDS / f"{source_id}.json"
        text = json.dumps(card, indent=2) + "\n"
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                drift.append(str(path.relative_to(HERE)))
        else:
            path.write_text(text, encoding="utf-8")
    if not check:
        GOLDEN.mkdir(exist_ok=True)
    for name in FIXTURE_MEDIA:
        golden = golden_view(name, (RAW / name).read_bytes())
        path = GOLDEN / f"{name}.golden.json"
        text = json.dumps(golden, indent=2, ensure_ascii=False) + "\n"
        if check:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                drift.append(str(path.relative_to(HERE)))
        else:
            path.write_text(text, encoding="utf-8")
    if check:
        if drift:
            print("fixture drift: " + ", ".join(drift))
            # The cards pin the sha256 of the RAW bytes, so a checkout or a
            # `git archive` made under core.autocrlf — which rewrites the
            # newlines of every text fixture — drifts every card and golden
            # view at once (the CC-02 Pod's repo-tests gate, 2026-09-08).
            # Name that cause rather than leave a bare drift list.
            converted = [
                name
                for name, media in FIXTURE_MEDIA.items()
                if media != "application/pdf"
                and (RAW / name).is_file()
                and b"\r\n" in (RAW / name).read_bytes()
            ]
            if converted:
                print(
                    "newlines converted to CRLF in raw/"
                    + ", raw/".join(converted)
                    + ": the cards pin the sha256 of the raw bytes, so every drift above "
                    "follows from the line endings — re-extract the tree with LF bytes"
                )
            return 1
        print("fixtures in sync")
        return 0
    print(f"wrote {len(artifacts())} artifacts and {len(build_cards())} cards under {HERE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

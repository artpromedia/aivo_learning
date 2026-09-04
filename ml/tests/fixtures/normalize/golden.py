"""The golden VIEW of a parsed fixture (shared by the builder and the tests).

A golden pins page/item-level parser output and the boilerplate ledger
for one raw fixture: every block (kind, level, page, item path, offsets,
text, attrs), every structured record, asset reference, OCR need and
warning, plus the removal ledger (kind, locator, offsets, digest of the
removed bytes) and the before/after text digests. The parser VERSION is
deliberately absent so a pypdf upgrade fails the version pin elsewhere,
not the content pin here.
"""

from __future__ import annotations

import hashlib
from typing import Any

from aivo_ml.corpus.normalize import boilerplate, provenance
from aivo_ml.corpus.normalize.parsers import select_parser

FIXTURE_MEDIA: dict[str, str] = {
    "fractions-lesson.html": "text/html",
    "standards.json": "application/json",
    "standards.xml": "application/xml",
    "standards.csv": "text/csv",
    "gutenberg-style.txt": "text/plain",
    "ocr-scan.txt": "text/plain",
    "curriculum-guide.pdf": "application/pdf",
    "reference-only-standards.json": "application/json",
}
FIXTURE_LICENCE: dict[str, str] = {
    "fractions-lesson.html": "CC-BY-4.0",
    "standards.json": "OGL-UK-3.0",
    "standards.xml": "OGL-UK-3.0",
    "standards.csv": "OGL-UK-3.0",
    "gutenberg-style.txt": "public-domain",
    "ocr-scan.txt": "CC-BY-4.0",
    "curriculum-guide.pdf": "CC-BY-4.0",
    "reference-only-standards.json": "CC-BY-ND-4.0",
}


def golden_view(name: str, data: bytes) -> dict[str, Any]:
    media = FIXTURE_MEDIA[name]
    doc = select_parser(media).parse(data, {})
    before = provenance.assemble_document_text(doc)
    licence = FIXTURE_LICENCE[name]
    result = boilerplate.remove_boilerplate(doc.blocks, before, licence, doc.page_count)
    return {
        "$comment": "Golden parser + boilerplate output for a CC-25 fixture. Regenerate ONLY "
        "with a reviewed parser/boilerplate change: python ml/tests/fixtures/normalize/"
        "build_fixtures.py (test_normalize_parsers / test_normalize_boilerplate pin it).",
        "rawSha256": hashlib.sha256(data).hexdigest(),
        "parserName": doc.parser.name,
        "mediaType": media,
        "title": doc.title,
        "pageCount": doc.page_count,
        "beforeTextSha256": provenance.text_sha256(before),
        "blocks": [
            {
                "kind": b.kind,
                "level": b.level,
                "page": b.page,
                "itemPath": b.item_path,
                "charStart": b.char_start,
                "charEnd": b.char_end,
                "text": b.text,
                "attrs": dict(sorted(b.attrs.items())),
            }
            for b in doc.blocks
        ],
        "structuredRecords": [
            {
                "code": s.code,
                "description": s.description,
                "itemPath": s.item_path,
                "textItemPath": s.text_item_path,
                "label": s.label,
                "grade": s.grade,
                "subject": s.subject,
                "strand": s.strand,
                "parentCode": s.parent_code,
                "notes": s.notes,
                "effectiveFrom": s.effective_from,
                "effectiveUntil": s.effective_until,
                "crossReferences": s.cross_references,
                "hierarchyPath": list(s.hierarchy_path),
            }
            for s in doc.structured_records
        ],
        "assetRefs": [
            {
                "kind": a.kind,
                "reference": a.reference,
                "altText": a.alt_text,
                "itemPath": a.item_path,
                "page": a.page,
            }
            for a in doc.asset_refs
        ],
        "ocrNeeds": [{"page": o.page, "reason": o.reason} for o in doc.ocr_needs],
        "warnings": list(doc.warnings),
        "boilerplate": {
            "cardLicence": licence,
            "afterTextSha256": provenance.text_sha256(result.after_text),
            "keptBlocks": len(result.kept_blocks),
            "removals": [
                {
                    "kind": r.kind,
                    "page": r.page,
                    "itemPath": r.item_path,
                    "charStart": r.char_start,
                    "charEnd": r.char_end,
                    "removedSha256": provenance.text_sha256(r.text),
                }
                for r in result.removals
            ],
            "restores": boilerplate.restore(result.after_text, result.removals) == before,
        },
    }

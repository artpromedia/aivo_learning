"""B24 — AIVO-owned grounding sources (decision D-25, decided 2026-11-05).

`packages/content-pack/scripts/build-aivo-grounding-sources.mjs` compiles
AIVO-authored text into `reference-passages-jsonl/1` files plus a registry
whose every entry is `servingClearance: "cleared"` under decision D-25
(docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25). Pinned here:
the committed registry loads, indexes and selects inside the gateway's
bounds; the provider still REFUSES any source whose clearance is not
"cleared" (shown on a fixture copy, never the committed registry); and the
D-25 flip clears nothing third-party — no grounding-registry.json source
cites the D-25 row."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from curriculum_svc import grounding_references as gr

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCES_DIR = REPO_ROOT / "packages" / "content-pack" / "data" / "sources"
AIVO_OWNED_REGISTRY = SOURCES_DIR / "grounding-registry.aivo-owned.json"
THIRD_PARTY_REGISTRY = SOURCES_DIR / "grounding-registry.json"
MATRIX = REPO_ROOT / "ml" / "evals" / "coverage" / "supported-matrix.json"
D25_ROW = "docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25"

ALL_14_SUBJECTS = {
    "math",
    "ela",
    "science",
    "social_studies",
    "coding",
    "speech",
    "sel",
    "geography",
    "music",
    "pe",
    "languages",
    "stem",
    "life_skills",
    "creative",
}


def test_registry_names_all_14_subjects_as_cleared_under_d25():
    document = json.loads(AIVO_OWNED_REGISTRY.read_text(encoding="utf-8"))
    assert document["kind"] == gr.REGISTRY_KIND
    subjects = {source["subject"] for source in document["sources"]}
    assert subjects == ALL_14_SUBJECTS
    for source in document["sources"]:
        assert source["license"]["servingClearance"] == gr.SERVING_CLEARED, source[
            "sourceId"
        ]
        assert D25_ROW in source["license"]["recordedIn"], source["sourceId"]
        assert source["files"], source["sourceId"]
        for file_entry in source["files"]:
            path = SOURCES_DIR / file_entry["path"]
            assert path.is_file(), f"pinned file missing: {path}"


def test_provider_refuses_sources_that_are_not_cleared(tmp_path):
    """The fail-closed refusal survives the D-25 flip: a source whose
    servingClearance is anything but "cleared" is still refused. Built on a
    fixture copy — the committed registry is cleared and must stay so."""
    document = json.loads(AIVO_OWNED_REGISTRY.read_text(encoding="utf-8"))
    for source in document["sources"]:
        source["license"]["servingClearance"] = "pending-governance-D-25"
    shutil.copytree(SOURCES_DIR / "aivo-owned", tmp_path / "aivo-owned")
    pending = tmp_path / "grounding-registry.aivo-owned.json"
    pending.write_text(json.dumps(document), encoding="utf-8")

    with pytest.raises(gr.GroundingSourceError) as refusal:
        gr.ReferenceIndex(pending)
    assert "pending-governance-D-25" in str(refusal.value)
    assert "servingClearance" in str(refusal.value)


def test_committed_registry_parses_under_the_providers_loader():
    """The cleared registry is a data-only flip: the committed files load,
    index, and select inside the gateway's bounds."""
    index = gr.ReferenceIndex(AIVO_OWNED_REGISTRY)
    assert index.passage_count() > 0
    matrix = gr.CoverageMatrix.load(MATRIX)
    document = json.loads(AIVO_OWNED_REGISTRY.read_text(encoding="utf-8"))

    seen_subjects = set()
    for source in document["sources"]:
        for file_entry in source["files"]:
            scope = gr.Scope.of(
                source["subject"], file_entry["gradeBand"], "en", "US", "aivo-owned"
            )
            count = index.passage_count(scope)
            assert count > 0, f"no passages indexed for {scope}"
            seen_subjects.add(source["subject"])
            first_line = json.loads(
                (SOURCES_DIR / file_entry["path"])
                .read_text(encoding="utf-8")
                .splitlines()[0]
            )
            # Selection stays inside the gateway's bounds; coverage stays
            # the matrix's honest verdict (unsupported until qualified), so
            # only the eval lane can draw on these sources.
            selection = gr.select_references(
                index,
                matrix,
                gr.coverage_pool({}),
                scope,
                query=first_line["passage"][: gr.MAX_QUERY_CHARS],
                eval_lane=True,
            )
            assert selection.coverage == "unsupported"
            assert selection.references, f"eval lane must select for {scope}"
            for item in selection.references:
                passage = item["passage"]
                assert isinstance(passage, str)
                assert item["passageDigest"] == gr.passage_digest(passage)
                assert item["standardCode"] is None  # AIVO text cites no third-party code
                assert item["authority"] == "AIVO"
    assert seen_subjects == ALL_14_SUBJECTS


def test_no_third_party_source_cites_d25():
    """D-25 clears AIVO-owned text only. No source in the third-party
    registry cites the D-25 row as its clearance record — their clearance
    stands or falls on their own recorded rights (D-26's open review)."""
    document = json.loads(THIRD_PARTY_REGISTRY.read_text(encoding="utf-8"))
    assert document["sources"], "third-party registry lists no sources"
    for source in document["sources"]:
        license_doc = source["license"]
        assert "D-25" not in json.dumps(license_doc), source["sourceId"]
        for recorded in license_doc.get("recordedIn", []):
            assert "05-human-decisions" not in recorded, source["sourceId"]


def test_build_report_counts_match_the_committed_files():
    report = json.loads((SOURCES_DIR / "aivo-owned" / "build-report.json").read_text())
    assert set(report["passageCounts"]) == ALL_14_SUBJECTS
    registry = json.loads(AIVO_OWNED_REGISTRY.read_text(encoding="utf-8"))
    for source in registry["sources"]:
        for file_entry in source["files"]:
            lines = [
                line
                for line in (SOURCES_DIR / file_entry["path"])
                .read_text(encoding="utf-8")
                .splitlines()
                if line.strip()
            ]
            assert len(lines) == report["passageCounts"][source["subject"]][
                file_entry["gradeBand"]
            ], file_entry["path"]

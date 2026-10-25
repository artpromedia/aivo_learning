"""B24 — AIVO-owned grounding sources (decision D-25).

`packages/content-pack/scripts/build-aivo-grounding-sources.mjs` compiles
AIVO-authored text into `reference-passages-jsonl/1` files plus a registry
whose entries are `servingClearance: "pending-governance-D-25"`. Pinned
here: the provider REFUSES to load them until the decision flips the
clearance, and — once flipped — the output parses under the provider's own
loader with gateway-valid digests."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from curriculum_svc import grounding_references as gr

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCES_DIR = REPO_ROOT / "packages" / "content-pack" / "data" / "sources"
PENDING_REGISTRY = SOURCES_DIR / "grounding-registry.aivo-owned.json"
MATRIX = REPO_ROOT / "ml" / "evals" / "coverage" / "supported-matrix.json"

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


def test_registry_exists_and_names_all_14_subjects_as_pending():
    document = json.loads(PENDING_REGISTRY.read_text(encoding="utf-8"))
    assert document["kind"] == gr.REGISTRY_KIND
    subjects = {source["subject"] for source in document["sources"]}
    assert subjects == ALL_14_SUBJECTS
    for source in document["sources"]:
        assert source["license"]["servingClearance"] == "pending-governance-D-25", source[
            "sourceId"
        ]
        assert source["files"], source["sourceId"]
        for file_entry in source["files"]:
            path = SOURCES_DIR / file_entry["path"]
            assert path.is_file(), f"pinned file missing: {path}"


def test_provider_refuses_pending_governance_sources():
    with pytest.raises(gr.GroundingSourceError) as refusal:
        gr.ReferenceIndex(PENDING_REGISTRY)
    assert "pending-governance-D-25" in str(refusal.value)
    assert "servingClearance" in str(refusal.value)


def test_flipped_clearance_parses_under_the_providers_loader(tmp_path):
    """The D-25 flip (clearance → cleared) is a data-only change: the same
    files then load, index, and select inside the gateway's bounds."""
    document = json.loads(PENDING_REGISTRY.read_text(encoding="utf-8"))
    for source in document["sources"]:
        source["license"]["servingClearance"] = gr.SERVING_CLEARED
    shutil.copytree(SOURCES_DIR / "aivo-owned", tmp_path / "aivo-owned")
    flipped = tmp_path / "grounding-registry.aivo-owned.json"
    flipped.write_text(json.dumps(document), encoding="utf-8")

    index = gr.ReferenceIndex(flipped)
    assert index.passage_count() > 0
    matrix = gr.CoverageMatrix.load(MATRIX)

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
                (tmp_path / file_entry["path"]).read_text(encoding="utf-8").splitlines()[0]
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
                assert item["passageDigest"] == gr.passage_digest(item["passage"])
                assert item["standardCode"] is None  # AIVO text cites no third-party code
                assert item["authority"] == "AIVO"
    assert seen_subjects == ALL_14_SUBJECTS


def test_build_report_counts_match_the_committed_files():
    report = json.loads((SOURCES_DIR / "aivo-owned" / "build-report.json").read_text())
    assert set(report["passageCounts"]) == ALL_14_SUBJECTS
    registry = json.loads(PENDING_REGISTRY.read_text(encoding="utf-8"))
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

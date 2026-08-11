"""Synthetic training-item provenance gate (MTO-15)."""
import json

from aivo_ml.corpus.manifest import CorpusManifest, CorpusSource, shard_from_file
from aivo_ml.corpus.provenance import (
    collect_synthetic_stats,
    synthetic_provenance_issues,
    validate_item_provenance,
)

FULL_ITEM = {
    "text": "What is 2 + 3? Show the combining of quantities.",
    "generating_model": "claude-sonnet-5",
    "generation_prompt_version": "edu-item-gen/3.2.0",
    "source_curriculum_version": "ccss-math-2026.1",
    "reviewer_state": "approved",
    "license_basis": "provider-terms:anthropic-2026-01",
    "safety_verdict": "pass",
}


def _manifest(tmp_path, items, origin="synthetic"):
    shard_path = tmp_path / "items.jsonl"
    shard_path.write_text(
        "".join(json.dumps(i) + "\n" for i in items), encoding="utf-8"
    )
    return CorpusManifest(
        name="synthetic-items",
        version="1",
        sources=(
            CorpusSource(
                id="synthetic-batch-1",
                title="Synthetic items",
                license="commercial-grant",
                license_ref="AIVO-SYNTH-2026-001",
                provenance="synthetic_generation_runs:row",
                data_origin=origin,
                shards=(shard_from_file(tmp_path, shard_path),),
            ),
        ),
    )


def test_a_fully_attributed_item_passes():
    assert validate_item_provenance(FULL_ITEM, "here") == []


def test_every_missing_field_is_named():
    issues = validate_item_provenance({"text": "bare"}, "here")
    for fname in (
        "generating_model",
        "generation_prompt_version",
        "source_curriculum_version",
        "reviewer_state",
        "license_basis",
        "safety_verdict",
    ):
        assert f"here:missing:{fname}" in issues


def test_curriculum_pin_may_be_null_but_never_absent():
    item = dict(FULL_ITEM, source_curriculum_version=None)
    assert validate_item_provenance(item, "here") == []
    item = {k: v for k, v in FULL_ITEM.items() if k != "source_curriculum_version"}
    assert "here:missing:source_curriculum_version" in validate_item_provenance(item, "here")


def test_invalid_states_fail_closed():
    issues = validate_item_provenance(
        dict(FULL_ITEM, reviewer_state="auto_approved", safety_verdict="probably_fine"),
        "here",
    )
    assert any("invalid:reviewer_state" in i for i in issues)
    assert any("invalid:safety_verdict" in i for i in issues)


def test_manifest_scan_reports_every_bad_item(tmp_path):
    items = [FULL_ITEM, {"text": "unattributed"}, dict(FULL_ITEM, reviewer_state="unreviewed")]
    manifest = _manifest(tmp_path, items)
    issues = synthetic_provenance_issues(manifest, tmp_path)
    assert any(":2:missing:generating_model" in i for i in issues)
    assert not any(":1:" in i for i in issues)
    # Line 3 is well-formed (unreviewed is a VALID state)…
    assert not any(":3:missing" in i for i in issues)
    # …until the reviewed bar is demanded.
    strict = synthetic_provenance_issues(manifest, tmp_path, require_reviewed=True)
    assert any(":3:not-approved:'unreviewed'" in i for i in strict)


def test_real_origin_sources_are_not_scanned(tmp_path):
    manifest = _manifest(tmp_path, [{"text": "real prose, no synthetic fields"}], origin="real")
    assert synthetic_provenance_issues(manifest, tmp_path) == []


def test_stats_count_rather_than_estimate(tmp_path):
    items = [FULL_ITEM, dict(FULL_ITEM, reviewer_state="rejected", safety_verdict="fail")]
    manifest = _manifest(tmp_path, items)
    stats = collect_synthetic_stats(manifest, tmp_path)
    assert stats.items == 2
    assert stats.reviewer_states == {"approved": 1, "rejected": 1}
    assert stats.safety_verdicts == {"pass": 1, "fail": 1}
    assert stats.generating_models == {"claude-sonnet-5": 2}

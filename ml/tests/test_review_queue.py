"""EP-15: independent named re-review workflow (scripts/review_queue.py).

The repo ships EXACTLY the 15 delegated 2026-08-12 ledger rows;
ratification and SME rows can only come from real future runs, so every
test that needs them builds a tmp ledger. The shipped ledger file is
never touched.
"""
from __future__ import annotations

import importlib.util
import json
import shutil
from pathlib import Path

import pytest

ML_DIR = Path(__file__).resolve().parents[1]
_SPEC = importlib.util.spec_from_file_location(
    "review_queue", ML_DIR / "scripts" / "review_queue.py"
)
review_queue = importlib.util.module_from_spec(_SPEC)
assert _SPEC and _SPEC.loader
_SPEC.loader.exec_module(review_queue)

DELEGATED_IDENTITY = "platform-operator (session-directed approval, 2026-08-12)"


def nova_digest() -> str:
    manifest = json.loads(
        (ML_DIR / "datasets" / "tutor-agent" / "nova-agent.manifest.json").read_text()
    )
    return str(manifest["artifact_digest"])


def delegated_row(dataset: str = "nova-agent", digest: str | None = None) -> dict:
    return {
        "dataset": dataset,
        "artifact_digest": digest or nova_digest(),
        "reviewer": DELEGATED_IDENTITY,
        "reviewed_at": "2026-08-12T22:11:44+00:00",
        "decision": "approved",
        "sample_sha256": "0" * 64,
    }


def ratification_row(reviewer: str = "Jane Operator", digest: str | None = None) -> dict:
    return {
        "dataset": "nova-agent",
        "kind": "operator_ratification",
        "artifact_digest": digest or nova_digest(),
        "reviewer": reviewer,
        "review_date": "2026-09-01",
        "reviewed_at": "2026-09-01T10:00:00+00:00",
        "decision": "ratified",
    }


def sme_row(reviewer: str = "Dr. Priya Nair (math SME)",
            decision: str = "approved", digest: str | None = None) -> dict:
    return {
        "dataset": "nova-agent",
        "kind": "independent_sme",
        "artifact_digest": digest or nova_digest(),
        "reviewer": reviewer,
        "scope": "nova: math, grades k-2 through 9-12",
        "reviewed_at": "2026-09-02T10:00:00+00:00",
        "decision": decision,
        "notes": "curriculum accuracy spot-checked",
    }


class TestKindReclassification:
    def test_shipped_ledger_is_exactly_fifteen_delegated_rows(self):
        """The truthful shipped state: 15 kind-less rows, reclassified on
        read as delegated_operator; the file is never rewritten."""
        rows = review_queue.load_ledger()
        assert len(rows) == 15
        for row in rows:
            assert "kind" not in row  # ledger bytes untouched
            assert review_queue.row_kind(row) == "delegated_operator"
            assert row["reviewer"] == DELEGATED_IDENTITY

    def test_explicit_kinds_pass_through(self):
        assert review_queue.row_kind(ratification_row()) == "operator_ratification"
        assert review_queue.row_kind(sme_row()) == "independent_sme"
        assert review_queue.row_kind({"kind": "legal_review"}) == "legal_review"


class TestReviewPostureBlockers:
    def test_shipped_delegated_only_caps_every_manifest_at_shadow(self):
        """Current truthful state for ALL 15 manifests: delegated approval
        only — missing ratification, missing SME, capped at shadow."""
        rows = review_queue.load_ledger()
        for dataset in review_queue.TUTOR_AGENT_DATASET_NAMES:
            issues = review_queue.review_posture_blockers(dataset, rows)
            assert "missing-operator-ratification" in issues, dataset
            assert "missing-independent-sme" in issues, dataset
            assert "review-posture-incomplete:capped-at-shadow" in issues, dataset

    def test_ratification_plus_distinct_sme_completes_posture(self):
        rows = [delegated_row(), ratification_row(), sme_row()]
        assert review_queue.review_posture_blockers("nova-agent", rows) == []

    def test_sme_identity_matching_ratifier_is_refused(self):
        rows = [delegated_row(), ratification_row("Jane Operator"),
                sme_row("Jane Operator")]
        issues = review_queue.review_posture_blockers("nova-agent", rows)
        assert "independent-sme-identity-not-distinct:Jane Operator" in issues
        assert "missing-independent-sme" in issues
        assert "review-posture-incomplete:capped-at-shadow" in issues

    def test_sme_identity_matching_delegated_approver_is_refused(self):
        rows = [delegated_row(), ratification_row(), sme_row(DELEGATED_IDENTITY)]
        issues = review_queue.review_posture_blockers("nova-agent", rows)
        assert f"independent-sme-identity-not-distinct:{DELEGATED_IDENTITY}" in issues
        assert "missing-independent-sme" in issues

    def test_sme_rejection_blocks(self):
        rows = [delegated_row(), ratification_row(), sme_row(decision="rejected")]
        issues = review_queue.review_posture_blockers("nova-agent", rows)
        assert any(i.startswith("independent-sme-rejected:") for i in issues)
        assert "missing-independent-sme" in issues

    def test_stale_digest_rows_never_count(self):
        rows = [delegated_row(), ratification_row(digest="f" * 64),
                sme_row(digest="f" * 64)]
        issues = review_queue.review_posture_blockers("nova-agent", rows)
        assert "missing-operator-ratification" in issues
        assert "missing-independent-sme" in issues
        assert any("binds-stale-digest" in i for i in issues)

    def test_empty_ledger_reports_no_review_of_any_kind(self):
        issues = review_queue.review_posture_blockers("nova-agent", [])
        assert "no-review-of-any-kind" in issues


@pytest.fixture
def tmp_ledger(tmp_path, monkeypatch):
    """A tmp copy of the shipped ledger; commands append to it, never to
    the repo's."""
    path = tmp_path / "REVIEW_LEDGER.jsonl"
    shutil.copyfile(review_queue.LEDGER_PATH, path)
    monkeypatch.setattr(review_queue, "LEDGER_PATH", path)
    return path


class TestCommands:
    def test_ratify_refuses_digest_the_human_did_not_see(self, tmp_ledger):
        rc = review_queue.main([
            "ratify", "--dataset", "nova-agent",
            "--operator", "Jane Operator", "--digest", "f" * 64,
        ])
        assert rc == 1
        assert len(review_queue.load_ledger()) == 15  # nothing appended

    def test_ratify_refuses_the_pipeline_pseudonym(self, tmp_ledger):
        rc = review_queue.main([
            "ratify", "--dataset", "nova-agent",
            "--operator", DELEGATED_IDENTITY, "--digest", nova_digest(),
        ])
        assert rc == 1
        assert len(review_queue.load_ledger()) == 15

    def test_ratify_appends_a_named_bound_row(self, tmp_ledger):
        rc = review_queue.main([
            "ratify", "--dataset", "nova-agent",
            "--operator", "Jane Operator", "--digest", nova_digest(),
            "--date", "2026-09-01",
        ])
        assert rc == 0
        rows = review_queue.load_ledger()
        assert len(rows) == 16
        row = rows[-1]
        assert review_queue.row_kind(row) == "operator_ratification"
        assert row["reviewer"] == "Jane Operator"
        assert row["review_date"] == "2026-09-01"
        assert row["artifact_digest"] == nova_digest()
        issues = review_queue.review_posture_blockers("nova-agent", rows)
        assert "missing-operator-ratification" not in issues
        assert "missing-independent-sme" in issues  # still shadow-capped

    def test_sme_review_refuses_ratifier_identity(self, tmp_ledger):
        assert review_queue.main([
            "ratify", "--dataset", "nova-agent",
            "--operator", "Jane Operator", "--digest", nova_digest(),
        ]) == 0
        rc = review_queue.main([
            "sme-review", "--dataset", "nova-agent",
            "--reviewer", "Jane Operator", "--scope", "nova: math",
            "--verdict", "approve",
        ])
        assert rc == 1
        assert len(review_queue.load_ledger()) == 16

    def test_sme_review_refuses_delegated_identity(self, tmp_ledger):
        rc = review_queue.main([
            "sme-review", "--dataset", "nova-agent",
            "--reviewer", DELEGATED_IDENTITY, "--scope", "nova: math",
            "--verdict", "approve",
        ])
        assert rc == 1
        assert len(review_queue.load_ledger()) == 15

    def test_full_real_run_completes_posture(self, tmp_ledger):
        assert review_queue.main([
            "ratify", "--dataset", "nova-agent",
            "--operator", "Jane Operator", "--digest", nova_digest(),
        ]) == 0
        assert review_queue.main([
            "sme-review", "--dataset", "nova-agent",
            "--reviewer", "Dr. Priya Nair (math SME)",
            "--scope", "nova: math, grades k-2 through 9-12",
            "--verdict", "approve", "--notes", "curriculum spot-check clean",
        ]) == 0
        rows = review_queue.load_ledger()
        assert review_queue.review_posture_blockers("nova-agent", rows) == []
        # ... while every other manifest remains capped at shadow.
        issues = review_queue.review_posture_blockers("sage-agent", rows)
        assert "review-posture-incomplete:capped-at-shadow" in issues

    def test_status_runs_and_reports_shadow_cap(self, tmp_ledger, capsys):
        assert review_queue.main(["status"]) == 0
        out = capsys.readouterr().out
        assert "capped-at-shadow" in out
        assert "COMPLETE-FOR-PRODUCTION" not in out

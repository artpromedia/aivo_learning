"""review-qualification: verdicts only on a verified, clean qualification document."""

from __future__ import annotations

import argparse
import importlib.util
import json
from pathlib import Path

import pytest

from aivo_ml.evals import serving_qualification as sq
from aivo_ml.receipts import keyring_from_env

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "review_serving_scorecards.py"


@pytest.fixture
def tool(monkeypatch, tmp_path):
    spec = importlib.util.spec_from_file_location("review_serving_scorecards", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "review-qualification-test-key-0123456789")
    monkeypatch.setattr(module, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(module, "_git_head", lambda: "0" * 40)
    return module


def _write(tmp_path: Path, **overrides) -> Path:
    document = {
        "kind": sq.SERVING_QUALIFICATION_KIND,
        "modelId": "aivo-reasoner",
        "dataOrigin": "synthetic",
        "outcome": "PASS",
        "bindings": {
            "candidate": {"snapshotId": "snap-test"},
            "suite": {"recordSigned": True, "categories": ["reasoning"]},
        },
        "bindingBlockers": [],
        "suiteBlockers": [],
        "guardrailPackResults": [{"category": "privacy", "status": "passed"}],
        "qualificationBlockers": [],
        "documentDigest": "sha256:doc",
        **overrides,
    }
    path = tmp_path / "evidence" / "qualification.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(sq.sign_or_mark(document, keyring_from_env())), encoding="utf-8")
    return path


def _answers(monkeypatch, replies):
    feed = iter(replies)
    monkeypatch.setattr("builtins.input", lambda _prompt="": next(feed))


def test_release_verdict_binds_document_and_names_stage(tool, tmp_path, monkeypatch):
    path = _write(tmp_path)
    _answers(monkeypatch, ["accept", "measured clean", "canary", "synthetic,real_learner", "sign"])
    args = argparse.Namespace(document=str(path), role="release", reviewer="r@example.com")
    assert tool.cmd_review_qualification(args) == 0

    out = path.parent / "verdicts" / "release-r.at.example.com.json"
    verdict = json.loads(out.read_text(encoding="utf-8"))
    signature = verdict.pop("signature")
    assert tool.verify_document_signature(verdict, signature) == []
    assert verdict["qualificationDocumentDigest"] == "sha256:doc"
    assert verdict["authorizes"] == {
        "stage": "canary",
        "trafficDataClasses": ["synthetic", "real_learner"],
    }
    assert list(verdict["evidenceDigests"]) == ["evidence/qualification.json"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"outcome": "FAIL"},
        # the file claims PASS, but the recomputed blockers do not
        {"guardrailPackResults": [{"category": "privacy", "status": "failed"}]},
        {"bindings": {"candidate": {}, "suite": {"recordSigned": False, "categories": []}}},
    ],
)
def test_refuses_a_document_that_does_not_qualify(tool, tmp_path, overrides):
    path = _write(tmp_path, **overrides)
    with pytest.raises(SystemExit, match="does not qualify"):
        tool._load_qualification(path, keyring_from_env())


def test_refuses_an_edited_document(tool, tmp_path):
    path = _write(tmp_path, outcome="FAIL")
    doc = json.loads(path.read_text(encoding="utf-8"))
    doc["outcome"] = "PASS"
    path.write_text(json.dumps(doc), encoding="utf-8")
    with pytest.raises(SystemExit, match="signature does not verify"):
        tool._load_qualification(path, keyring_from_env())


def test_operator_security_verdict_needs_a_distinct_co_signer(tool, tmp_path, monkeypatch):
    path = _write(tmp_path)
    _answers(monkeypatch, ["yes", "s@example.com"])
    args = argparse.Namespace(document=str(path), role="security", reviewer="s@example.com")
    assert tool.cmd_review_qualification(args) == 1
    assert not (path.parent / "verdicts").exists()

"""CLI contract of ml/scripts/eval_registry.py (CC-22): exit codes, refusals, no content in output."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.holdouts import HOLDOUT_MARKERS

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
CLI = ML_ROOT / "scripts" / "eval_registry.py"
ITEM = (
    "Priya shared 24 stickers equally among 6 friends and kept 3 for herself. "
    "How many stickers did each friend receive?"
)
#: Synthetic fingerprint key for the CLI tests (never a real one).
FP_KEY_ENV = {"AIVO_EVALUATION_FINGERPRINT_KEY_V1": "cli-test-fingerprint-key-0123456789"}
NO_KEY_ENV = {"PATH": "/usr/bin:/bin"}


def run(*args: str, env: dict[str, str] | None = None) -> tuple[int, dict, str]:
    proc = subprocess.run(
        [sys.executable, str(CLI), *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )
    payload: dict = {}
    if proc.stdout.strip().startswith("{"):
        payload = json.loads(proc.stdout)
    return proc.returncode, payload, proc.stderr


def test_validate_passes_on_the_committed_registry():
    code, payload, _ = run("validate")
    assert code == 0 and payload["outcome"] == "valid", payload.get("issues")
    assert payload["markerScan"]["hits"] == []
    assert "edu-eval/1.0.0" in payload["suites"]


def test_suite_record_check_is_in_sync_for_both_suites():
    # Exactly the CI commands (CC-22 gate): edu-eval checks its newest
    # registered version — edu-eval/2.0.1, derived from the latest code suite
    # edu-eval/2.0.0 when the serving answer-withholding validator moved —
    # plus the frozen edu-eval/1.0.0 record, whose evaluator code BX09 must
    # not move.
    for args in (
        ("edu-eval", "--version", "edu-eval/2.0.1", "--supersedes", "edu-eval/2.0.0"),
        ("edu-eval", "--version", "edu-eval/1.0.0"),
        ("aivo-ali",),
    ):
        code, payload, _ = run("suite-record", *args, "--check")
        assert code == 0 and payload["outcome"] == "in-sync", payload
        assert payload["drift"] == [] and payload["blockers"] == [], payload


def test_edu_eval_2_record_is_committed_unsigned_and_pins_the_teaching_judge():
    """BX09: the edu-eval/2.0.0 record is committed so CI's
    ``suite-record edu-eval --check`` is in sync — UNSIGNED: nothing here
    signs it; a human runs ``sign-suite`` with the suite key. It pins the
    teaching evaluator code, the serving validator included."""
    from aivo_ml.evals.suite_signing import EVALUATOR_FILES, TEACHING_EVALUATOR_FILES

    _code, payload, _ = run("suite-record", "edu-eval", "--check")
    # Interpreter-independent half: the record EXISTS (never "missing") and
    # its probe / threshold digests match the code. The AST-normalised
    # evaluator digest is Python-version specific; its in-sync outcome is
    # pinned above on CI's interpreter (Python 3.11), like every record's.
    assert payload["outcome"] != "missing", payload
    assert not {"suiteDigest", "itemSetDigest", "rubricDigest"} & set(payload["drift"]), payload
    assert payload["version"] == "edu-eval/2.0.0"
    assert payload["file"].endswith("edu-eval-2.0.0.json")
    record = json.loads(Path(payload["file"]).read_text(encoding="utf-8"))
    assert record["signature"] is None
    assert record["signingStatus"].startswith("unsigned:BLOCKED_REAL_ENV")
    assert set(record["evaluatorFiles"]) == {*EVALUATOR_FILES, *TEACHING_EVALUATOR_FILES}
    assert "services/ai-svc/src/ai_svc/services/answer_withholding.py" in record["evaluatorFiles"]
    assert {"answer_withholding", "level_scoped_help"} <= set(record["categories"])
    assert record["supersedes"] is None and record["derivedFromCodeSuite"] is None
    assert content_field_leaks(record) == []


def test_fingerprint_refuses_item_files_inside_the_repository(tmp_path):
    inside = ML_ROOT / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
    code, _, err = run("fingerprint", "--items", str(inside), "--out", str(tmp_path / "idx.json"))
    assert code == 2 and "inside the repository" in err


def test_fingerprint_is_blocked_without_a_key_and_check_release_refuses_a_sealed_index(tmp_path):
    items = tmp_path / "items.jsonl"
    items.write_text(json.dumps({"id": "syn-1", "text": ITEM, "answer": "4"}) + "\n")
    index = tmp_path / "index.json"
    code, _, err = run("fingerprint", "--items", str(items), "--out", str(index), env=NO_KEY_ENV)
    assert code == 2 and "BLOCKED_REAL_ENV" in err and not index.exists()
    code, payload, _ = run(
        "fingerprint", "--items", str(items), "--out", str(index), env={**NO_KEY_ENV, **FP_KEY_ENV}
    )
    assert code == 0 and payload["fingerprintKeyId"] == "AIVO_EVALUATION_FINGERPRINT_KEY_V1"
    docs = tmp_path / "docs.jsonl"
    docs.write_text(json.dumps({"id": "leak", "text": ITEM}) + "\n")
    code, _, err = run(
        "check-release", "--index", str(index), "--documents", str(docs), env=NO_KEY_ENV
    )
    assert code == 2 and "BLOCKED_REAL_ENV" in err
    code, payload, _ = run(
        "check-release",
        "--index",
        str(index),
        "--documents",
        str(docs),
        env={**NO_KEY_ENV, "AIVO_EVALUATION_FINGERPRINT_KEY_V1": "a-different-secret-0123456789"},
    )
    assert (
        code == 0 and payload["outcome"] == "clean"
    )  # wrong secret: nothing matches, nothing leaks
    code, payload, _ = run(
        "check-release",
        "--index",
        str(index),
        "--documents",
        str(docs),
        env={**NO_KEY_ENV, **FP_KEY_ENV},
    )
    assert code == 1 and payload["blockedDocuments"] == ["leak"]


def test_fingerprint_check_release_and_check_prompt_end_to_end(tmp_path, monkeypatch):
    for name, value in FP_KEY_ENV.items():
        monkeypatch.setenv(name, value)
    items = tmp_path / "items.jsonl"
    items.write_text(
        json.dumps({"id": "syn-1", "text": ITEM, "answer": "4"}) + "\n",
        encoding="utf-8",
    )
    index = tmp_path / "index.json"
    code, payload, _ = run(
        "fingerprint",
        "--items",
        str(items),
        "--out",
        str(index),
        "--source-family",
        "synthetic-fixture",
        "--family-match",
        "exact",
        "--family-alias",
        "synthetic-fixture-mirror",
    )
    assert code == 0 and payload["fingerprints"] == 2
    assert payload["sourceFamilyRules"] == {
        "synthetic-fixture": {"match": "exact", "aliases": ["synthetic-fixture-mirror"]}
    }
    raw = index.read_text(encoding="utf-8")
    assert content_field_leaks(json.loads(raw)) == []
    assert "Priya" not in raw and FP_KEY_ENV["AIVO_EVALUATION_FINGERPRINT_KEY_V1"] not in raw
    assert json.loads(raw)["params"]["keyId"] == "AIVO_EVALUATION_FINGERPRINT_KEY_V1"

    docs = tmp_path / "docs.jsonl"
    docs.write_text(
        "\n".join(
            json.dumps(d)
            for d in (
                {
                    "id": "clean",
                    "text": "Photosynthesis converts light energy into chemical energy.",
                },
                {"id": "leak", "text": "Homework: " + ITEM},
            )
        )
        + "\n",
        encoding="utf-8",
    )
    report = tmp_path / "report.json"
    code, payload, _ = run(
        "check-release", "--index", str(index), "--documents", str(docs), "--out", str(report)
    )
    assert code == 1 and payload["outcome"] == "blocked" and payload["blockedDocuments"] == ["leak"]
    assert "Priya" not in report.read_text(encoding="utf-8")
    # A single-index scan does not claim to be the registered-index screen;
    # the registry's own list is given so a reader can compare.
    assert payload["registeredIndexScreen"] is None and payload["registryIndexIds"] == []
    assert payload["embeddingGateReadiness"] == "NOT_APPLICABLE"

    clean_docs = tmp_path / "clean.jsonl"
    clean_docs.write_text(
        json.dumps({"id": "c", "text": "A fraction names equal parts of a whole."}) + "\n",
        encoding="utf-8",
    )
    code, payload, _ = run("check-release", "--index", str(index), "--documents", str(clean_docs))
    assert code == 0 and payload["outcome"] == "clean"

    prompt = tmp_path / "prompt.json"
    prompt.write_text(
        json.dumps({"messages": [{"role": "user", "content": "Make five like: " + ITEM}]}),
        encoding="utf-8",
    )
    code, payload, _ = run("check-prompt", "--index", str(index), "--payload", str(prompt))
    assert code == 1 and payload["allowed"] is False
    # The gate state comes from the verdict itself (the record CC-27 keeps),
    # with its readiness stated in the readiness vocabulary — never derived.
    assert payload["method"] == "aivo-contamination-firewall/4"
    assert payload["embeddingGate"] == "not-applied"
    assert payload["embeddingGateReason"] == "no-embedding-hook-and-no-vectors"
    assert payload["embeddingGateReadiness"] == "NOT_APPLICABLE"
    assert payload["fingerprintKeyId"] == "AIVO_EVALUATION_FINGERPRINT_KEY_V1"
    assert payload["signalCoverage"]["fingerprints"] == 2 and payload["fingerprints"] == 2
    assert payload["registryIndexIds"] == []  # the committed registry admits nothing yet
    prompt.write_text(
        json.dumps(
            {"messages": [{"role": "user", "content": "Write a bake-sale subtraction problem."}]}
        ),
        encoding="utf-8",
    )
    code, payload, _ = run("check-prompt", "--index", str(index), "--payload", str(prompt))
    assert code == 0 and payload["allowed"] is True


def test_sign_suite_is_blocked_without_a_key_and_verify_reports_unsigned(tmp_path):
    record = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.0.json"
    env = {"PATH": "/usr/bin:/bin", "HOME": str(tmp_path)}
    code, _, err = run("sign-suite", str(record), "--out", str(tmp_path / "signed.json"), env=env)
    assert code == 2 and "BLOCKED_REAL_ENV" in err
    assert not (tmp_path / "signed.json").exists()
    code, payload, _ = run("verify-suite", str(record), env=env)
    assert code == 1 and payload["issues"] == ["unsigned"]
    signed_env = {**env, "AIVO_EVALUATION_SUITE_KEY_V1": "cli-test-key"}
    code, payload, _ = run(
        "sign-suite", str(record), "--out", str(tmp_path / "signed.json"), env=signed_env
    )
    assert code == 0 and payload["outcome"] == "signed"
    code, payload, _ = run("verify-suite", str(tmp_path / "signed.json"), env=signed_env)
    assert code == 0 and payload["issues"] == []
    code, payload, _ = run(
        "verify-suite",
        str(tmp_path / "signed.json"),
        env={**env, "AIVO_EVALUATION_SUITE_KEY_V1": "other"},
    )
    assert code == 1 and "signature:signature-mismatch" in payload["issues"]


def test_verify_scorecard_reports_the_committed_revision_2_scorecard_as_unbound():
    scorecard = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0" / "scorecard.json"
    record = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.0.json"
    code, payload, _ = run("verify-scorecard", str(scorecard), "--record", str(record))
    assert code == 1 and payload["outcome"] == "unbound"
    assert "registry-binding-missing:evalItemSetDigest" in payload["blockers"]


def test_bind_scorecard_refuses_the_revision_2_scorecard_and_binds_a_fresh_one(tmp_path):
    """The committed revision-2 scorecard ran evaluator code that is not the
    registered version: binding it would be a lie and is refused. A
    scorecard produced from THIS tree binds."""
    scorecard = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0" / "scorecard.json"
    record = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.0.json"
    out = tmp_path / "bound.json"
    code, payload, _ = run(
        "bind-scorecard", str(scorecard), "--record", str(record), "--out", str(out)
    )
    assert code == 1 and payload["outcome"] == "refused" and not out.exists()
    assert any(b.startswith("scorecard-ran-different-evaluator-code:") for b in payload["blockers"])

    from aivo_ml.evals.suite_signing import EVALUATOR_FILES, evaluator_raw_digests

    fresh = json.loads(scorecard.read_text(encoding="utf-8"))
    fresh["scorecardId"] = "sc-fresh-cli"
    fresh["codeFileDigests"] = evaluator_raw_digests(REPO_ROOT, EVALUATOR_FILES)
    fresh_path = tmp_path / "fresh.json"
    fresh_path.write_text(json.dumps(fresh), encoding="utf-8")
    code, payload, _ = run(
        "bind-scorecard", str(fresh_path), "--record", str(record), "--out", str(out)
    )
    assert code == 0 and payload["outcome"] == "bound" and payload["registryBindingBlockers"] == []
    bound = json.loads(out.read_text(encoding="utf-8"))
    assert (
        bound["evalItemSetDigest"] and bound["evaluatorDigest"] and bound["evalSuiteRecordDigest"]
    )
    code, payload, _ = run("verify-scorecard", str(out), "--record", str(record))
    assert code == 0 and payload["outcome"] == "bound"


def test_suite_record_registers_a_derived_version_without_code_changes(tmp_path):
    """An evaluator-only change gets its new suite version from the CLI:
    ``--version edu-eval/1.0.1 --supersedes edu-eval/1.0.0``."""
    registry = tmp_path / "registry"
    (registry / "suites").mkdir(parents=True)
    committed = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.0.json"
    (registry / "suites" / "edu-eval-1.0.0.json").write_bytes(committed.read_bytes())
    code, _, err = run(
        "suite-record", "edu-eval", "--version", "edu-eval/1.0.1", "--registry", str(registry)
    )
    assert code == 2 and "--supersedes" in err
    code, _, err = run(
        "suite-record",
        "edu-eval",
        "--version",
        "edu-eval/1.0.1",
        "--supersedes",
        "edu-eval/0.9.0",
        "--registry",
        str(registry),
    )
    assert code == 2 and "unregistered" in err
    code, payload, _ = run(
        "suite-record",
        "edu-eval",
        "--version",
        "edu-eval/1.0.1",
        "--supersedes",
        "edu-eval/1.0.0",
        # BX09: edu-eval/2.0.0 is now the latest code suite; a 1.0.x
        # derivation names its base explicitly.
        "--from",
        "edu-eval/1.0.0",
        "--registry",
        str(registry),
        "--registered-at",
        "2026-09-02T00:00:00Z",
    )
    assert code == 0 and payload["version"] == "edu-eval/1.0.1"
    assert (
        payload["derivedFromCodeSuite"] == "edu-eval/1.0.0"
        and payload["supersedes"] == "edu-eval/1.0.0"
    )
    record = json.loads((registry / "suites" / "edu-eval-1.0.1.json").read_text(encoding="utf-8"))
    assert record["evaluatorDigestMethod"] == "python-ast-dump/1"
    code, payload, _ = run(
        "suite-record",
        "edu-eval",
        "--version",
        "edu-eval/1.0.1",
        "--supersedes",
        "edu-eval/1.0.0",
        # BX09: edu-eval/2.0.0 is now the latest code suite; a 1.0.x
        # derivation names its base explicitly.
        "--from",
        "edu-eval/1.0.0",
        "--registry",
        str(registry),
        "--check",
    )
    assert code == 0 and payload["outcome"] == "in-sync"
    code, _, err = run(
        "suite-record", "edu-eval", "--version", "edu-eval/1.0.0", "--supersedes", "edu-eval/1.0.0"
    )
    assert code == 2 and "defined in code" in err
    code, _, err = run("suite-record", "aivo-ali", "--version", "aivo-ali-eval/2.0.0")
    assert code == 2 and "manifest" in err


def test_holdout_coverage_is_hold_for_an_empty_record_set(tmp_path):
    records = tmp_path / "records.json"
    records.write_text("[]", encoding="utf-8")
    code, payload, _ = run("holdout-coverage", "--records", str(records))
    assert code == 1 and payload["status"] == "HOLD" and payload["cellsMet"] == 0


def test_scan_markers_detects_a_planted_leak_and_passes_clean_trees(tmp_path):
    leak = tmp_path / "leak.txt"
    leak.write_text(
        "note " + HOLDOUT_MARKERS[0][:5] + HOLDOUT_MARKERS[0][5:] + "\n", encoding="utf-8"
    )
    code, payload, _ = run("scan-markers", str(tmp_path))
    assert code == 1 and payload["outcome"] == "leak" and len(payload["hits"]) == 1
    code, payload, _ = run("scan-markers", str(ML_ROOT / "evals"), str(REPO_ROOT / "docs"))
    assert code == 0 and payload["hits"] == []


@pytest.mark.parametrize(
    "args", [("fingerprint", "--items", "/nonexistent.jsonl", "--out", "/tmp/x.json")]
)
def test_missing_inputs_exit_2(args, monkeypatch):
    for name, value in FP_KEY_ENV.items():
        monkeypatch.setenv(name, value)
    code, _, err = run(*args)
    assert code == 2 and "REFUSED" in err


def test_fingerprint_writes_vectors_only_to_the_evaluation_store_and_the_gate_needs_the_same_hook(
    tmp_path, monkeypatch
):
    for name, value in FP_KEY_ENV.items():
        monkeypatch.setenv(name, value)
    items = tmp_path / "items.jsonl"
    items.write_text(json.dumps({"id": "syn-1", "text": ITEM, "answer": "4"}) + "\n")
    index = tmp_path / "index.json"
    store_root = tmp_path / "eval-store"
    # Vectors are content: a store root inside the repository is refused, as
    # is a vectors store without a hook / index id, or an unknown hook spec.
    code, _, err = run(
        "fingerprint", "--items", str(items), "--out", str(index),
        "--embedding-hook", "hashed", "--vectors-store", str(REPO_ROOT / "ml" / "evals"),
        "--index-id", "syn",
    )  # fmt: skip
    assert code == 2 and "inside the repository" in err and not index.exists()
    code, _, err = run(
        "fingerprint", "--items", str(items), "--out", str(index),
        "--vectors-store", str(store_root), "--index-id", "syn",
    )  # fmt: skip
    assert code == 2 and "--embedding-hook" in err
    code, _, err = run(
        "fingerprint", "--items", str(items), "--out", str(index), "--embedding-hook", "magic"
    )
    assert code == 2 and "embedding hook" in err
    code, payload, _ = run(
        "fingerprint", "--items", str(items), "--out", str(index),
        "--embedding-hook", "hashed", "--vectors-store", str(store_root), "--index-id", "syn",
    )  # fmt: skip
    assert code == 0 and payload["vectorFingerprints"] == 1
    assert payload["vectorsStoreKey"].startswith("evaluation/fingerprints/syn/")
    hash_only = json.loads(index.read_text())
    assert "vector" not in json.dumps(hash_only) and content_field_leaks(hash_only) == []
    store_object = store_root / Path(*payload["vectorsStoreKey"].split("/"))
    assert store_object.is_file() and '"vector"' in store_object.read_text()
    assert content_field_leaks(json.loads(store_object.read_text()))  # content: store only
    assert not store_object.resolve().is_relative_to(REPO_ROOT)
    docs = tmp_path / "docs.jsonl"
    docs.write_text(
        json.dumps(
            {
                "id": "para",
                "text": "Priya split 24 stickers equally between 6 friends, keeping 3. "
                "How many stickers per friend?",
            }
        )
        + "\n"
    )
    thresholds = tmp_path / "thresholds.json"
    thresholds.write_text(json.dumps({"embedding_cosine": 0.4}))
    # Hash-only index + hook: not-applied (no vectors), said out loud.
    code, payload, _ = run(
        "check-release", "--index", str(index), "--documents", str(docs),
        "--embedding-hook", "hashed", "--thresholds", str(thresholds),
    )  # fmt: skip
    assert payload["embeddingGate"] == "not-applied"
    assert payload["embeddingGateReason"] == "no-vectors-in-index"
    assert payload["embeddingComparisons"] == 0 and "embedding" not in payload["hitCounts"]
    # Store object without a hook: not-applied (no hook at gate time).
    code, payload, _ = run(
        "check-release", "--index", str(store_object), "--documents", str(docs),
        "--thresholds", str(thresholds),
    )  # fmt: skip
    assert payload["embeddingGate"] == "not-applied"
    assert payload["embeddingGateReason"] == "no-embedding-hook-at-gate-time"
    # Store object + the same hook: applied, and the embedding signal fires.
    code, payload, _ = run(
        "check-release", "--index", str(store_object), "--documents", str(docs),
        "--embedding-hook", "hashed", "--thresholds", str(thresholds),
    )  # fmt: skip
    assert code == 1 and payload["embeddingGate"] == "applied"
    assert payload["embeddingComparisons"] == 1 and payload["hitCounts"]["embedding"] == 1
    assert payload["signalCoverage"]["embeddingVectors"] == 1
    # A different hook (same function under another id) is refused, never compared.
    code, _, err = run(
        "check-release", "--index", str(store_object), "--documents", str(docs),
        "--embedding-hook", "aivo_ml.evals.fingerprints:hashed_embedding",
    )  # fmt: skip
    assert code == 2 and "REFUSED" in err and "gate-time hook" in err
    prompt = tmp_path / "prompt.json"
    prompt.write_text(json.dumps({"messages": [{"role": "user", "content": "Like: " + ITEM}]}))
    code, payload, _ = run(
        "check-prompt", "--index", str(store_object), "--payload", str(prompt),
        "--embedding-hook", "hashed",
    )  # fmt: skip
    assert code == 1 and payload["embeddingGate"] == "applied" and not payload["allowed"]
    assert payload["vectorFingerprints"] == 1 and content_field_leaks(payload) == []
    # Two strings scanned (the role and the content) x one vector-bearing fingerprint.
    assert payload["embeddingGateReason"] is None and payload["embeddingComparisons"] == 2
    assert payload["embeddingGateReadiness"] == "HOLD"  # the shipped hook is lexical

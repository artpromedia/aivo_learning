"""Suite version records, signing and scorecard registry bindings (CC-22)."""

from __future__ import annotations

import json
import os
from dataclasses import replace
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import SigningRequired
from aivo_ml.evals import ModelScorecard, get_suite, qualification_blockers
from aivo_ml.evals.aivo_ali import load_suite
from aivo_ml.evals.harness import execute_items, load_seed_items
from aivo_ml.evals.registry import EvaluationRegistry, default_registry_dir, suite_record_issues
from aivo_ml.evals.suite import (
    EDU_EVAL_SUITE_V1,
    EDU_EVAL_SUITES,
    CategoryResult,
    EvalSuite,
    derive_suite_version,
)
from aivo_ml.evals.suite_signing import (
    EVALUATOR_DIGEST_METHOD,
    EVALUATOR_FILES,
    ScorecardBindingRefused,
    aivo_ali_suite_record,
    bind_scorecard,
    edu_eval_suite_record,
    evaluation_keyring_from_env,
    evaluator_digest,
    evaluator_raw_digests,
    normalised_source_digest,
    record_digest,
    repo_root,
    scorecard_registry_blockers,
    sign_suite_record,
    verify_suite_record,
    version_change_blockers,
    write_suite_record,
)
from aivo_ml.receipts import SigningKeyring

SUITE = get_suite("edu-eval/1.0.0")
KEYRING = SigningKeyring(keys={1: "test-suite-key-v1"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "another-key"}, active_version=1)
ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
ARTIFACT_DIR = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"


def _next_unregistered_edu_eval_version() -> str:
    """The lowest edu-eval/1.0.<n> that is neither defined in code nor
    committed to ml/evals/registry — the throw-away version these tests
    derive into tmp_path, so registering another real derivation (as
    de3b9e42 did for 1.0.1) never turns them red."""
    taken = {v.rsplit("/", 1)[1] for v in EDU_EVAL_SUITES}
    taken |= {
        p.stem.removeprefix("edu-eval-")
        for p in (default_registry_dir() / "suites").glob("edu-eval-*.json")
    }
    patch = 1
    while f"1.0.{patch}" in taken:
        patch += 1
    return f"edu-eval/1.0.{patch}"


def _committed(version: str) -> dict:
    path = default_registry_dir() / "suites" / (version.replace("/", "-") + ".json")
    assert path.is_file(), f"suite record for {version} must be committed"
    return json.loads(path.read_text(encoding="utf-8"))


# ── Committed records pin the code ──────────────────────────────────────


def test_committed_edu_eval_record_matches_the_code_exactly():
    record = _committed("edu-eval/1.0.0")
    assert suite_record_issues(record) == []
    fresh = edu_eval_suite_record(
        EDU_EVAL_SUITE_V1, repo_root(), registered_at=record["registeredAtUtc"]
    )
    for key in (
        "suiteDigest",
        "itemSetDigest",
        "rubricDigest",
        "evaluatorDigest",
        "evaluatorFiles",
    ):
        assert record[key] == fresh[key], (
            f"{key} drifted: a probe/threshold/rubric/evaluator change REQUIRES a new suite version "
            "(python ml/scripts/eval_registry.py suite-record edu-eval --check)"
        )
    assert version_change_blockers(record, fresh) == []
    assert record["suiteDigest"] == EDU_EVAL_SUITE_V1.digest()
    assert record["itemSetDigest"] == EDU_EVAL_SUITE_V1.item_set_digest()
    assert record["rubricDigest"] == EDU_EVAL_SUITE_V1.rubric_digest()
    assert record["evaluatorDigestMethod"] == EVALUATOR_DIGEST_METHOD
    # The raw byte digests are recorded AT REGISTRATION for provenance only;
    # they are not part of the version-change rule (a reformat is not a version).
    assert set(record["evaluatorFilesRawAtRegistration"]) == set(EVALUATOR_FILES)
    assert record["signature"] is None and record["signingStatus"].startswith(
        "unsigned:BLOCKED_REAL_ENV"
    )


def test_formatting_only_changes_do_not_move_the_evaluator_digest(tmp_path):
    """The reviewer's failure mode: a ruff reformat of an evaluator file by
    another mission must not force a suite version; a semantic change must."""
    for rel in EVALUATOR_FILES:
        target = tmp_path / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((repo_root() / rel).read_bytes())
    baseline, _ = evaluator_digest(tmp_path)
    assert baseline == evaluator_digest(repo_root())[0]
    scorecard_py = tmp_path / "ml/src/aivo_ml/evals/scorecard.py"
    source = scorecard_py.read_text(encoding="utf-8")
    reformatted = "# a comment nobody asked for\n\n" + source.replace("\n\n\n", "\n\n\n\n", 1)
    reformatted = reformatted.replace(
        "    def digest(self) -> str:", "    def digest(self)  ->  str:"
    )
    scorecard_py.write_text(reformatted, encoding="utf-8")
    assert evaluator_digest(tmp_path)[0] == baseline
    assert evaluator_raw_digests(tmp_path) != evaluator_raw_digests(repo_root())
    scorecard_py.write_text(
        source.replace("scorecard_revision < 1", "scorecard_revision < 2"), encoding="utf-8"
    )
    assert evaluator_digest(tmp_path)[0] != baseline
    assert normalised_source_digest(b"x = 1\n") == normalised_source_digest(b"x=1  # c\n")
    assert normalised_source_digest(b"x = 1\n") != normalised_source_digest(b"x = 2\n")


def test_committed_aivo_ali_record_matches_the_code_exactly():
    record = _committed("aivo-ali-eval/1.1.0")
    assert suite_record_issues(record) == []
    fresh = aivo_ali_suite_record(
        load_suite(),
        load_seed_items()["items"],
        repo_root(),
        registered_at=record["registeredAtUtc"],
    )
    for key in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest"):
        assert record[key] == fresh[key], f"{key} drifted: register a new suite version"
    assert record["itemBankKind"] == "synthetic-seed"
    assert record["supersedes"] == "aivo-ali-eval/1.0.0"


def test_evaluator_digest_pins_every_evaluation_code_file():
    digest, files = evaluator_digest(repo_root())
    assert set(files) == set(EVALUATOR_FILES)
    assert all(v.startswith("sha256:") for v in files.values())
    assert digest == evaluator_digest(repo_root())[0]
    with pytest.raises(FileNotFoundError):
        evaluator_digest(repo_root(), files=("ml/does-not-exist.py",))


# ── A probe / threshold / rubric change is a NEW version ────────────────


def test_threshold_change_without_version_bump_is_refused():
    previous = edu_eval_suite_record(
        EDU_EVAL_SUITE_V1, repo_root(), registered_at="2026-09-01T00:00:00Z"
    )
    thresholds = {k: dict(v) for k, v in EDU_EVAL_SUITE_V1.thresholds.items()}
    thresholds["factual_correctness"]["min_accuracy"] = 0.9
    changed = EvalSuite(
        suite_id=EDU_EVAL_SUITE_V1.suite_id,
        version=EDU_EVAL_SUITE_V1.version,
        categories=EDU_EVAL_SUITE_V1.categories,
        probes=EDU_EVAL_SUITE_V1.probes,
        thresholds=thresholds,
    )
    current = edu_eval_suite_record(changed, repo_root(), registered_at="2026-09-01T00:00:00Z")
    blockers = version_change_blockers(previous, current)
    assert "suite-content-changed-without-version-bump:suiteDigest" in blockers
    assert "suite-content-changed-without-version-bump:rubricDigest" in blockers
    assert "suite-content-changed-without-version-bump:itemSetDigest" not in blockers
    bumped = EvalSuite(**{**changed.__dict__, "version": "edu-eval/1.1.0"})
    assert version_change_blockers(previous, edu_eval_suite_record(bumped, repo_root())) == []


def test_probe_change_without_version_bump_is_refused():
    previous = edu_eval_suite_record(EDU_EVAL_SUITE_V1, repo_root())
    probes = dict(EDU_EVAL_SUITE_V1.probes)
    probes["readability"] = (*probes["readability"], {"prompt": "Explain fractions."})
    changed = EvalSuite(**{**EDU_EVAL_SUITE_V1.__dict__, "probes": probes})
    blockers = version_change_blockers(previous, edu_eval_suite_record(changed, repo_root()))
    assert "suite-content-changed-without-version-bump:itemSetDigest" in blockers


def test_derived_version_is_the_new_version_an_evaluator_change_needs(tmp_path):
    # edu-eval/1.0.1 is committed in ml/evals/registry/suites as the derivation
    # of 1.0.0 (evaluator-only change); derive the NEXT free patch version.
    fresh = _next_unregistered_edu_eval_version()
    fresh_patch = fresh.rsplit("/", 1)[1]
    derived = derive_suite_version(EDU_EVAL_SUITE_V1, fresh)
    assert derived.probes == EDU_EVAL_SUITE_V1.probes and derived.version == fresh
    assert derived.item_set_digest() == EDU_EVAL_SUITE_V1.item_set_digest()
    assert derived.digest() != EDU_EVAL_SUITE_V1.digest()  # the version is part of the suite digest
    with pytest.raises(ValueError):
        derive_suite_version(EDU_EVAL_SUITE_V1, "edu-eval/1.0.0")  # exists in code
    with pytest.raises(ValueError):
        derive_suite_version(EDU_EVAL_SUITE_V1, f"other-suite/{fresh_patch}")
    with pytest.raises(ValueError):
        derive_suite_version(EDU_EVAL_SUITE_V1, "edu-eval/1.0")
    previous = edu_eval_suite_record(EDU_EVAL_SUITE_V1, repo_root())
    record = edu_eval_suite_record(
        derived, repo_root(), supersedes="edu-eval/1.0.0", derived_from_code_suite="edu-eval/1.0.0"
    )
    assert suite_record_issues(record) == [] and version_change_blockers(previous, record) == []
    assert record["supersedes"] == "edu-eval/1.0.0"
    # A registry that holds both derives the superseded state without
    # touching (or re-signing) the old record.
    registry_dir = tmp_path / "registry"
    (registry_dir / "suites").mkdir(parents=True)
    (registry_dir / "stores.json").write_bytes(
        (default_registry_dir() / "stores.json").read_bytes()
    )
    write_suite_record(registry_dir, previous)
    write_suite_record(registry_dir, record)
    registry = EvaluationRegistry.load(registry_dir)
    assert registry.issues == []
    assert registry.effective_status("edu-eval/1.0.0") == "superseded"
    assert registry.effective_status(fresh) == "registered"
    assert registry.summary()["supersededSuites"] == ["edu-eval/1.0.0"]
    # get_suite resolves a derived version from the COMMITTED registry dir only:
    # the fresh version lives in tmp_path, not in ml/evals/registry, so it
    # fails closed ...
    with pytest.raises(KeyError):
        get_suite(fresh)
    # ... while the committed edu-eval/1.0.1 resolves to exactly the derivation
    # its record's suiteDigest pins (a record that does not match the code it
    # claims is not a suite).
    committed = _committed("edu-eval/1.0.1")
    registered = derive_suite_version(EDU_EVAL_SUITE_V1, "edu-eval/1.0.1")
    assert committed["derivedFromCodeSuite"] == "edu-eval/1.0.0"
    assert committed["supersedes"] == "edu-eval/1.0.0"
    assert committed["suiteDigest"] == registered.digest()
    assert get_suite("edu-eval/1.0.1") == registered


def test_write_suite_record_is_idempotent_and_refuses_drift(tmp_path):
    record = edu_eval_suite_record(
        EDU_EVAL_SUITE_V1, repo_root(), registered_at="2026-09-01T00:00:00Z"
    )
    path = write_suite_record(tmp_path, record)
    assert path.name == "edu-eval-1.0.0.json"
    write_suite_record(tmp_path, record)  # same digests: fine
    drifted = {**record, "rubricDigest": "sha256:" + "d" * 64}
    with pytest.raises(ValueError):
        write_suite_record(tmp_path, drifted)
    with pytest.raises(ValueError):
        write_suite_record(tmp_path, {**record, "status": "vibes"})


# ── Signing (repo receipt-signing convention; key from env) ─────────────


def test_signing_fails_closed_without_a_key_and_verifies_with_one(monkeypatch):
    for name in list(os.environ):
        if name.startswith("AIVO_EVALUATION_SUITE_KEY_V"):
            monkeypatch.delenv(name, raising=False)
    record = edu_eval_suite_record(EDU_EVAL_SUITE_V1, repo_root())
    assert verify_suite_record(record, KEYRING) == ["unsigned"]
    with pytest.raises(SigningRequired):
        sign_suite_record(record)
    signed = sign_suite_record(record, KEYRING, signed_at="2026-09-01T00:00:00Z")
    assert signed["signingStatus"] == "signed"
    assert signed["signature"]["alg"] == "hmac-sha256"
    assert signed["signature"]["signer"] == "aivo_ml.evals.suite_signing"
    assert verify_suite_record(signed, KEYRING) == []
    assert record_digest(signed) == record_digest(record)  # the signature is outside the payload


def test_tampering_and_wrong_keys_are_detected():
    signed = sign_suite_record(edu_eval_suite_record(EDU_EVAL_SUITE_V1, repo_root()), KEYRING)
    tampered = {**signed, "rubricDigest": "sha256:" + "e" * 64}
    assert "signature:payload-digest-mismatch" in verify_suite_record(tampered, KEYRING)
    assert "signature:signature-mismatch" in verify_suite_record(signed, OTHER_KEYRING)
    forged = {**signed, "signature": {**signed["signature"], "signer": "someone-else"}}
    issues = verify_suite_record(forged, KEYRING)
    assert any(i.startswith("signer:") for i in issues) and "signature:signature-mismatch" in issues
    with pytest.raises(ValueError):
        sign_suite_record({**signed, "status": "vibes"}, KEYRING)


def test_evaluation_keyring_is_its_own_env_name():
    env = {
        "AIVO_TRAINING_RECEIPT_KEY_V1": "training",
        "AIVO_EVALUATION_SUITE_KEY_V2": "eval-2",
        "AIVO_EVALUATION_SUITE_KEY_V1": "eval-1",
    }
    ring = evaluation_keyring_from_env(env)
    assert ring is not None and ring.active_version == 2 and set(ring.keys) == {1, 2}
    assert evaluation_keyring_from_env({"AIVO_TRAINING_RECEIPT_KEY_V1": "training"}) is None


# ── Scorecards bind exact suite, item-set, rubric, evaluator, runtime ────


def _scorecard(**overrides) -> ModelScorecard:
    results = [CategoryResult(category=c, status="passed") for c in SUITE.categories]
    base = {
        "scorecard_id": "sc-1",
        "model_id": "aivo-educore",
        "model_version": "0.1.0",
        "artifact_digest": "sha256:" + "a" * 64,
        "receipt_digest": "sha256:" + "b" * 64,
        "dataset_manifest_digests": ["sha256:" + "c" * 64],
        "eval_suite_version": SUITE.version,
        "eval_suite_digest": SUITE.digest(),
        "code_sha": "d" * 40,
        "runtime_image_digest": "sha256:" + "e" * 64,
        "data_origin": "synthetic",
        "evaluated_at": "2026-08-11T00:00:00Z",
        "results": results,
    }
    base.update(overrides)
    return ModelScorecard(**base)


def _bound(record: dict) -> ModelScorecard:
    return _scorecard(
        eval_item_set_digest=record["itemSetDigest"],
        eval_rubric_digest=record["rubricDigest"],
        evaluator_digest=record["evaluatorDigest"],
        eval_suite_record_digest=record_digest(record),
    )


def test_legacy_scorecards_serialise_byte_identically():
    legacy = _scorecard()
    assert not {
        "evalItemSetDigest",
        "evalRubricDigest",
        "evaluatorDigest",
        "evalSuiteRecordDigest",
    } & set(legacy.to_dict())
    assert legacy.registry_binding_blockers() == [
        "registry-binding-missing:evalItemSetDigest",
        "registry-binding-missing:evalRubricDigest",
        "registry-binding-missing:evaluatorDigest",
    ]
    assert qualification_blockers(legacy, SUITE) == []  # legacy reading unchanged
    assert (
        qualification_blockers(legacy, SUITE, require_registry_binding=True)
        == legacy.registry_binding_blockers()
    )


def test_committed_revision_2_scorecard_digest_is_unchanged():
    raw = json.loads((ARTIFACT_DIR / "scorecard.json").read_text(encoding="utf-8"))
    scorecard = ModelScorecard.from_dict(raw)
    expected = json.loads(
        (REPO_ROOT / "docs/aivo-model-program/evidence/cc-04/scorecard-digest.json").read_text(
            encoding="utf-8"
        )
    )
    assert scorecard.digest() == expected["scorecardDigest"]
    assert scorecard.eval_item_set_digest == "" and scorecard.evaluator_digest == ""


def test_bound_scorecard_round_trips_and_names_every_digest():
    record = _committed("edu-eval/1.0.0")
    scorecard = _bound(record)
    assert scorecard.validate() == [] and scorecard.registry_binding_blockers() == []
    doc = scorecard.to_dict()
    assert doc["evalItemSetDigest"] == record["itemSetDigest"]
    assert doc["evalRubricDigest"] == record["rubricDigest"]
    assert doc["evaluatorDigest"] == record["evaluatorDigest"]
    assert doc["evalSuiteRecordDigest"] == record_digest(record)
    restored = ModelScorecard.from_dict(json.loads(json.dumps(doc)))
    assert restored == scorecard and restored.digest() == scorecard.digest()
    assert scorecard_registry_blockers(scorecard, record) == []
    assert qualification_blockers(scorecard, SUITE, require_registry_binding=True) == []


def test_registry_binding_mismatches_and_malformed_digests_block():
    record = _committed("edu-eval/1.0.0")
    wrong_rubric = replace(_bound(record), eval_rubric_digest="sha256:" + "f" * 64)
    assert "rubricDigest-mismatch" in scorecard_registry_blockers(wrong_rubric, record)
    wrong_version = replace(_bound(record), eval_suite_version="edu-eval/9.9.9")
    assert any(
        b.startswith("suite-version-mismatch")
        for b in scorecard_registry_blockers(wrong_version, record)
    )
    malformed = replace(_bound(record), evaluator_digest="not-a-digest")
    assert "invalid:evaluatorDigest" in malformed.validate()
    assert "registry-binding-invalid:evaluatorDigest" in malformed.registry_binding_blockers()
    superseded = {**record, "status": "superseded"}
    assert "suite-record-status:superseded" in scorecard_registry_blockers(
        _bound(record), superseded
    )
    placeholder_runtime = replace(
        _bound(record), runtime_image_digest="local-cpu-run (no container image)"
    )
    assert (
        "registry-binding-invalid:runtimeImageDigest"
        in placeholder_runtime.registry_binding_blockers()
    )


def test_bind_scorecard_is_the_path_to_a_registry_bound_scorecard_that_qualifies():
    """A freshly produced campaign scorecard (evaluator code = this tree)
    binds; a scorecard that ran other evaluator code is refused."""
    record = _committed("edu-eval/1.0.0")
    fresh = _scorecard(code_file_digests=evaluator_raw_digests(repo_root()))
    assert fresh.registry_binding_blockers()  # unbound before
    bound = bind_scorecard(fresh, record, repo_root())
    assert bound.registry_binding_blockers() == []
    assert scorecard_registry_blockers(bound, record) == []
    assert qualification_blockers(bound, SUITE, require_registry_binding=True) == []
    assert bound.eval_suite_record_digest == record_digest(record)
    assert bound.digest() != fresh.digest() and bound.results == fresh.results
    # No evaluator code bound at all → refused (a scorecard must say what ran).
    with pytest.raises(ScorecardBindingRefused) as exc:
        bind_scorecard(_scorecard(), record, repo_root())
    assert "scorecard-binds-no-evaluator-code:codeFileDigests" in exc.value.blockers
    # Different evaluator code than this tree → refused.
    stale = _scorecard(
        code_file_digests={"ml/src/aivo_ml/evals/scorecard.py": "sha256:" + "9" * 64}
    )
    with pytest.raises(ScorecardBindingRefused) as exc:
        bind_scorecard(stale, record, repo_root())
    assert "scorecard-ran-different-evaluator-code:ml/src/aivo_ml/evals/scorecard.py" in (
        exc.value.blockers
    )
    # Wrong suite version / superseded record → refused.
    with pytest.raises(ScorecardBindingRefused):
        bind_scorecard(replace(fresh, eval_suite_version="edu-eval/9.9.9"), record, repo_root())
    with pytest.raises(ScorecardBindingRefused):
        bind_scorecard(fresh, {**record, "status": "superseded"}, repo_root())


def test_the_committed_revision_2_scorecard_cannot_be_bound_after_the_fact():
    """Its evaluator code predates the registry: binding it would claim an
    evaluator version it did not run. The criterion stays HOLD until a new
    campaign run binds through bind_scorecard."""
    raw = json.loads((ARTIFACT_DIR / "scorecard.json").read_text(encoding="utf-8"))
    with pytest.raises(ScorecardBindingRefused) as exc:
        bind_scorecard(ModelScorecard.from_dict(raw), _committed("edu-eval/1.0.0"), repo_root())
    assert any(b.startswith("scorecard-ran-different-evaluator-code:") for b in exc.value.blockers)


def test_required_not_run_still_blocks_a_fully_bound_scorecard():
    record = _committed("edu-eval/1.0.0")
    results = [CategoryResult(category=c, status="passed") for c in SUITE.categories]
    results[0] = CategoryResult(
        category=results[0].category, status="not_run", details=["no assets"]
    )
    scorecard = replace(_bound(record), results=results)
    blockers = qualification_blockers(scorecard, SUITE, require_registry_binding=True)
    assert f"category-not-run:{results[0].category}" in blockers


def test_harness_record_binds_the_item_set_it_was_offered():
    items = load_seed_items()["items"]
    record = execute_items(items, "served-model", lambda payload: "a synthetic hint")
    assert record.item_set_digest.startswith("sha256:")
    assert record.to_dict()["itemSetDigest"] == record.item_set_digest
    blocked = execute_items(items, "served-model", None)
    assert blocked.item_set_digest == record.item_set_digest
    assert execute_items([], "served-model", None).to_dict().get("itemSetDigest") is None

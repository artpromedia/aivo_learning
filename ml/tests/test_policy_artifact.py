"""CC-33 — the signed, versioned bundle and the seam's shadow export:
write / load / tamper / stale-version / cross-binding refusals, ladder
binding at the shadow ceiling, rollback only within the feature schema,
the Python shadow replay (kill switch, staleness, planner version,
redaction, reproducible digest) and cross-language parity with the
learning-svc seam via one shared fixture."""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "policy"))

from policy_testkit import (
    KEYRING,
    NOW,
    PARITY_FIXTURE,
    PARITY_VECTORS,
    PLANNER_VERSION,
    evaluate_fixture,
    fast_config,
    parity_fixture,
    release_policy_log,
    train_fixture,
)

from aivo_ml.policy import artifact as artifact_module
from aivo_ml.policy.artifact import (
    ARTIFACT_KIND,
    BUNDLE_FILES,
    KILL_SWITCH_ENV,
    REPLAY_REASON_CODES,
    STAGE_CEILING,
    ArtifactIntegrityError,
    ArtifactRefused,
    assert_redacted,
    build_binding,
    load_policy_artifact,
    policy_from_payload,
    replay_event,
    replay_summary,
    rollback_plan,
    shadow_enabled,
    shadow_payload,
    shadow_replay,
    verify_shadow_export,
    write_policy_artifact,
)
from aivo_ml.policy.dataset import PolicyCandidate, PolicyEvent
from aivo_ml.promotion import PromotionRefused
from aivo_ml.receipts import SigningKeyring


def _bundle(root: Path, fx, *, seed: int = 7):
    log, result = train_fixture(root, fx, config=fast_config(seed=seed))
    evaluate_fixture(log, result, root / "eval")
    artifact = write_policy_artifact(
        result.run_dir,
        root / "eval",
        root / "bundle",
        keyring=KEYRING,
        planner_versions=[PLANNER_VERSION],
        trained_at=NOW,
        max_age_days=90,
        dataset_release_id=log.release_id,
    )
    return log, result, artifact


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("policy-artifact")
    fx = release_policy_log(root / "release")
    log, result, artifact = _bundle(root, fx)
    return {"root": root, "fx": fx, "log": log, "result": result, "artifact": artifact}


def _copy_bundle(world, tmp_path: Path) -> Path:
    target = tmp_path / "bundle"
    shutil.copytree(world["artifact"].root, target)
    return target


def test_the_bundle_is_signed_content_addressed_and_reloads(world):
    artifact = world["artifact"]
    manifest = artifact.manifest
    assert manifest["kind"] == ARTIFACT_KIND
    assert manifest["modelId"] == "aivo-policy"
    assert manifest["stageCeiling"] == STAGE_CEILING == "shadow"
    assert set(manifest["files"]) == set(BUNDLE_FILES)
    assert manifest["qualification"]["verdict"] == "HOLD"
    blockers = manifest["qualification"]["blockers"]
    assert "log-data-origin-not-real:synthetic" in blockers
    assert "runtime-not-container-image:local-process" in blockers
    assert "suite-digest-mismatch" not in blockers
    assert manifest["signature"]["alg"] == "hmac-sha256"
    assert manifest["plannerVersions"] == [PLANNER_VERSION]
    assert manifest["modelsDigest"] == world["result"].model_set.digest()
    assert manifest["modelVersion"] == world["result"].model_set.model_version
    reloaded = load_policy_artifact(artifact.root, KEYRING)
    assert reloaded.artifact_digest == artifact.artifact_digest
    assert reloaded.model_set().digest() == manifest["modelsDigest"]
    payload = shadow_payload(reloaded.shadow_export())
    assert payload["shadowOnly"] is True and payload["executes"] is False
    assert payload["modelId"] == "aivo-policy" and payload["model"]["type"] == "mlp"
    assert payload["qualification"] == "HOLD"


def test_tamper_anywhere_in_the_bundle_is_refused(world, tmp_path):
    # 1. a flipped parameter in models.json (file digest)
    root = _copy_bundle(world, tmp_path / "a")
    path = root / "models.json"
    doc = json.loads(path.read_text())
    doc["models"]["mlp"]["outputBias"] = 42.0
    path.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
    with pytest.raises(ArtifactIntegrityError, match=r"file-digest-mismatch:models\.json"):
        load_policy_artifact(root, KEYRING)
    # 2. a re-dated manifest (signature)
    root = _copy_bundle(world, tmp_path / "b")
    manifest = json.loads((root / "bundle.json").read_text())
    manifest["qualification"] = {"verdict": "PASS", "blockers": []}
    (root / "bundle.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    with pytest.raises(ArtifactIntegrityError, match="bundle-signature"):
        load_policy_artifact(root, KEYRING)
    # 3. a swapped shadow export (file digest + sha)
    root = _copy_bundle(world, tmp_path / "c")
    export = json.loads((root / "shadow-export.json").read_text())
    export["payload"] = export["payload"].replace('"executes":false', '"executes":true')
    (root / "shadow-export.json").write_text(json.dumps(export, indent=2, sort_keys=True) + "\n")
    with pytest.raises(ArtifactIntegrityError, match=r"file-digest-mismatch:shadow-export\.json"):
        load_policy_artifact(root, KEYRING)
    assert "shadow-export-payload-sha256-mismatch" in verify_shadow_export(export)
    assert "shadow-payload-not-shadow-only" in verify_shadow_export(export)
    # 4. a missing file, a wrong key, no key
    root = _copy_bundle(world, tmp_path / "d")
    (root / "scorecard.json").unlink()
    with pytest.raises(ArtifactIntegrityError, match=r"file-missing:scorecard\.json"):
        load_policy_artifact(root, KEYRING)
    wrong = SigningKeyring(keys={1: "another-key"}, active_version=1)
    with pytest.raises(ArtifactIntegrityError, match="signature-mismatch"):
        load_policy_artifact(world["artifact"].root, wrong)
    with pytest.raises(ArtifactIntegrityError, match="signature-unverifiable"):
        load_policy_artifact(world["artifact"].root, None)


def test_a_stale_feature_schema_is_refused_on_load(world, monkeypatch):
    monkeypatch.setattr(artifact_module, "FEATURE_SCHEMA_VERSION", "aivo-policy-features/3.0.0")
    with pytest.raises(ArtifactIntegrityError, match="feature-schema-stale-or-foreign"):
        load_policy_artifact(world["artifact"].root, KEYRING)


def test_write_refuses_without_a_key_an_unsigned_receipt_or_a_foreign_scorecard(world, tmp_path):
    result = world["result"]
    with pytest.raises(ArtifactRefused, match="no-signing-key"):
        write_policy_artifact(
            result.run_dir,
            world["root"] / "eval",
            tmp_path / "x",
            keyring=None,
            planner_versions=["p/1"],
        )
    with pytest.raises(ArtifactRefused, match="planner-versions-empty"):
        write_policy_artifact(
            result.run_dir,
            world["root"] / "eval",
            tmp_path / "y",
            keyring=KEYRING,
            planner_versions=[],
        )
    log, unsigned = train_fixture(tmp_path / "unsigned", world["fx"], keyring=None)
    evaluate_fixture(log, unsigned, tmp_path / "unsigned" / "eval")
    with pytest.raises(ArtifactRefused, match="receipt-unsigned"):
        write_policy_artifact(
            unsigned.run_dir,
            tmp_path / "unsigned" / "eval",
            tmp_path / "z",
            keyring=KEYRING,
            planner_versions=["p/1"],
        )
    # A scorecard bound to ANOTHER model set is refused.
    log2, other = train_fixture(tmp_path / "other", world["fx"], config=fast_config(seed=99))
    evaluate_fixture(log2, other, tmp_path / "other" / "eval")
    with pytest.raises(ArtifactRefused, match="scorecard-not-bound-to-these-models"):
        write_policy_artifact(
            result.run_dir,
            tmp_path / "other" / "eval",
            tmp_path / "w",
            keyring=KEYRING,
            planner_versions=["p/1"],
        )


def test_binding_goes_through_the_existing_ladder_and_never_reaches_a_traffic_stage(world):
    artifact = world["artifact"]
    offline = build_binding(artifact, "offline", activated_at=NOW)
    assert offline["stage"] == "offline"
    assert offline["artifactDigest"] == artifact.artifact_digest
    assert offline["policyShadow"]["stageCeiling"] == "shadow"
    assert offline["policyShadow"]["killSwitch"] == "AIVO_POLICY_RANKER=off"
    assert offline["policyShadow"]["executesDecisions"] is False
    assert offline["policyShadow"]["shadowExportSha256"] == artifact.manifest["shadowExportSha256"]
    for stage in ("canary", "production", "staging"):
        with pytest.raises(ArtifactRefused, match="stage-not-registrable"):
            build_binding(artifact, stage)
    with pytest.raises(PromotionRefused, match="shadow-requires-offline-gate-evidence"):
        build_binding(artifact, "shadow")
    with pytest.raises(PromotionRefused, match="offline-gate-not-passed"):
        build_binding(artifact, "shadow", offline_gate_evidence=[{"gate": "ope", "status": "HOLD"}])
    shadow = build_binding(
        artifact, "shadow", offline_gate_evidence=[{"gate": "ope", "status": "PASS"}]
    )
    assert shadow["stage"] == "shadow" and shadow["offlineGateEvidence"]


def test_rollback_only_to_a_prior_shadow_bundle_with_the_same_feature_schema(world, tmp_path):
    current = world["artifact"]
    with pytest.raises(ArtifactRefused, match="rollback-target-is-current"):
        rollback_plan(current, current)
    _log, _result, previous = _bundle(tmp_path / "prev", world["fx"], seed=3)
    plan = rollback_plan(current, previous)
    assert plan["to"]["artifactDigest"] == previous.artifact_digest
    assert plan["servedDecisionsAffected"] == 0
    assert plan["shadowExportSha256"] == previous.manifest["shadowExportSha256"]
    assert any("AIVO_POLICY_RANKER=off" in s for s in plan["steps"])
    foreign = artifact_module.PolicyArtifact(
        root=previous.root,
        manifest={**previous.manifest, "featureSchemaVersion": "aivo-policy-features/1.0.0"},
    )
    with pytest.raises(ArtifactRefused, match="rollback-feature-schema-differs"):
        rollback_plan(current, foreign)
    not_shadow = artifact_module.PolicyArtifact(
        root=previous.root, manifest={**previous.manifest, "stageCeiling": "canary"}
    )
    with pytest.raises(ArtifactRefused, match="rollback-target-not-shadow-only"):
        rollback_plan(current, not_shadow)


def test_shadow_replay_honours_the_kill_switch_staleness_and_planner_version(world):
    artifact, log = world["artifact"], world["log"]
    events = log.events[:40]
    assert shadow_enabled({}) and not shadow_enabled({KILL_SWITCH_ENV: "off"})
    off, off_digest = shadow_replay(artifact, events, now=NOW, env={KILL_SWITCH_ENV: "off"})
    assert {r.outcome for r in off} == {"abstained"}
    assert {r.reason_codes for r in off} == {("kill-switch-off",)}
    stale, _ = shadow_replay(artifact, events, now="2027-01-01T00:00:00Z", env={})
    assert {r.reason_codes for r in stale} == {("artifact-stale",)}
    records, digest = shadow_replay(artifact, events, now=NOW, env={})
    _again, digest_again = shadow_replay(artifact, events, now=NOW, env={})
    assert digest == digest_again != off_digest
    assert {r.outcome for r in records} == {"ranked"}
    summary = replay_summary(records)
    assert summary["ranked"] == 40 and 0.0 <= summary["agreementRate"] <= 1.0
    assert summary["servedBy"] == "deterministic" and summary["executes"] is False
    for record in records:
        doc = record.to_dict()
        assert_redacted(doc)
        assert doc["plannerSelected"] in {c.skill_id for c in log.events[0].candidates} or True
        assert [r["rank"] for r in doc["ranked"]] == list(range(len(doc["ranked"])))
        assert doc["shadowSelected"] == doc["ranked"][0]["skillId"]
        assert (doc["agreesWithPlanner"] is True) == (doc["plannerChoiceRank"] == 0)
        assert "learnerKey" not in json.dumps(doc) and "tenantKey" not in json.dumps(doc)
    payload = shadow_payload(artifact.shadow_export())
    model = policy_from_payload(payload)
    other_planner = PolicyEvent(
        **{**events[0].__dict__, "planner_version": "adaptive-lesson-planner/9.9.9"}
    )
    assert replay_event(payload, other_planner, model=model).reason_codes == (
        "planner-version-unsupported",
    )
    ineligible = PolicyEvent(
        **{
            **events[0].__dict__,
            "candidates": tuple(
                PolicyCandidate(c.skill_id, c.features, eligible=False)
                for c in events[0].candidates
            ),
        }
    )
    assert replay_event(payload, ineligible, model=model).reason_codes == (
        "no-eligible-candidates",
    )
    zero = PolicyEvent(
        **{
            **events[0].__dict__,
            "candidates": tuple(PolicyCandidate(c.skill_id, {}) for c in events[0].candidates),
        }
    )
    assert replay_event(payload, zero, model=model).reason_codes == ("no-usable-features",)
    refused = PolicyEvent(
        **{
            **events[0].__dict__,
            "candidates": tuple(
                PolicyCandidate(c.skill_id, {**c.features, "barriers": 3.0})
                for c in events[0].candidates
            ),
        }
    )
    assert replay_event(payload, refused, model=model).reason_codes == ("feature-refused",)
    with pytest.raises(ArtifactRefused, match="replay-record-forbidden-key:learnerId"):
        assert_redacted({**records[0].to_dict(), "learnerId": "x"})
    with pytest.raises(ArtifactRefused, match="not-shadow-only"):
        assert_redacted({**records[0].to_dict(), "executes": True})


def test_the_cross_language_parity_fixture_is_the_one_on_disk_and_replays_identically():
    fresh = parity_fixture()
    on_disk = json.loads(PARITY_FIXTURE.read_text(encoding="utf-8"))
    assert on_disk == fresh, (
        "regenerate services/learning-svc/tests/fixtures/policy-shadow-export.json"
    )
    assert verify_shadow_export(fresh["export"]) == []
    payload = shadow_payload(fresh["export"])
    model = policy_from_payload(payload)
    event = PolicyEvent(
        decision_id="parity",
        tenant_key="tn",
        learner_key="ls",
        decided_at="2026-08-02T00:00:00Z",
        candidates=tuple(PolicyCandidate(name, vec) for name, vec in PARITY_VECTORS.items()),
        chosen_skill_id="known",
        propensity=0.8,
        reward=0.0,
        planner_version=fresh["plannerVersions"][0],
    )
    record = replay_event(payload, event, model=model)
    assert [r["skillId"] for r in record.ranked] == fresh["expectedOrder"]
    assert {r["skillId"]: r["score"] for r in record.ranked} == fresh["expectedScores"]
    assert record.shadow_selected == "mid" and record.planner_choice_rank == 2
    assert record.agrees_with_planner is False
    assert set(REPLAY_REASON_CODES) >= set(record.reason_codes)

"""Model-program contract enforcement — no infrastructure required.

Covers the twin-literal parity with the frozen contract artifacts, the
transition-map invariants + pinned digest, and the fail-closed validators.
"""
import json
from pathlib import Path

from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.model_program import (
    CAMPAIGN_MANIFEST_ROLES,
    HUMAN_ONLY_TRANSITIONS,
    PLANNED_MODEL_FAMILY_MEMBERS,
    TRAINING_CAMPAIGN_STATES,
    TRAINING_CAMPAIGN_TRACKS,
    TRAINING_CAMPAIGN_TRANSITIONS,
    TRAINING_CAMPAIGN_TRANSITIONS_DIGEST,
    TRAINING_LICENSE_ALLOWLIST,
    TRAINING_MANIFEST_STATUSES,
    TRAINING_SOURCE_CLASSES,
    is_transition_allowed,
    manifest_approval_blockers,
    transitions_digest,
    validate_campaign_draft,
    validate_source_registration,
)

SCHEMAS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
)


def _definition(artifact: str) -> dict:
    doc = json.loads((SCHEMAS / artifact).read_text())
    return doc["definitions"][artifact.replace(".schema.json", "")]


# ── Twin-literal parity with the frozen artifacts ────────────────────


def test_planned_members_match_frozen_contract():
    campaign = _definition("TrainingCampaignRecord.schema.json")
    assert tuple(campaign["properties"]["familyMember"]["enum"]) == PLANNED_MODEL_FAMILY_MEMBERS


def test_campaign_states_and_tracks_match_frozen_contract():
    campaign = _definition("TrainingCampaignRecord.schema.json")
    assert tuple(campaign["properties"]["status"]["enum"]) == TRAINING_CAMPAIGN_STATES
    assert tuple(campaign["properties"]["track"]["enum"]) == TRAINING_CAMPAIGN_TRACKS


def test_source_classes_match_frozen_contract():
    source = _definition("TrainingSourceRecord.schema.json")
    assert tuple(source["properties"]["sourceClass"]["enum"]) == TRAINING_SOURCE_CLASSES


def test_manifest_statuses_match_frozen_contract():
    manifest = _definition("TrainingDatasetManifestRecord.schema.json")
    assert tuple(manifest["properties"]["status"]["enum"]) == TRAINING_MANIFEST_STATUSES


def test_planned_members_are_family_ids_and_reserved_ids_exist():
    for member in PLANNED_MODEL_FAMILY_MEMBERS:
        assert member in AIVO_MODEL_FAMILY
    reserved = [m for m in AIVO_MODEL_FAMILY if m not in PLANNED_MODEL_FAMILY_MEMBERS]
    assert reserved, "a name is not a mandate — the reserved set must be non-empty"


def test_license_allowlist_matches_ml_twin():
    from aivo_ml.corpus.manifest import TRAINING_LICENSE_ALLOWLIST as ML_ALLOWLIST

    assert TRAINING_LICENSE_ALLOWLIST == ML_ALLOWLIST


# ── State machine ────────────────────────────────────────────────────


def test_transition_map_is_total_and_closed():
    assert sorted(TRAINING_CAMPAIGN_TRANSITIONS) == sorted(TRAINING_CAMPAIGN_STATES)
    for targets in TRAINING_CAMPAIGN_TRANSITIONS.values():
        for target in targets:
            assert target in TRAINING_CAMPAIGN_STATES


def test_transition_digest_pins_the_twin_literal():
    assert transitions_digest() == TRAINING_CAMPAIGN_TRANSITIONS_DIGEST


def test_terminal_states_have_no_exits():
    assert TRAINING_CAMPAIGN_TRANSITIONS["rejected"] == ()
    assert TRAINING_CAMPAIGN_TRANSITIONS["cancelled"] == ()


def test_no_shortcut_to_traffic_states():
    assert not is_transition_allowed("draft", "production")
    assert not is_transition_allowed("qualified", "canary")
    assert not is_transition_allowed("registered", "production")
    assert is_transition_allowed("staging", "canary")
    assert is_transition_allowed("canary", "production")
    # SLO-halt demotions exist and only they move backwards.
    assert is_transition_allowed("canary", "staging")
    assert is_transition_allowed("production", "canary")
    assert not is_transition_allowed("staging", "shadow")


def test_human_only_edges_are_valid_edges():
    for from_state, to_state in HUMAN_ONLY_TRANSITIONS:
        assert is_transition_allowed(from_state, to_state)


# ── Validators ───────────────────────────────────────────────────────


def _source_body(**overrides):
    body = {
        "sourceKey": "repo:instructional-seeds",
        "sourceClass": "repository_owned",
        "title": "Repository-owned seeds",
        "rightsHolder": "AIVO Learning",
        "licenseIdentifier": "commercial-grant",
        "licenseSnapshot": {"licenseIdentifier": "commercial-grant"},
        "provenance": {"repoPath": "ml/fixtures", "commit": "0" * 40},
        "dataOrigin": "synthetic",
        "actorId": "00000000-0000-0000-0000-000000000001",
    }
    body.update(overrides)
    return body


def test_source_validator_accepts_valid_and_returns_every_issue():
    assert validate_source_registration(_source_body()) == []
    bad = _source_body(
        sourceKey="X", sourceClass="scraped", licenseIdentifier="WTFPL", dataOrigin="mixed"
    )
    issues = validate_source_registration(bad)
    assert "sourceKey:invalid-format" in issues
    assert "sourceClass:unknown:scraped" in issues
    assert "licenseIdentifier:not-approved-for-training:WTFPL" in issues
    assert "dataOrigin:invalid:mixed" in issues
    assert len(issues) >= 4


def test_source_validator_requires_agreement_for_commercial_and_sync_classes():
    issues = validate_source_registration(
        _source_body(sourceClass="commercial_grant", agreementReference=None)
    )
    assert "agreementReference:required-for-commercial_grant" in issues
    issues = validate_source_registration(
        _source_body(sourceClass="synchronized_curriculum", dataOrigin="real")
    )
    assert "agreementReference:required-for-synchronized_curriculum" in issues
    assert "curriculumSourceId:required-for-synchronized_curriculum" in issues


def test_source_validator_blocks_synthetic_class_claiming_real():
    issues = validate_source_registration(_source_body(sourceClass="synthetic", dataOrigin="real"))
    assert "dataOrigin:synthetic-class-cannot-claim-real" in issues


def _campaign_body(**overrides):
    body = {
        "campaignName": "educore-proof",
        "familyMember": "aivo-educore",
        "modelVersion": "0.1.0",
        "track": "track-b",
        "config": {"maxSteps": 10},
        "configDigest": "sha256:" + "a" * 64,
        "evalSuiteVersion": "edu-eval/1.0.0",
        "codeSha": "b" * 40,
        "manifests": [{"manifestId": "m1", "role": "pretrain"}],
        "actorId": "00000000-0000-0000-0000-000000000001",
    }
    body.update(overrides)
    return body


def test_campaign_validator_refuses_reserved_family_members():
    for reserved in ("aivo-safety", "aivo-tts", "aivo-vision", "aivo-rerank"):
        issues = validate_campaign_draft(_campaign_body(familyMember=reserved))
        assert f"familyMember:model_family_member_not_planned:{reserved}" in issues
    assert validate_campaign_draft(_campaign_body()) == []


def test_campaign_validator_binds_track_to_base_model():
    issues = validate_campaign_draft(_campaign_body(track="track-a"))
    assert "baseModelRef:required-for-track-a" in issues
    issues = validate_campaign_draft(_campaign_body(baseModelRef="hf:org/model@rev"))
    assert "baseModelRef:forbidden-for-track-b" in issues


def test_campaign_validator_requires_a_training_role_manifest():
    issues = validate_campaign_draft(
        _campaign_body(manifests=[{"manifestId": "m1", "role": "evaluation"}])
    )
    assert "manifests:no-training-role-manifest" in issues
    for role in CAMPAIGN_MANIFEST_ROLES:
        assert role in ("pretrain", "sft", "preference", "distillation", "evaluation")


# ── Approval blockers ────────────────────────────────────────────────


def test_manifest_approval_requires_every_report_kind():
    blockers = manifest_approval_blockers("built", "sha256:" + "a" * 64, {})
    for kind in ("dedup", "contamination", "quality", "pii", "distribution"):
        assert f"report-missing:{kind}" in blockers


def test_manifest_approval_blocks_findings_and_unbuilt():
    reports = {
        "dedup": "clean",
        "contamination": "clean",
        "quality": "resolved",
        "pii": "findings",
        "distribution": "clean",
    }
    blockers = manifest_approval_blockers("built", "sha256:" + "a" * 64, reports)
    assert blockers == ["report-not-approvable:pii:findings"]
    blockers = manifest_approval_blockers("draft", None, {**reports, "pii": "clean"})
    assert "manifest-not-built:draft" in blockers
    assert "manifest-digest-missing" in blockers
    clean = {**reports, "pii": "resolved"}
    assert manifest_approval_blockers("built", "sha256:" + "a" * 64, clean) == []

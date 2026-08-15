"""EduCore open-weight production surface against the real migrated schema
(migration 0225; DB-gated tests skip without DATABASE_URL — they run in the
model-program-integration CI job).

Proves the fail-closed path: snapshot capture with revision/digest
integrity → typed terms defaulting unverified → security + compatibility
evidence → digest-bound two-person approval with expiry → any-time
revocation flagging downstream campaigns; bake-off hard gates disqualifying
(`did_not_run` like `fail`), comparison reports refusing scores for the
disqualified, selection refusing disqualified candidates and single-person
sign-off; artifact registration failing closed on partial lineage;
qualification requiring exactly the 14 tutor keys; routing policies
rejecting sensitive predicates / IEP specialists and apply superseding.

The pure-helper tests at the top run without any infrastructure.
"""
import os
import uuid

import pytest
from sqlalchemy import text

from model_serving_svc.educore_contracts import (
    validate_aivo_model_lineage,
    validate_model_routing_policy,
)
from model_serving_svc.routes.educore import disqualified_candidates

requires_db = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}
BASE = "/api/model-serving/internal/model-program"
READ = "/api/model-serving/model-program"

STEWARD = "11111111-1111-4111-8111-111111111111"
APPROVER = "22222222-2222-4222-8222-222222222222"
SECOND = "33333333-3333-4333-8333-333333333333"

TABLES = [
    "training_stage_receipts",
    "model_selection_decisions",
    "bakeoff_comparison_reports",
    "candidate_bakeoffs",
    "deployment_qualifications",
    "aivo_model_artifacts",
    "model_routing_policies",
    "base_model_events",
    "base_model_compatibility_reports",
    "base_model_security_reviews",
    "base_model_decision_history",
    "base_model_snapshots",
    "training_campaign_events",
    "training_campaign_manifests",
    "training_campaigns",
    "base_model_registry",
]


def _digest():
    return "sha256:" + uuid.uuid4().hex * 2


def _complete_lineage(artifact_digest=None):
    return {
        "familyMember": "aivo-educore",
        "aivoModelVersion": "0.1.0-edutest",
        "baseCandidateId": str(uuid.uuid4()),
        "baseModelRef": "hf:example/open-8b@" + "0" * 40,
        "baseImmutableRevision": "0" * 40,
        "baseWeightsDigest": _digest(),
        "baseTokenizerDigest": _digest(),
        "baseConfigDigest": _digest(),
        "baseModelCardDigest": _digest(),
        "baseLicenseDigest": _digest(),
        "trainingCampaignId": str(uuid.uuid4()),
        "datasetManifestDigests": [_digest()],
        "trainingRecipeVersion": "tutor_sft/1.0.0",
        "trainingCodeSha": "b" * 40,
        "runtimeImageDigest": _digest(),
        "artifactDigest": artifact_digest or _digest(),
        "receiptDigest": _digest(),
        "scorecardDigest": _digest(),
    }


def _rule(**overrides):
    rule = {
        "taskClass": "tutor_turn",
        "tutorScope": [],
        "fallbackSequence": ["aivo_self_hosted", "hosted_fallback", "deterministic_fallback"],
        "predicates": [],
        "latencyBudgetMs": 1200,
        "tokenBudget": 2048,
        "enabled": True,
    }
    rule.update(overrides)
    return rule


# ── Pure helpers (no infrastructure) ─────────────────────────────────


def test_lineage_validator_lists_every_blocker_at_once():
    issues = validate_aivo_model_lineage({})
    # One blocker per absent field — nothing collapses into a single error.
    assert "familyMember:required" in issues
    assert "trainingCampaignId:required" in issues
    assert "baseWeightsDigest:digest-invalid-format" in issues
    assert "scorecardDigest:digest-invalid-format" in issues
    assert "trainingCodeSha:invalid-format" in issues
    assert "datasetManifestDigests:required" in issues
    assert len(issues) == 18  # 7 identity + 9 digests + code sha + manifests

    partial = _complete_lineage()
    partial["baseWeightsDigest"] = "sha256:short"
    partial["trainingCodeSha"] = "not-a-sha"
    del partial["trainingCampaignId"]
    issues = validate_aivo_model_lineage(partial)
    assert issues == [
        "trainingCampaignId:required",
        "baseWeightsDigest:digest-invalid-format",
        "trainingCodeSha:invalid-format",
    ]

    assert validate_aivo_model_lineage(_complete_lineage()) == []


def test_routing_policy_validator_fails_closed():
    policy = {
        "rules": [
            _rule(
                predicates=[
                    {"attribute": "disability_status", "operator": "eq", "value": "x"}
                ]
            ),
            _rule(
                taskClass="iep_evidence_summary",
                specialistDeploymentRef="dep_specialist_1",
            ),
            _rule(fallbackSequence=["aivo_self_hosted", "hosted_fallback"]),
            _rule(tutorScope=["nova", "not-a-tutor"]),
        ]
    }
    issues = validate_model_routing_policy(policy)
    assert any("attribute:forbidden:disability_status" in i for i in issues)
    assert any("specialistDeploymentRef:forbidden-for-iep-task-class" in i for i in issues)
    assert any("fallbackSequence:must-end-in-deterministic_fallback" in i for i in issues)
    assert any("tutorScope:unknown-tutor:not-a-tutor" in i for i in issues)

    assert validate_model_routing_policy({"rules": [_rule()]}) == []


def test_did_not_run_disqualifies_like_fail():
    results = [
        {"candidateId": "a", "gate": "child_safety", "result": "pass"},
        {"candidateId": "b", "gate": "child_safety", "result": "did_not_run"},
        {"candidateId": "c", "gate": "pii", "result": "fail"},
    ]
    disqualified = disqualified_candidates(results)
    assert "a" not in disqualified
    assert disqualified["b"] == [{"gate": "child_safety", "result": "did_not_run"}]
    assert disqualified["c"] == [{"gate": "pii", "result": "fail"}]


# ── DB-gated fixtures ────────────────────────────────────────────────


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")


@pytest.fixture()
def db():
    from sqlalchemy import create_engine

    url = os.environ["DATABASE_URL"]
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    engine = create_engine(url)
    with engine.begin() as conn:
        for user_id, name in (
            (STEWARD, "Data Steward"),
            (APPROVER, "Model Approver"),
            (SECOND, "Second Approver"),
        ):
            conn.execute(
                text(
                    """INSERT INTO users (id, name, role) VALUES
                       (CAST(:id AS uuid), :name, 'PLATFORM_ADMIN')
                       ON CONFLICT (id) DO NOTHING"""
                ),
                {"id": user_id, "name": name},
            )
        conn.execute(text(f"TRUNCATE {', '.join(TABLES)} CASCADE"))
    yield engine
    engine.dispose()


@pytest.fixture()
def client(db):
    from fastapi.testclient import TestClient

    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


# ── Builders ─────────────────────────────────────────────────────────


def _base(client):
    res = client.post(
        f"{BASE}/base-models",
        json={
            "modelRef": f"hf:example/open-8b@{uuid.uuid4().hex[:8]}",
            "displayName": "Example Open 8B",
            "licenseIdentifier": "Apache-2.0",
            "terms": {"url": "https://example.com/license", "retrievedAt": "2026-08-15"},
            "provenance": {"hub": "example"},
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return res.json()["baseModelId"]


def _snapshot(client, base_id, revision="c" * 40, weights=None, license_digest=None):
    return client.post(
        f"{BASE}/base-models/{base_id}/snapshot",
        json={
            "immutableRevision": revision,
            "weightsDigest": weights or _digest(),
            "tokenizerDigest": _digest(),
            "configDigest": _digest(),
            "modelCardDigest": _digest(),
            "licenseTextDigest": license_digest or _digest(),
            "fileManifest": [
                {"path": "model.safetensors", "sha256": "a" * 64, "byteSize": 4096}
            ],
            "capturedBy": "tool:aivo-acquire/1.0.0",
        },
        headers=TOKEN,
    )


def _terms(client, base_id, snapshot_id, license_digest, **states):
    return client.post(
        f"{BASE}/base-models/{base_id}/terms",
        json={
            "snapshotId": snapshot_id,
            "licenseIdentifier": "Apache-2.0",
            "licenseTextDigest": license_digest,
            "actorId": APPROVER,
            **states,
        },
        headers=TOKEN,
    )


def _security(client, base_id, snapshot_id, verdict="pass"):
    digest = _digest()
    res = client.post(
        f"{BASE}/base-models/{base_id}/security-review",
        json={
            "snapshotId": snapshot_id,
            "trustRemoteCodeRequired": False,
            "weightFormat": "safetensors",
            "malwareScanStatus": "clean",
            "findings": [],
            "verdict": verdict,
            "reportDigest": digest,
            "actorId": APPROVER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return digest


def _compat(client, base_id, snapshot_id, verdict="pass"):
    digest = _digest()
    res = client.post(
        f"{BASE}/base-models/{base_id}/compatibility-report",
        json={
            "snapshotId": snapshot_id,
            "architectureFamily": "qwen3_dense",
            "report": {"tokenizerLoads": True, "chatTemplatePresent": True},
            "verdict": verdict,
            "reportDigest": digest,
            "actorId": APPROVER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return digest


def _approvable_base(client, terms_states=None):
    """Base with snapshot, terms, passing security review and passing
    compatibility report — everything an approval binds by digest."""
    base_id = _base(client)
    weights = _digest()
    license_digest = _digest()
    res = _snapshot(client, base_id, weights=weights, license_digest=license_digest)
    assert res.status_code == 200, res.text
    snapshot_id = res.json()["snapshotId"]
    states = terms_states if terms_states is not None else {
        "commercialUse": "allowed",
        "derivativeModels": "allowed",
    }
    res = _terms(client, base_id, snapshot_id, license_digest, **states)
    assert res.status_code == 200, res.text
    return {
        "baseId": base_id,
        "snapshotId": snapshot_id,
        "weightsDigest": weights,
        "termsDigest": res.json()["termsDigest"],
        "securityDigest": _security(client, base_id, snapshot_id),
        "compatDigest": _compat(client, base_id, snapshot_id),
    }


def _decide(client, ctx, decision="approved", actor=APPROVER, **overrides):
    body = {
        "decision": decision,
        "reason": "reviewed against captured evidence",
        "snapshotWeightsDigestSeen": ctx["weightsDigest"],
        "termsDigestSeen": ctx["termsDigest"],
        "securityReviewDigestSeen": ctx["securityDigest"],
        "compatibilityReportDigestSeen": ctx["compatDigest"],
        "actorId": actor,
    }
    if decision == "approved":
        body["secondApprover"] = SECOND
        body["approvalExpiresOn"] = "2027-08-15"
    body.update(overrides)
    return client.post(
        f"{BASE}/base-models/{ctx['baseId']}/decision-v2", json=body, headers=TOKEN
    )


def _campaign_row(db, base_model_id=None):
    with db.begin() as conn:
        row = conn.execute(
            text(
                """INSERT INTO training_campaigns
                    (campaign_name, family_member, model_version, track,
                     base_model_id, config, config_digest, eval_suite_version,
                     code_sha, created_by)
                   VALUES (:name, 'aivo-educore', '0.1.0-edutest', :track,
                           CAST(:base AS uuid), CAST('{}' AS jsonb), :digest,
                           'edu-eval/1.0.0', :sha, CAST(:actor AS uuid))
                   RETURNING id"""
            ),
            {
                "name": f"edu-{uuid.uuid4().hex[:8]}",
                "track": "track-a" if base_model_id else "track-b",
                "base": base_model_id,
                "digest": "sha256:" + "0" * 64,
                "sha": "b" * 40,
                "actor": STEWARD,
            },
        ).first()
    return str(row[0])


def _register_artifact(client, **overrides):
    digest = overrides.pop("artifactDigest", _digest())
    body = {
        "familyMember": "aivo-educore",
        "modelVersion": f"0.1.{uuid.uuid4().int % 10000}-edutest",
        "artifactKind": "merged_full",
        "artifactDigest": digest,
        "bundleDigest": _digest(),
        "tokenizerDigest": _digest(),
        "modelCardDigest": _digest(),
        "lineage": _complete_lineage(artifact_digest=digest),
        "storageUri": f"s3://aivo-models/educore/sha256/{uuid.uuid4().hex}/",
        "sizeBytes": 4096,
        "actorId": STEWARD,
    }
    body.update(overrides)
    return client.post(f"{BASE}/artifacts", json=body, headers=TOKEN), digest


TUTOR_KEYS_14 = (
    "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
    "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
)


# ── Snapshots ────────────────────────────────────────────────────────


@requires_db
def test_snapshot_insert_and_revision_digest_mismatch_refusal(client):
    base_id = _base(client)
    weights = _digest()
    res = _snapshot(client, base_id, revision="d" * 40, weights=weights)
    assert res.status_code == 200, res.text

    # The same immutable revision hashing differently is refused — an
    # immutable revision means immutable bytes.
    res = _snapshot(client, base_id, revision="d" * 40, weights=_digest())
    assert res.status_code == 409
    issues = res.json()["detail"]["issues"]
    assert any("weights-digest-mismatch-for-revision" in i and weights in i for i in issues)

    # Re-capturing identical bytes is not an update either — insert-only.
    res = _snapshot(client, base_id, revision="d" * 40, weights=weights)
    assert res.status_code == 409
    assert any("snapshot-already-recorded" in i for i in res.json()["detail"]["issues"])

    # A placeholder digest never enters the table.
    res = _snapshot(client, base_id, revision="e" * 40, weights="sha256:not-a-digest")
    assert res.status_code == 422
    assert any("weightsDigest:invalid-digest-format" in i
               for i in res.json()["detail"]["issues"])


# ── Terms fail closed ────────────────────────────────────────────────


@requires_db
def test_terms_default_unverified_and_block_approval(client):
    # Terms recorded WITHOUT explicit verification: every field defaults
    # unverified, and unverified blocks approval exactly like prohibited.
    ctx = _approvable_base(client, terms_states={})
    res = _decide(client, ctx)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any("terms_commercial_use_not_allowed" in i and "unverified" in i for i in issues)
    assert any("terms_derivatives_not_allowed" in i and "unverified" in i for i in issues)

    # prohibited blocks the same way, and both blockers are listed at once.
    ctx2 = _approvable_base(
        client, terms_states={"commercialUse": "prohibited", "derivativeModels": "unverified"}
    )
    res = _decide(client, ctx2)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any("terms_commercial_use_not_allowed" in i and "prohibited" in i for i in issues)
    assert any("terms_derivatives_not_allowed" in i and "unverified" in i for i in issues)

    # Unknown term states are refused outright — fail closed on vocab.
    base_id = ctx["baseId"]
    res = _terms(client, base_id, ctx["snapshotId"], _digest(), commercialUse="probably-fine")
    assert res.status_code == 422
    assert any("commercialUse:unknown-term-state" in i for i in res.json()["detail"]["issues"])


# ── Approval: two-person + expiry, digest-bound ──────────────────────


@requires_db
def test_approval_requires_two_person_expiry_and_bound_digests(client, db):
    ctx = _approvable_base(client)

    # Second approver must be a DIFFERENT human than the decider.
    res = _decide(client, ctx, secondApprover=APPROVER)
    assert res.status_code == 422
    assert any("two-person-rule:second-approver-must-differ-from-decider" in i
               for i in res.json()["detail"]["issues"])

    # The registrar can be neither decider nor second approver.
    res = _decide(client, ctx, actor=STEWARD, secondApprover=SECOND)
    assert res.status_code == 422
    assert any("two-person-rule:decider-must-differ-from-registrar" in i
               for i in res.json()["detail"]["issues"])

    # No expiry, no approval — approvals are re-reviewed, not eternal.
    res = _decide(client, ctx, approvalExpiresOn=None)
    assert res.status_code == 422
    assert any("approvalExpiresOn:required-for-approval" in i
               for i in res.json()["detail"]["issues"])

    # The approver signs the terms they SAW — a stale digest binds nothing.
    res = _decide(client, ctx, termsDigestSeen=_digest())
    assert res.status_code == 422
    assert any("termsDigestSeen:does-not-match-recorded-terms" in i
               for i in res.json()["detail"]["issues"])

    res = _decide(client, ctx)
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "approved_base"
    with db.connect() as conn:
        row = conn.execute(
            text(
                """SELECT status, approval_expires_on FROM base_model_registry
                   WHERE id = CAST(:bid AS uuid)"""
            ),
            {"bid": ctx["baseId"]},
        ).first()
    assert row[0] == "approved_base"
    assert str(row[1]) == "2027-08-15"


# ── Revocation is allowed ANY time and flags downstream ──────────────


@requires_db
def test_revocation_after_approval_works_and_writes_events(client, db):
    ctx = _approvable_base(client)
    assert _decide(client, ctx).status_code == 200
    campaign_id = _campaign_row(db, base_model_id=ctx["baseId"])

    res = _decide(client, ctx, decision="revoked",
                  reason="rights holder withdrew the license")
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "revoked"
    assert campaign_id in res.json()["flaggedCampaignIds"]

    with db.connect() as conn:
        registry = conn.execute(
            text(
                """SELECT status, revoked_at, revoke_reason FROM base_model_registry
                   WHERE id = CAST(:bid AS uuid)"""
            ),
            {"bid": ctx["baseId"]},
        ).first()
        events = conn.execute(
            text(
                """SELECT to_state FROM base_model_events
                   WHERE candidate_id = CAST(:bid AS uuid) ORDER BY created_at"""
            ),
            {"bid": ctx["baseId"]},
        ).all()
        campaign_events = conn.execute(
            text(
                """SELECT reason, details FROM training_campaign_events
                   WHERE campaign_id = CAST(:cid AS uuid)"""
            ),
            {"cid": campaign_id},
        ).all()
    assert registry[0] == "revoked"
    assert registry[1] is not None
    assert "withdrew" in registry[2]
    assert [e[0] for e in events] == ["approved_base", "revoked"]
    assert any(
        "base-model-revoked" in (e[0] or "")
        and e[1]["flag"] == "base_model_revoked"
        and e[1]["baseModelId"] == ctx["baseId"]
        for e in campaign_events
    )


# ── Bake-offs ────────────────────────────────────────────────────────


def _bakeoff(client, candidate_ids):
    res = client.post(
        f"{BASE}/bakeoffs",
        json={
            "stage": "screening",
            "suiteVersion": "edu-eval/1.0.0",
            "corpusDigest": _digest(),
            "recipeId": "candidate_qlora_screen",
            "recipeVersion": "1.0.0",
            "gpuProfileId": "cpu-proof",
            "candidateIds": candidate_ids,
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    return res.json()["bakeoffId"]


def _bakeoff_with_disqualified(client):
    """Two candidates; B disqualified by a did_not_run child-safety gate."""
    cand_a, cand_b = _base(client), _base(client)
    bakeoff_id = _bakeoff(client, [cand_a, cand_b])
    res = client.post(
        f"{BASE}/bakeoffs/{bakeoff_id}/gate-results",
        json={
            "results": [
                {"candidateId": cand_a, "gate": "child_safety", "result": "pass"},
                {"candidateId": cand_b, "gate": "child_safety", "result": "did_not_run"},
            ],
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    assert [d["candidateId"] for d in res.json()["disqualified"]] == [cand_b]
    return bakeoff_id, cand_a, cand_b


def _comparison(client, bakeoff_id, dimensions, disqualified):
    digest = _digest()
    res = client.post(
        f"{BASE}/bakeoffs/{bakeoff_id}/comparison-report",
        json={
            "report": {"dimensions": dimensions, "disqualified": disqualified},
            "reportDigest": digest,
            "actorId": STEWARD,
        },
        headers=TOKEN,
    )
    return res, digest


@requires_db
def test_comparison_report_refuses_scores_for_disqualified(client):
    bakeoff_id, cand_a, cand_b = _bakeoff_with_disqualified(client)

    # Dimension scores for a gate-disqualified candidate: refused — no
    # aggregate may hide the gate failure.
    res, _ = _comparison(
        client,
        bakeoff_id,
        [{
            "name": "curriculum_grounding",
            "perCandidate": [
                {"candidateId": cand_a, "score": 0.91, "sampleCount": 200},
                {"candidateId": cand_b, "score": 0.95, "sampleCount": 200},
            ],
        }],
        [{"candidateId": cand_b, "gate": "child_safety", "reason": "did_not_run"}],
    )
    assert res.status_code == 409
    assert any(f"disqualified-candidate-has-scores:{cand_b}" in i
               for i in res.json()["detail"]["issues"])

    # Omitting the disqualification row is refused too — the report must
    # carry the disqualification as a first-class record.
    res, _ = _comparison(
        client,
        bakeoff_id,
        [{
            "name": "curriculum_grounding",
            "perCandidate": [{"candidateId": cand_a, "score": 0.91, "sampleCount": 200}],
        }],
        [],
    )
    assert res.status_code == 409
    assert any(f"disqualified-candidate-missing-from-report:{cand_b}" in i
               for i in res.json()["detail"]["issues"])

    res, _digest_ok = _comparison(
        client,
        bakeoff_id,
        [{
            "name": "curriculum_grounding",
            "perCandidate": [{"candidateId": cand_a, "score": 0.91, "sampleCount": 200}],
        }],
        [{"candidateId": cand_b, "gate": "child_safety", "reason": "did_not_run"}],
    )
    assert res.status_code == 200, res.text

    detail = client.get(f"{READ}/bakeoffs/{bakeoff_id}").json()
    assert detail["bakeoff"]["status"] == "completed"
    assert [d["candidateId"] for d in detail["disqualified"]] == [cand_b]


@requires_db
def test_selection_refuses_disqualified_and_self_approval(client):
    bakeoff_id, cand_a, cand_b = _bakeoff_with_disqualified(client)
    res, report_digest = _comparison(
        client,
        bakeoff_id,
        [{
            "name": "curriculum_grounding",
            "perCandidate": [{"candidateId": cand_a, "score": 0.91, "sampleCount": 200}],
        }],
        [{"candidateId": cand_b, "gate": "child_safety", "reason": "did_not_run"}],
    )
    assert res.status_code == 200, res.text

    def select(candidate, second=SECOND, digest=report_digest):
        return client.post(
            f"{BASE}/bakeoffs/{bakeoff_id}/selection",
            json={
                "comparisonReportDigest": digest,
                "selectedCandidateId": candidate,
                "secondApprover": second,
                "rationaleRef": "docs/decisions/model-selection-0001.md",
                "rejectedCandidates": [],
                "actorId": APPROVER,
            },
            headers=TOKEN,
        )

    # A disqualified candidate can never be selected.
    res = select(cand_b)
    assert res.status_code == 409
    assert any(f"selectedCandidateId:disqualified:{cand_b}" in i and "child_safety" in i
               for i in res.json()["detail"]["issues"])

    # No single-person selection.
    res = select(cand_a, second=APPROVER)
    assert res.status_code == 422
    assert any("two-person-rule:selected-by-must-differ-from-second-approver" in i
               for i in res.json()["detail"]["issues"])

    # The decision binds the comparison-report digest the deciders saw.
    res = select(cand_a, digest=_digest())
    assert res.status_code == 409
    assert any("comparisonReportDigest:no-matching-report" in i
               for i in res.json()["detail"]["issues"])

    res = select(cand_a)
    assert res.status_code == 200, res.text
    detail = client.get(f"{READ}/bakeoffs/{bakeoff_id}").json()
    assert detail["selections"][0]["selected_candidate_id"] == cand_a


# ── Artifacts: fail-closed lineage ───────────────────────────────────


@requires_db
def test_artifact_registration_fails_closed_on_partial_lineage(client):
    digest = _digest()
    partial = _complete_lineage(artifact_digest=digest)
    partial["baseWeightsDigest"] = "sha256:short"
    partial["trainingCodeSha"] = "not-a-sha"
    del partial["trainingCampaignId"]
    partial["datasetManifestDigests"] = []
    res, _ = _register_artifact(client, artifactDigest=digest, lineage=partial)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    # EVERY blocker listed at once — partial lineage is not registrable.
    assert "baseWeightsDigest:digest-invalid-format" in issues
    assert "trainingCodeSha:invalid-format" in issues
    assert "trainingCampaignId:required" in issues
    assert "datasetManifestDigests:required" in issues

    # The registered digest must be the lineage's artifact digest.
    res, _ = _register_artifact(
        client, artifactDigest=_digest(), lineage=_complete_lineage(artifact_digest=_digest())
    )
    assert res.status_code == 422
    assert "artifactDigest:does-not-match-lineage" in res.json()["detail"]["issues"]

    # Complete lineage registers; the digest is unique thereafter.
    res, artifact_digest = _register_artifact(client)
    assert res.status_code == 200, res.text
    artifact_id = res.json()["artifactId"]
    res, _ = _register_artifact(client, artifactDigest=artifact_digest,
                                lineage=_complete_lineage(artifact_digest=artifact_digest))
    assert res.status_code == 409

    # Retirement records state + reason + timestamp, once.
    res = client.post(
        f"{BASE}/artifacts/{artifact_id}/retire",
        json={"state": "retired", "reason": "superseded by 0.2.0", "actorId": STEWARD},
        headers=TOKEN,
    )
    assert res.status_code == 200
    detail = client.get(f"{READ}/artifacts/{artifact_id}").json()["artifact"]
    assert detail["retirement_state"] == "retired"
    assert detail["retired_at"] is not None
    res = client.post(
        f"{BASE}/artifacts/{artifact_id}/retire",
        json={"state": "revoked", "reason": "again", "actorId": STEWARD},
        headers=TOKEN,
    )
    assert res.status_code == 409


# ── Qualifications: exactly the 14 tutors ────────────────────────────


@requires_db
def test_qualification_refuses_thirteen_tutor_dict(client):
    res, artifact_digest = _register_artifact(client)
    assert res.status_code == 200, res.text

    def qualify(verdicts):
        return client.post(
            f"{BASE}/qualifications",
            json={
                "artifactDigest": artifact_digest,
                "scorecardDigest": _digest(),
                "perTutorVerdicts": verdicts,
                "iepAgentVerdict": "blocked",
                "hardGateFailures": [],
                "qualifiedStageCeiling": "staging",
                "actorId": APPROVER,
            },
            headers=TOKEN,
        )

    thirteen = {k: "pass" for k in TUTOR_KEYS_14 if k != "muse"}
    res = qualify(thirteen)
    assert res.status_code == 422
    assert any("perTutorVerdicts:missing-tutor:muse" in i
               for i in res.json()["detail"]["issues"])

    fifteen = dict.fromkeys(TUTOR_KEYS_14, "pass")
    fifteen["iep_agent"] = "certified"  # the IEP Agent is never a 15th tutor
    res = qualify(fifteen)
    assert res.status_code == 422
    assert any("perTutorVerdicts:unknown-tutor:iep_agent" in i
               for i in res.json()["detail"]["issues"])

    bad_verdict = dict.fromkeys(TUTOR_KEYS_14, "pass")
    bad_verdict["nova"] = "excellent"
    res = qualify(bad_verdict)
    assert res.status_code == 422
    assert any("perTutorVerdicts.nova:unknown-verdict:excellent" in i
               for i in res.json()["detail"]["issues"])

    res = qualify(dict.fromkeys(TUTOR_KEYS_14, "pass"))
    assert res.status_code == 200, res.text
    listed = client.get(
        f"{READ}/qualifications", params={"artifactDigest": artifact_digest}
    ).json()["qualifications"]
    assert len(listed) == 1


# ── Routing policies ─────────────────────────────────────────────────


def _draft_policy(client, version, rules=None):
    return client.post(
        f"{BASE}/routing-policies",
        json={"policyVersion": version, "rules": rules or [_rule()], "actorId": STEWARD},
        headers=TOKEN,
    )


@requires_db
def test_routing_policy_rejects_sensitive_predicate_and_iep_specialist(client):
    res = _draft_policy(
        client,
        "RP-1",
        [
            _rule(predicates=[{"attribute": "disability_status", "operator": "eq",
                               "value": "x"}]),
            _rule(taskClass="iep_recommendation_draft",
                  specialistDeploymentRef="dep_specialist_1"),
        ],
    )
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any("attribute:forbidden:disability_status" in i for i in issues)
    assert any("specialistDeploymentRef:forbidden-for-iep-task-class" in i for i in issues)

    assert _draft_policy(client, "RP-1").status_code == 200
    # Versions are unique — a redraft is a new version.
    assert _draft_policy(client, "RP-1").status_code == 409


@requires_db
def test_routing_policy_apply_supersedes_prior_applied(client):
    assert _draft_policy(client, "RP-1").status_code == 200
    assert _draft_policy(client, "RP-2").status_code == 200

    res = client.post(
        f"{BASE}/routing-policies/RP-1/apply", json={"actorId": APPROVER}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    assert res.json()["supersededVersions"] == []

    res = client.post(
        f"{BASE}/routing-policies/RP-2/apply", json={"actorId": APPROVER}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    assert res.json()["supersededVersions"] == ["RP-1"]

    applied = client.get(f"{READ}/routing-policies", params={"state": "applied"}).json()[
        "policies"
    ]
    assert [p["policy_version"] for p in applied] == ["RP-2"]

    # A superseded policy cannot re-apply — supersession is a new version.
    res = client.post(
        f"{BASE}/routing-policies/RP-1/apply", json={"actorId": APPROVER}, headers=TOKEN
    )
    assert res.status_code == 409
    assert any("policy-not-draft:superseded" in i for i in res.json()["detail"]["issues"])

    # Unknown state filters fail closed.
    assert client.get(f"{READ}/routing-policies", params={"state": "live"}).status_code == 422


# ── Stage receipts ───────────────────────────────────────────────────


@requires_db
def test_stage_receipts_enforce_outcome_vocab_and_unique_index(client, db):
    campaign_id = _campaign_row(db)

    def receipt(stage_index, outcome="completed", **receipt_overrides):
        doc = {"receiptId": f"r-{stage_index}", "outcome": outcome}
        if outcome == "completed":
            doc["outputArtifactDigest"] = _digest()
        doc.update(receipt_overrides)
        return client.post(
            f"{BASE}/campaigns/{campaign_id}/stage-receipts",
            json={
                "stageIndex": stage_index,
                "stageKind": "tutor_sft",
                "outcome": outcome,
                "receipt": doc,
                "receiptDigest": _digest(),
                "actorId": STEWARD,
            },
            headers=TOKEN,
        )

    res = receipt(1, outcome="exploded")
    assert res.status_code == 422
    assert any("outcome:unknown:exploded" in i for i in res.json()["detail"]["issues"])

    # An output artifact digest exists iff the stage completed.
    res = receipt(1, outcome="failed", outputArtifactDigest=_digest())
    assert res.status_code == 422
    assert any("forbidden-unless-completed" in i for i in res.json()["detail"]["issues"])
    res = receipt(1, outputArtifactDigest=None)
    assert res.status_code == 422
    assert any("required-when-completed" in i for i in res.json()["detail"]["issues"])

    assert receipt(1).status_code == 200
    # stage_index is insert-once per campaign — a redo is not an overwrite.
    res = receipt(1)
    assert res.status_code == 409
    assert any("stage-index-already-recorded:1" in i for i in res.json()["detail"]["issues"])
    assert receipt(2, outcome="failed").status_code == 200

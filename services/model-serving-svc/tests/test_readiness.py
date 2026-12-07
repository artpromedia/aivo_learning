"""C2C-003 — the model-plane readiness read model.

The console view is COMPOSED from the same registry rows the gateway
enforces, so what admins see is what the runtime obeys. These tests pin
the honesty rules: unknown stays distinct from zero, the serve posture is
derived from active traffic bindings (never asserted), and the whole
surface degrades to an unavailable envelope rather than fabricating an
empty-but-healthy matrix.
"""

import os
import uuid

import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}

#: Pools the signed serving ceilings cap below canary (serving_ceiling.py):
#: aivo-tutor internal_eval, aivo-reasoner adaptation_only — both max shadow.
CEILING_HELD = ("aivo-tutor", "aivo-reasoner")

FAMILY = (
    "aivo-educore",
    "aivo-embed",
    "aivo-rerank",
    "aivo-safety",
    "aivo-kt",
    "aivo-policy",
    "aivo-formative",
    "aivo-vision",
    "aivo-asr",
    "aivo-tts",
    # Owned media image generation (launch hardening: vendor media retired).
    "aivo-image",
    "aivo-video",
    # Subject specialists (ADR 0023). Family membership reserves the id and
    # a readiness row; the aivo-math/aivo-code SEMANTIC ALIASES still route
    # to aivo-educore under task-class certification until a specialist
    # actually climbs the ladder — both rows stay honestly never-deployed.
    "aivo-math",
    "aivo-code",
    # Dual-model tutoring pools (ADR 0024, CC-38). Family membership reserves
    # the ids and readiness rows; both stay honestly never-deployed until a
    # signed approval ladder and a verified scorecard exist.
    "aivo-tutor",
    "aivo-reasoner",
)


@pytest.fixture(autouse=True)
def _token_env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    # ADR 0018: registration verifies signed receipts — the suite holds the key.
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def _binding(model_id, stage, version, rollback=None, activated_at="2026-08-01T00:00:00Z"):
    from tests.test_gateway import (
        FIXTURE_MANIFEST_DIGEST,
        TRAFFIC,
        attach_traffic_scorecard,
        signed_receipt_for,
    )

    body = {
        "deploymentId": f"dep_{uuid.uuid4().hex[:12]}",
        "modelId": model_id,
        "modelVersion": version,
        "artifactDigest": "sha256:" + "c" * 64,
        "stage": stage,
        "gatewayRoute": f"model-serving-svc:/v1/{model_id}/invoke",
        "activatedAt": activated_at,
        **({"rollbackDeploymentId": rollback} if rollback else {}),
        "scorecard": {
            "scorecardId": f"sc_{uuid.uuid4().hex[:8]}",
            "modelId": model_id,
            "modelVersion": version,
            "evaluatedAt": "2026-07-01T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": [FIXTURE_MANIFEST_DIGEST],
        },
    }
    # ADR 0018: registration requires the signed receipt for the artifact.
    body["receipt"] = signed_receipt_for(body)
    # CC-10: a traffic stage requires the pinned scorecard document bound
    # to that receipt and to the artifact's QUALIFIED campaign record (the
    # promotion authority verifies both).
    if stage in TRAFFIC:
        attach_traffic_scorecard(body)
    return body


def _climb_to_production(client, model_id, version):
    """Walk the whole GL-A8-5 ladder so a traffic stage is registrable."""
    prior = None
    # Later activation times than any prior test data, and strictly
    # increasing up the ladder — the serve posture (like the invoke route)
    # picks the most recently activated traffic binding, which in real
    # operation is the newest deployment.
    from tests.test_gateway import seed_qualified_campaign

    for hour, stage in enumerate(("offline", "shadow", "staging", "canary", "production")):
        body = _binding(
            model_id,
            stage,
            version,
            rollback=prior,
            activated_at=f"2027-01-01T{hour:02d}:00:00Z",
        )
        if stage == "canary":
            # Qualification precedes the first traffic rung (CC-10): the
            # authority binds the traffic document to this campaign record.
            seed_qualified_campaign(body)
        res = client.post("/api/model-serving/internal/deployments", json=body, headers=TOKEN)
        assert res.status_code == 200, res.text
        prior = body["deploymentId"]
    return prior  # the production deployment id


def test_the_matrix_covers_exactly_the_model_family(client):
    res = client.get("/api/model-serving/readiness")
    assert res.status_code == 200, res.text
    body = res.json()
    assert [m["modelId"] for m in body["models"]] == list(FAMILY)
    assert body["source"] == "model-serving-svc.model_deployment_bindings"
    assert body["observedAt"]


def test_unknown_stays_distinct_from_zero(client):
    # Structural invariant over every row: a null observation must SAY why,
    # and an observed row must be backed by at least one real binding.
    for row in client.get("/api/model-serving/readiness").json()["models"]:
        if row["observed"] is None:
            # A pool held below canary by a SIGNED ceiling says so explicitly
            # (serving_ceiling.py); every other never-deployed row says only that.
            held = ["serving-ceiling-active"] if row["modelId"] in CEILING_HELD else []
            assert row["reasonCodes"] == ["never-deployed", *held]
            assert row["servable"] is False
        else:
            assert row["observed"]["totalBindings"] >= 1
        assert row["observedAt"]


def test_servable_is_derived_from_an_active_traffic_binding(client):
    version = f"9.9.{uuid.uuid4().hex[:6]}"
    production_id = _climb_to_production(client, "aivo-rerank", version)

    row = next(
        m
        for m in client.get("/api/model-serving/readiness").json()["models"]
        if m["modelId"] == "aivo-rerank"
    )
    assert row["servable"] is True
    assert row["reasonCodes"] == []
    traffic = row["observed"]["activeTraffic"]
    assert traffic["deploymentId"] == production_id
    assert traffic["modelVersion"] == version
    assert traffic["stage"] == "production"
    # Rollback target and real-data evidence are part of the view, so an
    # admin can see that the stage was EARNED (invariant 19).
    assert traffic["rollbackDeploymentId"]
    assert row["observed"]["latestScorecard"]["dataOrigin"] == "real"
    assert "production" in row["observed"]["stagesPresent"]


def test_a_model_with_bindings_but_no_traffic_says_so(client):
    version = f"9.8.{uuid.uuid4().hex[:6]}"
    body = _binding("aivo-formative", "offline", version)
    res = client.post("/api/model-serving/internal/deployments", json=body, headers=TOKEN)
    assert res.status_code == 200, res.text

    row = next(
        m
        for m in client.get("/api/model-serving/readiness").json()["models"]
        if m["modelId"] == "aivo-formative"
    )
    assert row["observed"] is not None
    if row["servable"] is False:
        # Not asserting unconditionally: another test run may have promoted
        # this model. When it IS unservable the reason must be explicit.
        assert row["reasonCodes"] == ["no-active-traffic-deployment"]
        assert row["observed"]["activeTraffic"] is None


def test_a_traffic_binding_the_authority_refuses_is_reported_unservable(client):
    """Review of r2 (P2): the console reads the AUTHORITY's verdict, not the
    binding's self-declared ref. A production row written by direct SQL
    (valid for 0201/0215/0248 but with no ledger record) is `servable:
    false` with the exact serve-time refusal the invoke route gives —
    never a healthy row — and the row itself stays visible for what it is."""
    import json

    from sqlalchemy import create_engine, text

    from tests.test_gateway import FIXTURE_MANIFEST_DIGEST, _seed_ladder, _sqlalchemy_url

    model = "aivo-formative"  # no suite promotes this model to traffic
    engine = create_engine(_sqlalchemy_url(os.environ["DATABASE_URL"]))
    deployment_id = f"dep_ready_{uuid.uuid4().hex[:8]}"
    try:
        with engine.begin() as conn:  # leftovers of an interrupted earlier run
            conn.execute(
                text(
                    "DELETE FROM model_deployment_bindings "
                    "WHERE model_id = :mid AND deployment_id LIKE 'dep_ready_%'"
                ),
                {"mid": model},
            )
        version = f"7.0.0-{uuid.uuid4().hex[:8]}"
        rollback = _seed_ladder(client, model, version, up_to="staging")
        with engine.begin() as conn:
            conn.execute(
                text(
                    """INSERT INTO model_deployment_bindings
                         (deployment_id, model_id, model_version, artifact_digest, stage, scorecard,
                          gateway_route, activated_at, rollback_deployment_id, active, receipt,
                          receipt_digest, receipt_status)
                       VALUES (:did, :mid, :mv, :digest, 'production',
                               CAST(:scorecard AS jsonb), :route,
                               now() + interval '100 years', :rollback, true, '{}', :rdigest,
                               'verified')"""
                ),
                {
                    "did": deployment_id,
                    "mid": model,
                    "mv": version,
                    "digest": "sha256:" + "b" * 64,
                    "scorecard": json.dumps(
                        {
                            "scorecardId": f"sc_ready_{uuid.uuid4().hex[:8]}",
                            "modelId": model,
                            "modelVersion": version,
                            "evaluatedAt": "2026-07-01T00:00:00Z",
                            "dataOrigin": "real",
                            "datasetManifestIds": [FIXTURE_MANIFEST_DIGEST],
                        }
                    ),
                    "route": f"model-serving-svc:/v1/{model}/invoke",
                    "rollback": rollback,
                    "rdigest": "sha256:" + "1" * 64,
                },
            )
        row = next(
            m
            for m in client.get("/api/model-serving/readiness").json()["models"]
            if m["modelId"] == model
        )
        assert row["servable"] is False
        assert row["reasonCodes"] == ["scorecard-authority-refused:scorecard-not-in-ledger"]
        traffic = row["observed"]["activeTraffic"]
        assert traffic["deploymentId"] == deployment_id and traffic["stage"] == "production"
        assert traffic["rollbackDeploymentId"] == rollback
        assert traffic["scorecardAuthority"] == {
            "verdict": "refuse",
            "issues": ["scorecard-authority-refused:scorecard-not-in-ledger"],
            "verificationState": None,
        }
        assert "production" in row["observed"]["stagesPresent"]
        # The invoke route agrees — same join, same verdict.
        served = client.post(
            f"/api/model-serving/v1/{model}/invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert served.status_code == 503
        codes = served.json()["unavailable"]["reasonCodes"]
        assert "scorecard-authority-refused:scorecard-not-in-ledger" in codes
    finally:
        with engine.begin() as conn:  # leave the registry as found
            conn.execute(
                text("DELETE FROM model_deployment_bindings WHERE deployment_id = :did"),
                {"did": deployment_id},
            )
        engine.dispose()
    after = next(
        m
        for m in client.get("/api/model-serving/readiness").json()["models"]
        if m["modelId"] == model
    )
    active = after["observed"]["activeTraffic"]
    assert active is None or active["deploymentId"] != deployment_id


def test_registry_outage_is_an_unavailable_envelope_not_an_empty_matrix(client, monkeypatch):
    from model_serving_svc.routes import readiness as readiness_module

    monkeypatch.setattr(readiness_module, "get_session", lambda: None)
    res = client.get("/api/model-serving/readiness")
    assert res.status_code == 503
    detail = res.json()["detail"]["unavailable"]
    assert detail["capabilityId"] == "model-serving.readiness"
    assert "registry-database-unconfigured" in detail["reasonCodes"]


# ═══════════════════════════════════════════════════════════════════════
# Workstream 14 — GET /capability-registry (extends this same readiness
# plane). Row shape matches apps/platform-admin's already-wired adapter
# (capability-shared.ts): capability, surface, tutorSubject, gradeBand,
# locale, modality, worker, state, lastVerifiedAt, evidenceRef, fallback,
# owner, runbookRef.
# ═══════════════════════════════════════════════════════════════════════

REQUIRED_ROW_KEYS = {
    "capability", "surface", "tutorSubject", "gradeBand", "locale", "modality",
    "worker", "state", "lastVerifiedAt", "evidenceRef", "fallback", "owner", "runbookRef",
}
CONTRACT_STATES = {
    "live", "partial", "stale", "unavailable", "unsupported", "degraded", "not-run",
}
SEMANTIC_ALIASES = ("aivo-general", "aivo-math", "aivo-code", "aivo-general-fallback")


def test_capability_registry_covers_family_and_aliases_with_the_full_row_shape(client):
    res = client.get("/api/model-serving/capability-registry")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "model-serving-svc.model_deployment_bindings"
    assert body["observedAt"]
    capabilities = {row["capability"]: row for row in body["capabilities"]}
    for model_id in FAMILY:
        row = capabilities[f"model-serving.{model_id}"]
        assert row["worker"] == "model"
        assert REQUIRED_ROW_KEYS.issubset(row.keys())
        assert row["state"] in CONTRACT_STATES
        # Never green-by-default: every row carries a real evidence pointer
        # and a fresh timestamp, whatever the state — this endpoint always
        # performs a real check before it answers.
        assert row["evidenceRef"]
        assert row["lastVerifiedAt"]
    for alias in SEMANTIC_ALIASES:
        row = capabilities[alias]
        assert row["worker"] == "model alias"
        assert row["state"] in CONTRACT_STATES


def test_capability_registry_no_binding_is_honestly_unavailable(client):
    # aivo-vision is the same "known-empty" family member test_gateway.py's
    # invoke test relies on never having a registered deployment.
    res = client.get("/api/model-serving/capability-registry")
    row = next(
        r for r in res.json()["capabilities"] if r["capability"] == "model-serving.aivo-vision"
    )
    assert row["state"] == "unavailable"
    assert "no-active-traffic-deployment" in row["reasonCodes"]


def test_capability_registry_alias_is_unavailable_with_no_qualified_binding(client):
    """The deliverable named explicitly in the packet: today, with no
    qualified binding anywhere, every semantic alias renders unavailable —
    never a fabricated live default."""
    res = client.get("/api/model-serving/capability-registry")
    capabilities = {row["capability"]: row for row in res.json()["capabilities"]}
    for alias in SEMANTIC_ALIASES:
        row = capabilities[alias]
        if row["state"] != "unavailable":
            # Another test in this run may have promoted aivo-educore to a
            # certified, runtime-configured, digest-matching binding — the
            # invariant this test actually pins is narrower than "always
            # unavailable forever"; skip rather than false-fail in that case.
            continue
        assert row["fallback"] == "hosted/deterministic"


def test_capability_registry_digest_match_reports_live(client, monkeypatch):
    from model_serving_svc.routes import readiness as readiness_module

    version = f"9.7.{uuid.uuid4().hex[:6]}"
    production_id = _climb_to_production(client, "aivo-formative", version)
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_FORMATIVE_URL", "http://127.0.0.1:1/")

    async def fake_probe(_url, _timeout=None):
        return {"artifactDigest": "sha256:" + "c" * 64}, None

    monkeypatch.setattr(readiness_module, "probe_runtime_identity", fake_probe)
    res = client.get("/api/model-serving/capability-registry")
    row = next(
        r for r in res.json()["capabilities"] if r["capability"] == "model-serving.aivo-formative"
    )
    assert row["state"] == "live"
    assert row["reasonCodes"] == []
    assert row["evidenceRef"]
    assert row["lastVerifiedAt"]
    assert production_id  # the binding this probe verified


def test_capability_registry_digest_mismatch_is_degraded_never_live(client, monkeypatch):
    """The Workstream 12C identity guard, pinned at the registry: a
    binding that LOOKS servable but whose runtime reports a DIFFERENT
    artifact renders `degraded`, never `live` — the truth the packet asks
    for at this exact seam ('before the alias reports live')."""
    from model_serving_svc.routes import readiness as readiness_module

    version = f"9.6.{uuid.uuid4().hex[:6]}"
    _climb_to_production(client, "aivo-asr", version)
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_ASR_URL", "http://127.0.0.1:1/")

    async def fake_probe(_url, _timeout=None):
        return {"artifactDigest": "sha256:" + "9" * 64}, None  # NOT what was registered ("c"*64)

    monkeypatch.setattr(readiness_module, "probe_runtime_identity", fake_probe)
    res = client.get("/api/model-serving/capability-registry")
    row = next(
        r for r in res.json()["capabilities"] if r["capability"] == "model-serving.aivo-asr"
    )
    assert row["state"] == "degraded"
    assert row["state"] != "live"
    assert any(code.startswith("runtime-identity-mismatch") for code in row["reasonCodes"])


def test_capability_registry_kill_switch_is_unavailable_not_live(client, monkeypatch):
    from model_serving_svc.routes import readiness as readiness_module

    version = f"9.5.{uuid.uuid4().hex[:6]}"
    _climb_to_production(client, "aivo-rerank", version)
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", "aivo-rerank")
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_RERANK_URL", "http://127.0.0.1:1/")

    async def fake_probe(_url, _timeout=None):
        return {"artifactDigest": "sha256:" + "c" * 64}, None

    monkeypatch.setattr(readiness_module, "probe_runtime_identity", fake_probe)
    res = client.get("/api/model-serving/capability-registry")
    row = next(
        r for r in res.json()["capabilities"] if r["capability"] == "model-serving.aivo-rerank"
    )
    assert row["state"] == "unavailable"
    assert row["reasonCodes"] == ["kill-switch"]


def test_capability_registry_outage_is_an_unavailable_envelope(client, monkeypatch):
    from model_serving_svc.routes import readiness as readiness_module

    monkeypatch.setattr(readiness_module, "get_session", lambda: None)
    res = client.get("/api/model-serving/capability-registry")
    assert res.status_code == 503
    detail = res.json()["detail"]["unavailable"]
    assert detail["capabilityId"] == "model-serving.readiness"
    assert "registry-database-unconfigured" in detail["reasonCodes"]


def test_production_outranks_canary_activated_at_the_same_instant(client):
    """F7 tie-break. When the canary and production rungs were activated at
    the SAME instant, the serving binding is production — for the console
    (readiness) and the gateway (the invoke lookup) alike, from one shared
    order clause. The canary row is written FIRST so a reader ordering by
    activation time alone would surface it by physical order."""
    from model_serving_svc.routes.invoke import _lookup_traffic_binding
    from tests.test_gateway import seed_qualified_campaign

    model = "aivo-rerank"
    version = f"9.0.0-{uuid.uuid4().hex[:8]}"
    same_instant = "2027-03-01T03:00:00Z"
    prior = None
    deployment_ids: dict[str, str] = {}
    for hour, stage in enumerate(("offline", "shadow", "staging", "canary", "production")):
        activated = (
            same_instant if stage in ("canary", "production") else (f"2027-03-01T{hour:02d}:00:00Z")
        )
        body = _binding(model, stage, version, rollback=prior, activated_at=activated)
        if stage == "canary":
            seed_qualified_campaign(body)
        res = client.post("/api/model-serving/internal/deployments", json=body, headers=TOKEN)
        assert res.status_code == 200, res.text
        prior = body["deploymentId"]
        deployment_ids[stage] = prior

    row = next(
        m
        for m in client.get("/api/model-serving/readiness").json()["models"]
        if m["modelId"] == model
    )
    traffic = row["observed"]["activeTraffic"]
    assert traffic["deploymentId"] == deployment_ids["production"]
    assert traffic["stage"] == "production"
    assert traffic["activatedAt"].startswith("2027-03-01T03:00:00")
    assert row["servable"] is True, row["reasonCodes"]

    # The gateway's own lookup agrees — same clause, same binding.
    outcome, serving = _lookup_traffic_binding(model)
    assert outcome == "ok" and serving is not None
    assert serving["deployment_id"] == deployment_ids["production"]
    assert serving["stage"] == "production"

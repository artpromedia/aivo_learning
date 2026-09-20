"""Workstream 12A + F01 — the approved-stock lifecycle at registration and
serve time (DATABASE_URL required; a real row can only exist with real
evidence).

The claim under test: an unmodified upstream checkpoint may register under
the truthful `approved_stock` identity ONLY with a complete acquisition
record (every lifecycle checkpoint, both reviews decided `approved`) — and
NEVER alongside a training receipt, which would misrepresent it as
AIVO-trained. Acquisition provenance alone carries it no further than
staging: a TRAFFIC stage additionally requires the MEASURED serving
scorecard document, digest-bound to the SIGNED stock serving-qualification
record (stock_qualification.py), and the verified row in the
model_scorecards ledger is what serve time, rollback and readiness
re-resolve — exactly like a derivative. The shared stage ladder, real-data
traffic-scorecard rule, and rollback-target rule apply identically; this
file does not re-prove those (see test_gateway.py / test_receipt_gate.py)
— only what is DIFFERENT for this identity kind.

Key posture: below-traffic registrations run with NO signing key of any
kind (the autouse fixture sets none) — acquisition evidence needs no
keyring. Only the traffic-stage tests configure the qualification store,
whose signed records the gateway verifies with the SAME receipt keyring it
already holds for derivative registrations.
"""
import copy
import json
import os
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import stock_qualification
from tests.test_binding_validation import GOOD_STOCK_ACQUISITION

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}
DEPLOY_URL = "/api/model-serving/internal/deployments"
TRAFFIC = ("canary", "production")
#: The evaluation manifest the stock fixtures pin — named by CONTENT DIGEST
#: in the binding's scorecard ref, so no manifest registry is needed.
STOCK_EVAL_MANIFEST_DIGEST = "sha256:" + "d" * 64


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    # No AIVO_TRAINING_RECEIPT_KEY_V1 on purpose: an approved-stock
    # registration below traffic must never need any signing key.
    monkeypatch.delenv(stock_qualification.STORE_DIR_ENV, raising=False)


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db():
    from sqlalchemy import create_engine

    url = os.environ["DATABASE_URL"]
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = url.replace(prefix, "postgresql+psycopg2://", 1)
    engine = create_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture()
def stock_store(tmp_path, monkeypatch):
    """A configured qualification store plus the keyring the gateway needs
    to VERIFY its signed records (the same env keyring the derivative
    receipt gate already relies on)."""
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    store = tmp_path / "stock-quals"
    store.mkdir()
    monkeypatch.setenv(stock_qualification.STORE_DIR_ENV, str(store))
    return store


def stock_acquisition_digest(binding):
    """THE canonical acquisition digest for this binding — computed by the
    route's own helper so fixture and registration can never drift."""
    from model_serving_svc.routes.deployments import _canonical_digest, stock_receipt_payload

    return _canonical_digest(stock_receipt_payload(binding))


def stock_scorecard_document_for(binding, *, results=None, **overrides):
    """The MEASURED serving scorecard document for a stock candidate
    (aivo_ml.evals.ModelScorecard shape): `receiptDigest` binds the
    binding's canonical ACQUISITION digest — no training receipt exists and
    none is fabricated. Every category passed by construction: a CONTRACT
    fixture for the authority's pin/drift checks, never a statement about
    model quality."""
    from aivo_ml.evals import CategoryResult, ModelScorecard, get_suite

    suite = get_suite("edu-eval/1.0.0")
    if results is None:
        results = [
            CategoryResult(
                category=category,
                status="passed",
                metrics={"fixture": 1},
                details=["contract fixture: gateway mechanics, not model quality"],
            )
            for category in suite.categories
        ]
    ref = binding["scorecard"]
    document = ModelScorecard(
        scorecard_id=ref["scorecardId"],
        model_id=binding["modelId"],
        model_version=binding["modelVersion"],
        artifact_digest=binding["artifactDigest"],
        receipt_digest=stock_acquisition_digest(binding),
        dataset_manifest_digests=[
            m for m in ref["datasetManifestIds"] if str(m).startswith("sha256:")
        ],
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha="b" * 40,
        runtime_image_digest="sha256:" + "e" * 64,
        data_origin=ref["dataOrigin"],
        evaluated_at=ref["evaluatedAt"],
        results=results,
    ).to_dict()
    document.update(overrides)
    return document


def stock_qualification_record_for(binding, document=None, **overrides):
    """The signed-record payload the program's qualification flow issues
    (stock_qualification.RECORD_KIND shape), holding the measured document."""
    record = {
        "kind": stock_qualification.RECORD_KIND,
        "qualificationId": f"sq_{binding['scorecard']['scorecardId']}",
        "modelId": binding["modelId"],
        "modelVersion": binding["modelVersion"],
        "artifactDigest": binding["artifactDigest"],
        "acquisitionDigest": stock_acquisition_digest(binding),
        "status": "qualified",
        "scorecard": copy.deepcopy(
            document if document is not None else binding["scorecardDocument"]
        ),
        "issuedAtUtc": "2026-09-01T00:00:00Z",
        "expiresAtUtc": "2099-01-01T00:00:00Z",
        "evidenceRefs": ["ml/approvals/fixture/verdicts/fixture-verdict.json"],
    }
    record.update(overrides)
    return record


def write_signed_qualification_record(store_dir, binding, document=None, **overrides):
    """Sign and place one qualification record in the store (needs the env
    keyring — the stock_store fixture sets it)."""
    from aivo_ml.acquisition.receipts import sign_document
    from aivo_ml.receipts import keyring_from_env

    record = stock_qualification_record_for(binding, document, **overrides)
    signed = {
        **record,
        "signature": sign_document(record, stock_qualification.RECORD_SIGNER, keyring_from_env()),
    }
    path = Path(store_dir) / f"{record['qualificationId']}.json"
    path.write_text(json.dumps(signed, indent=2) + "\n", encoding="utf-8")
    return record


def _stock_binding(stage, model_id="aivo-educore", version=None, rollback=None, **overrides):
    version = version or f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    binding = {
        "deploymentId": f"dep_stock_{stage}_{uuid.uuid4().hex[:8]}",
        "modelId": model_id,
        "modelVersion": version,
        "artifactDigest": "sha256:" + "e" * 64,
        "stage": stage,
        "gatewayRoute": f"model-serving-svc:/v1/{model_id}/invoke",
        "activatedAt": "2026-08-10T00:00:00Z",
        **({"rollbackDeploymentId": rollback} if rollback else {}),
        # Deterministic per (model, version): every traffic rung of one
        # candidate cites THE one measured serving scorecard, so a single
        # qualification record backs canary and production alike.
        "scorecard": {
            "scorecardId": f"sc_stock_{version}",
            "modelId": model_id,
            "modelVersion": version,
            "evaluatedAt": "2026-08-09T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": [STOCK_EVAL_MANIFEST_DIGEST],
        },
        "identityKind": "approved_stock",
        "certifiedTaskClasses": ["math"],
        "stockAcquisition": dict(GOOD_STOCK_ACQUISITION),
    }
    binding.update(overrides)
    # F01: a TRAFFIC rung carries the measured serving document by default;
    # below traffic none exists yet, exactly like the derivative fixtures.
    if binding["stage"] in TRAFFIC and "scorecardDocument" not in binding:
        binding["scorecardDocument"] = stock_scorecard_document_for(binding)
    return binding


def _seed_stock_ladder(client, model_id, version, up_to="staging"):
    """offline→shadow→staging — the below-traffic rungs, registrable on
    acquisition evidence alone (no measured document, no signing key)."""
    last_id = None
    for stage in ("offline", "shadow", "staging"):
        b = _stock_binding(stage, model_id=model_id, version=version, rollback=last_id)
        r = client.post(DEPLOY_URL, json=b, headers=TOKEN)
        assert r.status_code == 200, r.text
        last_id = b["deploymentId"]
        if stage == up_to:
            break
    return last_id


def _seed_stock_traffic(client, store, model_id, version):
    """The full qualified path: below-traffic ladder, then canary and
    production each carrying the ONE measured document backed by the ONE
    signed qualification record."""
    staging = _seed_stock_ladder(client, model_id, version)
    canary = _stock_binding("canary", model_id=model_id, version=version, rollback=staging)
    write_signed_qualification_record(store, canary)
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 200, res.text
    prod = _stock_binding(
        "production",
        model_id=model_id,
        version=version,
        rollback=canary["deploymentId"],
        scorecard=copy.deepcopy(canary["scorecard"]),
        scorecardDocument=copy.deepcopy(canary["scorecardDocument"]),
        activatedAt="2026-08-11T00:00:00Z",
    )
    res = client.post(DEPLOY_URL, json=prod, headers=TOKEN)
    assert res.status_code == 200, res.text
    return canary, prod, res.json()


# ── Acquisition provenance: needed, sufficient ONLY below traffic ─────────


def test_approved_stock_registers_below_traffic_without_receipt_or_document(client):
    """Acquisition provenance is real evidence for the below-traffic rungs —
    and it is ONLY that: the response claims no scorecard verification, and
    `receiptStatus: verified` marks verified ACQUISITION evidence, never
    serving qualification."""
    binding = _stock_binding("offline")
    assert "receipt" not in binding and "scorecardDocument" not in binding
    res = client.post(DEPLOY_URL, json=binding, headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["identityKind"] == "approved_stock"
    assert body["receiptStatus"] == "verified"
    assert body["scorecardVerification"] is None
    assert body["scorecardStockQualificationId"] is None


def test_approved_stock_forbids_a_training_receipt(client):
    """A stock candidate carrying ANY receipt is refused outright, before
    it is ever parsed as a TrainingReceipt — accepting one would let an
    unmodified checkpoint masquerade as AIVO-trained. No signing key is
    needed to prove this: the rejection happens on the identity-kind
    check alone, ahead of receipt verification."""
    binding = _stock_binding("offline")
    binding["receipt"] = {"modelId": "aivo-educore", "notes": "not a real receipt"}
    res = client.post(DEPLOY_URL, json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any("approved_stock" in i and "forbidden" in i for i in issues)


def test_approved_stock_incomplete_acquisition_refused_with_full_issue_list(client):
    binding = _stock_binding("offline")
    binding["stockAcquisition"] = {"upstreamModelRef": "x"}  # everything else missing
    res = client.post(DEPLOY_URL, json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any(i.startswith("stockAcquisition.missing:") for i in issues)
    assert len(issues) >= 5


def test_approved_stock_pending_review_refused(client):
    binding = _stock_binding("offline")
    binding["stockAcquisition"]["securityReview"] = {
        "reviewedBy": "sec-1",
        "reviewedAt": "2026-08-03T00:00:00Z",
        "decision": "pending",
    }
    res = client.post(DEPLOY_URL, json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert "stockAcquisition.securityReview-not-approved:pending" in issues


def test_approved_stock_ladder_is_scoped_to_its_own_identity_kind(client, monkeypatch):
    """A derivative's offline row for the same (model, version) must NOT
    let an approved-stock candidate skip its own offline rung, and vice
    versa — the two identities never borrow each other's evidence."""
    from tests.test_gateway import _binding as derivative_binding

    version = f"shared-version-{uuid.uuid4().hex[:8]}"
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    derivative_offline = derivative_binding(
        model_id="aivo-safety", stage="offline", modelVersion=version
    )
    derivative_offline.pop("rollbackDeploymentId", None)
    res = client.post(DEPLOY_URL, json=derivative_offline, headers=TOKEN)
    assert res.status_code == 200, res.text

    # The SAME (modelId, modelVersion) at `shadow`, but as approved_stock —
    # the derivative's offline row must not count as its predecessor.
    stock_shadow = _stock_binding("shadow", model_id="aivo-safety", version=version)
    res = client.post(DEPLOY_URL, json=stock_shadow, headers=TOKEN)
    assert res.status_code == 422
    assert any(
        "requires-prior-verified-offline" in i for i in res.json()["detail"]["issues"]
    )


# ── The serving-qualification gate at TRAFFIC stages (F01) ─────────────────


def test_stock_traffic_stage_requires_the_measured_document(client):
    """`evaluationPassedAt` in the acquisition record and `dataOrigin:
    "real"` in the ref are caller-declared strings; a traffic stage needs
    the full measured serving scorecard document, full stop."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding(
        "canary", version=version, rollback=staging, scorecardDocument=None
    )
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    assert "scorecard:document-required-for-traffic-stage" in res.json()["detail"]["issues"]


def test_stock_traffic_without_a_qualification_store_fails_closed(client):
    """No qualification store configured → the authority refuses traffic
    rather than passing on evidence it could not consult (the stock twin of
    campaign-registry-unavailable)."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    assert (
        "scorecard:stock-qualification-registry-unavailable" in res.json()["detail"]["issues"]
    )


def test_stock_traffic_with_no_matching_record_is_refused(client, stock_store):
    """The promote-scoped attack, stock edition: a self-consistent all-pass
    document with every pin genuine — but the program never qualified this
    checkpoint. Refused; nothing reaches the registry."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    assert "scorecard:no-stock-serving-qualification" in res.json()["detail"]["issues"]


def test_stock_failed_category_blocks_traffic_even_when_program_recorded(client, stock_store):
    """Honest failing evidence — the sc-aivo-tutor-edu-eval-serving-0001
    situation — blocks traffic even with a matching qualification record:
    the categories must PASS, not merely be measured."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    canary["scorecardDocument"]["results"][0]["status"] = "failed"
    write_signed_qualification_record(stock_store, canary)  # record holds the SAME failing doc
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert "scorecard:blocker:category-failed:curriculum_grounding" in issues
    assert "scorecard:stock-qualification-scorecard-digest-mismatch" not in issues


@pytest.mark.parametrize(
    ("mutate", "label"),
    [
        (lambda d: d.update(notes="tampered after qualification"), "tampered-content"),
        (lambda d: d.update(runtimeImageDigest="sha256:" + "0" * 64), "wrong-image"),
    ],
)
def test_stock_document_drift_from_the_qualified_record_is_refused(
    client, stock_store, mutate, label
):
    """The record binds the measurement by content digest: a flipped note or
    a different runtime image — anything — refuses (the caller cannot edit
    what the program measured)."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    write_signed_qualification_record(stock_store, canary)  # pristine record
    mutate(canary["scorecardDocument"])
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422, label
    assert (
        "scorecard:stock-qualification-scorecard-digest-mismatch"
        in res.json()["detail"]["issues"]
    ), label


def test_stock_stale_qualification_record_is_refused(client, stock_store):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    write_signed_qualification_record(
        stock_store, canary, expiresAtUtc="2020-01-01T00:00:00Z"
    )
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    assert any(
        i.startswith("scorecard:stock-qualification-expired:")
        for i in res.json()["detail"]["issues"]
    )


def test_stock_revoked_record_is_refused_at_registration(client, stock_store):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    staging = _seed_stock_ladder(client, "aivo-educore", version)
    canary = _stock_binding("canary", version=version, rollback=staging)
    write_signed_qualification_record(stock_store, canary, status="revoked")
    res = client.post(DEPLOY_URL, json=canary, headers=TOKEN)
    assert res.status_code == 422
    assert (
        "scorecard:stock-qualification-not-qualified:revoked" in res.json()["detail"]["issues"]
    )


def test_stock_scope_change_invalidates_the_qualification(client, stock_store):
    """certifiedTaskClasses is INSIDE the canonical acquisition digest, so a
    widened scope re-keys the evidence: the record issued for ["math"]
    justifies nothing for ["math", "code"] — exact scope is retained however
    the receipt column is cached or replicated, because the digest IS the
    scope."""
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    canary, _prod, _ = _seed_stock_traffic(client, stock_store, "aivo-educore", version)

    widened = _stock_binding(
        "production",
        version=version,
        rollback=canary["deploymentId"],
        certifiedTaskClasses=["math", "code"],
        activatedAt="2026-08-12T00:00:00Z",
    )
    assert stock_acquisition_digest(widened) != stock_acquisition_digest(canary)
    res = client.post(DEPLOY_URL, json=widened, headers=TOKEN)
    assert res.status_code == 422
    assert "scorecard:no-stock-serving-qualification" in res.json()["detail"]["issues"]


# ── The ladder, unchanged in shape, now with measured traffic rungs ────────


def test_approved_stock_climbs_its_own_ladder(client, stock_store):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    # Jumping straight to production is refused, exactly like a derivative —
    # even with a perfect measured document and a matching signed record.
    # A rollback target is supplied so THIS check (not the unrelated
    # traffic-stage-requires-rollback-target rule) is what's exercised.
    prod = _stock_binding("production", model_id="aivo-kt", version=version, rollback="dep_prior")
    write_signed_qualification_record(stock_store, prod)
    res = client.post(DEPLOY_URL, json=prod, headers=TOKEN)
    assert res.status_code == 422
    assert any(
        i.startswith("stage-progression-violation") for i in res.json()["detail"]["issues"]
    )
    # The full ladder with the measured document at each traffic rung passes.
    _canary, _prod, registered = _seed_stock_traffic(client, stock_store, "aivo-kt", version)
    assert registered["identityKind"] == "approved_stock"
    assert registered["scorecardVerification"] == "verified"


def test_capability_registry_alias_reflects_certified_task_class(client, stock_store):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    _seed_stock_traffic(client, stock_store, "aivo-embed", version)

    # aivo-educore is the alias target, NOT aivo-embed, so both aliases
    # stay honestly unavailable regardless of what we just registered on
    # a different family member — proves the alias check reads the
    # TARGET model's bindings, not just "something exists somewhere".
    reg = client.get("/api/model-serving/capability-registry").json()
    row = next(r for r in reg["capabilities"] if r["capability"] == "model-serving.aivo-embed")
    assert row["worker"] == "model"
    assert row["state"] == "unavailable"  # no runtime configured — the honest truth
    assert row["evidenceRef"] == "model-serving-svc.model_deployment_bindings"
    assert row["lastVerifiedAt"]


# ── The positive qualified-stock path, end to end ──────────────────────────


def test_qualified_stock_production_binding_serves_with_its_ledger_row(
    client, db, stock_store, monkeypatch
):
    """The whole point of F01: a stock binding that DID earn its measured
    serving scorecard registers, gets its verified model_scorecards row
    (written by the stock serving authority, no training receipt anywhere),
    and passes the serve-time verdict — the next refusal reason is the
    runtime, exactly as for a verified derivative."""
    from sqlalchemy import text

    from model_serving_svc import scorecard_authority as authority
    from model_serving_svc.db import get_session

    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL", raising=False)
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    canary, prod, registered = _seed_stock_traffic(client, stock_store, "aivo-educore", version)
    assert registered["scorecardVerification"] == "verified"
    assert registered["scorecardPassed"] is True
    assert registered["scorecardLedger"] == "recorded"
    assert registered["scorecardCampaignId"] is None
    assert registered["scorecardStockQualificationId"] == f"sq_{canary['scorecard']['scorecardId']}"

    with get_session() as session:
        row = (
            session.execute(
                text(authority.TRAFFIC_BINDING_SQL + " WHERE b.deployment_id = :d"),
                {"d": prod["deploymentId"]},
            )
            .mappings()
            .first()
        )
    assert row is not None
    assert row["identity_kind"] == "approved_stock"
    assert row["receipt_status"] == "verified"
    # F01: the ledger row exists, verified by the STOCK serving authority.
    assert row["sc_state"] == "verified"
    assert row["sc_passed"] is True
    assert authority.traffic_binding_issues(dict(row)) == []
    with db.connect() as conn:
        verified_by, receipt = conn.execute(
            text(
                """SELECT s.verified_by, b.receipt
                     FROM model_scorecards s
                     JOIN model_deployment_bindings b ON b.deployment_id = :d
                    WHERE s.scorecard_id = :sid AND s.stage = 'production'"""
            ),
            {"d": prod["deploymentId"], "sid": prod["scorecard"]["scorecardId"]},
        ).one()
    assert verified_by == authority.STOCK_SERVING_AUTHORITY
    # Exact scope retained on the stored evidence column (what every replica
    # reads back): the certified task classes, and no training-receipt keys.
    assert receipt["certifiedTaskClasses"] == ["math"]
    assert receipt["identityKind"] == "approved_stock"
    assert "run" not in receipt and "inputs" not in receipt and "signature" not in receipt

    # The authority passes at serve time: the next reason is the runtime.
    res = client.post(
        "/api/model-serving/v1/aivo-educore/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    assert res.status_code == 503
    codes = res.json()["unavailable"]["reasonCodes"]
    assert any(c.startswith("runtime-unconfigured") for c in codes), codes


def test_stock_revoked_or_removed_evidence_stops_invocation_and_reentry(
    client, db, stock_store
):
    """Revocation propagates on both surfaces: the serve-time gate refuses
    once the verified ledger row is gone, and a revoked qualification
    record blocks any re-registration into traffic."""
    from sqlalchemy import text

    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    canary, prod, _ = _seed_stock_traffic(client, stock_store, "aivo-educore", version)

    with db.begin() as conn:
        conn.execute(
            text("DELETE FROM model_scorecards WHERE scorecard_id = :sid"),
            {"sid": prod["scorecard"]["scorecardId"]},
        )
    res = client.post(
        "/api/model-serving/v1/aivo-educore/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    assert res.status_code == 503
    assert (
        "scorecard-authority-refused:scorecard-not-in-ledger"
        in res.json()["unavailable"]["reasonCodes"]
    )

    # The program revokes the qualification record: traffic re-entry refused.
    write_signed_qualification_record(stock_store, canary, status="revoked")
    again = _stock_binding(
        "production",
        version=version,
        rollback=canary["deploymentId"],
        scorecard=copy.deepcopy(canary["scorecard"]),
        scorecardDocument=copy.deepcopy(canary["scorecardDocument"]),
        activatedAt="2026-08-12T00:00:00Z",
    )
    res = client.post(DEPLOY_URL, json=again, headers=TOKEN)
    assert res.status_code == 422
    assert (
        "scorecard:stock-qualification-not-qualified:revoked" in res.json()["detail"]["issues"]
    )


def test_stock_rollback_target_without_its_ledger_row_is_refused(client, db, stock_store):
    """Rollback re-activation into traffic is a promotion: the stock target
    must still resolve its verified ledger row, or the rollback is refused
    and nothing flips."""
    from sqlalchemy import text

    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    canary, first_prod, _ = _seed_stock_traffic(client, stock_store, "aivo-educore", version)
    second = _stock_binding(
        "production",
        version=version,
        rollback=first_prod["deploymentId"],
        scorecard=copy.deepcopy(canary["scorecard"]),
        scorecardDocument=copy.deepcopy(canary["scorecardDocument"]),
        activatedAt="2026-08-12T00:00:00Z",
    )
    assert client.post(DEPLOY_URL, json=second, headers=TOKEN).status_code == 200
    with db.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM model_scorecards WHERE scorecard_id = :sid AND stage = 'production'"
            ),
            {"sid": canary["scorecard"]["scorecardId"]},
        )
    res = client.post(
        f"/api/model-serving/internal/deployments/{second['deploymentId']}/rollback",
        headers=TOKEN,
    )
    assert res.status_code == 409, res.text
    issues = res.json()["detail"]["issues"]
    assert "rollback-target-scorecard:scorecard-not-in-ledger" in issues
    # The second production binding stays active — nothing was flipped.
    listed = client.get(
        "/api/model-serving/deployments",
        params={"modelId": "aivo-educore", "active": True},
        headers=TOKEN,
    ).json()["deployments"]
    active = {
        d["deployment_id"]
        for d in listed
        if d["model_version"] == version and d["stage"] == "production"
    }
    assert active == {second["deploymentId"]}


def test_stock_concurrent_promotion_race_is_a_409_not_a_500(
    client, db, stock_store, monkeypatch
):
    """Two racing stock promotions of the same measured scorecard at the
    same stage: the second INSERT hits the unique (scorecard_id, stage)
    index — the 409 conflict envelope, and the losing binding is not
    registered."""
    from sqlalchemy import text

    from model_serving_svc import scorecard_authority as authority

    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    canary, prod, _ = _seed_stock_traffic(client, stock_store, "aivo-educore", version)
    # Simulate the race: the lookup that precedes the INSERT sees nothing.
    monkeypatch.setattr(
        authority,
        "_LEDGER_LOOKUP",
        text("SELECT scorecard_digest, verification_state FROM model_scorecards WHERE false"),
    )
    second = _stock_binding(
        "production",
        version=version,
        rollback=canary["deploymentId"],
        scorecard=copy.deepcopy(canary["scorecard"]),
        scorecardDocument=copy.deepcopy(canary["scorecardDocument"]),
        activatedAt="2026-08-12T00:00:00Z",
    )
    res = client.post(DEPLOY_URL, json=second, headers=TOKEN)
    assert res.status_code == 409, res.text
    assert res.json()["detail"]["issues"] == ["scorecard:ledger-conflict"]
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": "aivo-educore"}, headers=TOKEN
    ).json()["deployments"]
    assert not any(d["deployment_id"] == second["deploymentId"] for d in listed)
    assert any(d["deployment_id"] == prod["deploymentId"] and d["active"] for d in listed)

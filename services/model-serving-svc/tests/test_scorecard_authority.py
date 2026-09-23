"""CC-10 — exactly ONE scorecard promotion authority.

Three layers, one verdict:

  * pure: scorecard_authority.evaluate_registration (registration), the
    serve-time / rollback verdict (traffic_binding_issues) and the legacy-
    table reader twin (legacy_row_traffic_issues);
  * database: migration 0249 on a throwaway PostgreSQL database created from
    the DATABASE_URL server — legacy rows become unverified_legacy, the CHECKs
    refuse an unverified/synthetic/unpinned traffic row exactly where the
    Python twin does, the down migration reverses, re-apply is idempotent;
  * routes (DATABASE_URL registry): traffic registration needs the pinned
    document AND the artifact's QUALIFIED campaign record (digest-identical),
    planted drift is refused, the verified record is written, a tampered
    ledger row stops serving, an unverified target cannot be rolled back into
    traffic, a verified production binding is served through the real
    registry join to a loopback runtime.
"""

from __future__ import annotations

import copy
import json
import os
import re
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from model_serving_svc import scorecard_authority as authority
from model_serving_svc.contracts import EVALUATION_DATA_ORIGINS, SCORECARD_VERIFICATION_STATES
from tests.test_gateway import (
    FIXTURE_MANIFEST_DIGEST,
    _binding,
    _seed_ladder,
    qualified_campaign_record,
    scorecard_document_for,
    seed_qualified_campaign,
    signed_receipt_for,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
MIGRATION_UP = REPO_ROOT / "packages/db/drizzle/0249_model_scorecards_data_origin.sql"
MIGRATION_DOWN = REPO_ROOT / "packages/db/drizzle/down/0249_model_scorecards_data_origin.down.sql"
MIGRATION_0176 = REPO_ROOT / "packages/db/drizzle/0176_main_brain_closed_loop.sql"

TOKEN = {"x-service-token": "test-token"}
TRAFFIC = ("canary", "production")
D9 = "sha256:" + "9" * 64
requires_db = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")


def _receipt_digest(binding) -> str:
    from aivo_ml.receipts import TrainingReceipt, payload_sha256

    return "sha256:" + payload_sha256(TrainingReceipt.from_dict(binding["receipt"]).payload())


def _evaluate(binding, document, **kw):
    """Evaluate with a campaign resolver that holds the binding's own
    document as the qualified record (what a consistent registry answers);
    tests pass ``resolve_campaign=`` explicitly to plant campaign drift."""
    if "resolve_campaign" not in kw:
        held = binding.get("scorecardDocument", document)
        record = qualified_campaign_record(binding, held) if isinstance(held, dict) else None
        kw["resolve_campaign"] = lambda _artifact, _receipt: record
    return authority.evaluate_registration(
        binding, document, binding["receipt"], _receipt_digest(binding), **kw
    )


# ── Registration-time verification (pure) ──────────────────────────────────


def test_traffic_stage_without_a_document_is_refused():
    binding = _binding(stage="canary")
    verdict = _evaluate(binding, None)
    assert verdict.issues == ("document-required-for-traffic-stage",)
    assert not verdict.accepted and verdict.ledger_row is None


def test_below_traffic_a_document_is_optional():
    verdict = _evaluate(_binding(stage="offline"), None)
    assert verdict.accepted and verdict.ledger_row is None and verdict.passed is None


def test_consistent_document_is_accepted_and_yields_a_fully_pinned_ledger_row():
    binding = _binding(stage="production")
    verdict = _evaluate(binding, binding["scorecardDocument"])
    assert verdict.issues == (), verdict.issues
    assert verdict.passed is True
    row = verdict.ledger_row
    assert row is not None
    assert row["verification_state"] == "verified"
    assert row["verified_by"] == authority.PROMOTION_AUTHORITY
    assert row["data_origin"] == "real" and row["stage"] == "production" and row["passed"] is True
    assert row["artifact_digest"] == binding["artifactDigest"]
    assert row["receipt_digest"] == _receipt_digest(binding)
    assert row["scorecard_id"] == binding["scorecard"]["scorecardId"]
    assert row["dataset_manifest_digests"] == [FIXTURE_MANIFEST_DIGEST]
    assert re.match(r"^sha256:[0-9a-f]{64}$", row["scorecard_digest"])
    assert row["metrics"]["passed"] == 14 and row["metrics"]["failed"] == 0
    assert verdict.campaign_id == qualified_campaign_record(binding)["id"]
    # The row satisfies the reader twin of the DB CHECK (verified_at is set by
    # the database on INSERT).
    assert authority.legacy_row_traffic_issues({**row, "verified_at": "2026-09-01T00:00:00Z"}) == []


def _mutated(mutate):
    binding = _binding(stage="production")
    document = copy.deepcopy(binding["scorecardDocument"])
    mutate(binding, document)
    return binding, document


def _fail_category(_b, d):
    d["results"][0]["status"] = "failed"


def _not_run(_b, d):
    d["results"][3]["status"] = "not_run"


def _drop_category(_b, d):
    d["results"].pop()


def _local_runtime(_b, d):
    d["runtimeDescriptor"] = {"kind": "local-process"}


def _placeholder_runtime_digest(_b, d):
    d["runtimeImageDigest"] = "local-cpu-run (no container image)"


def _synthetic_document(_b, d):
    d["dataOrigin"] = "synthetic"


def _ref_manifest_not_pinned(b, _d):
    b["scorecard"]["datasetManifestIds"] = [D9]


def _symbolic_manifest_id(b, _d):
    b["scorecard"]["datasetManifestIds"] = ["dsm-educore-eval-2026q3"]


@pytest.mark.parametrize(
    ("mutate", "expected"),
    [
        (lambda b, d: d.update(artifactDigest=D9), "artifact-digest-drift"),
        (lambda b, d: d.update(receiptDigest=D9), "receipt-digest-drift"),
        (lambda b, d: d.update(scorecardId="sc_other"), "scorecard-id-mismatch"),
        (lambda b, d: d.update(modelId="aivo-kt"), "model-id-mismatch"),
        (lambda b, d: d.update(modelVersion="9.9.9"), "model-version-mismatch"),
        (lambda b, d: d.update(evaluatedAt="2026-07-02T00:00:00Z"), "evaluated-at-mismatch"),
        (_synthetic_document, "data-origin-mismatch"),
        (_synthetic_document, "data-origin-receipt-mismatch"),
        (_synthetic_document, "traffic-stage-requires-real-scorecard"),
        (lambda b, d: d.update(datasetManifestDigests=[D9]), "manifest-not-pinned"),
        (_ref_manifest_not_pinned, "manifest-not-pinned"),
        (_symbolic_manifest_id, "manifest-id-unresolvable"),
        (lambda b, d: d.update(evalSuiteVersion="edu-eval/9.9.9"), "unknown-eval-suite"),
        (lambda b, d: d.update(evalSuiteDigest="sha256:" + "0" * 64), "suite-digest-mismatch"),
        (_fail_category, "blocker:category-failed:curriculum_grounding"),
        (_not_run, "blocker:category-not-run:readability"),
        (_drop_category, "blocker:category-missing:latency_throughput_cost"),
        (_local_runtime, "blocker:runtime-not-container-image:local-process"),
        (_placeholder_runtime_digest, "document-invalid:invalid:runtimeImageDigest"),
        (lambda b, d: d.update(codeSha="not-a-sha"), "document-invalid:invalid:codeSha"),
    ],
)
def test_every_planted_drift_is_refused_at_registration(mutate, expected):
    binding, document = _mutated(mutate)
    verdict = _evaluate(binding, document)
    assert expected in verdict.issues, verdict.issues
    assert verdict.ledger_row is None


def test_registry_manifest_ids_resolve_through_the_injected_resolver():
    manifest_uuid = str(uuid.uuid4())
    binding = _binding(stage="production")
    binding["scorecard"]["datasetManifestIds"] = [manifest_uuid]
    document = scorecard_document_for(binding)
    assert document["datasetManifestDigests"] == [FIXTURE_MANIFEST_DIGEST]
    resolved = _evaluate(
        binding, document, resolve_manifest_digest=lambda _m: FIXTURE_MANIFEST_DIGEST
    )
    assert resolved.accepted, resolved.issues
    unknown = _evaluate(binding, document, resolve_manifest_digest=lambda _m: None)
    assert unknown.issues == ("manifest-unknown",)
    elsewhere = _evaluate(binding, document, resolve_manifest_digest=lambda _m: D9)
    assert elsewhere.issues == ("manifest-not-pinned",)
    no_registry = _evaluate(binding, document)
    assert no_registry.issues == ("manifest-registry-unavailable",)


def test_below_traffic_a_failing_scorecard_is_recorded_honestly_not_refused():
    binding = _binding(stage="staging")
    document = scorecard_document_for(binding)
    document["results"][0]["status"] = "failed"
    verdict = _evaluate(binding, document)
    assert verdict.accepted, verdict.issues
    assert verdict.passed is False
    assert verdict.ledger_row is not None and verdict.ledger_row["passed"] is False
    assert verdict.ledger_row["metrics"]["failed"] == 1


def test_a_synthetic_scorecard_is_consistent_below_traffic_but_never_promotes():
    offline = _binding(stage="offline")
    offline["scorecard"]["dataOrigin"] = "synthetic"
    offline["receipt"] = signed_receipt_for(offline, data_origin="synthetic")
    document = scorecard_document_for(offline)
    assert document["dataOrigin"] == "synthetic"
    assert _evaluate(offline, document).accepted
    canary = dict(offline, stage="canary")
    verdict = _evaluate(canary, document)
    assert "traffic-stage-requires-real-scorecard" in verdict.issues


def test_document_must_be_an_object():
    binding = _binding(stage="production")
    assert _evaluate(binding, "not-a-document").issues == ("document-not-object",)
    assert _evaluate(binding, {}).issues == ("document-not-object",)


# ── The results dimension: bound to the QUALIFIED campaign record ──────────


def _campaign(binding, document=None, **overrides):
    record = qualified_campaign_record(binding, document)
    record.update(overrides)
    return lambda _artifact, _receipt: record


def test_traffic_without_a_campaign_resolver_is_refused_not_assumed():
    binding = _binding(stage="production")
    verdict = _evaluate(binding, binding["scorecardDocument"], resolve_campaign=None)
    assert verdict.issues == ("campaign-registry-unavailable",)


def test_traffic_for_an_artifact_that_never_qualified_is_refused():
    """The promote-scoped attack the reviewer named: a self-consistent,
    all-passed document with the real suite digest for an artifact NO
    campaign ever qualified. Every pin matches; the results are the caller's
    say-so; the authority refuses."""
    binding = _binding(stage="canary")
    verdict = _evaluate(binding, binding["scorecardDocument"], resolve_campaign=lambda a, r: None)
    assert verdict.issues == ("no-qualified-campaign",)
    assert verdict.ledger_row is None and verdict.campaign_id is None


@pytest.mark.parametrize("status", sorted(authority.QUALIFIED_CAMPAIGN_STATES))
def test_every_post_qualification_campaign_state_justifies_traffic(status):
    binding = _binding(stage="production")
    verdict = _evaluate(
        binding, binding["scorecardDocument"], resolve_campaign=_campaign(binding, status=status)
    )
    assert verdict.accepted, verdict.issues


@pytest.mark.parametrize(
    "status",
    ["draft", "approved", "running", "completed", "evaluating", "rejected", "cancelled", ""],
)
def test_a_campaign_that_did_not_qualify_cannot_justify_traffic(status):
    binding = _binding(stage="production")
    verdict = _evaluate(
        binding, binding["scorecardDocument"], resolve_campaign=_campaign(binding, status=status)
    )
    assert f"campaign-not-qualified:{status or 'unknown'}" in verdict.issues
    assert verdict.ledger_row is None


def test_a_category_flipped_relative_to_the_campaign_record_is_refused():
    """Planted defect: identical pins, one category's status differs from
    the record the campaign qualified on — the content digests differ and
    the presented document is refused, whichever direction it was flipped."""
    binding = _binding(stage="production")
    presented = binding["scorecardDocument"]
    recorded = copy.deepcopy(presented)
    recorded["results"][2]["status"] = "failed"
    verdict = _evaluate(binding, presented, resolve_campaign=_campaign(binding, recorded))
    assert verdict.issues == ("campaign-scorecard-digest-mismatch",)
    # An edited metric or note is drift too: the record is compared byte for byte.
    for edit in (
        lambda d: d["results"][0]["metrics"].update(fixture=2),
        lambda d: d.update(notes="x"),
    ):
        edited = copy.deepcopy(presented)
        edit(edited)
        assert _evaluate(
            binding, presented, resolve_campaign=_campaign(binding, edited)
        ).issues == ("campaign-scorecard-digest-mismatch",)


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"family_member": "aivo-kt"}, "campaign-identity-mismatch"),
        ({"model_version": "9.9.9"}, "campaign-identity-mismatch"),
        ({"scorecard": None}, "campaign-scorecard-missing"),
        ({"scorecard": {}}, "campaign-scorecard-missing"),
        (
            {"scorecard": {"scorecardId": "sc", "results": "not-a-list"}},
            "campaign-scorecard-unparseable",
        ),
    ],
)
def test_campaign_record_drift_is_named(overrides, expected):
    binding = _binding(stage="production")
    verdict = _evaluate(
        binding, binding["scorecardDocument"], resolve_campaign=_campaign(binding, **overrides)
    )
    assert expected in verdict.issues, verdict.issues
    assert verdict.ledger_row is None


def test_below_traffic_no_campaign_is_consulted():
    binding = _binding(stage="staging")
    document = scorecard_document_for(binding)

    def explode(_artifact, _receipt):
        raise AssertionError("below traffic the campaign registry must not be consulted")

    verdict = _evaluate(binding, document, resolve_campaign=explode)
    assert verdict.accepted and verdict.campaign_id is None


def test_campaign_resolver_is_keyed_by_the_verified_pins():
    seen: list[tuple[str, str]] = []
    binding = _binding(stage="production")
    record = qualified_campaign_record(binding)

    def resolve(artifact, receipt):
        seen.append((artifact, receipt))
        return record

    assert _evaluate(binding, binding["scorecardDocument"], resolve_campaign=resolve).accepted
    assert seen == [(binding["artifactDigest"], _receipt_digest(binding))]


# ── ONE qualification rule: the authority agrees with the campaign gate ────


@pytest.mark.parametrize(
    "mutate",
    [
        lambda b, d: None,
        _fail_category,
        _not_run,
        _drop_category,
        _local_runtime,
        _placeholder_runtime_digest,
        lambda b, d: d.update(evalSuiteDigest="sha256:" + "0" * 64),
        lambda b, d: d.update(codeSha="not-a-sha"),
        lambda b, d: d.update(
            runtimeImageDigest="sha256:" + "0" * 64, runtimeDescriptor={"kind": "local-process"}
        ),
    ],
)
def test_authority_blockers_are_exactly_the_campaign_gates_qualification_rule(mutate):
    """The authority does not restate the qualification rule: every blocker
    aivo_ml.evals.qualification_blockers names (with the campaign gate's
    registry-binding policy) appears in the verdict, and every ``blocker:``
    issue in the verdict is one of them."""
    from aivo_ml.evals import ModelScorecard, get_suite, qualification_blockers

    from model_serving_svc.model_program import SCORECARD_REGISTRY_BINDING_REQUIRED

    binding, document = _mutated(mutate)
    scorecard = ModelScorecard.from_dict(document)
    suite = get_suite(scorecard.eval_suite_version)
    expected = set(
        qualification_blockers(
            scorecard, suite, require_registry_binding=SCORECARD_REGISTRY_BINDING_REQUIRED
        )
    )
    verdict = _evaluate(binding, document)
    issues = set(verdict.issues)
    for blocker in expected:
        assert (
            f"blocker:{blocker}" in issues
            or f"document-invalid:{blocker}" in issues
            or blocker in issues
        ), (blocker, verdict.issues)
    named = {i.split(":", 1)[1] for i in issues if i.startswith(("blocker:", "document-invalid:"))}
    named |= {
        i for i in issues if i == "suite-digest-mismatch" or i.startswith("suite-version-mismatch")
    }
    assert named == expected, (named, expected)
    assert verdict.passed is (not expected)


# ── Serve-time / rollback verdict (pure) ───────────────────────────────────


def _joined_row(**overrides):
    row = {
        "deployment_id": "dep_1",
        "model_id": "aivo-embed",
        "model_version": "1.0.0",
        "artifact_digest": "sha256:" + "b" * 64,
        "stage": "production",
        "receipt_status": "verified",
        "receipt_digest": "sha256:" + "1" * 64,
        "scorecard": {"scorecardId": "sc_1", "dataOrigin": "real"},
        "sc_state": "verified",
        "sc_origin": "real",
        "sc_artifact": "sha256:" + "b" * 64,
        "sc_model": "aivo-embed",
        "sc_version": "1.0.0",
        "sc_passed": True,
        "sc_receipt": "sha256:" + "1" * 64,
    }
    row.update(overrides)
    return row


def test_approved_stock_needs_its_ledger_row_and_keeps_every_other_serve_gate():
    """F01: acquisition JSON alone never serves. A stock binding earns its
    model_scorecards row from the MEASURED serving scorecard at registration
    (evaluate_stock_registration); serve time re-resolves that row with the
    same checks every identity kind gets, so a stock binding without one —
    including any registered before the exemption was closed — refuses with
    `scorecard-not-in-ledger` instead of serving on caller-declared
    acquisition evidence.
    """
    stock = dict.fromkeys(("sc_state", "sc_origin", "sc_artifact", "sc_model"), None)
    stock.update(sc_version=None, sc_passed=None, sc_receipt=None)
    row = _joined_row(identity_kind="approved_stock", **stock)
    assert "scorecard-not-in-ledger" in authority.traffic_binding_issues(row)

    # A VERIFIED stock row serves: the ledger decides, never the identity kind.
    verified = _joined_row(identity_kind="approved_stock")
    assert authority.traffic_binding_issues(verified) == []

    # Every other serve gate still applies to it.
    assert "binding-not-traffic-stage" in authority.traffic_binding_issues(
        {**verified, "stage": "offline"}
    )
    assert "binding-receipt-unverified" in authority.traffic_binding_issues(
        {**verified, "receipt_status": "pending"}
    )
    assert "binding-scorecard-missing" in authority.traffic_binding_issues(
        {**verified, "scorecard": None}
    )
    assert "scorecard-origin-not-real" in authority.traffic_binding_issues(
        {**verified, "scorecard": {"scorecardId": "sc_1", "dataOrigin": "synthetic"}}
    )


@pytest.mark.parametrize(
    "identity_kind", [None, "aivo_derivative", "approved_stock", "unknown_kind"]
)
def test_no_identity_kind_is_exempt_from_the_ledger_row(identity_kind):
    """F01 closed the approved_stock serve-time exemption: EVERY kind —
    stock, derivative, NULL/absent and unknown alike — needs its verified
    ledger row before a traffic binding serves."""
    row = _joined_row(identity_kind=identity_kind, sc_state=None)
    assert "scorecard-not-in-ledger" in authority.traffic_binding_issues(row)
    absent = {k: v for k, v in _joined_row(sc_state=None).items() if k != "identity_kind"}
    assert "scorecard-not-in-ledger" in authority.traffic_binding_issues(absent)


def test_serve_time_verdict_accepts_only_a_pin_for_pin_identical_verified_row():
    assert authority.traffic_binding_issues(_joined_row()) == []
    # char(71) padding from the database is not drift.
    assert (
        authority.traffic_binding_issues(_joined_row(sc_receipt="sha256:" + "1" * 64 + "  ")) == []
    )


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"sc_state": None}, "scorecard-not-in-ledger"),
        ({"sc_state": "unverified_legacy"}, "scorecard-unverified-legacy"),
        ({"sc_state": "bogus"}, "scorecard-state-unknown"),
        ({"sc_origin": "synthetic"}, "scorecard-ledger-origin-not-real"),
        ({"sc_artifact": D9}, "scorecard-artifact-digest-drift"),
        ({"sc_model": "aivo-kt"}, "scorecard-identity-drift"),
        ({"sc_version": "2.0.0"}, "scorecard-identity-drift"),
        ({"sc_receipt": D9}, "scorecard-receipt-digest-drift"),
        ({"sc_passed": False}, "scorecard-not-passed"),
        ({"receipt_status": "unverified_legacy"}, "binding-receipt-unverified"),
        (
            {"scorecard": {"scorecardId": "sc_1", "dataOrigin": "synthetic"}},
            "scorecard-origin-not-real",
        ),
        ({"scorecard": {"scorecardId": "sc_1"}}, "scorecard-origin-unknown"),
        ({"scorecard": None}, "binding-scorecard-missing"),
        ({"stage": "staging"}, "binding-not-traffic-stage"),
        # F01: stock rows walk the same table — no branch skips the ledger.
        ({"identity_kind": "approved_stock", "sc_state": None}, "scorecard-not-in-ledger"),
        ({"identity_kind": "approved_stock", "sc_passed": False}, "scorecard-not-passed"),
        (
            {"identity_kind": "approved_stock", "sc_receipt": D9},
            "scorecard-receipt-digest-drift",
        ),
        ({"identity_kind": "approved_stock", "sc_artifact": D9}, "scorecard-artifact-digest-drift"),
    ],
)
def test_serve_time_verdict_names_every_planted_drift(overrides, expected):
    assert expected in authority.traffic_binding_issues(_joined_row(**overrides))


# ── The readiness reader reports the same verdict (review of r2, P2) ───────


def test_readiness_posture_is_the_authority_verdict():
    """The console's `servable` is derived from the invoke route's own
    verdict over the binding joined to its ledger row — a row the authority
    refuses at serve time is never reported servable."""
    from model_serving_svc.routes.readiness import serve_posture

    assert serve_posture(None) == (False, ["no-active-traffic-deployment"])
    assert serve_posture(_joined_row()) == (True, [])
    for overrides, expected in [
        ({"sc_state": None}, "scorecard-not-in-ledger"),
        ({"sc_state": "unverified_legacy"}, "scorecard-unverified-legacy"),
        ({"sc_origin": "synthetic"}, "scorecard-ledger-origin-not-real"),
        ({"sc_artifact": D9}, "scorecard-artifact-digest-drift"),
        ({"sc_passed": False}, "scorecard-not-passed"),
    ]:
        servable, reasons = serve_posture(_joined_row(**overrides))
        assert servable is False
        assert f"scorecard-authority-refused:{expected}" in reasons
        assert reasons == [
            f"scorecard-authority-refused:{i}"
            for i in authority.traffic_binding_issues(_joined_row(**overrides))
        ]


class _FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def all(self):
        return list(self._rows)


class _LedgerlessSession:
    """A registry whose bindings table exists but whose ledger join fails
    (0176/0249 not provisioned) — the second statement raises."""

    def __init__(self, bindings):
        self._bindings = bindings
        self.rolled_back = False
        self.closed = False

    def execute(self, statement):
        from sqlalchemy.exc import ProgrammingError

        class _UndefinedTable(Exception):
            pgcode = "42P01"  # what the server sends for an absent relation

        if "model_scorecards" in str(statement):
            raise ProgrammingError(
                "SELECT ...", {}, _UndefinedTable('relation "model_scorecards" does not exist')
            )
        return _FakeResult(self._bindings)

    def rollback(self):
        self.rolled_back = True

    def close(self):
        self.closed = True


def test_readiness_reports_nothing_servable_when_the_ledger_is_unprovisioned(monkeypatch):
    from datetime import UTC, datetime

    from model_serving_svc.routes import readiness as readiness_module

    session = _LedgerlessSession(
        [
            {
                "deployment_id": "dep_p",
                "model_id": "aivo-embed",
                "model_version": "1.0.0",
                "artifact_digest": "sha256:" + "b" * 64,
                "stage": "production",
                "scorecard": {"scorecardId": "sc_1", "dataOrigin": "real"},
                "activated_at": datetime(2026, 8, 1, tzinfo=UTC),
                "rollback_deployment_id": "dep_c",
                "active": True,
            }
        ]
    )
    monkeypatch.setattr(readiness_module, "get_session", lambda: session)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    from fastapi.testclient import TestClient

    from model_serving_svc.main import app

    with TestClient(app) as client:
        res = client.get("/api/model-serving/readiness", headers=TOKEN)
    assert res.status_code == 200, res.text
    row = next(m for m in res.json()["models"] if m["modelId"] == "aivo-embed")
    assert row["servable"] is False
    assert row["reasonCodes"] == ["scorecard-ledger-unavailable"]
    traffic = row["observed"]["activeTraffic"]
    assert traffic["deploymentId"] == "dep_p" and traffic["rollbackDeploymentId"] == "dep_c"
    assert traffic["scorecardAuthority"] == {
        "verdict": "refuse",
        "issues": ["scorecard-ledger-unavailable"],
        "verificationState": None,
    }
    assert session.rolled_back and session.closed
    assert all(m["servable"] is False for m in res.json()["models"])


# ── Legacy-table reader twin + the DB CHECK corpus ─────────────────────────


def _pins(**overrides):
    row = {
        "data_origin": "real",
        "scorecard_id": "sc_verified_1",
        "scorecard_digest": "sha256:" + "c" * 64,
        "artifact_digest": "sha256:" + "b" * 64,
        "dataset_manifest_digests": [FIXTURE_MANIFEST_DIGEST],
        "eval_suite_version": "edu-eval/1.0.0",
        "eval_suite_digest": "sha256:" + "d" * 64,
        "receipt_digest": "sha256:" + "1" * 64,
        "code_sha": "b" * 40,
        "runtime_image_digest": "sha256:" + "e" * 64,
        "verified_at": "2026-09-01T00:00:00Z",
        "verified_by": authority.PROMOTION_AUTHORITY,
    }
    row.update(overrides)
    return row


def _row(stage="production", passed=True, state="verified", **pins):
    return {
        "model_id": "aivo-embed",
        "model_version": "1.0.0",
        "stage": stage,
        "passed": passed,
        "verification_state": state,
        **_pins(**pins),
    }


#: The ONE corpus both the Python twin and the 0249 CHECKs must agree on.
#: `db` = does PostgreSQL accept the INSERT; `python` = issues the reader
#: twin must name (subset). Non-traffic rows may EXIST (db accept) while the
#: reader still refuses them for traffic — that is the point of the twin.
CORPUS = [
    ("accept-verified-real-production", _row(), True, []),
    ("accept-verified-real-canary", _row(stage="canary"), True, []),
    (
        "reject-unverified-legacy-production",
        _row(state="unverified_legacy"),
        False,
        ["unverified-legacy"],
    ),
    ("reject-synthetic-production", _row(data_origin="synthetic"), False, ["origin-not-real"]),
    ("reject-mixed-production", _row(data_origin="mixed"), False, ["origin-not-real"]),
    ("reject-unknown-origin", _row(data_origin="unknown"), False, ["origin-unknown"]),
    (
        "reject-null-origin",
        _row(data_origin=None),
        False,
        ["origin-unknown", "pin-missing:data_origin"],
    ),
    ("reject-unknown-state", _row(state="bogus"), False, ["verification-state-unknown"]),
    (
        "reject-missing-receipt-pin",
        _row(receipt_digest=None),
        False,
        ["pin-missing:receipt_digest"],
    ),
    (
        "reject-malformed-artifact-pin",
        _row(artifact_digest="sha256:short"),
        False,
        ["pin-missing:artifact_digest"],
    ),
    (
        "reject-empty-manifests",
        _row(dataset_manifest_digests=[]),
        False,
        ["pin-missing:dataset_manifest_digests"],
    ),
    (
        "reject-malformed-manifest",
        _row(dataset_manifest_digests=["dsm_1"]),
        False,
        ["pin-missing:dataset_manifest_digests"],
    ),
    (
        "reject-missing-suite-version",
        _row(eval_suite_version=""),
        False,
        ["pin-missing:eval_suite_version"],
    ),
    ("reject-bad-code-sha", _row(code_sha="zz"), False, ["pin-missing:code_sha"]),
    (
        "reject-missing-runtime-pin",
        _row(runtime_image_digest=None),
        False,
        ["pin-missing:runtime_image_digest"],
    ),
    ("reject-missing-scorecard-id", _row(scorecard_id=None), False, ["pin-missing:scorecard_id"]),
    ("reject-missing-verified-by", _row(verified_by=""), False, ["pin-missing:verified_by"]),
    (
        "reject-verified-staging-without-pins",
        _row(stage="staging", passed=False, receipt_digest=None),
        False,
        ["not-a-traffic-stage", "pin-missing:receipt_digest"],
    ),
    ("exists-but-ineligible-verified-production-failed", _row(passed=False), True, ["not-passed"]),
    (
        "exists-but-ineligible-legacy-offline",
        _row(
            stage="offline",
            passed=True,
            state="unverified_legacy",
            data_origin=None,
            scorecard_id=None,
            receipt_digest=None,
        ),
        True,
        ["not-a-traffic-stage", "unverified-legacy"],
    ),
    (
        "exists-but-ineligible-legacy-production-not-passed",
        _row(passed=False, state="unverified_legacy", data_origin=None, scorecard_id=None),
        True,
        ["not-passed", "unverified-legacy"],
    ),
    (
        "exists-but-ineligible-verified-mixed-staging",
        _row(stage="staging", data_origin="mixed"),
        True,
        ["not-a-traffic-stage", "origin-not-real"],
    ),
]


def db_twin_accepts(row) -> bool:
    """What the 0249 CHECKs accept, restated from the Python predicates."""
    state_ok = row["verification_state"] in SCORECARD_VERIFICATION_STATES
    origin_ok = row["data_origin"] is None or row["data_origin"] in EVALUATION_DATA_ORIGINS
    pins_ok = row["verification_state"] != "verified" or not authority.pin_issues(row)
    traffic_relevant = row["stage"] in TRAFFIC and row["passed"]
    traffic_ok = not traffic_relevant or (
        row["verification_state"] == "verified" and row["data_origin"] == "real"
    )
    return state_ok and origin_ok and pins_ok and traffic_ok


@pytest.mark.parametrize(
    ("case_id", "row", "db_accepts", "expected"), CORPUS, ids=[c[0] for c in CORPUS]
)
def test_reader_twin_names_every_refusal(case_id, row, db_accepts, expected):
    issues = authority.legacy_row_traffic_issues(row)
    for issue in expected:
        assert issue in issues, (case_id, issues)
    traffic_relevant = row["stage"] in TRAFFIC and row["passed"]
    if traffic_relevant:
        assert (issues == []) == db_accepts, (case_id, issues)
    assert db_twin_accepts(row) == db_accepts, case_id


def test_unverified_or_unknown_scorecards_can_never_promote_traffic():
    for state in ("unverified_legacy", "bogus", None):
        assert authority.legacy_row_traffic_issues(_row(state=state)) != []
    for origin in ("synthetic", "mixed", "unknown", None):
        assert authority.legacy_row_traffic_issues(_row(data_origin=origin)) != []


# ── The DATABASE: migration 0249 on a throwaway database ──────────────────


def _statements(path: Path) -> list[str]:
    return [
        s.strip()
        for s in re.split(r"^--> statement-breakpoint\s*$", path.read_text(), flags=re.M)
        if s.strip()
    ]


def _table_0176() -> str:
    source = MIGRATION_0176.read_text()
    match = re.search(r'CREATE TABLE IF NOT EXISTS "model_scorecards" \(.*?\);', source, re.S)
    assert match, "0176 model_scorecards DDL not found"
    return match.group(0)


def _apply(engine, statements: list[str]) -> None:
    """One transaction per migration file — the drizzle migrator's behaviour."""
    with engine.begin() as conn:
        for statement in statements:
            conn.execute(text(statement))


def _sqlalchemy_url(url: str) -> str:
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return url.replace(prefix, "postgresql+psycopg2://", 1)
    return url


@pytest.fixture()
def scorecard_db():
    """A fresh database on the DATABASE_URL server holding ONLY the 0176
    model_scorecards table; dropped afterwards."""
    base = _sqlalchemy_url(os.environ["DATABASE_URL"])
    admin_url = base.rsplit("/", 1)[0] + "/postgres"
    name = f"aivo_cc10_scorecards_{uuid.uuid4().hex[:8]}"
    admin = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    engine = create_engine(base.rsplit("/", 1)[0] + f"/{name}")
    with engine.begin() as conn:
        conn.execute(text('CREATE EXTENSION IF NOT EXISTS "pgcrypto"'))
        conn.execute(text(_table_0176()))
    try:
        yield engine
    finally:
        engine.dispose()
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))
        admin.dispose()


def _insert(conn, row) -> None:
    import json

    conn.execute(
        text(
            """INSERT INTO model_scorecards
                 (model_id, model_version, artifact_digest, stage, metrics, thresholds, passed,
                  evaluated_at, data_origin, scorecard_id, scorecard_digest,
                  dataset_manifest_digests, eval_suite_version, eval_suite_digest, receipt_digest,
                  code_sha, runtime_image_digest, verification_state, verified_at, verified_by)
               VALUES (:model_id, :model_version, :artifact_digest, :stage, '{}', '{}', :passed,
                       now(), :data_origin, :scorecard_id, :scorecard_digest,
                       CAST(:dataset_manifest_digests AS jsonb), :eval_suite_version,
                       :eval_suite_digest, :receipt_digest, :code_sha, :runtime_image_digest,
                       :verification_state, CAST(:verified_at AS timestamp), :verified_by)"""
        ),
        {**row, "dataset_manifest_digests": json.dumps(row["dataset_manifest_digests"])},
    )


def _columns(engine) -> set[str]:
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'model_scorecards'"
            )
        ).all()
    return {r[0] for r in rows}


def _constraints(engine) -> dict[str, bool]:
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT conname, convalidated FROM pg_constraint "
                "WHERE conrelid = 'model_scorecards'::regclass AND conname LIKE 'model_scorecards_%_ck'"
            )
        ).all()
    return {r[0]: r[1] for r in rows}


@requires_db
def test_0249_marks_legacy_rows_unverified_and_refuses_new_unverified_traffic_rows(scorecard_db):
    with scorecard_db.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO model_scorecards (model_id, model_version, artifact_digest, stage,
                     metrics, thresholds, passed, evaluated_at)
                   VALUES ('mastery-dkt', 'dkt-v1', :d, 'production', '{}', '{}', true, now())"""
            ),
            {"d": "sha256:" + "f" * 64},
        )
    _apply(scorecard_db, _statements(MIGRATION_UP))
    with scorecard_db.connect() as conn:
        state, origin = conn.execute(
            text(
                "SELECT verification_state, data_origin FROM model_scorecards WHERE model_id = 'mastery-dkt'"
            )
        ).one()
    assert state == "unverified_legacy" and origin is None
    constraints = _constraints(scorecard_db)
    assert (
        constraints["model_scorecards_traffic_verified_real_ck"] is False
    )  # legacy violator → NOT VALID
    assert constraints["model_scorecards_verified_pins_ck"] is True
    assert constraints["model_scorecards_verification_state_ck"] is True
    assert constraints["model_scorecards_data_origin_ck"] is True
    # A NEW traffic-relevant row without verification is refused by the
    # (still enforced) NOT VALID constraint...
    with pytest.raises(IntegrityError), scorecard_db.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO model_scorecards (model_id, model_version, stage, metrics, thresholds,
                     passed, evaluated_at)
                   VALUES ('monitor-agent', 'monitor-agent-v1', 'production', '{}', '{}', true, now())"""
            )
        )
    # ...the legacy row cannot be touched without becoming verified...
    with pytest.raises(IntegrityError), scorecard_db.begin() as conn:
        conn.execute(text("UPDATE model_scorecards SET notes = 'x' WHERE model_id = 'mastery-dkt'"))
    # ...and a non-traffic legacy insert still works (nothing is retroactively broken).
    with scorecard_db.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO model_scorecards (model_id, model_version, stage, metrics, thresholds,
                     passed, evaluated_at)
                   VALUES ('mastery-bkt', 'bkt-v1', 'offline', '{}', '{}', true, now())"""
            )
        )
    with scorecard_db.connect() as conn:
        assert (
            authority.legacy_row_traffic_issues(
                conn.execute(text("SELECT * FROM model_scorecards WHERE model_id = 'mastery-dkt'"))
                .mappings()
                .one()
            )
            != []
        )


@requires_db
@pytest.mark.parametrize(
    ("case_id", "row", "db_accepts", "expected"), CORPUS, ids=[c[0] for c in CORPUS]
)
def test_db_check_agrees_with_the_python_twin_case_by_case(
    scorecard_db, case_id, row, db_accepts, expected
):
    _apply(scorecard_db, _statements(MIGRATION_UP))
    assert all(_constraints(scorecard_db).values()), "clean table: every constraint validated"
    if db_accepts:
        with scorecard_db.begin() as conn:
            _insert(conn, row)
    else:
        with pytest.raises(IntegrityError), scorecard_db.begin() as conn:
            _insert(conn, row)


@requires_db
def test_db_pins_predicate_function_agrees_with_pin_issues(scorecard_db):
    _apply(scorecard_db, _statements(MIGRATION_UP))
    import json

    for _case_id, row, _accepts, _expected in CORPUS:
        with scorecard_db.connect() as conn:
            complete = conn.execute(
                text(
                    """SELECT model_scorecard_pins_complete(:data_origin, :scorecard_id, :scorecard_digest,
                         :artifact_digest, CAST(:manifests AS jsonb), :eval_suite_version, :eval_suite_digest,
                         :receipt_digest, :code_sha, :runtime_image_digest, CAST(:verified_at AS timestamp),
                         :verified_by)"""
                ),
                {**row, "manifests": json.dumps(row["dataset_manifest_digests"])},
            ).scalar()
        assert bool(complete) == (authority.pin_issues(row) == []), _case_id


@requires_db
def test_one_scorecard_id_cannot_carry_two_contents_at_one_stage(scorecard_db):
    _apply(scorecard_db, _statements(MIGRATION_UP))
    with scorecard_db.begin() as conn:
        _insert(conn, _row())
    with pytest.raises(IntegrityError), scorecard_db.begin() as conn:
        _insert(conn, _row(scorecard_digest="sha256:" + "0" * 64))
    with scorecard_db.begin() as conn:  # another stage of the same scorecard is fine
        _insert(conn, _row(stage="canary"))


@requires_db
def test_down_migration_reverses_and_forward_reapplies_idempotently(scorecard_db):
    up = _statements(MIGRATION_UP)
    _apply(scorecard_db, up)
    _apply(scorecard_db, up)  # idempotent re-run on an already migrated table
    added = {
        "data_origin",
        "scorecard_id",
        "scorecard_digest",
        "dataset_manifest_digests",
        "eval_suite_version",
        "eval_suite_digest",
        "receipt_digest",
        "code_sha",
        "runtime_image_digest",
        "verification_state",
        "verified_at",
        "verified_by",
    }
    assert added <= _columns(scorecard_db)
    # The hand-written down file: comment lines stripped, one statement per
    # terminating semicolon (no statement in it contains a literal ';').
    uncommented = "\n".join(
        line
        for line in MIGRATION_DOWN.read_text().splitlines()
        if not line.strip().startswith("--")
    )
    down = [s.strip() for s in uncommented.split(";") if s.strip()]
    assert len(down) == 20, down  # 2 indexes + 4 constraints + 2 functions + 12 columns
    with scorecard_db.begin() as conn:
        for statement in down:
            conn.execute(text(statement))
    assert not (added & _columns(scorecard_db))
    assert _constraints(scorecard_db) == {}
    with scorecard_db.connect() as conn:
        functions = conn.execute(
            text("SELECT count(*) FROM pg_proc WHERE proname LIKE 'model_scorecard_%'")
        ).scalar()
    assert functions == 0
    _apply(scorecard_db, up)
    assert added <= _columns(scorecard_db)
    assert all(_constraints(scorecard_db).values())


# ── The routes against the real registry ───────────────────────────────────


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db():
    engine = create_engine(_sqlalchemy_url(os.environ["DATABASE_URL"]))
    yield engine
    engine.dispose()


def _post(client, binding):
    return client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)


def _ledger_row(db, scorecard_id, stage):
    with db.connect() as conn:
        return (
            conn.execute(
                text("SELECT * FROM model_scorecards WHERE scorecard_id = :sid AND stage = :stage"),
                {"sid": scorecard_id, "stage": stage},
            )
            .mappings()
            .first()
        )


def _seed_production(client, model_id, version):
    rollback = _seed_ladder(client, model_id, version)
    prod = _binding(model_id=model_id, stage="production", modelVersion=version)
    prod["rollbackDeploymentId"] = rollback
    # Strictly newer than the ladder rungs: the invoke route serves the most
    # recently activated traffic binding, so production must outrank canary.
    prod["activatedAt"] = "2026-08-02T00:00:00Z"
    res = _post(client, prod)
    assert res.status_code == 200, res.text
    return prod, res.json()


@requires_db
def test_traffic_registration_without_the_document_is_refused(client):
    binding = _binding(stage="canary")
    binding.pop("scorecardDocument")
    res = _post(client, binding)
    assert res.status_code == 422
    assert "scorecard:document-required-for-traffic-stage" in res.json()["detail"]["issues"]


@requires_db
def test_planted_drift_is_refused_at_registration(client):
    binding = _binding(stage="canary")
    binding["scorecardDocument"]["artifactDigest"] = D9
    res = _post(client, binding)
    assert res.status_code == 422
    assert "scorecard:artifact-digest-drift" in res.json()["detail"]["issues"]


@requires_db
def test_synthetic_document_cannot_promote_traffic(client):
    binding = _binding(stage="canary")
    binding["scorecardDocument"]["dataOrigin"] = "synthetic"
    res = _post(client, binding)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert "scorecard:traffic-stage-requires-real-scorecard" in issues
    assert "scorecard:data-origin-mismatch" in issues


@requires_db
def test_verified_registration_writes_the_ledger_and_serves_only_while_untampered(
    client, db, monkeypatch
):
    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_SAFETY_URL", raising=False)
    version = f"3.0.0-{uuid.uuid4().hex[:8]}"
    prod, registered = _seed_production(client, "aivo-safety", version)
    assert registered["scorecardVerification"] == "verified"
    assert registered["scorecardPassed"] is True and registered["scorecardLedger"] == "recorded"
    scorecard_id = prod["scorecard"]["scorecardId"]
    row = _ledger_row(db, scorecard_id, "production")
    assert row is not None
    assert row["verification_state"] == "verified" and row["data_origin"] == "real"
    assert row["verified_by"] == authority.PROMOTION_AUTHORITY
    assert authority.legacy_row_traffic_issues(dict(row)) == []

    # The authority passes at serve time: the next reason is the runtime.
    res = client.post(
        "/api/model-serving/v1/aivo-safety/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    assert res.status_code == 503
    assert any(
        c.startswith("runtime-unconfigured") for c in res.json()["unavailable"]["reasonCodes"]
    )

    # Planted drift AFTER registration: the ledger row's artifact pin changes.
    with db.begin() as conn:
        conn.execute(
            text("UPDATE model_scorecards SET artifact_digest = :d WHERE scorecard_id = :sid"),
            {"d": D9, "sid": scorecard_id},
        )
    res = client.post(
        "/api/model-serving/v1/aivo-safety/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    codes = res.json()["unavailable"]["reasonCodes"]
    assert "scorecard-authority-refused:scorecard-artifact-digest-drift" in codes, codes

    # The database itself refuses demoting a traffic-relevant row to legacy...
    with pytest.raises(IntegrityError), db.begin() as conn:
        conn.execute(
            text(
                "UPDATE model_scorecards SET verification_state = 'unverified_legacy' WHERE scorecard_id = :sid"
            ),
            {"sid": scorecard_id},
        )
    # ...and a row that is no longer passed/verified cannot serve.
    with db.begin() as conn:
        conn.execute(
            text(
                "UPDATE model_scorecards SET passed = false, verification_state = 'unverified_legacy' "
                "WHERE scorecard_id = :sid"
            ),
            {"sid": scorecard_id},
        )
    res = client.post(
        "/api/model-serving/v1/aivo-safety/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    codes = res.json()["unavailable"]["reasonCodes"]
    assert "scorecard-authority-refused:scorecard-unverified-legacy" in codes, codes
    assert "scorecard-authority-refused:scorecard-not-passed" in codes

    # Gone entirely: refused, never silently served.
    with db.begin() as conn:
        conn.execute(
            text("DELETE FROM model_scorecards WHERE scorecard_id = :sid"), {"sid": scorecard_id}
        )
    res = client.post(
        "/api/model-serving/v1/aivo-safety/invoke", json={"prompt": "x"}, headers=TOKEN
    )
    assert (
        "scorecard-authority-refused:scorecard-not-in-ledger"
        in res.json()["unavailable"]["reasonCodes"]
    )


def _requalify_campaign(db, binding, document):
    """Overwrite the qualified campaign's stored scorecard (what a second
    qualification of the same artifact under a re-used scorecard id would
    leave behind) so the authority's campaign cross-link accepts ``document``."""
    with db.begin() as conn:
        conn.execute(
            text(
                """UPDATE training_campaigns SET scorecard = CAST(:doc AS jsonb)
                   WHERE artifact_digest = :artifact AND receipt_digest = :receipt
                     AND status = 'qualified'"""
            ),
            {
                "doc": json.dumps(document),
                "artifact": binding["artifactDigest"],
                "receipt": _receipt_digest(binding),
            },
        )


@requires_db
def test_re_registering_the_same_scorecard_id_with_different_content_is_tamper(client, db):
    version = f"4.0.0-{uuid.uuid4().hex[:8]}"
    prod, _ = _seed_production(client, "aivo-kt", version)
    again = _binding(model_id="aivo-kt", stage="production", modelVersion=version)
    again["rollbackDeploymentId"] = prod["rollbackDeploymentId"]
    again["scorecard"]["scorecardId"] = prod["scorecard"]["scorecardId"]
    again["scorecardDocument"] = scorecard_document_for(
        again, notes="a different document, same id"
    )
    # The campaign cross-link refuses first: the presented document is not
    # the record the campaign qualified on.
    res = _post(client, again)
    assert res.status_code == 422
    assert "scorecard:campaign-scorecard-digest-mismatch" in res.json()["detail"]["issues"]
    # Even once the campaign record itself carries the new content, the
    # LEDGER still refuses one scorecard id carrying two contents.
    _requalify_campaign(db, again, again["scorecardDocument"])
    res = _post(client, again)
    assert res.status_code == 422
    assert "scorecard:ledger-tamper" in res.json()["detail"]["issues"]
    _requalify_campaign(db, prod, prod["scorecardDocument"])  # restore
    # The identical document under the same id is idempotent.
    same = _binding(model_id="aivo-kt", stage="production", modelVersion=version)
    same["rollbackDeploymentId"] = prod["rollbackDeploymentId"]
    same["scorecard"]["scorecardId"] = prod["scorecard"]["scorecardId"]
    same["scorecardDocument"] = scorecard_document_for(same)
    res = _post(client, same)
    assert res.status_code == 200, res.text
    assert res.json()["scorecardLedger"] == "existing"


@requires_db
def test_rollback_into_traffic_requires_the_target_scorecard_in_the_ledger(client, db):
    version = f"5.0.0-{uuid.uuid4().hex[:8]}"
    first, _ = _seed_production(client, "aivo-asr", version)
    second = _binding(model_id="aivo-asr", stage="production", modelVersion=version)
    second["rollbackDeploymentId"] = first["deploymentId"]
    assert _post(client, second).status_code == 200
    with db.begin() as conn:
        conn.execute(
            text("DELETE FROM model_scorecards WHERE scorecard_id = :sid"),
            {"sid": first["scorecard"]["scorecardId"]},
        )
    res = client.post(
        f"/api/model-serving/internal/deployments/{second['deploymentId']}/rollback", headers=TOKEN
    )
    assert res.status_code == 409, res.text
    issues = res.json()["detail"]["issues"]
    assert "rollback-target-scorecard:scorecard-not-in-ledger" in issues
    # Both stay as they were: the second is still the active production binding.
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": "aivo-asr", "active": True}
    ).json()["deployments"]
    active = {
        d["deployment_id"]
        for d in listed
        if d["model_version"] == version and d["stage"] == "production"
    }
    assert active == {second["deploymentId"]}


@requires_db
def test_a_traffic_binding_registered_outside_the_authority_cannot_serve(client, db, monkeypatch):
    """A production row written by direct SQL (valid for 0201/0215/0248 but
    with no ledger record) is refused at serve time — the ledger, not the
    binding's self-declared ref, is the authority."""
    model = "aivo-formative"  # no suite assumes this model is never promoted
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_FORMATIVE_URL", "http://127.0.0.1:9/")
    # Leftovers of an interrupted earlier run would be the newest traffic
    # binding for this model; nothing references a dep_direct_* row.
    with db.begin() as conn:
        conn.execute(
            text(
                "DELETE FROM model_deployment_bindings "
                "WHERE model_id = :mid AND deployment_id LIKE 'dep_direct_%'"
            ),
            {"mid": model},
        )
    version = f"6.0.0-{uuid.uuid4().hex[:8]}"
    rollback = _seed_ladder(client, model, version, up_to="staging")
    deployment_id = f"dep_direct_{uuid.uuid4().hex[:8]}"
    scorecard_id = f"sc_direct_{uuid.uuid4().hex[:8]}"
    try:
        with db.begin() as conn:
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
                            "scorecardId": scorecard_id,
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
        res = client.post(
            f"/api/model-serving/v1/{model}/invoke", json={"prompt": "x"}, headers=TOKEN
        )
        assert res.status_code == 503, res.text
        codes = res.json()["unavailable"]["reasonCodes"]
        assert "scorecard-authority-refused:scorecard-not-in-ledger" in codes, codes
        assert f"deployment:{deployment_id}" in codes
    finally:
        with db.begin() as conn:  # leave the registry as found
            conn.execute(
                text("DELETE FROM model_deployment_bindings WHERE deployment_id = :did"),
                {"did": deployment_id},
            )


@requires_db
def test_promote_scope_cannot_register_traffic_for_an_artifact_that_never_qualified(client, db):
    """The attack: every pin genuine (signed receipt, exact artifact digest,
    real suite digest), every category marked passed by the CALLER — but no
    campaign qualified this artifact. Refused at each step of the story:
    no campaign, a rejected campaign, a qualified campaign whose record is a
    different document; accepted only for the record itself."""
    model, version = "aivo-tts", f"8.0.0-{uuid.uuid4().hex[:8]}"
    rollback = _seed_ladder(client, model, version, up_to="staging")
    fabricated = _binding(model_id=model, stage="canary", modelVersion=version)
    fabricated["rollbackDeploymentId"] = rollback
    assert all(r["status"] == "passed" for r in fabricated["scorecardDocument"]["results"])
    qualified = copy.deepcopy(fabricated)
    qualified["scorecardDocument"] = scorecard_document_for(qualified, notes="the qualified record")
    try:
        res = _post(client, fabricated)
        assert res.status_code == 422, res.text
        assert "scorecard:no-qualified-campaign" in res.json()["detail"]["issues"]

        seed_qualified_campaign(fabricated, status="rejected", store_scorecard=False)
        res = _post(client, fabricated)
        assert res.status_code == 422, res.text
        issues = res.json()["detail"]["issues"]
        assert "scorecard:campaign-not-qualified:rejected" in issues
        assert "scorecard:campaign-scorecard-missing" in issues

        seed_qualified_campaign(qualified)
        res = _post(client, fabricated)
        assert res.status_code == 422, res.text
        assert "scorecard:campaign-scorecard-digest-mismatch" in res.json()["detail"]["issues"]
        # Nothing reached the registry: no canary binding, no ledger row.
        assert _ledger_row(db, fabricated["scorecard"]["scorecardId"], "canary") is None

        res = _post(client, qualified)
        assert res.status_code == 200, res.text
        assert res.json()["scorecardVerification"] == "verified"
        assert res.json()["scorecardCampaignId"]
    finally:
        # Other suites rely on this reserved model having no ACTIVE traffic
        # binding (its shadow-invoke answers no-active-traffic-deployment).
        with db.begin() as conn:
            conn.execute(
                text(
                    "UPDATE model_deployment_bindings SET active = false "
                    "WHERE model_id = :mid AND model_version = :mv"
                ),
                {"mid": model, "mv": version},
            )


@requires_db
def test_ledger_unique_index_race_is_a_409_not_a_500(client, db, monkeypatch):
    """Two concurrent registrations of the same scorecard at the same stage:
    both look up the ledger (no row), both INSERT — the second hits the
    unique (scorecard_id, stage) index at INSERT time, before commit. That
    IntegrityError is the 409 conflict envelope, and the losing binding is
    not registered."""
    version = f"9.0.0-{uuid.uuid4().hex[:8]}"
    prod, _ = _seed_production(client, "aivo-rerank", version)
    # Simulate the race: the lookup that precedes the INSERT sees nothing.
    monkeypatch.setattr(
        authority,
        "_LEDGER_LOOKUP",
        text("SELECT scorecard_digest, verification_state FROM model_scorecards WHERE false"),
    )
    second = _binding(model_id="aivo-rerank", stage="production", modelVersion=version)
    second["rollbackDeploymentId"] = prod["deploymentId"]
    res = _post(client, second)
    assert res.status_code == 409, res.text
    assert res.json()["detail"]["issues"] == ["scorecard:ledger-conflict"]
    listed = client.get("/api/model-serving/deployments", params={"modelId": "aivo-rerank"}).json()[
        "deployments"
    ]
    assert not any(d["deployment_id"] == second["deploymentId"] for d in listed)
    assert any(d["deployment_id"] == prod["deploymentId"] and d["active"] for d in listed)


class _LoopbackRuntime:
    """A real HTTP runtime on the loopback interface: records every POST
    /invoke body and answers a 200 JSON result. Like every runtime this repo
    builds it reports its own artifactDigest (F07-A: the gateway fails closed
    on a silent runtime); the test sets `artifact_digest` once the binding's
    digest is known."""

    def __init__(self) -> None:
        import threading
        from http.server import BaseHTTPRequestHandler, HTTPServer

        runtime = self
        self.artifact_digest: str | None = None

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):  # http.server API name
                length = int(self.headers.get("content-length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                runtime.received.append({"path": self.path, "body": body})
                result = {"text": "served by loopback", "echo": body}
                if runtime.artifact_digest is not None:
                    result["artifactDigest"] = runtime.artifact_digest
                payload = json.dumps(result).encode()
                self.send_response(200)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def log_message(self, *_args):  # silence
                return

        self.received: list[dict] = []
        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture()
def loopback_runtime():
    runtime = _LoopbackRuntime()
    yield runtime
    runtime.close()


@requires_db
def test_verified_production_binding_is_served_through_the_real_registry_join(
    client, db, monkeypatch, loopback_runtime
):
    """End to end on the real registry: the authority seeds production (ledger
    row written), the invoke route resolves the binding through
    TRAFFIC_BINDING_SQL, the serve-time verdict passes, the runtime on the
    loopback interface receives the bounded body (injected output cap
    included) and the receipt carries the real row's identity."""
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", loopback_runtime.url)
    version = f"10.0.0-{uuid.uuid4().hex[:8]}"
    prod, registered = _seed_production(client, "aivo-embed", version)
    loopback_runtime.artifact_digest = prod["artifactDigest"]
    assert registered["scorecardLedger"] == "recorded"
    admission_gate = _gate_with(max_output_tokens=33)
    res = client.post(
        "/api/model-serving/v1/aivo-embed/invoke",
        json={"prompt": "Adding two whole numbers"},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    served = res.json()
    assert served["deploymentId"] == prod["deploymentId"]
    assert served["artifactDigest"] == prod["artifactDigest"]
    assert served["modelVersion"] == version and served["stage"] == "production"
    assert served["output"]["text"] == "served by loopback"
    assert loopback_runtime.received == [
        {"path": "/invoke", "body": {"prompt": "Adding two whole numbers", "maxNewTokens": 33}}
    ]
    snap = admission_gate.snapshot()
    assert snap["globalInUse"] == 0 and snap["boundarySlotsInUse"] == 0
    # The same row, tampered in the ledger, stops serving through the same join.
    with db.begin() as conn:
        conn.execute(
            text("UPDATE model_scorecards SET passed = false WHERE scorecard_id = :sid"),
            {"sid": prod["scorecard"]["scorecardId"]},
        )
    res = client.post(
        "/api/model-serving/v1/aivo-embed/invoke", json={"prompt": "again"}, headers=TOKEN
    )
    assert res.status_code == 503
    assert (
        "scorecard-authority-refused:scorecard-not-passed"
        in res.json()["unavailable"]["reasonCodes"]
    )
    assert len(loopback_runtime.received) == 1


def _gate_with(**limits):
    from model_serving_svc import admission
    from model_serving_svc.request_controls import TenantLimits

    return admission.reset_for_tests(admission.GatewayAdmission(TenantLimits(**limits)))


# ── F7: one serving tie-break for every TRAFFIC_BINDING_SQL reader ─────────


def test_every_traffic_binding_reader_shares_the_serving_tie_break():
    """invoke and readiness pick the serving binding with ONE order clause —
    newest activation first, and at the same instant production before
    canary — so the console can never name a different binding than the
    gateway serves (DB-less: the clause and its two consumers)."""
    from model_serving_svc.routes import invoke, readiness

    clause = authority.TRAFFIC_BINDING_ORDER_SQL
    assert clause.startswith(" ORDER BY b.activated_at DESC, ")
    assert "CASE b.stage WHEN 'production' THEN 0 ELSE 1 END" in clause
    assert invoke.TRAFFIC_LOOKUP_SQL.startswith(authority.TRAFFIC_BINDING_SQL)
    assert invoke.TRAFFIC_LOOKUP_SQL.endswith(clause + " LIMIT 1")
    assert readiness.ACTIVE_TRAFFIC_SQL.startswith(authority.TRAFFIC_BINDING_SQL)
    assert readiness.ACTIVE_TRAFFIC_SQL.endswith(clause)
    # Same predicate too: only ACTIVE bindings at a TRAFFIC stage compete.
    for reader in (invoke.TRAFFIC_LOOKUP_SQL, readiness.ACTIVE_TRAFFIC_SQL):
        assert "b.active = true AND b.stage IN ('canary', 'production')" in reader

"""C13 — the versioned operator-status routes over a fake registry (no DB).

Pins: the 503 unavailable envelope without a registry; keyset pagination
(limit clamp, next cursor, malformed cursor refused); the pre-migration
schema fallback (ProgrammingError on the C07 columns → rollback → base
columns, ``schema: "pre-progress-columns"``); rollback targets fetched by
id; the ledger-less registry making ``servable`` unknown; four-result
readiness; the additive camelCase rollback fields on GET /deployments; and
that every status route is guarded by ``require_read``.
"""

from __future__ import annotations

import inspect
import json
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import ProgrammingError

from model_serving_svc import operator_status as dto
from model_serving_svc.db import CORRELATION_ID_RE
from model_serving_svc.routes import deployments as deployments_routes, operator_status as routes
from tests.test_operator_status_dtos import (
    BASE_ROW,
    DEP_OFFLINE_TUTOR,
    DEP_PREV,
    DEP_PROD,
    LEDGER_PROD,
    MANIFESTS,
    campaign_row,
    candidate,
    progress,
    ts,
)

TOKEN = {"x-service-token": "test-token"}
NOW = datetime(2026, 9, 22, 12, 0, 0, tzinfo=UTC)


class FakeResult:
    def __init__(self, rows: list[Any] | None = None):
        self._rows = rows or []

    def mappings(self):
        return self

    def all(self):
        return list(self._rows)

    def first(self):
        return self._rows[0] if self._rows else None


class _PgError(Exception):
    """A driver error carrying the SQLSTATE the server sends (psycopg2 sets
    ``pgcode`` on every server-reported error): the routes tolerate a schema
    gap by its code, never by message text."""

    def __init__(self, message: str, pgcode: str) -> None:
        super().__init__(message)
        self.pgcode = pgcode


def _pg_error(message: str, pgcode: str) -> ProgrammingError:
    return ProgrammingError("SELECT ...", {}, _PgError(message, pgcode))


class FakeSession:
    """Answers the statements the status routes issue, by SQL shape."""

    def __init__(
        self,
        *,
        campaigns: list[dict[str, Any]] | None = None,
        bindings: list[dict[str, Any]] | None = None,
        ledger: dict[str, dict[str, Any]] | None = None,
        manifests: list[dict[str, Any]] | None = None,
        bases: list[dict[str, Any]] | None = None,
        events: list[dict[str, Any]] | None = None,
        pre_migration: bool = False,
        ledgerless: bool = False,
        campaigns_sqlstate: str | None = None,
        ledger_sqlstate: str | None = None,
    ):
        self.campaigns = campaigns or []
        self.bindings = bindings or []
        self.ledger = ledger or {}
        self.manifests = manifests or []
        self.bases = bases or []
        self.events = events or []
        self.pre_migration = pre_migration
        self.ledgerless = ledgerless
        # Every training_campaigns / ledger statement fails with this SQLSTATE.
        self.campaigns_sqlstate = campaigns_sqlstate
        self.ledger_sqlstate = ledger_sqlstate
        self.statements: list[tuple[str, dict[str, Any]]] = []
        self.rolled_back = 0
        self.closed = False

    def execute(self, statement, params=None):
        sql = " ".join(str(statement).split())
        params = dict(params or {})
        self.statements.append((sql, params))
        if "model_scorecards" in sql:
            if self.ledgerless:
                raise _pg_error('relation "model_scorecards" does not exist', "42P01")
            if self.ledger_sqlstate:
                raise _pg_error("ledger statement failed", self.ledger_sqlstate)
            ids = params.get("ids")
            rows = [r for k, r in self.ledger.items() if ids is None or k in ids]
            return FakeResult(rows)
        if "FROM training_campaigns" in sql:
            if self.campaigns_sqlstate:
                raise _pg_error("training_campaigns statement failed", self.campaigns_sqlstate)
            if self.pre_migration and "job_kind" in sql:
                raise _pg_error('column "job_kind" does not exist', "42703")
            rows = list(self.campaigns)
            if self.pre_migration:
                rows = [
                    {k: v for k, v in r.items() if k not in ("job_kind", "progress", "candidate")}
                    for r in rows
                ]
            if "WHERE id = CAST(:cid AS uuid)" in sql:
                rows = [r for r in rows if r["id"] == params.get("cid")]
            if "status = :status" in sql:
                rows = [r for r in rows if r["status"] == params.get("status")]
            if "family_member = :member" in sql:
                rows = [r for r in rows if r["family_member"] == params.get("member")]
            if "created_at < :c_at" in sql:
                c_at, c_id = params["c_at"], params["c_id"]
                rows = [
                    r for r in rows if (dto.parse_instant(r["created_at"]), r["id"]) < (c_at, c_id)
                ]
            rows.sort(key=lambda r: (r["created_at"], r["id"]), reverse=True)
            if "limit" in params:
                rows = rows[: params["limit"]]
            return FakeResult(rows)
        if "FROM training_campaign_manifests" in sql:
            ids = set(params.get("ids") or [])
            return FakeResult([m for m in self.manifests if m["campaign_id"] in ids])
        if "FROM base_model_registry" in sql:
            ids = params.get("ids")
            return FakeResult([b for b in self.bases if ids is None or str(b["id"]) in ids])
        if "FROM training_campaign_events" in sql:
            return FakeResult(list(self.events))
        if "FROM model_deployment_bindings" in sql:
            rows = list(self.bindings)
            if "WHERE deployment_id IN" in sql:
                rows = [r for r in rows if r["deployment_id"] in set(params.get("ids") or [])]
            if "WHERE model_id IN" in sql:
                rows = [r for r in rows if r["model_id"] in set(params.get("ids") or [])]
            if "model_id = :mid" in sql:
                rows = [r for r in rows if r["model_id"] == params.get("mid")]
            if "active = :active" in sql:
                rows = [r for r in rows if bool(r["active"]) is bool(params.get("active"))]
            if "activated_at < :c_at" in sql:
                c_at, c_id = params["c_at"], params["c_id"]
                rows = [
                    r
                    for r in rows
                    if (dto.parse_instant(r["activated_at"]), r["deployment_id"]) < (c_at, c_id)
                ]
            rows.sort(key=lambda r: (r["activated_at"], r["deployment_id"]), reverse=True)
            if "limit" in params:
                rows = rows[: params["limit"]]
            return FakeResult(rows)
        return FakeResult()

    def rollback(self):
        self.rolled_back += 1

    def close(self):
        self.closed = True


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_LEASE_SECONDS", "900")
    monkeypatch.setattr(routes, "_now", lambda: NOW)


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def use(monkeypatch, session: FakeSession | None) -> None:
    monkeypatch.setattr(routes, "get_session", lambda: session)


def _campaigns() -> list[dict[str, Any]]:
    rows = []
    for i, (status, extra) in enumerate(
        (
            ("running", {"progress": progress()}),
            (
                "completed",
                {
                    "progress": progress(phase="candidate-ready", stepsDone=1000),
                    "candidate": candidate(),
                    "artifact_digest": "sha256:" + "a" * 64,
                    "receipt_digest": "sha256:" + "d" * 64,
                },
            ),
            (
                "failed",
                {"failure_reason": "cuda-oom: at /workspace/run token=abcDEF1234567890abcdefXYZ"},
            ),
        )
    ):
        rows.append(
            campaign_row(
                id=f"{i + 1:08d}-0000-4000-8000-000000000000",
                campaign_name=f"c-{i}",
                status=status,
                created_at=ts(-1000 * (i + 1)),
                **extra,
            )
        )
    return rows


# ── Auth / availability ─────────────────────────────────────────────────


def test_every_status_route_requires_the_read_scope():
    from model_serving_svc.workload_identity import require_read

    for route in routes.router.routes:
        deps = [d.call for d in route.dependant.dependencies]
        assert require_read in deps, route.path
        assert route.methods == {"GET"}, route.path


def test_registry_outage_is_the_unavailable_envelope(client, monkeypatch):
    use(monkeypatch, None)
    for path in ("campaigns", "campaigns/x", "candidates", "base-models", "deployments"):
        res = client.get(f"/api/model-serving/model-program/status/{path}", headers=TOKEN)
        assert res.status_code == 503, path
        detail = res.json()["detail"]["unavailable"]
        assert detail["capabilityId"] == "model-serving.operator-status"
        assert detail["reasonCodes"] == ["registry-database-unconfigured"]
        assert detail["fallback"] == "none"


def test_readiness_without_a_registry_is_four_blocked_results_not_a_503(client, monkeypatch):
    use(monkeypatch, None)
    res = client.get("/api/model-serving/model-program/status/readiness", headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["kind"] == dto.READINESS_KIND and body["registry"] == "unconfigured"
    assert body["results"]["productionAuthorized"]["status"] == "BLOCKED_REAL_ENV"
    assert body["results"]["realTrainingProven"]["status"] == "BLOCKED_REAL_ENV"
    assert body["results"]["sourceComplete"]["status"] in ("HOLD", "BLOCKED_REAL_ENV")
    assert body["evidenceRoot"] == "committed"  # the checkout carries the docs


# ── Campaign pages ──────────────────────────────────────────────────────


def test_campaign_list_pages_by_keyset_cursor(client, monkeypatch):
    session = FakeSession(
        campaigns=_campaigns(),
        manifests=[{**MANIFESTS[0], "campaign_id": r["id"]} for r in _campaigns()],
        bases=[BASE_ROW],
        bindings=[DEP_OFFLINE_TUTOR],
    )
    use(monkeypatch, session)
    res = client.get(
        "/api/model-serving/model-program/status/campaigns", params={"limit": 2}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    page = res.json()
    assert page["kind"] == dto.PAGE_KIND and page["itemKind"] == dto.CAMPAIGN_SUMMARY_KIND
    assert page["schema"] == "progress-columns" and page["count"] == 2
    assert [i["name"] for i in page["items"]] == ["c-0", "c-1"]
    assert page["nextCursor"]
    assert page["items"][0]["dataset"]["manifestDigests"] == [MANIFESTS[0]["manifest_digest"]]
    assert page["items"][0]["base"]["approvalStatus"] == "approved"
    assert page["items"][1]["candidateState"] == "candidate-ready"
    res = client.get(
        "/api/model-serving/model-program/status/campaigns",
        params={"limit": 2, "cursor": page["nextCursor"]},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    tail = res.json()
    assert [i["name"] for i in tail["items"]] == ["c-2"] and tail["nextCursor"] is None
    assert tail["items"][0]["failure"]["detail"] == "cuda-oom: at <path> token=<redacted>"
    assert session.closed


def test_campaign_list_refuses_junk_filters_and_cursors(client, monkeypatch):
    use(monkeypatch, FakeSession(campaigns=_campaigns()))
    res = client.get(
        "/api/model-serving/model-program/status/campaigns", params={"cursor": "!!"}, headers=TOKEN
    )
    assert res.status_code == 422 and res.json()["detail"]["issues"] == ["cursor:malformed"]
    res = client.get(
        "/api/model-serving/model-program/status/campaigns",
        params={"status": "sideways"},
        headers=TOKEN,
    )
    assert res.status_code == 422 and res.json()["detail"]["issues"] == ["status:unknown:sideways"]
    res = client.get(
        "/api/model-serving/model-program/status/campaigns",
        params={"limit": 10_000, "status": "failed"},
        headers=TOKEN,
    )
    assert res.status_code == 200
    assert res.json()["limit"] == dto.MAX_PAGE_LIMIT and res.json()["count"] == 1


def test_pre_migration_schema_falls_back_and_reports_itself(client, monkeypatch):
    session = FakeSession(campaigns=_campaigns(), pre_migration=True)
    use(monkeypatch, session)
    res = client.get("/api/model-serving/model-program/status/campaigns", headers=TOKEN)
    assert res.status_code == 200, res.text
    page = res.json()
    assert page["schema"] == "pre-progress-columns"
    assert session.rolled_back == 1
    running = next(i for i in page["items"] if i["status"] == "running")
    assert running["progress"]["phase"] is None and running["progress"]["percent"] is None
    assert running["heartbeat"]["source"] == "lease-derived" and running["staleHeartbeat"] is False
    completed = next(i for i in page["items"] if i["status"] == "completed")
    assert completed["candidate"]["eligible"] is False
    assert completed["candidateState"] == "training-completed"
    assert completed["qualificationState"] == "unevaluated"


def test_campaign_detail_carries_heavy_evidence_and_404s(client, monkeypatch):
    rows = _campaigns()
    events = [
        {
            "from_status": "evaluating",
            "to_status": "qualified",
            "actor": "user:44444444-4444-4444-8444-444444444444",
            "reason": None,
            "details": {
                "actorId": "44444444-4444-4444-8444-444444444444",
                "scorecardDigest": "sha256:" + "c" * 64,
            },
            "created_at": ts(-10),
        }
    ]
    session = FakeSession(
        campaigns=rows,
        events=events,
        manifests=[{**MANIFESTS[0], "campaign_id": rows[1]["id"]}],
        bases=[BASE_ROW],
    )
    use(monkeypatch, session)
    res = client.get(
        f"/api/model-serving/model-program/status/campaigns/{rows[1]['id']}", headers=TOKEN
    )
    assert res.status_code == 200, res.text
    doc = res.json()["campaign"]
    assert doc["kind"] == dto.CAMPAIGN_DETAIL_KIND
    assert doc["config"]["evalSuiteVersion"] == "edu-eval/1.0.2"
    assert doc["manifests"][0]["manifestDigest"] == MANIFESTS[0]["manifest_digest"]
    assert doc["history"][0]["toStatus"] == "qualified"
    assert doc["approvals"]["qualifiedBy"] == "44444444-4444-4444-8444-444444444444"
    assert doc["candidateRecord"]["bundleDigest"] == candidate()["bundleDigest"]
    res = client.get(
        "/api/model-serving/model-program/status/campaigns/00000000-0000-4000-8000-00000000dead",
        headers=TOKEN,
    )
    assert res.status_code == 404


def test_candidates_list_only_returns_rows_that_carry_a_candidate(client, monkeypatch):
    use(monkeypatch, FakeSession(campaigns=_campaigns(), bases=[BASE_ROW]))
    res = client.get("/api/model-serving/model-program/status/candidates", headers=TOKEN)
    assert res.status_code == 200, res.text
    page = res.json()
    assert page["itemKind"] == dto.CANDIDATE_KIND
    assert [i["campaignStatus"] for i in page["items"]] == ["completed"]
    item = page["items"][0]
    assert item["kind"] == dto.CANDIDATE_KIND and item["eligible"] is True
    assert item["evaluation"]["status"] == "ran" and item["qualificationState"] == "unevaluated"
    assert item["identityKind"] == "aivo_derivative"


def test_base_models_are_a_separate_typed_kind(client, monkeypatch):
    use(
        monkeypatch,
        FakeSession(
            bases=[
                {
                    **BASE_ROW,
                    "display_name": "Qwen",
                    "license_identifier": "Apache-2.0",
                    "weights_digest": "sha256:" + "1" * 64,
                    "evaluation_report_digest": "sha256:" + "2" * 64,
                    "approved_by": "33333333-3333-4333-8333-333333333333",
                    "approved_at": ts(-100),
                    "created_by": "22222222-2222-4222-8222-222222222222",
                    "created_at": ts(-200),
                }
            ]
        ),
    )
    res = client.get("/api/model-serving/model-program/status/base-models", headers=TOKEN)
    assert res.status_code == 200, res.text
    item = res.json()["items"][0]
    assert item["kind"] == dto.BASE_MODEL_KIND and item["evaluationState"] == "approved"
    assert item["approval"]["approvedBy"] == "33333333-3333-4333-8333-333333333333"
    assert item["blockedReason"] is None


# ── Deployments ─────────────────────────────────────────────────────────


def test_deployment_status_resolves_rollback_targets_outside_the_page(client, monkeypatch):
    session = FakeSession(
        bindings=[DEP_PROD, DEP_PREV, DEP_OFFLINE_TUTOR],
        ledger={DEP_PROD["deployment_id"]: LEDGER_PROD},
    )
    use(monkeypatch, session)
    res = client.get(
        "/api/model-serving/model-program/status/deployments", params={"limit": 1}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    page = res.json()
    assert page["itemKind"] == dto.DEPLOYMENT_KIND and page["ledgerState"] == "ok"
    assert page["count"] == 1 and page["nextCursor"]
    prod = page["items"][0]
    assert prod["deploymentId"] == "dep_embed_prod_2"
    assert prod["rollback"]["rollbackDeploymentId"] == "dep_embed_prod_1"
    assert prod["rollback"]["rollbackAvailable"] is True
    assert prod["rollback"]["rollbackTarget"]["modelVersion"] == "1.1.0"
    assert prod["servable"] is True
    fetched_by_id = [
        s
        for s, p in session.statements
        if "WHERE deployment_id IN" in s and "model_scorecards" not in s
    ]
    assert fetched_by_id, "the rollback target outside the page was fetched by id"
    res = client.get(
        "/api/model-serving/model-program/status/deployments",
        params={"limit": 1, "cursor": page["nextCursor"]},
        headers=TOKEN,
    )
    assert (
        res.status_code == 200
        and res.json()["items"][0]["deploymentId"] == "dep_tutor_offline_snap-96d162d6e5fee7b0"
    )
    res = client.get(
        "/api/model-serving/model-program/status/deployments",
        params={"stage": "sideways"},
        headers=TOKEN,
    )
    assert res.status_code == 422


def test_ledgerless_registry_makes_servable_unknown(client, monkeypatch):
    session = FakeSession(bindings=[DEP_PROD, DEP_PREV], ledgerless=True)
    use(monkeypatch, session)
    res = client.get("/api/model-serving/model-program/status/deployments", headers=TOKEN)
    assert res.status_code == 200, res.text
    page = res.json()
    assert page["ledgerState"] == "scorecard-ledger-unavailable"
    prod = next(i for i in page["items"] if i["deploymentId"] == "dep_embed_prod_2")
    assert prod["servable"] is None and prod["reasonCodes"] == ["scorecard-ledger-unavailable"]
    assert session.rolled_back == 1


def test_get_deployments_gains_camel_case_rollback_fields_and_keeps_snake_case(client, monkeypatch):
    session = FakeSession(bindings=[DEP_PROD, DEP_PREV])
    monkeypatch.setattr(deployments_routes, "get_session", lambda: session)
    res = client.get(
        "/api/model-serving/deployments",
        params={"modelId": "aivo-embed", "active": "true"},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    rows = res.json()["deployments"]
    assert [r["deployment_id"] for r in rows] == ["dep_embed_prod_2"]
    row = rows[0]
    assert row["rollback_deployment_id"] == "dep_embed_prod_1"  # existing key kept
    assert row["rollbackDeploymentId"] == "dep_embed_prod_1"  # C13 camelCase twin
    assert row["rollbackAvailable"] is True
    assert row["rollbackTarget"]["deploymentId"] == "dep_embed_prod_1"
    assert (
        row["rollbackTarget"]["stage"] == "production" and row["rollbackTarget"]["active"] is False
    )
    for key in (
        "model_id",
        "model_version",
        "artifact_digest",
        "stage",
        "scorecard",
        "gateway_route",
        "activated_at",
        "active",
        "receipt_status",
        "receipt_digest",
    ):
        assert key in row, key


# ── Readiness over a registry ───────────────────────────────────────────


def test_readiness_reads_the_registry_when_configured(client, monkeypatch):
    session = FakeSession(
        campaigns=_campaigns(),
        bindings=[DEP_PROD, DEP_PREV, DEP_OFFLINE_TUTOR],
        ledger={DEP_PROD["deployment_id"]: LEDGER_PROD},
    )
    use(monkeypatch, session)
    res = client.get("/api/model-serving/model-program/status/readiness", headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["registry"] == "model-serving-svc.model_deployment_bindings"
    results = body["results"]
    assert results["realTrainingProven"]["derivedStatus"] == "HOLD"
    assert "candidate-awaits-qualification" in results["realTrainingProven"]["reasonCodes"]
    production = results["productionAuthorized"]
    # the committed truth still holds production (serving evidence must be
    # re-measured on the pinned image); the route's own derivation no longer
    # adds an image hold because the recorded inference image is security-clear
    assert production["committedStatus"] == "HOLD"
    assert production["derivedStatus"] == "PASS"
    assert "inference-image-security-hold" not in production["reasonCodes"]
    review_item = next(
        i for i in production["evidence"] if i["name"] == "inference-image-security-review"
    )
    assert "status PASS" in review_item["note"] and "high findings 0" in review_item["note"]
    embed = next(m for m in body["models"] if m["modelId"] == "aivo-embed")
    assert (
        embed["servable"] is True
        and embed["activeTraffic"]["rollbackDeploymentId"] == "dep_embed_prod_1"
    )
    tutor = next(m for m in body["models"] if m["modelId"] == "aivo-tutor")
    assert tutor["servable"] is False and tutor["highestStage"] == "offline"
    assert body["campaigns"] == {"total": 3, "completedWithReceipt": 1, "eligibleCandidates": 1}
    # Four results, never one badge.
    assert {r["status"] for r in results.values()} <= {"HOLD", "BLOCKED_REAL_ENV"}


# ── Unreadable registry relations are typed, never zero (P02) ─────────────


def _registry_log(caplog) -> list[dict[str, Any]]:
    return [
        json.loads(r.getMessage()) for r in caplog.records if r.name == "model-serving-svc.registry"
    ]


@pytest.mark.parametrize(
    ("sqlstate", "reason", "campaign_statements", "rollbacks"),
    [
        # training_campaigns absent (a partial migration): no base-column retry.
        ("42P01", "registry-schema-missing", 1, 0),
        # The role lacks SELECT on training_campaigns only: no retry either.
        ("42501", "registry-permission-denied", 1, 0),
        # The pre-C07 retry is for undefined_column only — and when the BASE
        # columns are missing too, that failure is reported, not swallowed.
        ("42703", "registry-schema-missing", 2, 1),
    ],
)
def test_readiness_never_reports_an_unreadable_campaign_table_as_zero_campaigns(
    client, monkeypatch, caplog, sqlstate, reason, campaign_statements, rollbacks
):
    caplog.set_level("INFO", logger="model-serving-svc.registry")
    session = FakeSession(
        campaigns=_campaigns(),
        bindings=[DEP_PROD, DEP_PREV],
        ledger={DEP_PROD["deployment_id"]: LEDGER_PROD},
        campaigns_sqlstate=sqlstate,
    )
    use(monkeypatch, session)
    res = client.get("/api/model-serving/model-program/status/readiness", headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["registry"] == "unavailable"
    assert body["registryError"]["reasonCode"] == reason
    assert body["ledgerState"] == "unavailable"
    # Nothing was observed, so nothing is counted — never {0, 0, 0}.
    assert body["campaigns"] == {
        "total": None,
        "completedWithReceipt": None,
        "eligibleCandidates": None,
    }
    for key in ("realTrainingProven", "servingQualified", "productionAuthorized"):
        assert body["results"][key]["status"] == "BLOCKED_REAL_ENV", key
        assert reason in body["results"][key]["reasonCodes"], key
    tried = [sql for sql, _ in session.statements if "FROM training_campaigns" in sql]
    assert len(tried) == campaign_statements
    assert session.rolled_back == rollbacks and session.closed
    [line] = _registry_log(caplog)
    assert line["correlationId"] == body["registryError"]["correlationId"]
    assert line["sqlstate"] == sqlstate and line["reasonCode"] == reason


@pytest.mark.parametrize(
    "path",
    ["campaigns", "campaigns/00000001-0000-4000-8000-000000000000", "candidates"],
)
@pytest.mark.parametrize(
    ("sqlstate", "reason"),
    [("42P01", "registry-schema-missing"), ("42501", "registry-permission-denied")],
)
def test_campaign_pages_answer_the_typed_503_not_an_empty_page(
    client, monkeypatch, path, sqlstate, reason
):
    use(monkeypatch, FakeSession(campaigns=_campaigns(), campaigns_sqlstate=sqlstate))
    res = client.get(f"/api/model-serving/model-program/status/{path}", headers=TOKEN)
    assert res.status_code == 503, res.text
    envelope = res.json()["detail"]["unavailable"]
    assert envelope["reasonCodes"] == [reason]
    assert envelope["capabilityId"] == "model-serving.registry"
    assert CORRELATION_ID_RE.match(envelope["correlationId"])


def test_a_ledger_the_role_cannot_read_is_typed_not_ledger_unavailable(client, monkeypatch):
    """Only a ledger the SCHEMA lacks (42P01/42703) is the documented
    ``scorecard-ledger-unavailable`` state; a missing grant is a grant fault."""
    session = FakeSession(
        campaigns=_campaigns(), bindings=[DEP_PROD, DEP_PREV], ledger_sqlstate="42501"
    )
    use(monkeypatch, session)
    readiness = client.get("/api/model-serving/model-program/status/readiness", headers=TOKEN)
    assert readiness.status_code == 200, readiness.text
    assert readiness.json()["registryError"]["reasonCode"] == "registry-permission-denied"
    assert readiness.json()["ledgerState"] == "unavailable"
    deployments = client.get("/api/model-serving/model-program/status/deployments", headers=TOKEN)
    assert deployments.status_code == 503, deployments.text
    assert deployments.json()["detail"]["unavailable"]["reasonCodes"] == [
        "registry-permission-denied"
    ]


def test_route_helpers_are_pure_and_documented():
    assert "pre-progress-columns" in inspect.getsource(routes._fetch_campaigns)
    assert routes._stale_after_seconds() == 900
    assert dto.encode_cursor(NOW - timedelta(seconds=1), "x")

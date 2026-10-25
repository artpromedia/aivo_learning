"""CC-10 — baseline-image tenant/learner authorization (P2-BASELINE-IMAGE-TENANT-SPOOF).

The route must derive the tenant and learner from VERIFIED relationships
and never from a client-asserted ``tenant_id``. The router is mounted in
an isolated FastAPI app (``ai_svc.main`` needs litellm, which is not part
of this test environment) with the JWT dependency overridden per test and
an in-memory relationship lookup; the SQL lookup is exercised against the
real migrated PostgreSQL schema when ``DATABASE_URL`` is set (CI: the
DB-backed job), with a DB-free schema-drift tripwire and an explicit
private-schema fallback for a bare database.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.services.image_generator as gen
from ai_svc import auth as auth_module
from ai_svc.auth import (
    RELATIONSHIP_SCHEMA,
    AuthClaims,
    RelationshipLookupUnavailable,
    SqlRelationshipLookup,
    get_relationship_lookup,
    require_auth,
    resolve_learner_scope,
)
from ai_svc.log_redaction import install_log_redaction, uninstall_log_redaction
from ai_svc.routes import baseline_images as route_mod

# B08: these pin the local ``hybrid`` (hosted-fallback) machinery; production
# behaviour (self_hosted_only) is pinned in test_self_hosted_only.py.
pytestmark = pytest.mark.usefixtures("hybrid_local")


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
TENANT_A = str(uuid.uuid4())
TENANT_B = str(uuid.uuid4())
LEARNER_A = str(uuid.uuid4())
LEARNER_B = str(uuid.uuid4())
PARENT_A = str(uuid.uuid4())
TEACHER_A = str(uuid.uuid4())
STRANGER = str(uuid.uuid4())
CONCEPT = "a purple elephant on a white background"
DEV_TOKEN = "dev-tutor-svc-internal"


@dataclass
class FakeLookup:
    """In-memory stand-in for the authoritative tables."""

    learners: dict[str, str] = field(default_factory=dict)  # learner → tenant
    links: dict[tuple[str, str], str] = field(default_factory=dict)  # (learner, user) → kind
    outage: bool = False
    calls: list[tuple[str, str]] = field(default_factory=list)
    #: True for every call made ON a running event loop (must stay empty of
    #: True: the SQL lookup is synchronous and would block the process).
    on_loop: list[bool] = field(default_factory=list)

    def _note_thread(self) -> None:
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            self.on_loop.append(False)
        else:
            self.on_loop.append(True)

    def learner_tenant(self, learner_id: str) -> str | None:
        self._note_thread()
        self.calls.append(("learner_tenant", learner_id))
        if self.outage:
            raise RelationshipLookupUnavailable("OperationalError")
        return self.learners.get(learner_id)

    def relationship(self, learner_id: str, user_sub: str) -> str | None:
        self._note_thread()
        self.calls.append(("relationship", user_sub))
        if self.outage:
            raise RelationshipLookupUnavailable("OperationalError")
        return self.links.get((learner_id, user_sub))


@dataclass
class FakeLedger:
    checked: list[str] = field(default_factory=list)
    recorded: list[tuple[str, int]] = field(default_factory=list)

    async def check(self, tenant_id: str) -> None:
        self.checked.append(tenant_id)

    async def record(self, tenant_id: str, cost: int) -> None:
        self.recorded.append((tenant_id, cost))


def world() -> FakeLookup:
    lookup = FakeLookup(learners={LEARNER_A: TENANT_A, LEARNER_B: TENANT_B})
    lookup.links[(LEARNER_A, PARENT_A)] = "parent"
    lookup.links[(LEARNER_A, TEACHER_A)] = "teacher"
    return lookup


@pytest.fixture
def harness(tmp_path, monkeypatch):
    """Isolated app + generator fakes. Returns (client, app, ledger, calls)."""
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path / "cache")
    calls: list[str] = []

    async def fake_api(prompt: str, *, model: str) -> bytes:
        calls.append(prompt)
        return PNG

    async def no_audit(**_: object) -> None:
        return None

    ledger = FakeLedger()
    monkeypatch.setattr(gen, "_call_image_api", fake_api)
    monkeypatch.setattr(gen, "_audit_log", no_audit)
    monkeypatch.setattr(gen, "get_ledger", lambda: ledger)
    auth_module.reset_relationship_lookup()

    app = FastAPI()
    app.include_router(route_mod.router)
    client = TestClient(app)
    yield client, app, ledger, calls
    app.dependency_overrides.clear()
    auth_module.reset_relationship_lookup()


def as_user(
    app: FastAPI, *, sub: str, role: str = "PARENT", tenant: str = "", learner: str = ""
) -> None:
    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        sub=sub, role=role, tenant_id=tenant, learner_id=learner
    )


def with_lookup(app: FastAPI, lookup: FakeLookup) -> None:
    app.dependency_overrides[get_relationship_lookup] = lambda: lookup


# ── Authentication is mandatory on both doors ─────────────────────────


def test_public_door_requires_a_bearer_token(harness):
    client, app, _, calls = harness
    with_lookup(app, world())
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 401
    assert "WWW-Authenticate" in res.headers
    assert calls == []


def test_flag_off_still_requires_authentication(harness, monkeypatch):
    client, app, _, calls = harness
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "0")
    with_lookup(app, world())
    assert client.get("/api/ai/baseline-image", params={"concept": "cat"}).status_code == 401
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get(
        "/api/ai/baseline-image",
        params={"concept": "cat", "learner_id": LEARNER_A},
        follow_redirects=False,
    )
    assert res.status_code == 302 and "twemoji" in res.headers["location"]
    assert calls == []


def test_internal_door_requires_the_service_credential(harness, monkeypatch):
    client, app, _, calls = harness
    with_lookup(app, world())
    headers = {"x-tenant-id": TENANT_A, "x-learner-id": LEARNER_A}
    assert (
        client.get(
            "/api/ai/internal/baseline-image", params={"concept": CONCEPT}, headers=headers
        ).status_code
        == 401
    )
    assert (
        client.get(
            "/api/ai/internal/baseline-image",
            params={"concept": CONCEPT},
            headers={**headers, "X-Internal-Auth": "wrong"},
        ).status_code
        == 401
    )
    # Production with no configured secret: every internal request is refused
    # (never the predictable dev default).
    monkeypatch.setenv("NODE_ENV", "production")
    assert (
        client.get(
            "/api/ai/internal/baseline-image",
            params={"concept": CONCEPT},
            headers={**headers, "X-Internal-Auth": DEV_TOKEN},
        ).status_code
        == 401
    )
    assert calls == []


# ── The tenant is never client-asserted ───────────────────────────────


def test_client_asserted_tenant_is_ignored_and_the_learners_tenant_is_charged(harness):
    client, app, ledger, calls = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A)  # a legacy token without a tenant claim
    res = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_A, "tenant_id": TENANT_B},
        headers={"x-tenant-id": TENANT_B, "x-learner-id": LEARNER_B},
    )
    assert res.status_code == 200, res.text
    assert res.headers["content-type"] == "image/png"
    assert len(calls) == 1
    # Budget attributed to the LEARNER's tenant, never the asserted one.
    assert ledger.checked == [TENANT_A] and ledger.recorded == [(TENANT_A, 4)]
    # And the cache lives under the learner's tenant scope, not tenant B's.
    scope_a = gen.media_scope(TENANT_A).removeprefix("tenant:")
    scope_b = gen.media_scope(TENANT_B).removeprefix("tenant:")
    assert (gen.CACHE_DIR / "tenants" / scope_a).is_dir()
    assert not (gen.CACHE_DIR / "tenants" / scope_b).exists()


def test_no_relationship_is_refused_before_any_generation_or_spend(harness):
    client, app, ledger, calls = harness
    with_lookup(app, world())
    as_user(app, sub=STRANGER, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "learner-access-denied"
    assert calls == [] and ledger.checked == []


def test_unknown_learner_is_indistinguishable_from_no_relationship(harness):
    client, app, _, _ = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    unknown = client.get(
        "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": str(uuid.uuid4())}
    )
    as_user(app, sub=STRANGER, tenant=TENANT_A)
    denied = client.get(
        "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A}
    )
    assert unknown.status_code == denied.status_code == 403
    assert unknown.json() == denied.json()


def test_relationship_never_bridges_tenants(harness):
    """CM-22: a tenant-bearing caller must match the learner's tenant even
    when a relationship row exists."""
    client, app, _, calls = harness
    lookup = world()
    lookup.links[(LEARNER_A, STRANGER)] = "caregiver"
    with_lookup(app, lookup)
    as_user(app, sub=STRANGER, role="CAREGIVER", tenant=TENANT_B)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "tenant-scope-violation"
    assert calls == []


@pytest.mark.parametrize("bad", ["not-a-uuid", "../../etc/passwd", "' OR 1=1 --"])
def test_non_uuid_learner_ids_are_refused_without_a_lookup(harness, bad):
    client, app, _, _ = harness
    lookup = world()
    with_lookup(app, lookup)
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": bad})
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "learner-invalid"
    assert lookup.calls == []


def test_missing_learner_without_a_learner_token_is_refused(harness):
    client, app, _, _ = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT})
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "learner-required"


# ── Every legitimate relationship works, with the learner's tenant ────


def test_pin_login_learner_token_scopes_to_itself(harness):
    client, app, ledger, _ = harness
    with_lookup(app, world())
    as_user(app, sub=str(uuid.uuid4()), role="LEARNER", tenant=TENANT_A, learner=LEARNER_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT})
    assert res.status_code == 200
    assert ledger.checked == [TENANT_A]


def test_learner_user_account_is_self_via_the_store(harness):
    """Canonical ``self`` (packages/db/src/learner-access.ts): the token's
    ``sub`` is the learner's own ``learners.user_id`` row — proven by the
    store, never by comparing ``sub`` with the learner id."""
    client, app, ledger, _ = harness
    lookup = world()
    learner_user = str(uuid.uuid4())
    lookup.links[(LEARNER_A, learner_user)] = "self"
    with_lookup(app, lookup)
    as_user(app, sub=learner_user, role="LEARNER", tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 200
    assert ledger.checked == [TENANT_A]
    assert ("relationship", learner_user) in lookup.calls


def test_sub_equal_to_learner_id_is_not_a_relationship(harness):
    """``users.id`` and ``learners.id`` are distinct rows; a token whose
    ``sub`` merely equals the learner id holds no relationship (fail closed —
    the store is asked and answers None)."""
    client, app, _, calls = harness
    lookup = world()
    with_lookup(app, lookup)
    as_user(app, sub=LEARNER_A, role="LEARNER")
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 403
    assert res.json()["detail"]["code"] == "learner-access-denied"
    assert ("relationship", LEARNER_A) in lookup.calls and calls == []


def test_platform_admin_is_allowed_but_still_scoped_to_the_learners_tenant(harness):
    client, app, ledger, _ = harness
    with_lookup(app, world())
    as_user(app, sub=STRANGER, role="PLATFORM_ADMIN")
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 200
    assert ledger.checked == [TENANT_A]


@pytest.mark.parametrize(
    "kind", ["self", "parent", "teacher", "caregiver", "therapist", "access_grant", "caseload"]
)
def test_every_relationship_kind_resolves(kind):
    lookup = FakeLookup(learners={LEARNER_A: TENANT_A}, links={(LEARNER_A, STRANGER): kind})
    scope = resolve_learner_scope(
        AuthClaims(sub=STRANGER, role="X", tenant_id=TENANT_A), LEARNER_A, lookup
    )
    assert (scope.tenant_id, scope.learner_id, scope.relationship) == (TENANT_A, LEARNER_A, kind)


def test_unknown_relationship_kind_from_the_store_is_refused():
    lookup = FakeLookup(learners={LEARNER_A: TENANT_A}, links={(LEARNER_A, STRANGER): "friend"})
    with pytest.raises(Exception) as exc:
        resolve_learner_scope(AuthClaims(sub=STRANGER, role="X"), LEARNER_A, lookup)
    assert exc.value.status_code == 403  # type: ignore[attr-defined]


# ── Fail closed on outages ────────────────────────────────────────────


def test_lookup_outage_is_a_503_never_a_pass(harness):
    client, app, _, calls = harness
    lookup = world()
    lookup.outage = True
    with_lookup(app, lookup)
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "relationship-lookup-unavailable"
    assert calls == []


def test_no_database_url_means_no_lookup_means_refusal(harness):
    client, app, _, calls = harness  # no lookup override, DATABASE_URL unset
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "relationship-lookup-unavailable"
    assert calls == []


def test_relationship_lookup_runs_off_the_event_loop(harness):
    """The SQL lookup is synchronous: both doors must run it in the thread
    pool, never on the event loop (a stalled database would otherwise block
    every request in the process)."""
    client, app, _, _ = harness
    lookup = world()
    with_lookup(app, lookup)
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    res = client.get("/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A})
    assert res.status_code == 200
    internal = client.get(
        "/api/ai/internal/baseline-image",
        params={"concept": CONCEPT},
        headers={"X-Internal-Auth": DEV_TOKEN, "x-tenant-id": TENANT_A, "x-learner-id": LEARNER_A},
    )
    assert internal.status_code == 200
    assert len(lookup.on_loop) >= 3  # tenant + relationship (public), tenant (internal)
    assert not any(lookup.on_loop), "lookup ran on the event loop"


# ── Internal-service door: asserted scope is still verified ───────────


def test_internal_door_verifies_learner_belongs_to_the_asserted_tenant(harness):
    client, app, ledger, calls = harness
    with_lookup(app, world())
    ok = client.get(
        "/api/ai/internal/baseline-image",
        params={"concept": CONCEPT},
        headers={
            "X-Internal-Auth": DEV_TOKEN,
            "X-Internal-Service": "web-bff",
            "x-tenant-id": TENANT_A,
            "x-learner-id": LEARNER_A,
        },
    )
    assert ok.status_code == 200 and len(calls) == 1 and ledger.checked == [TENANT_A]
    wrong_tenant = client.get(
        "/api/ai/internal/baseline-image",
        params={"concept": CONCEPT},
        headers={"X-Internal-Auth": DEV_TOKEN, "x-tenant-id": TENANT_B, "x-learner-id": LEARNER_A},
    )
    assert wrong_tenant.status_code == 403
    assert wrong_tenant.json()["detail"]["code"] == "tenant-scope-violation"
    missing = client.get(
        "/api/ai/internal/baseline-image",
        params={"concept": CONCEPT},
        headers={"X-Internal-Auth": DEV_TOKEN, "x-tenant-id": TENANT_A},
    )
    assert missing.status_code == 400 and missing.json()["detail"]["code"] == "scope-required"
    # Query parameters are not an accepted scope source on the internal door.
    via_query = client.get(
        "/api/ai/internal/baseline-image",
        params={"concept": CONCEPT, "tenant_id": TENANT_A, "learner_id": LEARNER_A},
        headers={"X-Internal-Auth": DEV_TOKEN},
    )
    assert via_query.status_code == 400
    assert len(calls) == 1 and ledger.checked == [TENANT_A]


# ── Response shape: private, tenant-scoped, no oracle header ──────────


def test_response_is_private_and_has_no_hit_miss_header(harness):
    client, app, _, _ = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    first = client.get(
        "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A}
    )
    second = client.get(
        "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A}
    )
    for res in (first, second):
        assert res.status_code == 200
        assert res.headers["cache-control"].startswith("private")
        assert "x-baseline-image-cache" not in {k.lower() for k in res.headers}
    assert set(first.headers) == set(second.headers)  # hit and miss: same shape
    assert first.headers["etag"] == second.headers["etag"]
    etag = first.headers["etag"]
    assert etag.strip('"') == gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A)


def test_model_and_style_are_closed_vocabularies(harness):
    client, app, _, calls = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    bad_model = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_A, "model": "gpt-4o"},
    )
    assert (
        bad_model.status_code == 422 and bad_model.json()["detail"]["code"] == "model-not-allowed"
    )
    bad_style = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_A, "style": "../x"},
    )
    assert bad_style.status_code == 422 and bad_style.json()["detail"]["code"] == "style-invalid"
    assert calls == []


def test_env_default_model_outside_the_closed_set_fails_closed(harness, monkeypatch, caplog):
    """``BASELINE_IMAGE_MODEL`` is read at import time into ``DEFAULT_MODEL``;
    a value outside ``ALLOWED_MODELS`` must not bypass the vocabulary when
    the caller omits ``model`` — it is a 500 with a reason code, before any
    generation or spend."""
    client, app, ledger, calls = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    monkeypatch.setattr(route_mod, "DEFAULT_MODEL", "gpt-4o")
    with caplog.at_level(logging.ERROR):
        res = client.get(
            "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A}
        )
    assert res.status_code == 500
    assert res.json()["detail"]["code"] == "model-config-invalid"
    assert calls == [] and ledger.checked == []
    assert any(r.__dict__.get("reason_code") == "model-config-invalid" for r in caplog.records)
    # An explicit, allowed model still works with the bad default in place.
    ok = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_A, "model": "dall-e-2"},
    )
    assert ok.status_code == 200 and len(calls) == 1


# ── Logs: reason codes and pseudonyms only ────────────────────────────


def test_route_logs_carry_no_concept_tenant_or_learner(harness, caplog, monkeypatch):
    client, app, _, _ = harness
    with_lookup(app, world())
    as_user(app, sub=PARENT_A, tenant=TENANT_A)
    install_log_redaction()
    try:
        with caplog.at_level(logging.INFO):
            blocked = client.get(
                "/api/ai/baseline-image",
                params={"concept": "a girl named jane@example.com", "learner_id": LEARNER_A},
            )
            assert blocked.status_code == 422

            async def boom(prompt: str, *, model: str) -> bytes:
                raise gen.ImageGenerationFailed("provider said: " + prompt)

            monkeypatch.setattr(gen, "_call_image_api", boom)
            failed = client.get(
                "/api/ai/baseline-image",
                params={
                    "concept": "orange giraffe by the lighthouse jane@example.com",
                    "learner_id": LEARNER_A,
                },
                follow_redirects=False,
            )
            assert failed.status_code == 502
    finally:
        uninstall_log_redaction()
    dump = caplog.text + json.dumps([r.__dict__ for r in caplog.records], default=str)
    for secret in (
        "girl named",
        "jane@example.com",
        "orange giraffe",
        "kid@example.com",
        TENANT_A,
        LEARNER_A,
        PARENT_A,
    ):
        assert secret not in dump, secret
    codes = {r.__dict__.get("reason_code") for r in caplog.records}
    assert {"restricted-concept", "provider-failure"} <= codes


# ── The relationship SQL against the real schema ─────────────────────
#
# Three layers, so a schema rename can never keep this file green while
# production 503s:
#
# 1. ``test_relationship_sql_names_match_the_drizzle_schema`` (DB-free, runs
#    in the infra-free python-validate matrix): every table/column/status
#    literal the SQL depends on is present in ``packages/db/src/schema`` and
#    the canonical resolver ``packages/db/src/learner-access.ts``.
# 2. ``test_sql_relationship_lookup_against_migrated_schema`` (CI: the
#    DB-backed job whose Postgres ran ``pnpm --filter @aivo/db run
#    db:migrate``): rows are inserted into the REAL ``learners`` /
#    ``learner_parents`` / ``learner_*`` / ``learner_access_grants`` /
#    ``caseload_assignments`` tables (with their FK-required ``users`` and
#    ``tenants``) and the lookup is exercised end to end.
# 3. ``test_sql_relationship_lookup_against_private_schema`` — an explicit
#    fallback for a bare Postgres WITHOUT the migrated tables (a developer
#    box). It is skipped, with the reason printed, whenever the migrated
#    tables exist, so it can never shadow layer 2.

DB_URL = os.environ.get("DATABASE_URL", "")
needs_db = pytest.mark.skipif(not DB_URL, reason="DATABASE_URL not set (CI: DB-backed job)")
REPO_ROOT = Path(__file__).resolve().parents[3]
DRIZZLE_SCHEMA_DIR = REPO_ROOT / "packages" / "db" / "src" / "schema"
CANONICAL_RESOLVER = REPO_ROOT / "packages" / "db" / "src" / "learner-access.ts"


def _sqlalchemy_url(url: str) -> str:
    return url.replace("postgresql://", "postgresql+psycopg2://", 1).replace(
        "postgres://", "postgresql+psycopg2://", 1
    )


def _migrated_tables_present(engine) -> bool:
    from sqlalchemy import text

    with engine.connect() as conn:
        for table in RELATIONSHIP_SCHEMA:
            if (
                conn.execute(text("SELECT to_regclass(:t)"), {"t": f"public.{table}"}).scalar()
                is None
            ):
                return False
    return True


def _drizzle_table_block(table: str) -> str:
    """The TypeScript source of ``pgTable("<table>", {...})`` (up to the next
    table definition) from packages/db/src/schema."""
    pattern = re.compile(r'pgTable\(\s*"' + re.escape(table) + r'"')
    for source in sorted(DRIZZLE_SCHEMA_DIR.glob("*.ts")):
        text = source.read_text(encoding="utf-8")
        match = pattern.search(text)
        if match:
            rest = text[match.end() :]
            nxt = re.search(r"\bpgTable\(", rest)
            return rest[: nxt.start()] if nxt else rest
    raise AssertionError(f"table {table!r} is not defined under {DRIZZLE_SCHEMA_DIR}")


@pytest.mark.skipif(
    not DRIZZLE_SCHEMA_DIR.is_dir() or not CANONICAL_RESOLVER.is_file(),
    reason="packages/db sources not present in this checkout",
)
def test_relationship_sql_names_match_the_drizzle_schema():
    """Schema-drift tripwire (DB-free): the relationship SQL is generated
    from ``RELATIONSHIP_TABLES``/``RELATIONSHIP_SCHEMA``; every table and
    column it names must exist in the Drizzle schema and every granting
    status literal must be one the canonical resolver honours."""
    from ai_svc.auth import _RELATIONSHIP_SQL, RELATIONSHIP_TABLES

    for table, columns in RELATIONSHIP_SCHEMA.items():
        block = _drizzle_table_block(table)
        for column in columns:
            assert re.search(r'\("' + re.escape(column) + r'"', block), (
                f"{table}.{column} is not a column in packages/db/src/schema"
            )
        assert f" {table} " in _RELATIONSHIP_SQL or f"FROM {table}" in _RELATIONSHIP_SQL
    resolver = CANONICAL_RESOLVER.read_text(encoding="utf-8")
    for _kind, table, _user_column, _status_column, statuses in RELATIONSHIP_TABLES:
        head, *rest = table.split("_")
        drizzle_name = head + "".join(part.capitalize() for part in rest)
        assert drizzle_name in resolver, f"{table} is not consulted by the canonical resolver"
        for status in statuses:
            assert f'"{status}"' in resolver, (
                f"status {status!r} for {table} is not a granting status in learner-access.ts"
            )
    # The canonical guardian rule: learners.parentId OR an ACCEPTED/ACTIVE seat.
    assert "learnerParents" in resolver and '["ACCEPTED", "ACTIVE"]' in resolver


def _assert_lookup_semantics(lookup: SqlRelationshipLookup, ids: dict[str, str]) -> None:
    """The assertions shared by the migrated-schema and private-schema paths."""
    from sqlalchemy import text

    # The statement timeout is merged with the URL's own libpq options.
    with lookup._engine.connect() as conn:
        assert conn.execute(text("SHOW statement_timeout")).scalar() == "5s"
    assert lookup.learner_tenant(ids["l1"]) == ids["t1"]
    assert lookup.learner_tenant(str(uuid.uuid4())) is None
    assert lookup.relationship(ids["l1"], ids["learner_user"]) == "self"
    assert lookup.relationship(ids["l1"], ids["parent"]) == "parent"
    assert lookup.relationship(ids["l1"], ids["coparent"]) == "parent"  # ACCEPTED seat
    assert lookup.relationship(ids["l1"], ids["coparent_pending"]) is None
    assert lookup.relationship(ids["l1"], ids["teacher"]) == "teacher"
    assert lookup.relationship(ids["l1"], ids["pending"]) is None  # PENDING link grants nothing
    assert lookup.relationship(ids["l1"], ids["care"]) == "caregiver"
    assert lookup.relationship(ids["l1"], ids["ther"]) == "therapist"
    assert lookup.relationship(ids["l1"], ids["grant"]) == "access_grant"
    assert lookup.relationship(ids["l2"], ids["grant"]) is None  # REVOKED
    assert lookup.relationship(ids["l1"], ids["case"]) == "caseload"
    assert lookup.relationship(ids["l2"], ids["case"]) is None  # ended
    assert lookup.relationship(ids["l1"], ids["nobody"]) is None
    # A relationship row whose tenant_id is NOT the learner's tenant grants
    # nothing (CM-22 at the row level, independent of the token's claim).
    assert lookup.relationship(ids["l1"], ids["xtenant_care"]) is None
    # The learner id is never a user id: sub == learner id is no relationship.
    assert lookup.relationship(ids["l1"], ids["l1"]) is None
    # End to end through the resolver with the real store.
    scope = resolve_learner_scope(
        AuthClaims(sub=ids["teacher"], role="TEACHER", tenant_id=ids["t1"]), ids["l1"], lookup
    )
    assert scope.tenant_id == ids["t1"] and scope.relationship == "teacher"
    own = resolve_learner_scope(
        AuthClaims(sub=ids["learner_user"], role="LEARNER", tenant_id=ids["t1"]),
        ids["l1"],
        lookup,
    )
    assert own.relationship == "self"
    with pytest.raises(Exception) as exc:
        resolve_learner_scope(
            AuthClaims(sub=ids["teacher"], role="TEACHER", tenant_id=ids["t2"]),
            ids["l1"],
            lookup,
        )
    assert exc.value.detail["code"] == "tenant-scope-violation"  # type: ignore[attr-defined]


def _ids() -> dict[str, str]:
    return {
        k: str(uuid.uuid4())
        for k in (
            "t1",
            "t2",
            "l1",
            "l2",
            "learner_user",
            "learner_user2",
            "parent",
            "parent2",
            "coparent",
            "coparent_pending",
            "teacher",
            "pending",
            "care",
            "ther",
            "grant",
            "case",
            "nobody",
            "xtenant_care",
        )
    }


@needs_db
def test_sql_relationship_lookup_against_migrated_schema(record_property):
    """The lookup against the REAL migrated tables (Drizzle schema applied by
    ``pnpm --filter @aivo/db run db:migrate``), with FK-complete rows."""
    from sqlalchemy import create_engine, text

    admin = create_engine(_sqlalchemy_url(DB_URL))
    if not _migrated_tables_present(admin):
        admin.dispose()
        pytest.skip(
            "DATABASE_URL has no migrated learners/learner_* tables — "
            "the private-schema fallback test covers this database"
        )
    record_property("relationship_lookup_schema", "migrated")
    ids = _ids()
    users = {
        "learner_user": ("LEARNER", "t1"),
        "learner_user2": ("LEARNER", "t2"),
        "parent": ("PARENT", "t1"),
        "parent2": ("PARENT", "t2"),
        "coparent": ("PARENT", "t1"),
        "coparent_pending": ("PARENT", "t1"),
        "teacher": ("TEACHER", "t1"),
        "pending": ("TEACHER", "t1"),
        "care": ("CAREGIVER", "t1"),
        "ther": ("THERAPIST", "t1"),
        "grant": ("CAREGIVER", "t1"),
        "case": ("THERAPIST", "t1"),
        "nobody": ("PARENT", "t1"),
        "xtenant_care": ("CAREGIVER", "t2"),
    }
    lookup: SqlRelationshipLookup | None = None
    try:
        with admin.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO tenants (id, name) VALUES (:t1, 'cc10 test tenant 1'), "
                    "(:t2, 'cc10 test tenant 2')"
                ),
                ids,
            )
            for key, (role, tenant) in users.items():
                conn.execute(
                    text(
                        "INSERT INTO users (id, tenant_id, name, role, email) "
                        "VALUES (:id, :tenant, :name, :role, :email)"
                    ),
                    {
                        "id": ids[key],
                        "tenant": ids[tenant],
                        "name": f"cc10 {key}",
                        "role": role,
                        "email": f"cc10-{ids[key]}@example.test",
                    },
                )
            conn.execute(
                text(
                    "INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES "
                    "(:l1, :t1, :learner_user, :parent, 'cc10 learner 1'), "
                    "(:l2, :t2, :learner_user2, :parent2, 'cc10 learner 2')"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO learner_parents (tenant_id, learner_id, user_id, is_primary, "
                    "source, status, invited_by) VALUES "
                    "(:t1, :l1, :coparent, false, 'family_invitation', 'ACCEPTED', :parent), "
                    "(:t1, :l1, :coparent_pending, false, 'family_invitation', 'PENDING', :parent)"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, "
                    "teacher_user_id, invited_by, status) VALUES "
                    "(:t1, :l1, 'cc10-teacher@example.test', :teacher, :parent, 'ACCEPTED'), "
                    "(:t1, :l1, 'cc10-pending@example.test', :pending, :parent, 'PENDING')"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO learner_caregivers (tenant_id, learner_id, caregiver_email, "
                    "caregiver_user_id, invited_by, status) VALUES "
                    "(:t1, :l1, 'cc10-care@example.test', :care, :parent, 'ACCEPTED'), "
                    # planted: ACCEPTED link for learner 1 written under tenant 2
                    "(:t2, :l1, 'cc10-xtenant@example.test', :xtenant_care, :parent2, 'ACCEPTED')"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO learner_therapists (tenant_id, learner_id, therapist_email, "
                    "therapist_user_id, invited_by, status) VALUES "
                    "(:t1, :l1, 'cc10-ther@example.test', :ther, :parent, 'ACCEPTED')"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, "
                    "user_id, relationship, invitation_source, status) VALUES "
                    "(:t1, :l1, :parent, :grant, 'caregiver', 'parent_invited', 'ACCEPTED'), "
                    "(:t2, :l2, :parent2, :grant, 'caregiver', 'parent_invited', 'REVOKED')"
                ),
                ids,
            )
            conn.execute(
                text(
                    "INSERT INTO caseload_assignments (tenant_id, therapist_user_id, learner_id, "
                    "status, assigned_by) VALUES "
                    "(:t1, :case, :l1, 'active', :parent), (:t2, :case, :l2, 'ended', :parent2)"
                ),
                ids,
            )
        lookup = SqlRelationshipLookup(DB_URL)
        _assert_lookup_semantics(lookup, ids)
    finally:
        if lookup is not None:
            lookup._engine.dispose()
        with admin.begin() as conn:
            for table in (
                "caseload_assignments",
                "learner_access_grants",
                "learner_therapists",
                "learner_caregivers",
                "learner_teachers",
                "learner_parents",
            ):
                conn.execute(
                    text(f"DELETE FROM {table} WHERE learner_id IN (:l1, :l2)"),
                    ids,
                )
            conn.execute(text("DELETE FROM learners WHERE id IN (:l1, :l2)"), ids)
            conn.execute(
                text("DELETE FROM users WHERE id IN (" + ", ".join(f":{k}" for k in users) + ")"),
                ids,
            )
            conn.execute(text("DELETE FROM tenants WHERE id IN (:t1, :t2)"), ids)
        admin.dispose()


_FALLBACK_DDL = """
CREATE TABLE learners (id uuid PRIMARY KEY, tenant_id uuid, user_id uuid, parent_id uuid);
CREATE TABLE learner_parents (tenant_id uuid, learner_id uuid, user_id uuid, status varchar(24));
CREATE TABLE learner_teachers (tenant_id uuid, learner_id uuid, teacher_user_id uuid, status varchar(20));
CREATE TABLE learner_caregivers (tenant_id uuid, learner_id uuid, caregiver_user_id uuid, status varchar(20));
CREATE TABLE learner_therapists (tenant_id uuid, learner_id uuid, therapist_user_id uuid, status varchar(20));
CREATE TABLE learner_access_grants (tenant_id uuid, learner_id uuid, user_id uuid, status varchar(16));
CREATE TABLE caseload_assignments (tenant_id uuid, learner_id uuid, therapist_user_id uuid, status varchar(16));
"""


@needs_db
def test_sql_relationship_lookup_against_private_schema(record_property):
    """Fallback for a Postgres WITHOUT the migrated schema: a private schema
    with the columns the SQL depends on (kept in step with the Drizzle
    schema by ``test_relationship_sql_names_match_the_drizzle_schema``).
    Skipped whenever the migrated tables exist — the migrated-schema test is
    authoritative there."""
    from sqlalchemy import create_engine, text

    admin = create_engine(_sqlalchemy_url(DB_URL))
    if _migrated_tables_present(admin):
        admin.dispose()
        pytest.skip(
            "migrated learners/learner_* tables present — "
            "test_sql_relationship_lookup_against_migrated_schema is authoritative"
        )
    record_property("relationship_lookup_schema", "private-fallback")
    schema = "aivo_cc10_media_" + uuid.uuid4().hex[:8]
    ids = _ids()
    lookup: SqlRelationshipLookup | None = None
    with admin.begin() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        conn.execute(text(f'SET search_path TO "{schema}"'))
        for stmt in _FALLBACK_DDL.strip().split(";"):
            if stmt.strip():
                conn.execute(text(stmt))
        conn.execute(
            text(
                "INSERT INTO learners VALUES (:l1, :t1, :learner_user, :parent), "
                "(:l2, :t2, :learner_user2, :parent2)"
            ),
            ids,
        )
        conn.execute(
            text(
                "INSERT INTO learner_parents VALUES (:t1, :l1, :coparent, 'ACCEPTED'), "
                "(:t1, :l1, :coparent_pending, 'PENDING')"
            ),
            ids,
        )
        conn.execute(
            text(
                "INSERT INTO learner_teachers VALUES (:t1, :l1, :teacher, 'ACCEPTED'), "
                "(:t1, :l1, :pending, 'PENDING')"
            ),
            ids,
        )
        conn.execute(
            text(
                "INSERT INTO learner_caregivers VALUES (:t1, :l1, :care, 'ACCEPTED'), "
                "(:t2, :l1, :xtenant_care, 'ACCEPTED')"
            ),
            ids,
        )
        conn.execute(
            text("INSERT INTO learner_therapists VALUES (:t1, :l1, :ther, 'ACCEPTED')"), ids
        )
        conn.execute(
            text(
                "INSERT INTO learner_access_grants VALUES (:t1, :l1, :grant, 'ACCEPTED'), "
                "(:t2, :l2, :grant, 'REVOKED')"
            ),
            ids,
        )
        conn.execute(
            text(
                "INSERT INTO caseload_assignments VALUES (:t1, :l1, :case, 'active'), "
                "(:t2, :l2, :case, 'ended')"
            ),
            ids,
        )
    try:
        sep = "&" if "?" in DB_URL else "?"
        lookup = SqlRelationshipLookup(f"{DB_URL}{sep}options=-csearch_path%3D{schema}")
        with lookup._engine.connect() as conn:
            assert schema in str(conn.execute(text("SHOW search_path")).scalar())
        _assert_lookup_semantics(lookup, ids)
        # An outage (dropped schema) is a refusal, never a pass.
        with admin.begin() as conn:
            conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        with pytest.raises(RelationshipLookupUnavailable):
            lookup.learner_tenant(ids["l1"])
    finally:
        if lookup is not None:
            lookup._engine.dispose()
        with admin.begin() as conn:
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin.dispose()

"""CC-10 — tenant/purpose-scoped media cache (P2-SHARED-MEDIA-CACHE).

Proves: no cross-tenant cache hit, no existence oracle (same concept under
another tenant is a different key in a different directory and always a
miss; the response shape does not differ between a hit and a miss), the
legacy unscoped location is never read, and only an explicitly public
purpose is shared.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import uuid
from dataclasses import dataclass, field

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.services.image_generator as gen
from ai_svc import auth as auth_module
from ai_svc.auth import AuthClaims, get_relationship_lookup, require_auth
from ai_svc.routes import baseline_images as route_mod

# B08: these pin the local ``hybrid`` (hosted-fallback) machinery; production
# behaviour (self_hosted_only) is pinned in test_self_hosted_only.py.
pytestmark = pytest.mark.usefixtures("hybrid_local")


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
TENANT_A = str(uuid.uuid4())
TENANT_B = str(uuid.uuid4())
LEARNER_A = str(uuid.uuid4())
LEARNER_B = str(uuid.uuid4())
USER_A = str(uuid.uuid4())  # the learner accounts (users.id ≠ learners.id)
USER_B = str(uuid.uuid4())
CONCEPT = "🐱"


@dataclass
class Lookup:
    learners: dict[str, str] = field(default_factory=dict)

    def learner_tenant(self, learner_id: str) -> str | None:
        return self.learners.get(learner_id)

    def relationship(self, learner_id: str, user_sub: str) -> str | None:
        return None


class Ledger:
    async def check(self, tenant_id: str) -> None:
        return None

    async def record(self, tenant_id: str, cost: int) -> None:
        return None


@pytest.fixture
def generator(tmp_path, monkeypatch):
    monkeypatch.setenv("BASELINE_IMAGE_GEN_ENABLED", "1")
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path / "cache")
    calls: list[str] = []

    async def fake_api(prompt: str, *, model: str) -> bytes:
        calls.append(prompt)
        return PNG + len(calls).to_bytes(2, "big")

    async def no_audit(**_: object) -> None:
        return None

    monkeypatch.setattr(gen, "_call_image_api", fake_api)
    monkeypatch.setattr(gen, "_audit_log", no_audit)
    monkeypatch.setattr(gen, "get_ledger", Ledger)
    return calls


def fetch(concept: str, tenant: str, **kwargs):
    return asyncio.run(
        gen.get_or_generate_image_bytes(concept, tenant_id=tenant, learner_id="l", **kwargs)
    )


# ── Keys ──────────────────────────────────────────────────────────────


def test_same_concept_different_tenant_is_a_different_key():
    key_a = gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A)
    key_b = gen.compute_cache_key(CONCEPT, tenant_id=TENANT_B)
    assert key_a != key_b
    assert key_a == gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A)  # deterministic per tenant
    assert re.fullmatch(r"[0-9a-f]{64}", key_a)


def test_key_includes_purpose_model_and_style():
    base = gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A)
    assert gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A, model="dall-e-2") != base
    assert gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A, style="flat") != base
    assert gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A, purpose="other-purpose") != base


def test_legacy_unscoped_formula_is_not_the_key():
    normalized = gen._normalize_concept(gen._scrub_pii(CONCEPT))
    legacy = hashlib.sha256(
        f"{gen.DEFAULT_MODEL}|{gen.DEFAULT_STYLE}|{normalized}".encode()
    ).hexdigest()
    assert gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A) != legacy


@pytest.mark.parametrize("tenant", [None, "", "   "])
def test_non_public_purpose_without_tenant_is_refused(tenant):
    with pytest.raises(gen.MediaScopeRequired):
        gen.compute_cache_key(CONCEPT, tenant_id=tenant)
    with pytest.raises(gen.MediaScopeRequired):
        gen.media_scope(tenant)


@pytest.mark.parametrize("purpose", ["", "Bad Purpose", "../etc", "x" * 41, "UPPER"])
def test_invalid_purpose_is_refused(purpose):
    with pytest.raises(gen.MediaScopeRequired):
        gen.media_scope(TENANT_A, purpose)


def test_public_allowlist_is_empty_and_closed():
    assert frozenset() == gen.PUBLIC_MEDIA_PURPOSES
    assert not gen.is_public_purpose(gen.DEFAULT_MEDIA_PURPOSE)


def test_explicitly_public_purpose_is_tenant_independent(monkeypatch, tmp_path):
    """The mechanism for a reviewed public purpose: no tenant in the key,
    assets under ``public/`` — and it is unreachable without the allowlist."""
    monkeypatch.setattr(gen, "PUBLIC_MEDIA_PURPOSES", frozenset({"shared-glyph"}))
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path)
    assert gen.media_scope(None, "shared-glyph") == "public"
    assert (
        gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A, purpose="shared-glyph")
        == gen.compute_cache_key(CONCEPT, tenant_id=TENANT_B, purpose="shared-glyph")
        == gen.compute_cache_key(CONCEPT, tenant_id=None, purpose="shared-glyph")
    )
    key = gen.compute_cache_key(CONCEPT, tenant_id=None, purpose="shared-glyph")
    assert gen._cache_path(key, "public") == tmp_path / "public" / key[:2] / f"{key}.png"


# ── Directories ───────────────────────────────────────────────────────


def test_tenant_directory_is_a_hash_never_the_tenant_id(tmp_path, monkeypatch):
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path)
    scope = gen.media_scope(TENANT_A)
    key = gen.compute_cache_key(CONCEPT, tenant_id=TENANT_A)
    path = gen._cache_path(key, scope)
    assert path.parent.parent.parent == tmp_path / "tenants"
    assert TENANT_A not in str(path)
    assert re.fullmatch(r"[0-9a-f]{32}", path.parent.parent.name)


@pytest.mark.parametrize("hostile", ["../../etc", "/abs/path", "a/b", "..", "tenant\x00x"])
def test_hostile_tenant_ids_cannot_escape_the_cache_root(tmp_path, monkeypatch, hostile):
    monkeypatch.setattr(gen, "CACHE_DIR", tmp_path)
    scope = gen.media_scope(hostile)
    key = gen.compute_cache_key(CONCEPT, tenant_id=hostile)
    path = gen._cache_path(key, scope).resolve()
    assert str(path).startswith(str(tmp_path.resolve()))


@pytest.mark.parametrize("bad", ["tenant:short", "tenant:../../x", "other", "tenant:" + "g" * 32])
def test_malformed_scope_or_key_is_refused(bad):
    with pytest.raises(gen.MediaScopeRequired):
        gen._cache_path("a" * 64, bad)
    with pytest.raises(gen.MediaScopeRequired):
        gen._cache_path("../../evil", gen.media_scope(TENANT_A))


# ── Cross-tenant behaviour end to end ─────────────────────────────────


def test_no_cross_tenant_hit_and_own_tenant_hit(generator):
    calls = generator
    data_a, key_a, cached_a = fetch(CONCEPT, TENANT_A)
    assert not cached_a and len(calls) == 1
    # Tenant B asks for the very same concept: a miss, its own generation.
    data_b, key_b, cached_b = fetch(CONCEPT, TENANT_B)
    assert not cached_b and len(calls) == 2
    assert key_a != key_b and data_a != data_b
    # Tenant A again: a hit, no upstream call, tenant A's own bytes.
    data_a2, key_a2, cached_a2 = fetch(CONCEPT, TENANT_A)
    assert cached_a2 and key_a2 == key_a and data_a2 == data_a and len(calls) == 2
    # The two pictures live in two different tenant directories.
    dirs = sorted(p.name for p in (gen.CACHE_DIR / "tenants").iterdir())
    assert len(dirs) == 2
    assert gen.media_scope(TENANT_A).removeprefix("tenant:") in dirs
    assert gen.media_scope(TENANT_B).removeprefix("tenant:") in dirs


def test_legacy_unscoped_cache_entry_is_never_served(generator, tmp_path):
    """A picture left at the pre-CC-10 shared location must not be read."""
    calls = generator
    normalized = gen._normalize_concept(gen._scrub_pii(CONCEPT))
    legacy = hashlib.sha256(
        f"{gen.DEFAULT_MODEL}|{gen.DEFAULT_STYLE}|{normalized}".encode()
    ).hexdigest()
    legacy_path = gen.CACHE_DIR / legacy[:2] / f"{legacy}.png"
    legacy_path.parent.mkdir(parents=True)
    legacy_path.write_bytes(b"LEGACY-SHARED-BYTES")
    data, _, cached = fetch(CONCEPT, TENANT_A)
    assert not cached and len(calls) == 1 and data != b"LEGACY-SHARED-BYTES"


def test_generation_without_scope_is_refused_before_io(generator):
    calls = generator
    with pytest.raises(gen.MediaScopeRequired):
        asyncio.run(gen.get_or_generate_image_bytes(CONCEPT, tenant_id=None))
    assert calls == []
    assert not (gen.CACHE_DIR / "tenants").exists()


def test_concurrent_requests_serialize_per_scoped_key(generator):
    calls = generator

    async def burst():
        return await asyncio.gather(
            *[
                gen.get_or_generate_image_bytes(CONCEPT, tenant_id=TENANT_A, learner_id="l")
                for _ in range(5)
            ]
        )

    results = asyncio.run(burst())
    assert len(calls) == 1  # one upstream call for five concurrent same-tenant requests
    assert len({r[1] for r in results}) == 1


# ── The oracle, through the route ─────────────────────────────────────


@pytest.fixture
def app_client(generator):
    auth_module.reset_relationship_lookup()
    app = FastAPI()
    app.include_router(route_mod.router)
    app.dependency_overrides[get_relationship_lookup] = lambda: Lookup(
        learners={LEARNER_A: TENANT_A, LEARNER_B: TENANT_B}
    )
    client = TestClient(app)
    yield client, app, generator
    app.dependency_overrides.clear()
    auth_module.reset_relationship_lookup()


def test_other_tenant_cannot_probe_existence_through_the_route(app_client):
    client, app, calls = app_client
    # PIN-login learner sessions carry the identity-svc-minted ``learnerId``
    # claim (sub = users.id); that is the canonical "self" shape.
    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        sub=USER_A, role="LEARNER", tenant_id=TENANT_A, learner_id=LEARNER_A
    )
    first = client.get(
        "/api/ai/baseline-image", params={"concept": CONCEPT, "learner_id": LEARNER_A}
    )
    assert first.status_code == 200 and len(calls) == 1
    etag_a = first.headers["etag"]

    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        sub=USER_B, role="LEARNER", tenant_id=TENANT_B, learner_id=LEARNER_B
    )
    # Tenant B presents tenant A's ETag: no 304 (that would confirm existence).
    probe = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_B},
        headers={"If-None-Match": etag_a},
    )
    assert probe.status_code == 200 and len(calls) == 2  # a miss: generated for B
    assert probe.headers["etag"] != etag_a
    # Same header set as a first-time request — nothing distinguishes
    # "A had it cached" from "nobody did".
    assert set(probe.headers) == set(first.headers)
    assert probe.headers["cache-control"] == first.headers["cache-control"]
    assert "x-baseline-image-cache" not in {k.lower() for k in probe.headers}
    # Tenant A's own ETag still short-circuits for tenant A only.
    # PIN-login learner sessions carry the identity-svc-minted ``learnerId``
    # claim (sub = users.id); that is the canonical "self" shape.
    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        sub=USER_A, role="LEARNER", tenant_id=TENANT_A, learner_id=LEARNER_A
    )
    own = client.get(
        "/api/ai/baseline-image",
        params={"concept": CONCEPT, "learner_id": LEARNER_A},
        headers={"If-None-Match": etag_a},
    )
    assert own.status_code == 304 and len(calls) == 2

"""J4.2 staged RLS on brain_states against the REAL Postgres schema (0460).

A non-owner role sees only the rows of the tenant in ``app.tenant_id``; with
the setting unset (or another tenant's) it reads nothing and cannot write —
fail closed. The table owner is unaffected until FORCE lands.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL).
"""

from __future__ import annotations

import os
import uuid

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

ROLE = "aivo_rls_probe"

if DB_URL:
    from sqlalchemy import create_engine, text

    engine = create_engine(DB_URL)


@pytest.fixture()
def tenants():
    t1, t2, user, l1, l2 = (str(uuid.uuid4()) for _ in range(5))
    with engine.begin() as c:
        if not c.execute(text("SELECT relrowsecurity FROM pg_class WHERE relname = 'brain_states'")).scalar():
            pytest.skip("0460 not applied")
        c.execute(
            text(
                "INSERT INTO tenants (id, name, type) VALUES (:a, 'rls-a', 'B2C_FAMILY'), (:b, 'rls-b', 'B2C_FAMILY')"
            ),
            {"a": t1, "b": t2},
        )
        c.execute(
            text("INSERT INTO users (id, name, role, email) VALUES (:id, 'RLS', 'PARENT', :e)"),
            {"id": user, "e": f"rls-{user[:8]}@test.local"},
        )
        for lid, tid in ((l1, t1), (l2, t2)):
            c.execute(
                text(
                    "INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES (:id, :t, :u, :u, 'RLS')"
                ),
                {"id": lid, "t": tid, "u": user},
            )
            c.execute(
                text("INSERT INTO brain_states (tenant_id, learner_id, version) VALUES (:t, :l, 1)"),
                {"t": tid, "l": lid},
            )
        c.execute(
            text(
                f"DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{ROLE}') "
                f"THEN CREATE ROLE {ROLE} NOLOGIN; END IF; END $$"
            )
        )
        c.execute(text(f"GRANT SELECT, INSERT, UPDATE ON brain_states TO {ROLE}"))
        # protect_discovery_brain() reads the registry before the policy check.
        c.execute(text(f"GRANT SELECT ON discovery_brain_registry TO {ROLE}"))
    try:
        yield {"t1": t1, "t2": t2, "l1": l1, "l2": l2}
    finally:
        with engine.begin() as c:
            c.execute(text("DELETE FROM brain_states WHERE learner_id IN (:a, :b)"), {"a": l1, "b": l2})
            c.execute(text("DELETE FROM learners WHERE id IN (:a, :b)"), {"a": l1, "b": l2})
            c.execute(text("DELETE FROM users WHERE id = :u"), {"u": user})
            c.execute(text("DELETE FROM tenants WHERE id IN (:a, :b)"), {"a": t1, "b": t2})
            c.execute(text(f"REVOKE ALL ON brain_states FROM {ROLE}"))
            c.execute(text(f"REVOKE ALL ON discovery_brain_registry FROM {ROLE}"))


def _visible(tenant: str | None, learners: tuple[str, str]) -> set[str]:
    with engine.begin() as c:
        c.execute(text(f"SET LOCAL ROLE {ROLE}"))
        if tenant is not None:
            c.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": tenant})
        rows = c.execute(
            text("SELECT learner_id::text FROM brain_states WHERE learner_id IN (:a, :b)"),
            {"a": learners[0], "b": learners[1]},
        ).scalars()
        return set(rows)


def test_a_non_owner_reads_only_its_tenant_and_nothing_without_context(tenants):
    pair = (tenants["l1"], tenants["l2"])
    assert _visible(tenants["t1"], pair) == {tenants["l1"]}
    assert _visible(tenants["t2"], pair) == {tenants["l2"]}
    assert _visible(None, pair) == set()
    assert _visible(str(uuid.uuid4()), pair) == set()


def test_a_non_owner_cannot_write_another_tenants_brain(tenants):
    with engine.begin() as c:
        c.execute(text(f"SET LOCAL ROLE {ROLE}"))
        c.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": tenants["t1"]})
        moved = c.execute(
            text("UPDATE brain_states SET version = 99 WHERE learner_id = :l"), {"l": tenants["l2"]}
        ).rowcount
        assert moved == 0
    with pytest.raises(Exception, match="row-level security"), engine.begin() as c:
        c.execute(text(f"SET LOCAL ROLE {ROLE}"))
        c.execute(text("SELECT set_config('app.tenant_id', :t, true)"), {"t": tenants["t1"]})
        c.execute(
            text("INSERT INTO brain_states (tenant_id, learner_id, version) VALUES (:t, :l, 2)"),
            {"t": tenants["t2"], "l": tenants["l2"]},
        )


def test_the_table_owner_is_unaffected_until_force(tenants):
    with engine.begin() as c:
        n = c.execute(
            text("SELECT count(*) FROM brain_states WHERE learner_id IN (:a, :b)"),
            {"a": tenants["l1"], "b": tenants["l2"]},
        ).scalar()
    assert n == 2


def test_bind_tenant_scopes_every_later_transaction_of_the_session(tenants):
    from sqlalchemy.orm import sessionmaker

    from brain_svc.models.database import bind_tenant

    db = sessionmaker(bind=engine)()
    try:
        db.execute(text(f"SET LOCAL ROLE {ROLE}"))
        bind_tenant(db, tenants["t1"])
        pair = {"a": tenants["l1"], "b": tenants["l2"]}
        sql = text("SELECT learner_id::text FROM brain_states WHERE learner_id IN (:a, :b)")
        assert set(db.execute(sql, pair).scalars()) == {tenants["l1"]}
        db.commit()
        # A new transaction on the same session is re-scoped, not unscoped.
        db.execute(text(f"SET LOCAL ROLE {ROLE}"))
        assert set(db.execute(sql, pair).scalars()) == {tenants["l1"]}
    finally:
        db.rollback()
        db.close()

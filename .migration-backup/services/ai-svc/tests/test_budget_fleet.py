"""Fleet-wide LLM budget ledger (GL-A9-2).

DB-backed (real Postgres via DATABASE_URL, migration 0203): N replicas
share ONE daily cap — spend recorded on one ledger instance blocks the
other; increments are row-atomic; the warn crossing is claimed exactly
once fleet-wide; on database failure enforcement degrades LOUDLY to the
in-process per-replica floor instead of failing open or taking the
service down. 429s carry the contract's `quota-exhausted` envelope.
"""
import asyncio
import os
import uuid

import pytest

from ai_svc.services.budget_caps import (
    BudgetExceeded,
    FleetBudgetLedger,
    _reset_ledger_for_tests,
    get_ledger,
    quota_exhausted_envelope,
)

DB_URL = os.environ.get("DATABASE_URL", "")

# The envelope-shape test below is DB-free; everything touching the shared
# ledger needs the migrated Postgres (CI runs these in the DB-backed job).
needs_db = pytest.mark.skipif(not DB_URL, reason="DATABASE_URL not set (CI: DB-backed job)")


def _run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


def _ledger(**kwargs) -> FleetBudgetLedger:
    kwargs.setdefault("default_cap_usd", 0.50)
    kwargs.setdefault("default_warn_usd", 0.25)
    return FleetBudgetLedger(DB_URL, **kwargs)


@pytest.fixture()
def tenant():
    tid = f"fleet-test-{uuid.uuid4()}"
    yield tid
    _run(_ledger().reset(tid))


@needs_db
def test_cap_is_shared_across_replicas(tenant):
    replica_a = _ledger()
    replica_b = _ledger()
    state = _run(replica_a.record(tenant, cost_cents=60))  # $0.60 > $0.50 cap
    assert state["fleet"] is True and state["crossed_cap"] is True
    # The OTHER replica must block — the whole point of the fleet ledger.
    with pytest.raises(BudgetExceeded) as info:
        _run(replica_b.check(tenant))
    assert info.value.spend_cents == 60
    assert _run(replica_b.status(tenant))["blocked_count"] == 1


@needs_db
def test_increments_are_row_atomic_across_replicas(tenant):
    replica_a = _ledger(default_cap_usd=100.0)
    replica_b = _ledger(default_cap_usd=100.0)

    async def hammer():
        await asyncio.gather(
            *[replica_a.record(tenant, cost_cents=1) for _ in range(10)],
            *[replica_b.record(tenant, cost_cents=1) for _ in range(10)],
        )

    _run(hammer())
    status = _run(replica_a.status(tenant))
    assert status["spend_cents"] == 20
    assert status["completion_count"] == 20


@needs_db
def test_warn_crossing_is_claimed_exactly_once_fleet_wide(tenant):
    replica_a = _ledger()
    replica_b = _ledger()
    _run(replica_a.record(tenant, cost_cents=24))  # just under $0.25 warn

    async def cross():
        return await asyncio.gather(
            replica_a.record(tenant, cost_cents=1),
            replica_b.record(tenant, cost_cents=1),
        )

    states = _run(cross())
    assert sum(1 for s in states if s["crossed_warn"]) == 1
    assert _run(replica_a.status(tenant))["warned"] is True


@needs_db
def test_degrades_loudly_to_in_process_floor_on_db_failure(tenant):
    broken = FleetBudgetLedger(
        "postgresql://nope:nope@127.0.0.1:1/nowhere",
        default_cap_usd=0.50,
        default_warn_usd=0.25,
    )
    # DB unreachable: the call still succeeds via the in-process fallback…
    state = _run(broken.record(tenant, cost_cents=60))
    assert state["recorded"] is True
    assert "fleet" not in state
    # …and the LOCAL floor still enforces the cap (never fails open).
    with pytest.raises(BudgetExceeded):
        _run(broken.check(tenant))


@needs_db
def test_reset_clears_the_fleet_row(tenant):
    replica = _ledger()
    _run(replica.record(tenant, cost_cents=60))
    result = _run(replica.reset(tenant))
    assert result["reset"] is True
    assert result["previous"]["spend_cents"] == 60
    _run(replica.check(tenant))  # under cap again — must not raise
    assert _run(replica.status(tenant))["spend_cents"] == 0


@needs_db
def test_get_ledger_selects_fleet_backend_when_database_url_set(monkeypatch):
    _reset_ledger_for_tests()
    monkeypatch.setenv("DATABASE_URL", DB_URL)
    try:
        assert isinstance(get_ledger(), FleetBudgetLedger)
    finally:
        _reset_ledger_for_tests()
    monkeypatch.setenv("AI_SVC_FLEET_BUDGET", "off")
    try:
        assert not isinstance(get_ledger(), FleetBudgetLedger)
    finally:
        _reset_ledger_for_tests()


def test_quota_exhausted_envelope_shape():
    envelope = quota_exhausted_envelope(BudgetExceeded("acme", 6000, 5000))
    assert envelope["error"]["code"] == "quota-exhausted"
    assert envelope["error"]["retryable"] is False
    assert envelope["error"]["details"] == {
        "tenantId": "acme",
        "spendCents": 6000,
        "capCents": 5000,
    }
    assert "acme" in envelope["error"]["message"]

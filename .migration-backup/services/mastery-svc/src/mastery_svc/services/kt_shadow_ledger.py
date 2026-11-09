"""Startup probe for the ``shadow_model_estimates`` ledger (CC-32).

The ledger is created ONLY by Drizzle migration
``0257_shadow_model_estimates`` — never by this service — because the
migration is what carries the structural guarantees the shadow seam
relies on: the closed-vocabulary CHECKs (``stage`` is ``offline`` |
``shadow``; ``served_by`` is ``deterministic``), the JSON content guard,
the append-only trigger, and the ``shadow_model_version_guard`` triggers
that refuse an ``aivo-kt`` model or calibration version on
``learner_skill_mastery`` / ``mastery_observations`` at the database.

At boot ``mastery_svc.main`` probes the live schema (READ ONLY:
``information_schema`` / ``pg_catalog``) and installs the result here.
The seam routes (``routes/kt_shadow.py``) refuse every request with
``LEDGER_UNAVAILABLE`` (503) until a probe has proven the ledger, so a
deployment where 0257 has not been applied yet cannot accept, store or
list a shadow estimate. Fail closed: the default state is "not probed".

Outside PostgreSQL (the SQLite engines of the unit tests, a standalone
developer run) the DB-level guards do not exist; the probe reports the
ledger as available only when the table exists AND the process is not
production-like (``NODE_ENV`` / ``ENV`` not ``production`` / ``staging``),
with ``structural: false`` so the status endpoint says so honestly.
"""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

LEDGER_TABLE = "shadow_model_estimates"
MIGRATION = "0257_shadow_model_estimates"
#: CHECK constraints the migration declares that the seam depends on.
REQUIRED_CHECKS: tuple[str, ...] = (
    "shadow_model_estimates_stage_ck",
    "shadow_model_estimates_served_by_ck",
    "shadow_model_estimates_model_id_ck",
    "shadow_model_estimates_disposition_ck",
    "shadow_model_estimates_content_guard_ck",
)
#: Triggers the migration declares: (table, trigger).
REQUIRED_TRIGGERS: tuple[tuple[str, str], ...] = (
    ("shadow_model_estimates", "shadow_model_estimates_append_only_trg"),
    ("learner_skill_mastery", "learner_skill_mastery_shadow_model_guard_trg"),
    ("mastery_observations", "mastery_observations_shadow_model_guard_trg"),
)
_PRODUCTION_LIKE = {"production", "staging"}


@dataclass(frozen=True)
class LedgerStatus:
    """What the last probe proved about the ledger (never assumed)."""

    available: bool
    dialect: str
    structural: bool
    reason: str
    missing: tuple[str, ...] = ()
    probed_at_utc: str | None = None
    migration: str = MIGRATION
    extra: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def not_probed(cls) -> LedgerStatus:
        return cls(
            available=False,
            dialect="unknown",
            structural=False,
            reason="not-probed",
        )

    def to_dict(self) -> dict[str, Any]:
        doc = asdict(self)
        doc["missing"] = list(self.missing)
        return doc


#: The installed probe result (module state, replaced whole — never mutated).
_STATE: dict[str, LedgerStatus] = {"status": LedgerStatus.not_probed()}


def current() -> LedgerStatus:
    return _STATE["status"]


def install(status: LedgerStatus) -> LedgerStatus:
    _STATE["status"] = status
    return status


def reset() -> None:
    install(LedgerStatus.not_probed())


def _is_production_like() -> bool:
    return (
        os.environ.get("NODE_ENV") in _PRODUCTION_LIKE or os.environ.get("ENV") in _PRODUCTION_LIKE
    )


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def probe_ledger(engine: Engine) -> LedgerStatus:
    """Inspect the live schema (read only) and return what it proves."""
    dialect = engine.dialect.name
    inspector = inspect(engine)
    if not inspector.has_table(LEDGER_TABLE):
        return LedgerStatus(
            available=False,
            dialect=dialect,
            structural=False,
            reason=f"table-missing:{LEDGER_TABLE} (apply migration {MIGRATION})",
            missing=(f"table:{LEDGER_TABLE}",),
            probed_at_utc=_now(),
        )
    if dialect != "postgresql":
        if _is_production_like():
            return LedgerStatus(
                available=False,
                dialect=dialect,
                structural=False,
                reason="non-postgresql-engine-in-production-like-environment",
                missing=("dialect:postgresql",),
                probed_at_utc=_now(),
            )
        return LedgerStatus(
            available=True,
            dialect=dialect,
            structural=False,
            reason="table-present; DB-level guards are PostgreSQL-only (migration 0257) "
            "and NOT enforced on this engine",
            probed_at_utc=_now(),
        )
    present_checks = {
        str(c.get("name")) for c in inspector.get_check_constraints(LEDGER_TABLE) if c.get("name")
    }
    missing: list[str] = [f"check:{name}" for name in REQUIRED_CHECKS if name not in present_checks]
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT c.relname, t.tgname FROM pg_trigger t"
                " JOIN pg_class c ON c.oid = t.tgrelid"
                " WHERE NOT t.tgisinternal AND c.relname = ANY(:tables)"
            ),
            {"tables": sorted({table for table, _ in REQUIRED_TRIGGERS})},
        ).all()
        present_triggers = {(str(r[0]), str(r[1])) for r in rows}
        role_present = bool(
            conn.execute(
                text("SELECT 1 FROM pg_roles WHERE rolname = 'aivo_kt_shadow_writer'")
            ).first()
        )
    missing.extend(
        f"trigger:{table}.{trigger}"
        for table, trigger in REQUIRED_TRIGGERS
        if (table, trigger) not in present_triggers
    )
    if missing:
        return LedgerStatus(
            available=False,
            dialect=dialect,
            structural=False,
            reason=f"migration {MIGRATION} not fully applied",
            missing=tuple(missing),
            probed_at_utc=_now(),
            extra={"shadowWriterRole": role_present},
        )
    return LedgerStatus(
        available=True,
        dialect=dialect,
        structural=True,
        reason="migration 0257 CHECKs and guard triggers present",
        probed_at_utc=_now(),
        extra={"shadowWriterRole": role_present},
    )


def probe_and_install(engine: Engine) -> LedgerStatus:
    return install(probe_ledger(engine))

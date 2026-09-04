"""SQLAlchemy model for the ``shadow_model_estimates`` provenance ledger
(CC-32; migration ``packages/db/drizzle/0257_shadow_model_estimates.sql``).

One row per shadow-model estimate the deterministic mastery owner
RECEIVED and adjudicated. It is a provenance record, never state: no
column here feeds ``learner_skill_mastery`` or ``brain_states``, the
migration's triggers refuse an aivo-kt model version on the canonical
tables, and the owner's disposition (``ignored`` today) is recorded on
every row.

DRIZZLE OWNS THIS TABLE. The mapping carries ``info={"drizzle_owned":
True}`` and ``mastery_svc.main`` excludes it from the startup
``create_all``: the service must never create the ledger itself, because
an ORM-created table would lack the migration's CHECK constraints,
content guard, append-only trigger, the ``shadow_model_version_guard``
triggers on the canonical tables and the NOLOGIN role — and would then
make migration 0257 fail (``has_content_key(json)`` does not exist for a
``json`` column). ``services/kt_shadow_ledger.py`` probes the real
schema at startup and the seam stays closed until it is proven.

The DDL below mirrors the migration on PostgreSQL (``uuid`` ids,
``jsonb`` documents, the closed-vocabulary CHECKs by their migration
names) and degrades to portable types on SQLite for unit tests; the
DB-level triggers, the content guard and the role exist only through
the migration and are proven against a throwaway PostgreSQL.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    Float,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from mastery_svc.models.database import Base

#: ``uuid`` on PostgreSQL (the migration's type), a plain string elsewhere.
UuidText = String(36).with_variant(UUID(as_uuid=False), "postgresql")
#: ``jsonb`` on PostgreSQL (the migration's type — the content-guard
#: function is declared over ``jsonb``), portable JSON elsewhere.
JsonDoc = JSON().with_variant(JSONB(), "postgresql")
Digest = String(71)

MODEL_IDS: tuple[str, ...] = ("aivo-kt", "aivo-policy")
ESTIMATE_KINDS: tuple[str, ...] = ("mastery_estimate", "action_ranking")
STAGES: tuple[str, ...] = ("offline", "shadow")
DISPOSITIONS: tuple[str, ...] = ("ignored", "compared", "recorded")
OUTCOMES: tuple[str, ...] = ("estimated", "abstained", "error")


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class ShadowModelEstimate(Base):
    """A versioned estimate / provenance record from a shadow-only model."""

    __tablename__ = "shadow_model_estimates"

    id: Mapped[str] = mapped_column(UuidText, primary_key=True, default=_uuid)
    tenant_id: Mapped[str] = mapped_column(UuidText, nullable=False, index=True)
    learner_id: Mapped[str] = mapped_column(UuidText, nullable=False, index=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    subject: Mapped[str | None] = mapped_column(String, nullable=True)
    # aivo-kt | aivo-policy (closed; CHECK below and in the migration)
    model_id: Mapped[str] = mapped_column(String(32), nullable=False)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    model_kind: Mapped[str | None] = mapped_column(String(32), nullable=True)
    artifact_digest: Mapped[str] = mapped_column(Digest, nullable=False)
    bundle_digest: Mapped[str | None] = mapped_column(Digest, nullable=True)
    feature_schema_version: Mapped[str] = mapped_column(String(64), nullable=False)
    skill_graph_version: Mapped[str] = mapped_column(String, nullable=False)
    training_release_id: Mapped[str | None] = mapped_column(String(200), nullable=True)
    training_release_manifest_digest: Mapped[str | None] = mapped_column(Digest, nullable=True)
    training_receipt_digest: Mapped[str | None] = mapped_column(Digest, nullable=True)
    # mastery_estimate | action_ranking (closed)
    estimate_kind: Mapped[str] = mapped_column(
        String(32), nullable=False, default="mastery_estimate"
    )
    window_ref: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # sha256:<hex> over the owner-built, minimized input window.
    input_window_hash: Mapped[str] = mapped_column(Digest, nullable=False)
    window_event_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    query_skill_history_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    prediction_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # The prediction timestamp: every window event is strictly before it.
    window_until: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    estimate_p: Mapped[float | None] = mapped_column(Float, nullable=True)
    uncertainty: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Numbers only (content guard in the migration); other estimate kinds.
    estimate: Mapped[dict] = mapped_column(JsonDoc, nullable=False, default=dict)
    # offline | shadow — never a traffic stage (CHECK below and in the migration)
    stage: Mapped[str] = mapped_column(String(16), nullable=False)
    # Always 'deterministic' (CHECK): what the learner receives.
    served_by: Mapped[str] = mapped_column(String(16), nullable=False, default="deterministic")
    # ignored | compared | recorded — the OWNER's decision about the record.
    owner_disposition: Mapped[str] = mapped_column(String(16), nullable=False)
    comparison: Mapped[dict] = mapped_column(JsonDoc, nullable=False, default=dict)
    provenance: Mapped[dict] = mapped_column(JsonDoc, nullable=False, default=dict)
    reason_codes: Mapped[list] = mapped_column(JsonDoc, nullable=False, default=list)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False)
    produced_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)
    withdrawn_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    withdrawn_reason: Mapped[str | None] = mapped_column(String(64), nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "learner_id",
            "skill_id",
            "artifact_digest",
            "input_window_hash",
            name="uq_shadow_model_estimate_replay",
        ),
        CheckConstraint(_in("model_id", MODEL_IDS), name="shadow_model_estimates_model_id_ck"),
        CheckConstraint(
            _in("estimate_kind", ESTIMATE_KINDS), name="shadow_model_estimates_estimate_kind_ck"
        ),
        CheckConstraint(_in("stage", STAGES), name="shadow_model_estimates_stage_ck"),
        CheckConstraint("served_by = 'deterministic'", name="shadow_model_estimates_served_by_ck"),
        CheckConstraint(
            _in("owner_disposition", DISPOSITIONS), name="shadow_model_estimates_disposition_ck"
        ),
        CheckConstraint(_in("outcome", OUTCOMES), name="shadow_model_estimates_outcome_ck"),
        CheckConstraint(
            "(estimate_p IS NULL OR (estimate_p >= 0 AND estimate_p <= 1))"
            " AND (uncertainty IS NULL OR (uncertainty >= 0 AND uncertainty <= 1))"
            " AND window_event_count >= 0",
            name="shadow_model_estimates_estimate_range_ck",
        ),
        CheckConstraint(
            "outcome <> 'estimated' OR estimate_p IS NOT NULL",
            name="shadow_model_estimates_estimated_ck",
        ),
        CheckConstraint(
            "(withdrawn_at IS NULL) = (withdrawn_reason IS NULL)",
            name="shadow_model_estimates_withdrawn_ck",
        ),
        # Drizzle migration 0257 owns the DDL; mastery_svc.main never creates it.
        {"info": {"drizzle_owned": True, "migration": "0257_shadow_model_estimates"}},
    )

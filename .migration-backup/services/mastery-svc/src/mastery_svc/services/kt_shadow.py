"""``aivo-kt`` shadow-estimate intake — the deterministic mastery owner's
side of the CC-32 contract (twin of ``ml/src/aivo_ml/kt/shadow.py``).

mastery-svc owns per-skill mastery (BKT / DKT through ``mastery_store``).
The shadow runner (``aivo_ml.kt.shadow.KtShadowRunner``, running
offline / in shadow under the governed boundary) estimates independent
mastery for a minimized window and submits a VERSIONED ESTIMATE /
PROVENANCE RECORD. This module is what the owner does with it:

  * kill switch ``AIVO_KT_SHADOW``: the intake is dormant unless the
    variable is explicitly ``on`` (fail closed; ``off`` kills it at any
    time);
  * the record's schema, reason-code, outcome, stage and forbidden-key
    vocabularies are mirrored here byte for byte
    (``ml/tests/test_kt_shadow.py`` proves parity) and validated before
    anything is stored;
  * the owner REBUILDS the minimized window from ITS OWN observation log
    (``mastery_observations``, read only): only observations strictly
    BEFORE the prediction timestamp, no access-barrier rows, the same
    closed encodings as the feature vocabulary — and recomputes the
    input-window hash; a record whose hash differs is refused
    (``INPUT_WINDOW_HASH_MISMATCH``): a shadow that saw a future event, an
    extra field or another learner's history cannot get a row;
  * a stale skill-graph version (``STALE_SKILL_GRAPH_VERSION``), a
    feature-schema mismatch, another model id, a traffic stage, a
    learner the owner never observed (``UNKNOWN_LEARNER``), a tenant
    that is not the learner's and a learner whose tenant the owner does
    not know (both ``CROSS_TENANT_ID`` — fail closed) are refused with
    closed reason codes;
  * an accepted record is stored in ``shadow_model_estimates`` with the
    OWNER'S disposition (``ignored`` — the deterministic model stays the
    only source of official state) and a comparison against the owner's
    current posterior; a replay of the same (learner, skill, artifact,
    window hash) is ``duplicate`` and stores nothing;
  * rollback: :func:`withdraw_estimates` marks every row of an artifact
    withdrawn; deletion lineage: :func:`erase_learner_estimates` deletes a
    learner's rows;
  * the shadow LOOP is closed by :func:`owner_window_for_runner`
    (``GET /api/mastery/shadow/kt/window/...``): the runner never reads the
    observation log itself — it asks the owner for the canonical
    minimized window (closed encodings, no identifier, no absolute time)
    under the same kill switch / tenant / learner checks, estimates on
    it, and submits the record whose hash the owner then recomputes;
  * ``tRelDay`` anchoring is a contract pin (:data:`T_REL_DAY_ANCHOR`,
    mirrored in ``aivo_ml.kt.shadow``): whole days since the FIRST KEPT
    observation of the learner before ``until`` (same learner, same
    subject filter, access-barrier rows excluded, strictly before
    ``until``), computed BEFORE the history is capped to the most recent
    ``MAX_SEQUENCE_LEN`` events (pre-cap) — the rule the training
    sequences follow. The first kept observation is day 0; the first event
    of a window whose history exceeded the cap is NOT. The CC-21
    extractor (HOLD) must anchor the same way; ``ml/tests/test_kt_shadow.py``
    pins parity between the two sides of this seam;
  * the runner's submission body is the same envelope on both sides
    (:data:`SUBMISSION_ENVELOPE_KEYS`, mirrored in ``aivo_ml.kt.shadow``):
    ``adjudicate_estimate`` reads exactly those keys;
  * listing and erasing a learner's rows are tenant-scoped like the
    intake: ``tenantId`` is required, a learner the owner places in
    another tenant is ``CROSS_TENANT_ID``, and the ledger query itself is
    filtered by the tenant, so a service identity can never enumerate or
    erase another tenant's rows by learner id.

STRUCTURAL: this module imports ``LearnerSkillMastery`` and
``MasteryObservation`` for READS only, never calls ``mastery_store``,
``dkt`` or the brain aggregate, never assigns an attribute of a canonical
row and never issues raw SQL. ``tests/test_kt_shadow.py`` enforces that
with an AST walk and a grep gate; migration 0257 refuses an aivo-kt
model version on the canonical tables at the database.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from mastery_svc.models.shadow_estimates import ShadowModelEstimate
from mastery_svc.models.tables import LearnerSkillMastery, MasteryObservation
from mastery_svc.services import kt_shadow_ledger
from mastery_svc.services.observation_intake import catalogue_version

logger = logging.getLogger("mastery-svc.kt_shadow")

# ── Vocabularies mirrored from aivo_ml.kt.shadow / aivo_ml.kt.features ──
SHADOW_SCHEMA = "aivo.kt-shadow-estimate/1"
SHADOW_MODEL_ID = "aivo-kt"
SERVED_BY = "deterministic"
ESTIMATE_KIND = "independent_mastery"
FEATURE_SCHEMA_VERSION = "kt-features/1"
KILL_SWITCH_ENV = "AIVO_KT_SHADOW"
KILL_SWITCH_ON_VALUES: tuple[str, ...] = ("on", "1", "true", "yes", "enabled")
SKILL_GRAPH_VERSION_ENV = "AIVO_KT_SKILL_GRAPH_VERSION"
STAGES: tuple[str, ...] = ("offline", "shadow")
OUTCOMES: tuple[str, ...] = ("estimated", "abstained", "error")
REASON_CODES: tuple[str, ...] = (
    "estimated",
    "cold_start",
    "history_at_cap",
    "abstained_kill_switch",
    "abstained_stale_skill_graph_version",
    "abstained_unknown_skill",
    "abstained_feature_schema_mismatch",
    "abstained_window_invalid",
    "shadow_error",
)
FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "learnerId",
        "learner_id",
        "studentId",
        "student_id",
        "tenantId",
        "tenant_id",
        "userId",
        "user_id",
        "sessionId",
        "session_id",
        "lessonSessionId",
        "email",
        "name",
        "familyId",
        "schoolId",
        "districtId",
        "learnerSurrogate",
        "learner_surrogate",
        "tenantSurrogate",
        "tenant_surrogate",
        "history",
        "events",
        "window",
        "observations",
        "text",
    }
)
#: The owner's decision about every accepted record, today: the
#: deterministic model ignores the estimate. Changing this is a governed
#: decision, not a configuration flag.
OWNER_DISPOSITION = "ignored"
MAX_SEQUENCE_LEN = 512
#: How ``tRelDay`` is anchored on BOTH sides of the seam (byte-identical to
#: aivo_ml.kt.shadow.T_REL_DAY_ANCHOR): whole days since the first KEPT
#: observation of the learner before ``until``, computed BEFORE the cap to
#: the most recent MAX_SEQUENCE_LEN events; that observation is day 0.
T_REL_DAY_ANCHOR = "whole-days-since-first-kept-observation-before-until-pre-cap"
WINDOW_ENDPOINT = "GET /api/mastery/shadow/kt/window/{learnerId}/{skillId}"
#: The keys of the runner's submission body (byte-identical to
#: aivo_ml.kt.shadow.SUBMISSION_ENVELOPE_KEYS); ``adjudicate_estimate``
#: reads exactly these.
SUBMISSION_ENVELOPE_KEYS: tuple[str, ...] = (
    "estimate",
    "learnerId",
    "tenantId",
    "skillId",
    "subject",
    "until",
)

#: Closed encodings (byte-identical to aivo_ml.kt.features).
LATENCY_BUCKET_FLOORS_S: tuple[int, ...] = (0, 5, 15, 60, 300)
LATENCY_UNKNOWN = len(LATENCY_BUCKET_FLOORS_S)
HINTS_CAP = 3
HINTS_UNKNOWN = HINTS_CAP + 1
DIFFICULTY_ENUM: dict[str, int] = {"easy": 0, "medium": 1, "hard": 2}
DIFFICULTY_UNKNOWN = len(DIFFICULTY_ENUM)

REJECTION_CODES: frozenset[str] = frozenset(
    {
        "SHADOW_DISABLED",
        "RECORD_INVALID",
        "MODEL_ID_MISMATCH",
        "STALE_SKILL_GRAPH_VERSION",
        "FEATURE_SCHEMA_MISMATCH",
        "INPUT_WINDOW_HASH_MISMATCH",
        "CROSS_TENANT_ID",
        "UNKNOWN_LEARNER",
        "LEARNER_ID_MISSING",
        "SKILL_ID_MISSING",
        "PREDICTION_TIME_INVALID",
    }
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_WINDOW_REF_RE = re.compile(r"^wr-[0-9a-f]{16,64}$")
_MAX_WORDS = 12


class ShadowEstimateRejected(Exception):
    def __init__(self, code: str, detail: str = "") -> None:
        assert code in REJECTION_CODES, code
        self.code = code
        self.detail = detail
        super().__init__(f"{code}: {detail}" if detail else code)


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def shadow_enabled() -> bool:
    return os.environ.get(KILL_SWITCH_ENV, "").strip().lower() in KILL_SWITCH_ON_VALUES


def expected_skill_graph_version() -> str | None:
    """The skill-graph version the owner serves: the operator-pinned
    ``AIVO_KT_SKILL_GRAPH_VERSION`` (the release's skill-graph digest the
    catalogue corresponds to), else the catalogue content digest."""
    pinned = os.environ.get(SKILL_GRAPH_VERSION_ENV, "").strip()
    return pinned or catalogue_version()


# ── Encodings (twins of aivo_ml.kt.features) ─────────────────────────


def latency_bucket(latency_ms: int | float | None) -> int:
    if latency_ms is None:
        return LATENCY_UNKNOWN
    try:
        seconds = float(latency_ms) / 1000.0
    except (TypeError, ValueError):
        return LATENCY_UNKNOWN
    if seconds != seconds or seconds < 0:  # noqa: PLR0124 - NaN check without math import
        return LATENCY_UNKNOWN
    bucket = 0
    for i, floor in enumerate(LATENCY_BUCKET_FLOORS_S):
        if seconds >= floor:
            bucket = i
    return bucket


def hints_capped(hints_used: int | float | None) -> int:
    if hints_used is None:
        return HINTS_UNKNOWN
    try:
        n = int(hints_used)
    except (TypeError, ValueError):
        return HINTS_UNKNOWN
    return HINTS_UNKNOWN if n < 0 else min(n, HINTS_CAP)


def difficulty_enum(difficulty: str | None) -> int:
    if not isinstance(difficulty, str):
        return DIFFICULTY_UNKNOWN
    return DIFFICULTY_ENUM.get(difficulty.strip().lower(), DIFFICULTY_UNKNOWN)


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def window_hash(canonical: Mapping[str, Any]) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(canonical).encode("utf-8")).hexdigest()


# ── The owner-built window ───────────────────────────────────────────


@dataclass(frozen=True)
class OwnerWindow:
    """The minimized window the owner rebuilt from its own log. Carries no
    identifier; ``canonical`` is exactly the ml ``FeatureWindow``
    canonical form, so the hash is comparable."""

    canonical: dict[str, Any]
    hash: str
    event_count: int
    query_skill_history_count: int
    prediction_index: int
    subject: str | None
    until: datetime

    @classmethod
    def from_events(
        cls,
        events: list[dict[str, Any]],
        *,
        skill_id: str,
        skill_graph_version: str,
        subject: str | None,
        until: datetime,
    ) -> OwnerWindow:
        history = events[-MAX_SEQUENCE_LEN:]
        prediction_index = (history[-1]["seqIndex"] + 1) if history else 0
        canonical = {
            "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
            "skillGraphVersion": skill_graph_version,
            "predictionIndex": prediction_index,
            "query": {"skillId": skill_id, "supported": False},
            "history": history,
        }
        return cls(
            canonical=canonical,
            hash=window_hash(canonical),
            event_count=len(history),
            query_skill_history_count=sum(1 for e in history if e["skillId"] == skill_id),
            prediction_index=prediction_index,
            subject=subject,
            until=until,
        )


def build_owner_window(
    db: Session,
    *,
    learner_id: str,
    skill_id: str,
    subject: str | None,
    skill_graph_version: str,
    until: datetime,
) -> OwnerWindow:
    """Rebuild the minimized window from ``mastery_observations`` (READ
    ONLY): observations of the learner (and subject, when given) with
    ``created_at`` strictly before ``until``, access-barrier rows
    excluded, in ``created_at`` order, encoded with the closed feature
    vocabulary — ``tRelDay`` relative to the learner's first kept
    observation before ``until`` (:data:`T_REL_DAY_ANCHOR`: anchored on
    the FULL kept history, then capped to the most recent
    ``MAX_SEQUENCE_LEN`` events by :meth:`OwnerWindow.from_events`, so a
    capped window's first event keeps its pre-cap day), ``seqIndex``
    0..n over the full kept history."""
    query = db.query(MasteryObservation).filter(
        MasteryObservation.learner_id == learner_id,
        MasteryObservation.created_at < until,
        MasteryObservation.access_barrier.is_(False),
    )
    if subject:
        query = query.filter(MasteryObservation.subject == subject)
    rows = query.order_by(MasteryObservation.created_at, MasteryObservation.id).all()
    events: list[dict[str, Any]] = []
    first: datetime | None = None
    for index, obs in enumerate(rows):
        if first is None:
            first = obs.created_at
        t_rel = int((obs.created_at - first).total_seconds() // 86400) if first else 0
        events.append(
            {
                "skillId": obs.skill_id,
                "correct": bool(obs.correct),
                "supported": bool(obs.supported),
                "hintsCapped": hints_capped(obs.hints_used),
                "latencyBucket": latency_bucket(obs.latency_ms),
                "difficultyEnum": difficulty_enum(obs.difficulty),
                "tRelDay": max(0, t_rel),
                "seqIndex": index,
            }
        )
    return OwnerWindow.from_events(
        events,
        skill_id=skill_id,
        skill_graph_version=skill_graph_version,
        subject=subject,
        until=until,
    )


def owner_window_for_runner(
    db: Session,
    *,
    learner_id: str,
    tenant_id: str | None,
    skill_id: str,
    subject: str | None,
    until_raw: Any,
    now: datetime | None = None,
) -> dict[str, Any]:
    """The owner-built canonical window the shadow runner estimates on —
    the READ half of the shadow loop. Same closed refusals as the intake
    (kill switch, learner / tenant checks, prediction time), READ ONLY,
    and the response carries the canonical window (closed encodings,
    skill ids, no identifier, no absolute time) plus its hash, so the
    runner can neither see a future event nor another learner's history:
    whatever it estimates on, the owner recomputes the hash from the same
    rule at submission."""
    now = now or _utcnow()
    if not shadow_enabled():
        raise ShadowEstimateRejected("SHADOW_DISABLED", f"{KILL_SWITCH_ENV} is not 'on'")
    if not learner_id:
        raise ShadowEstimateRejected("LEARNER_ID_MISSING")
    if not skill_id:
        raise ShadowEstimateRejected("SKILL_ID_MISSING")
    until = _parse_until(until_raw)
    if until > now:
        raise ShadowEstimateRejected("PREDICTION_TIME_INVALID", "until is in the future")
    expected_version = expected_skill_graph_version()
    if expected_version is None:
        raise ShadowEstimateRejected("STALE_SKILL_GRAPH_VERSION", "owner serves no version")
    known, owner_tenant = _learner_tenant(db, learner_id)
    if not known:
        raise ShadowEstimateRejected("UNKNOWN_LEARNER", "no observations for this learner")
    if not tenant_id:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "tenantId missing")
    if owner_tenant is None:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "learner tenant unknown to the owner")
    if owner_tenant != tenant_id:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "learner belongs to another tenant")
    window = build_owner_window(
        db,
        learner_id=learner_id,
        skill_id=skill_id,
        subject=subject,
        skill_graph_version=expected_version,
        until=until,
    )
    return {
        "window": window.canonical,
        "inputWindowHash": window.hash,
        "windowEventCount": window.event_count,
        "querySkillHistoryCount": window.query_skill_history_count,
        "predictionIndex": window.prediction_index,
        "until": until.isoformat() + "Z",
        "skillGraphVersion": expected_version,
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "tRelDayAnchor": T_REL_DAY_ANCHOR,
        "servedBy": SERVED_BY,
    }


# ── Record validation (twin of aivo_ml.kt.shadow.validate_record) ────

_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b")),
    (
        "student-id",
        re.compile(
            r"\b(?:student|learner)\s*(?:id|number|#)\s*[:#]?\s*[A-Za-z0-9-]{4,}\b", re.IGNORECASE
        ),
    ),
)


def redaction_issues(record: Mapping[str, Any]) -> list[str]:
    issues: list[str] = []
    stack: list[tuple[str, Any]] = [("$", record)]
    while stack:
        path, current = stack.pop()
        if isinstance(current, Mapping):
            for key, value in current.items():
                if str(key) in FORBIDDEN_KEYS:
                    issues.append(f"forbidden-key:{path}.{key}")
                stack.append((f"{path}.{key}", value))
        elif isinstance(current, list | tuple):
            stack.extend((f"{path}[{i}]", v) for i, v in enumerate(current))
        elif isinstance(current, str):
            for name, pattern in _PII_PATTERNS:
                if pattern.search(current):
                    issues.append(f"pii:{name}:{path}")
            if len(current.split()) > _MAX_WORDS:
                issues.append(f"free-text:{path}")
    return sorted(dict.fromkeys(issues))


def validate_estimate_record(record: Mapping[str, Any]) -> list[str]:
    """Structural + redaction issues (empty = acceptable)."""
    issues: list[str] = []
    if record.get("schema") != SHADOW_SCHEMA:
        issues.append(f"schema:{record.get('schema')!r}")
    if record.get("outcome") not in OUTCOMES:
        issues.append(f"outcome:{record.get('outcome')!r}")
    if record.get("model_id") != SHADOW_MODEL_ID:
        issues.append(f"model_id-not-aivo-kt:{record.get('model_id')!r}")
    if record.get("served_by") != SERVED_BY:
        issues.append("served_by-must-be-deterministic")
    if record.get("owner_may_ignore") is not True:
        issues.append("owner_may_ignore-must-be-true")
    if record.get("stage") not in STAGES:
        issues.append(f"stage-not-offline-or-shadow:{record.get('stage')!r}")
    if record.get("estimate_kind") != ESTIMATE_KIND:
        issues.append(f"estimate_kind:{record.get('estimate_kind')!r}")
    if record.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
        issues.append(f"feature_schema_version:{record.get('feature_schema_version')!r}")
    codes = record.get("reason_codes") or []
    if not isinstance(codes, list) or not codes:
        issues.append("reason_codes-empty")
    else:
        issues.extend(f"reason-code-unknown:{c}" for c in codes if c not in REASON_CODES)
    ref = record.get("window_ref")
    if ref is not None and (not isinstance(ref, str) or not _WINDOW_REF_RE.match(ref)):
        issues.append("window_ref-invalid")
    for key in ("model_version", "skill_graph_version", "training_release_id"):
        if not str(record.get(key) or "").strip():
            issues.append(f"missing:{key}")
    for key in (
        "artifact_digest",
        "bundle_digest",
        "training_release_manifest_digest",
        "training_receipt_digest",
    ):
        if not _DIGEST_RE.match(str(record.get(key) or "")):
            issues.append(f"digest-invalid:{key}")
    hash_value = record.get("input_window_hash")
    p = record.get("estimate_p")
    if record.get("outcome") == "estimated":
        if not isinstance(hash_value, str) or not _DIGEST_RE.match(hash_value):
            issues.append("input_window_hash-invalid")
        if not isinstance(p, int | float) or isinstance(p, bool) or not 0.0 <= float(p) <= 1.0:
            issues.append("estimate_p-out-of-range")
        u = record.get("uncertainty")
        if not isinstance(u, int | float) or isinstance(u, bool) or not 0.0 <= float(u) <= 1.0:
            issues.append("uncertainty-out-of-range")
        count = record.get("window_event_count")
        if not isinstance(count, int) or isinstance(count, bool) or count < 0:
            issues.append("window_event_count-invalid")
        if "estimated" not in codes:
            issues.append("estimated-record-without-estimated-code")
    else:
        if p is not None:
            issues.append("estimate-present-on-non-estimated-record")
        if hash_value is not None:
            issues.append("input_window_hash-present-on-non-estimated-record")
    issues.extend(redaction_issues(record))
    return sorted(dict.fromkeys(issues))


# ── Adjudication ─────────────────────────────────────────────────────


def _parse_until(value: Any) -> datetime:
    if not isinstance(value, str) or not value:
        raise ShadowEstimateRejected("PREDICTION_TIME_INVALID", "until missing")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ShadowEstimateRejected("PREDICTION_TIME_INVALID", "until not RFC3339") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def _learner_tenant(db: Session, learner_id: str) -> tuple[bool, str | None]:
    """(known, tenant) from the owner's canonical rows — READ ONLY."""
    known = False
    tenant: str | None = None
    for row in (
        db.query(LearnerSkillMastery.tenant_id)
        .filter(LearnerSkillMastery.learner_id == learner_id)
        .all()
    ):
        known = True
        if row[0]:
            tenant = row[0]
            break
    if tenant is None:
        for row in (
            db.query(MasteryObservation.tenant_id)
            .filter(MasteryObservation.learner_id == learner_id)
            .all()
        ):
            known = True
            if row[0]:
                tenant = row[0]
                break
    return known, tenant


def _deterministic_comparison(
    db: Session, learner_id: str, skill_id: str, estimate_p: float | None
) -> dict[str, Any]:
    """The owner's current posterior next to the estimate (READ ONLY)."""
    row = (
        db.query(
            LearnerSkillMastery.p_mastery,
            LearnerSkillMastery.model_version,
            LearnerSkillMastery.n_obs,
        )
        .filter(
            LearnerSkillMastery.learner_id == learner_id,
            LearnerSkillMastery.skill_id == skill_id,
        )
        .first()
    )
    if row is None:
        return {"deterministicP": None, "deterministicModelVersion": None, "absDelta": None}
    p_det = float(row[0])
    return {
        "deterministicP": round(p_det, 6),
        "deterministicModelVersion": row[1],
        "deterministicNObs": int(row[2] or 0),
        "absDelta": None if estimate_p is None else round(abs(p_det - float(estimate_p)), 6),
    }


def adjudicate_estimate(db: Session, raw: Any, *, now: datetime | None = None) -> dict[str, Any]:
    """Validate, rebuild the window, compare, record. Returns the closed
    verdict; raises :class:`ShadowEstimateRejected` with a closed code.
    NOTHING here writes a canonical mastery row."""
    now = now or _utcnow()
    if not shadow_enabled():
        raise ShadowEstimateRejected("SHADOW_DISABLED", f"{KILL_SWITCH_ENV} is not 'on'")
    if not isinstance(raw, dict):
        raise ShadowEstimateRejected("RECORD_INVALID", "body must be an object")
    record = raw.get("estimate")
    if not isinstance(record, dict):
        raise ShadowEstimateRejected("RECORD_INVALID", "estimate missing")
    issues = validate_estimate_record(record)
    if issues:
        raise ShadowEstimateRejected("RECORD_INVALID", "; ".join(issues[:8]))
    if record.get("model_id") != SHADOW_MODEL_ID:
        raise ShadowEstimateRejected("MODEL_ID_MISMATCH", str(record.get("model_id")))
    learner_id = raw.get("learnerId")
    if not isinstance(learner_id, str) or not learner_id:
        raise ShadowEstimateRejected("LEARNER_ID_MISSING")
    skill_id = raw.get("skillId")
    if not isinstance(skill_id, str) or not skill_id:
        raise ShadowEstimateRejected("SKILL_ID_MISSING")
    tenant_id = raw.get("tenantId") if isinstance(raw.get("tenantId"), str) else None
    subject = raw.get("subject") if isinstance(raw.get("subject"), str) else None
    until = _parse_until(raw.get("until"))
    if until > now:
        raise ShadowEstimateRejected("PREDICTION_TIME_INVALID", "until is in the future")
    if record.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
        raise ShadowEstimateRejected("FEATURE_SCHEMA_MISMATCH")
    expected_version = expected_skill_graph_version()
    if expected_version is None or record.get("skill_graph_version") != expected_version:
        raise ShadowEstimateRejected(
            "STALE_SKILL_GRAPH_VERSION",
            f"{record.get('skill_graph_version')} != {expected_version}",
        )
    known, owner_tenant = _learner_tenant(db, learner_id)
    if not known:
        raise ShadowEstimateRejected("UNKNOWN_LEARNER", "no observations for this learner")
    if not tenant_id:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "tenantId missing")
    if owner_tenant is None:
        # Fail closed: a learner the owner cannot place in a tenant gets no
        # shadow row (CC-21 §3.4 — tenant isolation cannot be evaluated).
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "learner tenant unknown to the owner")
    if owner_tenant != tenant_id:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "learner belongs to another tenant")

    if record.get("outcome") != "estimated":
        # Abstentions and shadow errors are acknowledged, never stored as
        # estimates and never compared.
        logger.info(
            "kt_shadow.acknowledged %s",
            json.dumps(
                {
                    "outcome": record.get("outcome"),
                    "reasonCodes": record.get("reason_codes"),
                    "modelVersion": record.get("model_version"),
                    "artifactDigest": record.get("artifact_digest"),
                },
                sort_keys=True,
            ),
        )
        return {
            "status": "acknowledged",
            "recorded": False,
            "outcome": record.get("outcome"),
            "reasonCodes": list(record.get("reason_codes") or []),
            "servedBy": SERVED_BY,
            "ownerDisposition": OWNER_DISPOSITION,
        }

    window = build_owner_window(
        db,
        learner_id=learner_id,
        skill_id=skill_id,
        subject=subject,
        skill_graph_version=str(record["skill_graph_version"]),
        until=until,
    )
    if window.hash != record.get("input_window_hash"):
        raise ShadowEstimateRejected(
            "INPUT_WINDOW_HASH_MISMATCH",
            "the record's window is not the owner's minimized history before the prediction time",
        )
    estimate_p = float(record["estimate_p"])
    comparison = _deterministic_comparison(db, learner_id, skill_id, estimate_p)
    row = ShadowModelEstimate(
        tenant_id=tenant_id,
        learner_id=learner_id,
        skill_id=skill_id,
        subject=window.subject,
        model_id=SHADOW_MODEL_ID,
        model_version=str(record["model_version"]),
        model_kind=str(record.get("model_kind") or "") or None,
        artifact_digest=str(record["artifact_digest"]),
        bundle_digest=str(record.get("bundle_digest") or "") or None,
        feature_schema_version=FEATURE_SCHEMA_VERSION,
        skill_graph_version=str(record["skill_graph_version"]),
        training_release_id=str(record.get("training_release_id") or "") or None,
        training_release_manifest_digest=str(record.get("training_release_manifest_digest") or "")
        or None,
        training_receipt_digest=str(record.get("training_receipt_digest") or "") or None,
        estimate_kind="mastery_estimate",
        window_ref=record.get("window_ref"),
        input_window_hash=window.hash,
        window_event_count=window.event_count,
        query_skill_history_count=window.query_skill_history_count,
        prediction_index=window.prediction_index,
        window_until=until,
        estimate_p=round(estimate_p, 6),
        uncertainty=round(float(record["uncertainty"]), 6),
        estimate={"independentMastery": round(estimate_p, 6)},
        stage=str(record["stage"]),
        served_by=SERVED_BY,
        owner_disposition=OWNER_DISPOSITION,
        comparison=comparison,
        provenance={
            "schema": SHADOW_SCHEMA,
            "version": record.get("version"),
            "estimateKind": ESTIMATE_KIND,
            "modelKind": record.get("model_kind"),
            "producedAt": record.get("produced_at"),
            "queryHistoryCount": record.get("query_skill_history_count"),
        },
        reason_codes=list(record.get("reason_codes") or []),
        outcome="estimated",
        produced_at=_parse_until(record.get("produced_at")) if record.get("produced_at") else now,
        recorded_at=now,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(ShadowModelEstimate.id)
            .filter(
                ShadowModelEstimate.learner_id == learner_id,
                ShadowModelEstimate.skill_id == skill_id,
                ShadowModelEstimate.artifact_digest == str(record["artifact_digest"]),
                ShadowModelEstimate.input_window_hash == window.hash,
            )
            .first()
        )
        return {
            "status": "duplicate",
            "recorded": False,
            "estimateId": existing[0] if existing else None,
            "servedBy": SERVED_BY,
            "ownerDisposition": OWNER_DISPOSITION,
        }
    logger.info(
        "kt_shadow.recorded %s",
        json.dumps(
            {
                "estimateId": row.id,
                "modelVersion": row.model_version,
                "artifactDigest": row.artifact_digest,
                "skillGraphVersion": row.skill_graph_version,
                "inputWindowHash": row.input_window_hash,
                "ownerDisposition": row.owner_disposition,
                "absDelta": comparison.get("absDelta"),
            },
            sort_keys=True,
        ),
    )
    return {
        "status": "recorded",
        "recorded": True,
        "estimateId": row.id,
        "servedBy": SERVED_BY,
        "ownerDisposition": OWNER_DISPOSITION,
        "comparison": comparison,
        "windowEventCount": window.event_count,
        "querySkillHistoryCount": window.query_skill_history_count,
    }


# ── Lineage: rollback and deletion ───────────────────────────────────


def withdraw_estimates(
    db: Session, *, artifact_digest: str, reason: str, now: datetime | None = None
) -> int:
    """Rollback / retraining lineage: mark every live estimate of an
    artifact withdrawn. Rows are never rewritten otherwise."""
    if not _DIGEST_RE.match(artifact_digest or ""):
        raise ShadowEstimateRejected("RECORD_INVALID", "artifactDigest invalid")
    reason = (reason or "").strip()[:64]
    if not reason:
        raise ShadowEstimateRejected("RECORD_INVALID", "reason missing")
    when = now or _utcnow()
    count = 0
    for estimate in (
        db.query(ShadowModelEstimate)
        .filter(
            ShadowModelEstimate.artifact_digest == artifact_digest,
            ShadowModelEstimate.withdrawn_at.is_(None),
        )
        .all()
    ):
        estimate.withdrawn_at = when
        estimate.withdrawn_reason = reason
        count += 1
    db.commit()
    return count


def _require_tenant_scope(db: Session, learner_id: str, tenant_id: str | None) -> str:
    """Tenant scope for the per-learner ledger reads / erasure — the same
    closed refusals as the intake: ``tenantId`` is required; a learner the
    owner places in ANOTHER tenant is ``CROSS_TENANT_ID``. A learner the
    owner no longer knows (canonical rows already erased) is scoped by the
    tenant recorded on the ledger rows themselves (verified against the
    owner at intake) — the query is always filtered by the tenant, so
    nothing of another tenant is ever listed or erased."""
    if not learner_id:
        raise ShadowEstimateRejected("LEARNER_ID_MISSING")
    if not isinstance(tenant_id, str) or not tenant_id.strip():
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "tenantId missing")
    _known, owner_tenant = _learner_tenant(db, learner_id)
    if owner_tenant is not None and owner_tenant != tenant_id:
        raise ShadowEstimateRejected("CROSS_TENANT_ID", "learner belongs to another tenant")
    return tenant_id


def erase_learner_estimates(db: Session, *, learner_id: str, tenant_id: str | None) -> int:
    """Deletion lineage: remove every estimate of a learner (erasure) —
    within the caller's tenant only."""
    tenant = _require_tenant_scope(db, learner_id, tenant_id)
    count = 0
    for estimate in (
        db.query(ShadowModelEstimate)
        .filter(
            ShadowModelEstimate.learner_id == learner_id,
            ShadowModelEstimate.tenant_id == tenant,
        )
        .all()
    ):
        db.delete(estimate)
        count += 1
    db.commit()
    return count


def list_estimates(db: Session, *, learner_id: str, tenant_id: str | None) -> list[dict[str, Any]]:
    """Provenance rows for a learner (within the caller's tenant) —
    versions, digests, numbers, never a window."""
    tenant = _require_tenant_scope(db, learner_id, tenant_id)
    out: list[dict[str, Any]] = []
    for estimate in (
        db.query(ShadowModelEstimate)
        .filter(
            ShadowModelEstimate.learner_id == learner_id,
            ShadowModelEstimate.tenant_id == tenant,
        )
        .order_by(ShadowModelEstimate.recorded_at, ShadowModelEstimate.id)
        .all()
    ):
        out.append(
            {
                "estimateId": estimate.id,
                "skillId": estimate.skill_id,
                "subject": estimate.subject,
                "modelId": estimate.model_id,
                "modelVersion": estimate.model_version,
                "artifactDigest": estimate.artifact_digest,
                "skillGraphVersion": estimate.skill_graph_version,
                "featureSchemaVersion": estimate.feature_schema_version,
                "trainingReleaseId": estimate.training_release_id,
                "inputWindowHash": estimate.input_window_hash,
                "windowEventCount": estimate.window_event_count,
                "windowUntil": estimate.window_until.isoformat() + "Z",
                "estimateP": estimate.estimate_p,
                "uncertainty": estimate.uncertainty,
                "stage": estimate.stage,
                "servedBy": estimate.served_by,
                "ownerDisposition": estimate.owner_disposition,
                "comparison": estimate.comparison,
                "reasonCodes": estimate.reason_codes,
                "recordedAt": estimate.recorded_at.isoformat() + "Z",
                "withdrawnAt": estimate.withdrawn_at.isoformat() + "Z"
                if estimate.withdrawn_at
                else None,
                "withdrawnReason": estimate.withdrawn_reason,
            }
        )
    return out


def contract_pins() -> dict[str, Any]:
    return {
        "schema": SHADOW_SCHEMA,
        "modelId": SHADOW_MODEL_ID,
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "expectedSkillGraphVersion": expected_skill_graph_version(),
        "servedBy": SERVED_BY,
        "ownerDisposition": OWNER_DISPOSITION,
        "stages": list(STAGES),
        "killSwitch": "on" if shadow_enabled() else "off",
        "rejectionCodes": sorted(REJECTION_CODES),
        "tRelDayAnchor": T_REL_DAY_ANCHOR,
        "windowEndpoint": WINDOW_ENDPOINT,
        "submissionEnvelopeKeys": list(SUBMISSION_ENVELOPE_KEYS),
        "maxSequenceLen": MAX_SEQUENCE_LEN,
        "ledger": kt_shadow_ledger.current().to_dict(),
    }

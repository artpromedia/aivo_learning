"""Observation-batch intake — the owner-side adjudication of completion
evidence (CC-08).

learning-svc validates a completion payload against the session it served
and forwards the surviving OBSERVATIONS here through the transactional
outbox. This module is mastery-svc's own defence — it never trusts the
producer either:

  * the envelope is a closed shape (contract version ``2``); anything that
    smuggles a mastery value (``masteryUpdates``, ``p``, ``theta`` …) is
    ``rejected/CLIENT_MASTERY_REJECTED`` before any item is read;
  * ``observation_id`` (``<session>:<attempt>``) is the batch idempotency
    key: a replay answers ``duplicate`` and applies nothing; a replay with a
    DIFFERENT ``evidence_hash`` is recorded as ``EVIDENCE_HASH_MISMATCH``;
  * the evidence hash is recomputed over the canonical body (the same
    key-sorted, observation-sorted serialization the contracts package
    defines) — a body that does not hash to its own claim is tampered;
  * unknown skills (registry), a stale ``skill_graph_version`` (catalogue
    digest), impossible timings, duplicate items and cross-tenant learner
    rows are refused with closed reason codes;
  * accepted items flow through the SAME ``mastery_store.observe`` path as
    every other graded answer (BKT/DKT), idempotent per item ``event_id``.
"""

from __future__ import annotations

import hashlib
import json
import logging
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.models.tables import LearnerSkillMastery, MasteryObservationIntake
from mastery_svc.services import mastery_store, skill_registry
from mastery_svc.services.skill_registry import UnknownSkillId

logger = logging.getLogger("mastery-svc.observation_intake")

CONTRACT_VERSION = "2"

REJECTION_CODES: frozenset[str] = frozenset(
    {
        "CLIENT_MASTERY_REJECTED",
        "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED",
        "ATTEMPT_ID_MISSING",
        "CONTENT_VERSION_MISSING",
        "STALE_CONTENT_VERSION",
        "STALE_CURRICULUM_VERSION",
        "STALE_SKILL_GRAPH_VERSION",
        "UNKNOWN_ITEM",
        "UNKNOWN_SKILL",
        "IMPOSSIBLE_TIMING",
        "DUPLICATE_OBSERVATION",
        "DUPLICATE_COMPLETION",
        "EVIDENCE_HASH_MISMATCH",
        "CROSS_TENANT_ID",
        "SESSION_NOT_ACTIVE",
        "OBSERVATION_LIMIT_EXCEEDED",
    }
)

FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "masteryUpdates",
        "masteryAfter",
        "masteryBefore",
        "masteryScore",
        "masteryLevels",
        "mastery",
        "pMastery",
        "p_mastery",
        "p",
        "theta",
        "scaffoldLevels",
        "scaffoldLevel",
        "accommodations",
        "activeAccommodations",
    }
)

RESPONSE_KINDS = frozenset(
    {"choice", "math", "number_line", "free_text", "voice", "scratch_pad", "none"}
)

# Mirror of @aivo/aivo-intelligence-contracts OBSERVATION_TIMING_BOUNDS.
MAX_RESPONSE_MS = 6 * 60 * 60 * 1000
MIN_RESPONSE_MS = 150
CLOCK_SKEW_MS = 2 * 60 * 1000
MAX_SESSION_MS = 12 * 60 * 60 * 1000
MAX_OBSERVATIONS = 500


class IntakeRejected(Exception):
    def __init__(self, code: str, detail: str = "") -> None:
        assert code in REJECTION_CODES, code
        self.code = code
        self.detail = detail
        super().__init__(f"{code}: {detail}" if detail else code)


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


# ── Canonical serialization (twin of contracts stableStringify) ───────────


def stable_stringify(value: Any) -> str:
    """Byte-identical twin of the TypeScript ``stableStringify``: keys sorted
    recursively, arrays in order, ``None``→``null``, compact separators, and
    JSON number formatting matching JS (integers without ``.0``)."""
    if value is None or isinstance(value, bool):
        return json.dumps(value)
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return json.dumps(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list | tuple):
        return "[" + ",".join(stable_stringify(v) for v in value) + "]"
    if isinstance(value, dict):
        keys = sorted(k for k, v in value.items() if v is not None or (k in value and v is None))
        parts = []
        for k in keys:
            v = value[k]
            if v is _UNDEFINED:
                continue
            parts.append(json.dumps(str(k), ensure_ascii=False) + ":" + stable_stringify(v))
        return "{" + ",".join(parts) + "}"
    return json.dumps(str(value), ensure_ascii=False)


_UNDEFINED = object()

_OBSERVATION_FIELDS = (
    "itemId",
    "skillId",
    "responseKind",
    "responseKey",
    "correct",
    "responseMs",
    "capturedAt",
    "supported",
    "hintsUsed",
)


def _pick(obj: dict[str, Any], fields: tuple[str, ...]) -> dict[str, Any]:
    # Absent keys are omitted (TS `undefined` drops from JSON); explicit nulls stay.
    return {f: obj[f] for f in fields if f in obj}


def canonical_observation_evidence(body: dict[str, Any]) -> str:
    observations = sorted(
        (_pick(o, _OBSERVATION_FIELDS) for o in body.get("observations", [])),
        key=lambda o: (str(o.get("capturedAt", "")), str(o.get("itemId", ""))),
    )
    canonical: dict[str, Any] = {
        "contractVersion": body.get("contractVersion"),
        "attemptId": body.get("attemptId"),
        "sessionId": body.get("sessionId"),
        "contentVersion": body.get("contentVersion"),
        "curriculumVersionId": body.get("curriculumVersionId"),
        "timings": body.get("timings"),
        "observations": observations,
    }
    for optional in ("learnerId", "tenantId", "skillGraphVersion"):
        if optional in body and body[optional] is not None:
            canonical[optional] = body[optional]
    return stable_stringify(canonical)


def compute_evidence_hash(body: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_observation_evidence(body).encode("utf-8")).hexdigest()


# ── Skill-graph version ──────────────────────────────────────────────────


def catalogue_version() -> str | None:
    """Content digest of the skill catalogue this owner validates against."""
    try:
        path = skill_registry._catalogue_path()
        return "catalogue:" + hashlib.sha256(path.read_bytes()).hexdigest()[:16]
    except Exception:
        return None


# ── Validation ───────────────────────────────────────────────────────────


def _parse_ts(value: Any, field: str) -> datetime:
    if not isinstance(value, str) or not value:
        raise IntakeRejected("IMPOSSIBLE_TIMING", f"{field} missing")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise IntakeRejected("IMPOSSIBLE_TIMING", f"{field} not RFC3339") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    return parsed


def _int(value: Any, field: str, *, lo: int, hi: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not lo <= value <= hi:
        raise IntakeRejected("IMPOSSIBLE_TIMING", f"{field} out of range")
    return value


def validate_batch(body: Any, *, now: datetime | None = None) -> dict[str, Any]:
    """Shape + plausibility validation of an intake envelope. Raises IntakeRejected."""
    if not isinstance(body, dict):
        raise IntakeRejected("CLIENT_MASTERY_REJECTED", "body must be an object")
    smuggled = sorted(k for k in body if k in FORBIDDEN_KEYS)
    if smuggled:
        raise IntakeRejected("CLIENT_MASTERY_REJECTED", ",".join(smuggled))
    if body.get("contractVersion") != CONTRACT_VERSION:
        raise IntakeRejected(
            "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED", str(body.get("contractVersion"))
        )
    attempt = body.get("attemptId")
    if not isinstance(attempt, str) or not 8 <= len(attempt) <= 128:
        raise IntakeRejected("ATTEMPT_ID_MISSING")
    session_id = body.get("sessionId")
    if not isinstance(session_id, str) or not session_id:
        raise IntakeRejected("SESSION_NOT_ACTIVE", "sessionId missing")
    learner_id = body.get("learnerId")
    if not isinstance(learner_id, str) or not learner_id:
        raise IntakeRejected("CROSS_TENANT_ID", "learnerId missing")
    content_version = body.get("contentVersion")
    if not isinstance(content_version, str) or not content_version.startswith("cv1:"):
        raise IntakeRejected("CONTENT_VERSION_MISSING")
    evidence_hash = body.get("evidenceHash")
    if not isinstance(evidence_hash, str) or len(evidence_hash) != 64:
        raise IntakeRejected("EVIDENCE_HASH_MISMATCH", "evidenceHash missing")
    if compute_evidence_hash(body) != evidence_hash:
        raise IntakeRejected("EVIDENCE_HASH_MISMATCH")

    timings = body.get("timings")
    if not isinstance(timings, dict):
        raise IntakeRejected("IMPOSSIBLE_TIMING", "timings missing")
    started = _parse_ts(timings.get("startedAt"), "startedAt")
    completed = _parse_ts(timings.get("completedAt"), "completedAt")
    active_ms = _int(timings.get("activeMs"), "activeMs", lo=0, hi=MAX_SESSION_MS)
    span_ms = (completed - started).total_seconds() * 1000
    if span_ms <= 0 or span_ms > MAX_SESSION_MS:
        raise IntakeRejected("IMPOSSIBLE_TIMING", "completedAt must follow startedAt within 12h")
    if active_ms > span_ms + CLOCK_SKEW_MS:
        raise IntakeRejected("IMPOSSIBLE_TIMING", "activeMs exceeds the wall-clock span")
    reference_now = now or _utcnow()
    if (completed - reference_now).total_seconds() * 1000 > CLOCK_SKEW_MS:
        raise IntakeRejected("IMPOSSIBLE_TIMING", "completedAt is in the future")

    observations = body.get("observations")
    if not isinstance(observations, list):
        raise IntakeRejected("UNKNOWN_ITEM", "observations must be a list")
    if len(observations) > MAX_OBSERVATIONS:
        raise IntakeRejected("OBSERVATION_LIMIT_EXCEEDED", str(len(observations)))
    seen: set[str] = set()
    total_response_ms = 0
    cleaned: list[dict[str, Any]] = []
    for o in observations:
        if not isinstance(o, dict):
            raise IntakeRejected("UNKNOWN_ITEM", "observation must be an object")
        if any(k in FORBIDDEN_KEYS for k in o):
            raise IntakeRejected("CLIENT_MASTERY_REJECTED", "observation carries mastery")
        item = o.get("itemId")
        if not isinstance(item, str) or not item:
            raise IntakeRejected("UNKNOWN_ITEM", "itemId missing")
        kind = o.get("responseKind")
        if kind not in RESPONSE_KINDS:
            raise IntakeRejected("UNKNOWN_ITEM", f"responseKind {kind!r}")
        captured = _parse_ts(o.get("capturedAt"), "capturedAt")
        if captured < started - _skew() or captured > completed + _skew():
            raise IntakeRejected("IMPOSSIBLE_TIMING", f"{item} captured outside the session window")
        key = f"{item}@{o.get('capturedAt')}"
        if key in seen:
            raise IntakeRejected("DUPLICATE_OBSERVATION", key)
        seen.add(key)
        response_ms = _int(o.get("responseMs"), "responseMs", lo=0, hi=MAX_RESPONSE_MS)
        graded = isinstance(o.get("correct"), bool)
        if graded and response_ms < MIN_RESPONSE_MS:
            raise IntakeRejected("IMPOSSIBLE_TIMING", f"{item} answered in {response_ms}ms")
        total_response_ms += response_ms
        skill = o.get("skillId")
        if skill is not None and (not isinstance(skill, str) or not skill):
            raise IntakeRejected("UNKNOWN_SKILL", "skillId must be a non-empty string")
        cleaned.append(
            {
                "itemId": item,
                "skillId": skill,
                "responseKind": kind,
                "correct": o.get("correct") if graded else None,
                "responseMs": response_ms,
                "capturedAt": o.get("capturedAt"),
                "supported": bool(o.get("supported", False)),
                "hintsUsed": int(o.get("hintsUsed") or 0),
            }
        )
    if total_response_ms > active_ms + CLOCK_SKEW_MS:
        raise IntakeRejected("IMPOSSIBLE_TIMING", "sum of responseMs exceeds activeMs")

    return {
        "attemptId": attempt,
        "sessionId": session_id,
        "learnerId": learner_id,
        "tenantId": body.get("tenantId") if isinstance(body.get("tenantId"), str) else None,
        "subject": body.get("subject") if isinstance(body.get("subject"), str) else None,
        "sourceService": body.get("sourceService")
        if isinstance(body.get("sourceService"), str)
        else "unknown",
        "sourceSurface": body.get("sourceSurface")
        if isinstance(body.get("sourceSurface"), str)
        else None,
        "contentVersion": content_version,
        "skillGraphVersion": body.get("skillGraphVersion")
        if isinstance(body.get("skillGraphVersion"), str)
        else None,
        "evidenceHash": evidence_hash,
        "observations": cleaned,
    }


def _skew():
    from datetime import timedelta

    return timedelta(milliseconds=CLOCK_SKEW_MS)


# ── Adjudication ─────────────────────────────────────────────────────────


def _record(
    db: Session,
    *,
    observation_id: str,
    batch: dict[str, Any] | None,
    raw: Any,
    status: str,
    reason_code: str | None,
    result: dict[str, Any],
    learner_id: str,
    tenant_id: str | None,
) -> MasteryObservationIntake:
    row = MasteryObservationIntake(
        id=str(uuid.uuid4()),
        tenant_id=tenant_id,
        learner_id=learner_id,
        observation_id=observation_id,
        session_id=(batch or {}).get("sessionId") if batch else None,
        source_service=(batch or {}).get("sourceService") or "unknown",
        source_surface=(batch or {}).get("sourceSurface"),
        contract_version=str((raw or {}).get("contractVersion") if isinstance(raw, dict) else "?"),
        content_version=(batch or {}).get("contentVersion"),
        skill_graph_version=(batch or {}).get("skillGraphVersion"),
        evidence_hash=(batch or {}).get("evidenceHash")
        or (
            raw.get("evidenceHash")
            if isinstance(raw, dict) and isinstance(raw.get("evidenceHash"), str)
            else ""
        )
        or "",
        item_count=len((batch or {}).get("observations", [])) if batch else 0,
        status=status,
        reason_code=reason_code,
        payload={"observations": (batch or {}).get("observations", [])} if batch else {},
        result=result,
        adjudicated_at=_utcnow(),
    )
    db.add(row)
    return row


def adjudicate_batch(db: Session, raw: Any, *, now: datetime | None = None) -> dict[str, Any]:
    """Adjudicate one observation batch. Returns the verdict; records every
    decision it can attribute to a learner. Never raises for a bad body."""
    observation_id = None
    if (
        isinstance(raw, dict)
        and isinstance(raw.get("sessionId"), str)
        and isinstance(raw.get("attemptId"), str)
    ):
        observation_id = f"{raw['sessionId']}:{raw['attemptId']}"

    # Idempotency first: the same batch id answers with its stored verdict,
    # unless the body differs — then it is a tamper attempt, not a retry.
    if observation_id:
        existing = (
            db.query(MasteryObservationIntake)
            .filter(MasteryObservationIntake.observation_id == observation_id)
            .first()
        )
        if existing:
            claimed = raw.get("evidenceHash") if isinstance(raw, dict) else None
            if claimed != existing.evidence_hash:
                return {
                    "status": "rejected",
                    "reasonCode": "EVIDENCE_HASH_MISMATCH",
                    "detail": "replay under the same attempt with a different evidence body",
                    "intakeId": existing.id,
                    "applied": 0,
                }
            return {
                "status": "duplicate",
                "originalStatus": existing.status,
                "reasonCode": existing.reason_code,
                "intakeId": existing.id,
                "applied": 0,
            }

    try:
        batch = validate_batch(raw, now=now)
    except IntakeRejected as exc:
        learner = (
            raw.get("learnerId")
            if isinstance(raw, dict) and isinstance(raw.get("learnerId"), str)
            else None
        )
        if observation_id and learner:
            try:
                row = _record(
                    db,
                    observation_id=observation_id,
                    batch=None,
                    raw=raw,
                    status="rejected",
                    reason_code=exc.code,
                    result={"detail": exc.detail},
                    learner_id=learner,
                    tenant_id=raw.get("tenantId") if isinstance(raw.get("tenantId"), str) else None,
                )
                db.commit()
                return {
                    "status": "rejected",
                    "reasonCode": exc.code,
                    "detail": exc.detail,
                    "intakeId": row.id,
                    "applied": 0,
                }
            except IntegrityError:
                db.rollback()
        return {
            "status": "rejected",
            "reasonCode": exc.code,
            "detail": exc.detail,
            "intakeId": None,
            "applied": 0,
        }

    try:
        # Skill-graph pin: a batch built against another catalogue is stale.
        current_version = catalogue_version()
        if (
            batch["skillGraphVersion"]
            and current_version
            and batch["skillGraphVersion"] != current_version
        ):
            raise IntakeRejected(
                "STALE_SKILL_GRAPH_VERSION", f"{batch['skillGraphVersion']} != {current_version}"
            )

        # Cross-tenant: the learner's existing mastery rows pin the tenant.
        if batch["tenantId"]:
            owned = (
                db.query(LearnerSkillMastery.tenant_id)
                .filter(
                    LearnerSkillMastery.learner_id == batch["learnerId"],
                    LearnerSkillMastery.tenant_id.isnot(None),
                )
                .first()
            )
            if owned and owned[0] and owned[0] != batch["tenantId"]:
                raise IntakeRejected("CROSS_TENANT_ID", "learner belongs to another tenant")

        # Only server-graded items reach the model. Skill resolution (closed):
        #   * an item that NAMES a skill the registry does not know is a
        #     producer bug or a tamper attempt -> the whole batch is
        #     rejected/UNKNOWN_SKILL (exactly like /observe in enforce mode);
        #   * an item WITHOUT a skill id (the stage surface captures no
        #     per-beat skill ids today) falls back to the batch subject as a
        #     subject-level pseudo-skill. In enforce mode a fallback id the
        #     catalogue does not list is recorded per item as
        #     ``unresolved_skill`` and SKIPPED - never applied, and never a
        #     batch rejection: rejecting would pin the batch's observation_id
        #     to a permanent ``rejected`` verdict that no retry can ever apply.
        gradable = [o for o in batch["observations"] if isinstance(o["correct"], bool)]
        enforce = skill_registry.registry_mode() == "enforce"
        known_ids = skill_registry._known_ids() if enforce else None
        if known_ids is not None:
            for o in gradable:
                if (
                    o["skillId"]
                    and skill_registry.normalize_skill_id(o["skillId"]) not in known_ids
                ):
                    raise IntakeRejected("UNKNOWN_SKILL", o["skillId"])

        applied = 0
        duplicates = 0
        unresolved = 0
        per_item: list[dict[str, Any]] = []
        for o in gradable:
            explicit_skill = bool(o["skillId"])
            skill_id = o["skillId"] or (batch["subject"] or "general")
            event_id = f"{observation_id}:item:{o['itemId']}:{o['capturedAt']}"
            try:
                skill_row, dup = mastery_store.observe(
                    db,
                    ObserveRequest(
                        learner_id=batch["learnerId"],
                        tenant_id=batch["tenantId"],
                        skill_id=skill_id,
                        subject=batch["subject"],
                        correct=bool(o["correct"]),
                        latency_ms=o["responseMs"],
                        source="lesson_item_supported" if o["supported"] else "lesson_item",
                        supported=o["supported"],
                        hints_used=o["hintsUsed"],
                        event_id=event_id,
                    ),
                )
            except UnknownSkillId as exc:
                # observe() raises before it adds anything to the session
                # (check_new_skill runs ahead of the row insert), so skipping
                # this item leaves the batch's other items intact.
                if explicit_skill:
                    raise IntakeRejected("UNKNOWN_SKILL", exc.skill_id) from exc
                unresolved += 1
                per_item.append(
                    {"itemId": o["itemId"], "skillId": skill_id, "skipped": "unresolved_skill"}
                )
                continue
            if dup:
                duplicates += 1
            else:
                applied += 1
            per_item.append(
                {
                    "itemId": o["itemId"],
                    "skillId": skill_id,
                    "duplicate": dup,
                    "pMastery": round(skill_row.p_mastery, 4) if skill_row else None,
                    "nObs": skill_row.n_obs if skill_row else None,
                }
            )
        if unresolved:
            logger.warning(
                json.dumps(
                    {
                        "event": "mastery_intake.unresolved_skill_items",
                        "learnerId": batch["learnerId"],
                        "sessionId": batch["sessionId"],
                        "subject": batch["subject"],
                        "unresolved": unresolved,
                        "hint": "producer sent gradable items without skill ids and the "
                        "subject fallback id is not in the enforce-mode catalogue",
                    }
                )
            )

        result = {
            "applied": applied,
            "duplicateItems": duplicates,
            "unverifiableItems": len(batch["observations"]) - len(gradable),
            "unresolvedSkillItems": unresolved,
            "items": per_item,
            "skillGraphVersion": current_version,
        }
        record = _record(
            db,
            observation_id=observation_id or f"{batch['sessionId']}:{batch['attemptId']}",
            batch=batch,
            raw=raw,
            status="accepted",
            reason_code=None,
            result=result,
            learner_id=batch["learnerId"],
            tenant_id=batch["tenantId"],
        )
        db.commit()
        logger.info(
            json.dumps(
                {
                    "event": "mastery_intake.accepted",
                    "learnerId": batch["learnerId"],
                    "applied": applied,
                    "duplicateItems": duplicates,
                    "unresolvedSkillItems": unresolved,
                    "sessionId": batch["sessionId"],
                }
            )
        )
        return {
            "status": "accepted",
            "intakeId": record.id,
            "applied": applied,
            "duplicateItems": duplicates,
            "unverifiableItems": result["unverifiableItems"],
            "unresolvedSkillItems": unresolved,
            "items": per_item,
        }
    except IntakeRejected as exc:
        db.rollback()
        try:
            row = _record(
                db,
                observation_id=observation_id or f"{batch['sessionId']}:{batch['attemptId']}",
                batch=batch,
                raw=raw,
                status="rejected",
                reason_code=exc.code,
                result={"detail": exc.detail},
                learner_id=batch["learnerId"],
                tenant_id=batch["tenantId"],
            )
            db.commit()
            return {
                "status": "rejected",
                "reasonCode": exc.code,
                "detail": exc.detail,
                "intakeId": row.id,
                "applied": 0,
            }
        except IntegrityError:
            db.rollback()
            return {
                "status": "rejected",
                "reasonCode": exc.code,
                "detail": exc.detail,
                "intakeId": None,
                "applied": 0,
            }
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(MasteryObservationIntake)
            .filter(MasteryObservationIntake.observation_id == observation_id)
            .first()
        )
        return {
            "status": "duplicate",
            "originalStatus": existing.status if existing else None,
            "intakeId": existing.id if existing else None,
            "applied": 0,
        }

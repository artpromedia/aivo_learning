"""F1 — owner-side adjudication and deterministic recompute (migration 0310).

The ONLY sanctioned way for a correction incident to move canonical mastery.
learning-svc (or any other producer) never writes ``learner_skill_mastery``;
it submits ADJUDICATIONS — ``retract`` (the observation must not count) or
``correct`` (the observation's correctness was wrong) — keyed by the
observation's ``event_id`` and the incident key. The owner:

  1. records each adjudication in its own append-only ledger
     (``mastery_observation_adjudications``; idempotent per
     (event_id, incident_key); a second delivery is answered ``duplicate``);
  2. REPLAYS the (learner, skill) observation log from the cold-start prior
     through the same BKT step every live answer takes, honouring every
     adjudication ever recorded for the pair (retracted rows are skipped,
     corrected rows use the corrected correctness), and rewrites the mastery
     row and its retention companion from that replay — a pure function of
     the log, so a restart, a retry or a reordered delivery converges;
  3. writes one recompute ledger row per (learner, skill, incident) with the
     before/after state and the replay counts;
  4. re-folds the brain projection through the existing aggregate path.

Where a valid recomputation is impossible — a ``correct`` adjudication whose
corrected truth is unknown (``correctedCorrect`` null) — the pair is marked
``review_required``: the posterior is left as it is, the uncertainty is
raised explicitly on the row (``uncertainty`` = 1.0) and nothing is invented.

The original ``mastery_observations`` rows are never updated or deleted.
"""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from mastery_svc import config
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.models.tables import (
    LearnerSkillMastery,
    LearnerSkillMasteryRecompute,
    LearnerSkillMemory,
    MasteryObservation,
    MasteryObservationAdjudication,
)
from mastery_svc.services import bkt, memory_store, retention
from mastery_svc.services.aggregate import sync_brain_state_aggregate
from mastery_svc.services.mastery_store import _trend

logger = logging.getLogger("mastery-svc.recompute")

ADJUDICATION_KINDS = ("retract", "correct")
MAX_ADJUDICATIONS_PER_CALL = 500


class AdjudicationRejected(Exception):
    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(code)
        self.code = code
        self.detail = detail


def _snapshot(row: LearnerSkillMastery | None) -> dict[str, Any]:
    if row is None:
        return {}
    return {
        "pMastery": round(row.p_mastery, 6),
        "theta": round(row.theta, 6),
        "nObs": row.n_obs,
        "independentObs": row.independent_obs,
        "supportedObs": row.supported_obs,
        "accessBarrierCount": row.access_barrier_count,
        "uncertainty": row.uncertainty,
        "masteredIndependently": row.mastered_independently,
        "masteredWithSupport": row.mastered_with_support,
        "lastTrend": row.last_trend,
        "modelVersion": row.model_version,
    }


def _validate(body: Any) -> dict[str, Any]:
    if not isinstance(body, dict):
        raise AdjudicationRejected("INVALID_PAYLOAD", "body must be an object")
    incident_key = body.get("incidentKey")
    learner_id = body.get("learnerId")
    if not isinstance(incident_key, str) or not incident_key:
        raise AdjudicationRejected("INVALID_PAYLOAD", "incidentKey required")
    if not isinstance(learner_id, str) or not learner_id:
        raise AdjudicationRejected("INVALID_PAYLOAD", "learnerId required")
    tenant_id = body.get("tenantId")
    if tenant_id is not None and not isinstance(tenant_id, str):
        raise AdjudicationRejected("INVALID_PAYLOAD", "tenantId must be a string")
    items = body.get("adjudications")
    if not isinstance(items, list) or not items:
        raise AdjudicationRejected("INVALID_PAYLOAD", "adjudications[] required")
    if len(items) > MAX_ADJUDICATIONS_PER_CALL:
        raise AdjudicationRejected("ADJUDICATION_LIMIT_EXCEEDED", f"max {MAX_ADJUDICATIONS_PER_CALL}")
    source_service = body.get("sourceService")
    if not isinstance(source_service, str) or not source_service:
        raise AdjudicationRejected("INVALID_PAYLOAD", "sourceService required")
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in items:
        if not isinstance(raw, dict):
            raise AdjudicationRejected("INVALID_PAYLOAD", "adjudication must be an object")
        event_id = raw.get("eventId")
        kind = raw.get("adjudication")
        reason = raw.get("reason")
        actor_id = raw.get("actorId")
        actor_role = raw.get("actorRole")
        if not isinstance(event_id, str) or not event_id:
            raise AdjudicationRejected("INVALID_PAYLOAD", "eventId required")
        if event_id in seen:
            raise AdjudicationRejected("DUPLICATE_ADJUDICATION", event_id)
        seen.add(event_id)
        if kind not in ADJUDICATION_KINDS:
            raise AdjudicationRejected("UNKNOWN_ADJUDICATION", str(kind))
        if not isinstance(reason, str) or not reason.strip():
            raise AdjudicationRejected("INVALID_PAYLOAD", f"reason required for {event_id}")
        if not isinstance(actor_id, str) or not actor_id or not isinstance(actor_role, str) or not actor_role:
            raise AdjudicationRejected("INVALID_PAYLOAD", f"actor required for {event_id}")
        corrected = raw.get("correctedCorrect")
        if corrected is not None and not isinstance(corrected, bool):
            raise AdjudicationRejected("INVALID_PAYLOAD", "correctedCorrect must be boolean or null")
        out.append(
            {
                "eventId": event_id,
                "adjudication": kind,
                "correctedCorrect": corrected,
                "reason": reason.strip(),
                "actorId": actor_id,
                "actorRole": actor_role,
            }
        )
    return {
        "incidentKey": incident_key,
        "learnerId": learner_id,
        "tenantId": tenant_id,
        "sourceService": source_service,
        "adjudications": out,
    }


def _reset_memory(row: LearnerSkillMemory) -> None:
    zero = retention.MemorySnapshot()
    row.retention_status = "unverified"
    row.memory_stability_days = zero.memory_stability_days
    row.forgetting_rate = None
    row.review_interval_days = zero.review_interval_days
    row.next_review_at = zero.next_review_at
    row.review_priority = zero.review_priority
    row.last_independent_retrieval_at = None
    row.last_supported_retrieval_at = None
    row.last_delayed_probe_at = None
    row.last_exposure_at = None
    row.probe_verified_count = 0
    row.probe_lapse_count = 0
    row.verified_since_lapse = 0
    row.computed_at = None


def replay_skill(
    db: Session,
    *,
    learner_id: str,
    skill_id: str,
    incident_key: str,
    tenant_id: str | None,
) -> dict[str, Any]:
    """Deterministically rebuild one (learner, skill) from the observation log
    under every recorded adjudication. Returns the recompute summary; writes
    the mastery row, the memory companion and the recompute ledger row."""
    row = (
        db.query(LearnerSkillMastery)
        .filter(LearnerSkillMastery.learner_id == learner_id, LearnerSkillMastery.skill_id == skill_id)
        .first()
    )
    before = _snapshot(row)
    if row is None:
        return {"skillId": skill_id, "outcome": "unchanged", "reason": "no_mastery_row", "before": {}, "after": {}}

    adjudications = (
        db.query(MasteryObservationAdjudication)
        .filter(
            MasteryObservationAdjudication.learner_id == learner_id,
            MasteryObservationAdjudication.skill_id == skill_id,
        )
        .order_by(MasteryObservationAdjudication.created_at.asc(), MasteryObservationAdjudication.id.asc())
        .all()
    )
    # Latest adjudication per event wins (a later `correct` after a `retract`
    # is a reinstatement with a stated truth; both stay in the ledger).
    by_event: dict[str, MasteryObservationAdjudication] = {}
    for entry in adjudications:
        by_event[entry.event_id] = entry

    unknown_truth = [e for e, a in by_event.items() if a.adjudication == "correct" and a.corrected_correct is None]
    if unknown_truth:
        # Valid recomputation is impossible: preserve the posterior, raise the
        # explicit uncertainty, route to review. Nothing is invented.
        row.uncertainty = 1.0
        row.model_version = config.MODEL_VERSION
        rec = _ledger(
            db,
            tenant_id=tenant_id or row.tenant_id,
            learner_id=learner_id,
            skill_id=skill_id,
            incident_key=incident_key,
            outcome="review_required",
            before=before,
            after=_snapshot(row),
            replayed=0,
            retracted=0,
            corrected=0,
        )
        return {
            "skillId": skill_id,
            "outcome": "review_required",
            "reason": "corrected_truth_unknown",
            "eventIds": unknown_truth,
            "before": before,
            "after": rec.after,
        }

    observations = (
        db.query(MasteryObservation)
        .filter(MasteryObservation.learner_id == learner_id, MasteryObservation.skill_id == skill_id)
        .order_by(MasteryObservation.created_at.asc(), MasteryObservation.id.asc())
        .all()
    )

    params = bkt.BktParams.from_dict(config.params_for_subject(row.subject))
    p = row.p_init if row.p_init else bkt.cold_start_prior(params, 0.0)
    recent: list[float] = [round(p, 4)]
    n_obs = 0
    independent = 0
    supported_n = 0
    barriers = 0
    last_independent_at: datetime | None = None
    last_supported_at: datetime | None = None
    last_evidence_at: datetime | None = None
    replayed = 0
    retracted = 0
    corrected = 0

    memory_row = memory_store.get_memory(db, learner_id, skill_id)
    if memory_row is not None:
        _reset_memory(memory_row)

    for obs in observations:
        adj: MasteryObservationAdjudication | None = by_event.get(obs.event_id) if obs.event_id else None
        if adj is not None and adj.adjudication == "retract":
            retracted += 1
            continue
        correct = bool(obs.correct)
        if adj is not None and adj.adjudication == "correct":
            correct = bool(adj.corrected_correct)
            corrected += 1
        replayed += 1
        now = obs.created_at
        last_evidence_at = now
        supported = bool(obs.supported) or obs.source == "lesson_step_supported"
        if obs.access_barrier:
            barriers += 1
        else:
            p = bkt.bkt_update(p, correct, params)
            recent.append(round(p, 4))
            recent = recent[-config.TREND_WINDOW :]
            n_obs += 1
            if supported:
                supported_n += 1
                if correct:
                    last_supported_at = now
            else:
                independent += 1
                if correct:
                    last_independent_at = now
        # Retention companion: same scheduler transition the live path runs,
        # fed the cumulative tallies at this point of the replay.
        row.p_mastery = p
        row.independent_obs = independent
        row.supported_obs = supported_n
        row.access_barrier_count = barriers
        n_eff = max(1, n_obs or 1)
        row.uncertainty = round(2.0 * ((p * (1.0 - p)) / (n_eff + 1)) ** 0.5, 4)
        req = ObserveRequest(
            learner_id=learner_id,
            tenant_id=tenant_id or row.tenant_id,
            skill_id=skill_id,
            subject=row.subject,
            correct=correct,
            supported=supported,
            access_barrier=bool(obs.access_barrier),
            event_id=obs.event_id,
        )
        memory_store.apply_observation(db, row, req, supported=supported, now=now)

    row.p_mastery = p
    row.theta = bkt.theta_from_p(p)
    row.n_obs = n_obs
    row.independent_obs = independent
    row.supported_obs = supported_n
    row.access_barrier_count = barriers
    row.recent_p = recent
    row.last_trend = _trend(recent)
    row.last_independent_at = last_independent_at
    row.last_supported_at = last_supported_at
    row.last_evidence_at = last_evidence_at
    n_eff = max(1, n_obs or 1)
    row.uncertainty = round(2.0 * ((p * (1.0 - p)) / (n_eff + 1)) ** 0.5, 4)
    threshold = config.MASTERY_P_THRESHOLD
    row.mastered_independently = bool(p >= threshold and independent >= 2 and last_independent_at)
    row.mastered_with_support = bool(p >= threshold and not row.mastered_independently and supported_n >= 1)
    row.model_version = config.MODEL_VERSION
    row.calibration_version = config.CALIBRATION_VERSION

    after = _snapshot(row)
    outcome = "recomputed" if after != before else "unchanged"
    rec = _ledger(
        db,
        tenant_id=tenant_id or row.tenant_id,
        learner_id=learner_id,
        skill_id=skill_id,
        incident_key=incident_key,
        outcome=outcome,
        before=before,
        after=after,
        replayed=replayed,
        retracted=retracted,
        corrected=corrected,
    )
    return {
        "skillId": skill_id,
        "outcome": rec.outcome,
        "before": before,
        "after": after,
        "observationsReplayed": replayed,
        "retracted": retracted,
        "corrected": corrected,
    }


def _ledger(
    db: Session,
    *,
    tenant_id: str | None,
    learner_id: str,
    skill_id: str,
    incident_key: str,
    outcome: str,
    before: dict[str, Any],
    after: dict[str, Any],
    replayed: int,
    retracted: int,
    corrected: int,
) -> LearnerSkillMasteryRecompute:
    existing = (
        db.query(LearnerSkillMasteryRecompute)
        .filter(
            LearnerSkillMasteryRecompute.learner_id == learner_id,
            LearnerSkillMasteryRecompute.skill_id == skill_id,
            LearnerSkillMasteryRecompute.incident_key == incident_key,
        )
        .first()
    )
    if existing is not None:
        # A replay of the same incident converges to the same state; keep the
        # first ledger row's `before` (the pre-incident truth) and refresh the
        # replay result so the row always describes the current log.
        existing.outcome = outcome
        existing.after = after
        existing.observations_replayed = replayed
        existing.retracted = retracted
        existing.corrected = corrected
        existing.model_version = config.MODEL_VERSION
        return existing
    rec = LearnerSkillMasteryRecompute(
        tenant_id=tenant_id,
        learner_id=learner_id,
        skill_id=skill_id,
        incident_key=incident_key,
        outcome=outcome,
        before=before,
        after=after,
        observations_replayed=replayed,
        retracted=retracted,
        corrected=corrected,
        model_version=config.MODEL_VERSION,
    )
    db.add(rec)
    return rec


def apply_adjudications(db: Session, raw: Any) -> dict[str, Any]:
    """Record adjudications for ONE learner, replay every affected (learner,
    skill), re-fold the brain projection. Never raises for a bad body —
    returns a rejected verdict with a closed reason code."""
    try:
        body = _validate(raw)
    except AdjudicationRejected as exc:
        return {"status": "rejected", "reasonCode": exc.code, "detail": exc.detail}

    learner_id = body["learnerId"]
    tenant_id = body["tenantId"]

    # Cross-tenant: the learner's existing mastery rows pin the tenant.
    if tenant_id:
        owned = (
            db.query(LearnerSkillMastery.tenant_id)
            .filter(LearnerSkillMastery.learner_id == learner_id, LearnerSkillMastery.tenant_id.isnot(None))
            .first()
        )
        if owned and owned[0] and str(owned[0]) != str(tenant_id):
            return {"status": "rejected", "reasonCode": "CROSS_TENANT_ID", "detail": "learner belongs to another tenant"}

    recorded = 0
    duplicates = 0
    unknown: list[str] = []
    affected_skills: dict[str, str | None] = {}
    for adj in body["adjudications"]:
        obs = db.query(MasteryObservation).filter(MasteryObservation.event_id == adj["eventId"]).first()
        if obs is None:
            unknown.append(adj["eventId"])
            continue
        if str(obs.learner_id) != str(learner_id):
            return {
                "status": "rejected",
                "reasonCode": "CROSS_LEARNER_EVIDENCE",
                "detail": f"{adj['eventId']} belongs to another learner",
            }
        existing = (
            db.query(MasteryObservationAdjudication)
            .filter(
                MasteryObservationAdjudication.event_id == adj["eventId"],
                MasteryObservationAdjudication.incident_key == body["incidentKey"],
            )
            .first()
        )
        if existing is not None:
            duplicates += 1
        else:
            db.add(
                MasteryObservationAdjudication(
                    tenant_id=tenant_id or obs.tenant_id,
                    learner_id=learner_id,
                    skill_id=obs.skill_id,
                    event_id=adj["eventId"],
                    incident_key=body["incidentKey"],
                    adjudication=adj["adjudication"],
                    corrected_correct=adj["correctedCorrect"],
                    original_correct=bool(obs.correct),
                    reason=adj["reason"],
                    actor_id=adj["actorId"],
                    actor_role=adj["actorRole"],
                    source_service=body["sourceService"],
                )
            )
            recorded += 1
        affected_skills[obs.skill_id] = obs.subject
    try:
        db.flush()
    except IntegrityError:
        # A concurrent delivery of the same incident landed first: converge by
        # treating ours as duplicates and replaying from the ledger as it is.
        db.rollback()
        duplicates += recorded
        recorded = 0

    skills: list[dict[str, Any]] = []
    subjects: set[str] = set()
    for skill_id, subject in affected_skills.items():
        result = replay_skill(
            db, learner_id=learner_id, skill_id=skill_id, incident_key=body["incidentKey"], tenant_id=tenant_id
        )
        skills.append(result)
        if subject:
            subjects.add(subject)
    db.commit()

    for subject in subjects:
        # Brain projection re-fold through the existing aggregate path
        # (best-effort, self-contained; never a second writer of mastery).
        sync_brain_state_aggregate(db, learner_id, subject)

    status = "accepted" if (recorded or duplicates) else "rejected"
    verdict: dict[str, Any] = {
        "status": status,
        "incidentKey": body["incidentKey"],
        "learnerId": learner_id,
        "recorded": recorded,
        "duplicates": duplicates,
        "unknownEventIds": unknown,
        "skills": skills,
        "modelVersion": config.MODEL_VERSION,
    }
    if status == "rejected":
        verdict["reasonCode"] = "UNKNOWN_EVIDENCE"
        verdict["detail"] = "no adjudication named an observation this owner holds"
    logger.info(
        "mastery_recompute.applied learner=%s incident=%s recorded=%s duplicates=%s skills=%s",
        learner_id,
        body["incidentKey"],
        recorded,
        duplicates,
        len(skills),
    )
    return verdict

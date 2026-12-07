"""
Persistence + update logic over the BKT model. Thin layer between the routes and
``bkt.py`` so the routes stay declarative and the update is unit-testable against a
SQLite session.
"""
from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from mastery_svc import config
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.models.tables import LearnerSkillMastery, MasteryObservation
from mastery_svc.services import bkt, dkt, memory_store
from mastery_svc.services.aggregate import sync_brain_state_aggregate
from mastery_svc.services.skill_registry import check_new_skill, reading_component


class UnverifiedReadAloudEvidence(ValueError):
    """Hearing the target text requires a verified comprehension construct."""


def _utcnow() -> datetime:
    """Naive UTC now (matches the tables' DateTime columns)."""
    return datetime.now(UTC).replace(tzinfo=None)


def _trend(recent: list[float]) -> str:
    if not recent or len(recent) < 2:
        return "stable"
    delta = recent[-1] - recent[0]
    if delta > config.TREND_EPS:
        return "rising"
    if delta < -config.TREND_EPS:
        return "declining"
    return "stable"


def get_skill(db: Session, learner_id: str, skill_id: str) -> LearnerSkillMastery | None:
    return (
        db.query(LearnerSkillMastery)
        .filter(
            LearnerSkillMastery.learner_id == learner_id,
            LearnerSkillMastery.skill_id == skill_id,
        )
        .first()
    )


def list_skills(db: Session, learner_id: str, subject: str | None = None) -> list[LearnerSkillMastery]:
    q = db.query(LearnerSkillMastery).filter(LearnerSkillMastery.learner_id == learner_id)
    if subject:
        q = q.filter(LearnerSkillMastery.subject == subject)
    return q.order_by(LearnerSkillMastery.skill_id).all()


def observe(db: Session, req: ObserveRequest) -> tuple[LearnerSkillMastery | None, bool]:
    """Apply one graded answer. Returns (row, duplicate). Idempotent on event_id."""
    # This modality means the assessed text itself was read aloud. Reading
    # instructions aloud, AAC, and scribing a response can still give access
    # to a print decoding task without giving the learner the answer.
    if req.modality == "target_read_aloud" and reading_component(req.skill_id) != "comprehension":
        raise UnverifiedReadAloudEvidence

    if req.event_id:
        seen = (
            db.query(MasteryObservation)
            .filter(MasteryObservation.event_id == req.event_id)
            .first()
        )
        if seen:
            return get_skill(db, req.learner_id, req.skill_id), True

    params = bkt.BktParams.from_dict(config.params_for_subject(req.subject))
    row = get_skill(db, req.learner_id, req.skill_id)

    if row is None:
        # GL-A6-5: a NEW mastery row must name a catalogue skill. Unknown ids
        # log (warn mode) or raise UnknownSkillId (enforce); existing rows are
        # grandfathered so a catalogue retirement never orphans live state.
        check_new_skill(req.skill_id)
        delta = config.DIFFICULTY_PRIOR_DELTA.get((req.difficulty or "").lower(), 0.0)
        p0 = bkt.cold_start_prior(params, delta)
        row = LearnerSkillMastery(
            learner_id=req.learner_id,
            tenant_id=req.tenant_id,
            skill_id=req.skill_id,
            subject=req.subject or "DEFAULT",
            p_mastery=p0,
            theta=bkt.theta_from_p(p0),
            p_init=p0,
            n_obs=0,
            last_trend="stable",
            recent_p=[round(p0, 4)],
            model_version=config.MODEL_VERSION,
        )
        db.add(row)

    # Legacy senders mark supported answers via the source tag only.
    supported = bool(req.supported) or req.source == "lesson_step_supported"
    # Evidence anchors on the sender's timestamp when a trusted internal
    # caller provides one (probes, outbox-delayed delivery, replays); UTC
    # discipline is enforced here so downstream never sees tz-aware values.
    now = memory_store.as_naive_utc(req.observed_at) or _utcnow()
    # GL-A6-4: evidence age is first-class — every observation (including a
    # barrier, which is evidence of CONTACT if not of ability) stamps it.
    row.last_evidence_at = now

    # Phase 4 (ADR 0011): an access-barrier observation is EVIDENCE OF A
    # BARRIER, not of ability — the posterior does not move, the barrier is
    # counted, and the monitor classifies it as access_barrier rather than
    # regression.
    if req.access_barrier:
        row.access_barrier_count = (row.access_barrier_count or 0) + 1
    else:
        p_new = bkt.bkt_update(row.p_mastery, bool(req.correct), params)
        recent = list(row.recent_p or [])
        recent.append(round(p_new, 4))
        recent = recent[-config.TREND_WINDOW:]
        row.p_mastery = p_new
        row.theta = bkt.theta_from_p(p_new)
        row.n_obs = (row.n_obs or 0) + 1
        row.recent_p = recent  # reassign (not mutate) so SQLAlchemy persists it
        row.last_trend = _trend(recent)
        if supported:
            row.supported_obs = (row.supported_obs or 0) + 1
            if req.correct:
                row.last_supported_at = now
        else:
            row.independent_obs = (row.independent_obs or 0) + 1
            if req.correct:
                row.last_independent_at = now

    # Posterior credible width (binomial approximation over observed count).
    n = max(1, row.n_obs or 1)
    p = row.p_mastery
    row.uncertainty = round(2.0 * ((p * (1.0 - p)) / (n + 1)) ** 0.5, 4)
    # Supported mastery and independent mastery stay DISTINCT states.
    threshold = config.MASTERY_P_THRESHOLD
    row.mastered_independently = bool(
        p >= threshold and (row.independent_obs or 0) >= 2 and row.last_independent_at
    )
    row.mastered_with_support = bool(
        p >= threshold and not row.mastered_independently and (row.supported_obs or 0) >= 1
    )
    row.model_version = config.MODEL_VERSION
    row.calibration_version = config.CALIBRATION_VERSION

    # Workstream 3 — one deterministic retention-scheduler transition per
    # observation (same transaction; extends BKT, never touches p_mastery).
    # Barriers are a scheduler no-op by policy.
    memory_store.apply_observation(db, row, req, supported=supported, now=now)

    db.add(
        MasteryObservation(
            learner_id=req.learner_id,
            tenant_id=req.tenant_id,
            skill_id=req.skill_id,
            subject=req.subject,
            correct=bool(req.correct),
            difficulty=req.difficulty,
            latency_ms=req.latency_ms,
            source=req.source,
            supported=supported,
            support_level=req.support_level,
            prompt_level=req.prompt_level,
            hints_used=req.hints_used,
            modality=req.modality,
            input_mode=req.input_mode,
            access_barrier=bool(req.access_barrier),
            event_id=req.event_id,
            model_version=config.MODEL_VERSION,
            # Event time, not arrival time — keeps the append-only history
            # (the DKT/retention replay substrate) in true evidence order.
            created_at=now,
        )
    )
    db.commit()
    db.refresh(row)

    # P1 — DKT refine: when the subject is dkt-backed, the model is loaded, and the learner has
    # enough history, replace the BKT posterior with the LSTM's prediction (BKT remains the committed
    # baseline + cold-start fallback). Dark-launch computes but does not serve. Runs BEFORE the
    # aggregate so brain_states reflects the served model.
    _maybe_apply_dkt(db, row, req)

    # P2 — keep brain_states.mastery_levels a fresh per-subject aggregate of the per-skill rows
    # (best-effort; no-op when brain_states is absent). This is what makes the brain improve every
    # session instead of lagging until the next recommendation cycle.
    sync_brain_state_aggregate(db, req.learner_id, row.subject)
    return row, False


def _maybe_apply_dkt(db: Session, row: LearnerSkillMastery, req: ObserveRequest) -> None:
    if config.model_backend_for_subject(row.subject) != "dkt":
        return
    # The cross-skill DKT checkpoint takes the learner's whole history. Use
    # the directly measured BKT state for these components until a checkpoint
    # is qualified with separate decoding and comprehension evidence.
    if reading_component(req.skill_id) is not None:
        return
    if not dkt.service.is_loaded() or (row.n_obs or 0) < config.DKT_MIN_OBS:
        return  # cold-start / not loaded → keep BKT
    # GL-A6-6: runtime scorecard gate — a checkpoint may only shape learner
    # state when a PASSED model_scorecards row matches its (version, digest).
    if dkt.service.scorecard_gate_enabled() and not dkt.service.verify_scorecard(db):
        return  # refused loudly inside; BKT keeps serving
    history = [
        (o.skill_id, bool(o.correct))
        for o in db.query(MasteryObservation)
        .filter(MasteryObservation.learner_id == req.learner_id)
        .order_by(MasteryObservation.created_at)
        .all()
    ]
    pred = dkt.service.predict(history, req.skill_id)
    if pred is None or config.dkt_dark_launch():
        return  # unknown skill, or dark-launch (compute but don't serve)

    recent = list(row.recent_p or [])
    if recent:
        recent[-1] = pred.p
    else:
        recent = [pred.p]
    row.p_mastery = pred.p
    row.theta = pred.theta
    row.model_version = pred.model_version
    # DKT-served state carries its artifact identity (GL-A6-6): for a neural
    # checkpoint the artifact digest IS the calibration identity.
    if pred.artifact_digest:
        row.calibration_version = pred.artifact_digest
    row.recent_p = recent
    row.last_trend = _trend(recent)
    db.commit()
    db.refresh(row)


def next_skill(db: Session, learner_id: str, subject: str) -> LearnerSkillMastery | None:
    """Lowest-mastery skill in the subject — the recommended thing to work on next."""
    return (
        db.query(LearnerSkillMastery)
        .filter(
            LearnerSkillMastery.learner_id == learner_id,
            LearnerSkillMastery.subject == subject,
        )
        .order_by(LearnerSkillMastery.p_mastery.asc())
        .first()
    )

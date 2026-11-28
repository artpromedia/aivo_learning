"""
Per-subject aggregate of the per-skill model (P2).

`learner_skill_mastery` is the canonical store; `brain_states.mastery_levels` stays a
DERIVED per-subject aggregate (mean p of the subject's skills) so every existing reader keeps
working — but now it is refreshed EVERY session instead of only at clone/recommendation time,
which is what fixes the audit's "brain snapshot lags" gap. When the aggregate crosses a mastery
band a `mastery_threshold` snapshot is written for the brain's version history.

The pure helpers (`mean_p_by_subject`, `mastery_band`) are unit-tested; the brain-state update is
a best-effort command to brain-svc's inbox (brain-svc is the only brain_states writer), never an
error on the hot path.
"""
from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from mastery_svc.models.tables import LearnerSkillMastery

httpx: Any
try:
    import httpx as _httpx
    httpx = _httpx
except ImportError:  # pragma: no cover — optional in ML-only environments without HTTP deps
    httpx = None

logger = logging.getLogger("mastery-svc.aggregate")
BRAIN_SVC_URL = os.environ.get("BRAIN_SVC_URL", "http://localhost:3002")
INTERNAL_SERVICE_TOKEN = os.environ.get("INTERNAL_SERVICE_TOKEN", "")

# Canonical bands — identical thresholds to @aivo/scoring masteryLevelFromScore.
_BANDS = [(0.15, "not_started"), (0.40, "emerging"), (0.65, "approaching"), (0.90, "on_grade_level")]


def mastery_band(score: float) -> str:
    for threshold, name in _BANDS:
        if score < threshold:
            return name
    return "stretching"


def mean_p_by_subject(rows: list[tuple[str, float]]) -> dict[str, float]:
    """rows = [(subject, p_mastery), …] → {subject: mean p rounded to 4dp}."""
    sums: dict[str, float] = {}
    counts: dict[str, int] = {}
    for subject, p in rows:
        sums[subject] = sums.get(subject, 0.0) + float(p)
        counts[subject] = counts.get(subject, 0) + 1
    return {s: round(sums[s] / counts[s], 4) for s in sums}


def subject_mean(db: Session, learner_id: str, subject: str) -> float | None:
    rows = (
        db.query(LearnerSkillMastery.p_mastery)
        .filter(LearnerSkillMastery.learner_id == learner_id, LearnerSkillMastery.subject == subject)
        .all()
    )
    if not rows:
        return None
    return round(sum(float(r[0]) for r in rows) / len(rows), 4)


def sync_brain_state_aggregate(db: Session, learner_id: str, subject: str) -> dict | None:
    """Ask brain-svc (the single brain_states writer, J4.2) to re-project the subject from the
    canonical per-skill rows; brain-svc reads the mean itself and writes the band-crossing
    snapshot. Best-effort: any failure returns None and the caller's committed skill update
    is unaffected."""
    try:
        mean = subject_mean(db, learner_id, subject)
        if mean is None:
            return None
        tenant_id = (
            db.query(LearnerSkillMastery.tenant_id)
            .filter(
                LearnerSkillMastery.learner_id == learner_id,
                LearnerSkillMastery.tenant_id.isnot(None),
            )
            .limit(1)
            .scalar()
        )
    except Exception:
        db.rollback()
        return None
    if not tenant_id or not INTERNAL_SERVICE_TOKEN or httpx is None:
        logger.warning(
            json.dumps({
                "event": "mastery.brain_aggregate_skipped",
                "learnerId": learner_id,
                "reason": "no_tenant" if not tenant_id else ("no_httpx" if httpx is None else "no_service_token"),
            })
        )
        return None
    command = {
        "commandType": "brain.mastery_aggregate.sync",
        "idempotencyKey": f"mastery-aggregate:{learner_id}:{subject}:{uuid.uuid4().hex}",
        "tenantId": str(tenant_id),
        "learnerId": learner_id,
        "sourceService": "mastery-svc",
        "observedAt": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "payload": {"subjectKey": subject},
    }
    try:
        res = httpx.post(
            f"{BRAIN_SVC_URL.rstrip('/')}/api/brain/inbox/commands",
            json=command,
            headers={"x-service-token": INTERNAL_SERVICE_TOKEN},
            timeout=3.0,
        )
    except httpx.HTTPError as exc:
        logger.warning(
            json.dumps({"event": "mastery.brain_aggregate_failed", "learnerId": learner_id,
                        "error": exc.__class__.__name__})
        )
        return None
    if res.status_code != 200:
        logger.warning(
            json.dumps({"event": "mastery.brain_aggregate_refused", "learnerId": learner_id,
                        "status": res.status_code})
        )
        return None
    result = (res.json() or {}).get("result") or {}
    return {"subject": subject, "mean": mean, "band_crossed": bool(result.get("bandCrossed"))}

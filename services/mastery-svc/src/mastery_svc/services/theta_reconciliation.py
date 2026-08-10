"""Baseline-θ ↔ BKT-θ reconciliation (Workstream A6, GL-A6-7).

The baseline writes per-subject anchor rows (``skill_id = baseline:<subject>``,
model_version ``baseline-v2``) and the BKT accumulates per-skill state on the
same scale — but nothing ever compared them, so a learner whose live model
drifted far from their measured placement was invisible.

This module is the canonical reconciliation: per subject, the baseline
anchor θ vs the observation-weighted mean of the live BKT skill θs, the
drift between them classified in logit units, and BOTH sides' versions
carried together (anchor model version + BKT model/calibration versions +
the reconciliation rule's own version) so any historical report is
interpretable. Honest absence states — a subject with no anchor or no BKT
evidence says so instead of reporting a fabricated drift of 0.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from mastery_svc import config
from mastery_svc.models.tables import LearnerSkillMastery

# Bump on ANY change to the aggregation or classification rule.
RECONCILIATION_VERSION = "theta-reconcile/1.0.0"

BASELINE_ANCHOR_PREFIX = "baseline:"

# Drift bands in logit units (θ scale): within half a logit the two
# estimates agree for placement purposes; beyond 1.5 logits the live model
# and the measured placement disagree by more than a delivery level.
ALIGNED_MAX = 0.5
DRIFTED_MAX = 1.5


def classify_drift(drift: float) -> str:
    magnitude = abs(drift)
    if magnitude <= ALIGNED_MAX:
        return "aligned"
    if magnitude <= DRIFTED_MAX:
        return "drifted"
    return "diverged"


def reconcile_learner_thetas(db: Session, learner_id: str) -> dict[str, Any]:
    """Per-subject reconciliation report for one learner."""
    rows = (
        db.query(LearnerSkillMastery)
        .filter(LearnerSkillMastery.learner_id == learner_id)
        .all()
    )
    anchors: dict[str, LearnerSkillMastery] = {}
    live: dict[str, list[LearnerSkillMastery]] = {}
    for row in rows:
        if row.skill_id.startswith(BASELINE_ANCHOR_PREFIX):
            anchors[row.subject] = row
        else:
            live.setdefault(row.subject, []).append(row)

    subjects: list[dict[str, Any]] = []
    for subject in sorted(set(anchors) | set(live)):
        anchor = anchors.get(subject)
        skills = live.get(subject, [])
        observed = [r for r in skills if (r.n_obs or 0) > 0]
        entry: dict[str, Any] = {
            "subject": subject,
            "anchorTheta": round(anchor.theta, 4) if anchor else None,
            "anchorModelVersion": anchor.model_version if anchor else None,
            "bktSkillCount": len(observed),
            "bktObservationCount": sum(r.n_obs or 0 for r in observed),
        }
        if anchor is None:
            entry["state"] = "no-baseline-anchor"
        elif not observed:
            entry["state"] = "no-bkt-evidence"
        else:
            # Observation-weighted mean: a skill with 20 answers anchors the
            # subject estimate more than one with a single answer.
            total = sum(r.n_obs or 0 for r in observed)
            weighted = sum(r.theta * (r.n_obs or 0) for r in observed) / total
            drift = weighted - anchor.theta
            entry["bktTheta"] = round(weighted, 4)
            entry["drift"] = round(drift, 4)
            entry["state"] = classify_drift(drift)
        subjects.append(entry)

    return {
        "learnerId": learner_id,
        "reconciliationVersion": RECONCILIATION_VERSION,
        "bktModelVersion": config.MODEL_VERSION,
        "bktCalibrationVersion": config.CALIBRATION_VERSION,
        "driftBands": {"alignedMax": ALIGNED_MAX, "driftedMax": DRIFTED_MAX},
        "subjects": subjects,
    }

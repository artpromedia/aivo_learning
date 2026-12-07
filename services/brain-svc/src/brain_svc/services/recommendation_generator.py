"""Automatic recommendation generation.

Observes learner-evidence sources and emits structured `brain_recommendations`
rows for the parent inbox to act on. Each generator function is independent
and idempotent against the most recent signal — if the same evidence has
already produced a PENDING recommendation we skip emitting a duplicate.

Evidence sources:
  - causal_analyses (regression detection)
  - assessment_attempts (rebaseline triggers, mastery deltas)
  - brain_states.mastery_levels (delta vs latest snapshot → tutor suggestion)
  - iep_goals (status met → iep_goal_met; stale → iep_refresh)
  - in-force IEP/504 accommodations vs brain_states.active_accommodations
    (missing accommodation → accommodation_add)
  - brain_insights from teachers/therapists (curriculum_shift / path_adjustment)

Each emitted recommendation has a normalized payload:
  {
    targetTable, targetField, currentValue, proposedValue,
    reason, evidence, confidence, sourceSignals, requiresParentApproval
  }
"""
from __future__ import annotations

import json
import uuid
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.models.database import bind_tenant
from brain_svc.services.calendar_resolution import is_term_school_day, resolve_effective_calendar


def _utcnow() -> datetime:
    """Naive UTC now — drop-in for the deprecated ``datetime.utcnow()``."""
    return datetime.now(UTC).replace(tzinfo=None)


def _json(value: Any) -> Any:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return value
    return value


def _existing_pending_types(db: Session, learner_id: str) -> set[str]:
    rows = db.execute(
        text(
            "SELECT type, payload FROM brain_recommendations "
            "WHERE learner_id = :lid AND status = 'PENDING'"
        ),
        {"lid": learner_id},
    ).mappings().all()
    keys: set[str] = set()
    for r in rows:
        payload = _json(r.get("payload")) or {}
        # Dedup by (type, domain/accommodation/tutor/subject) so we don't
        # spam the parent inbox with the same recommendation each run.
        key = r["type"]
        if isinstance(payload, dict):
            for k in ("domain", "accommodation", "tutor", "subject", "level"):
                v = payload.get(k)
                if v:
                    key = f"{key}:{k}={v}"
                    break
        keys.add(key)
    return keys


def _insert(
    db: Session,
    *,
    learner_id: str,
    tenant_id: str,
    rec_type: str,
    title: str,
    description: str,
    payload: dict,
    evidence: dict | None = None,
    source_signals: list | None = None,
    confidence: float | None = None,
) -> str:
    rec_id = str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO brain_recommendations
                (id, tenant_id, learner_id, type, status, title, description,
                 payload, evidence, source_signals, confidence, created_at)
                VALUES (:id, :tid, :lid, :type, 'PENDING', :title, :desc,
                        :payload, :evidence, :signals, :conf, :now)"""
        ),
        {
            "id": rec_id,
            "tid": tenant_id,
            "lid": learner_id,
            "type": rec_type,
            "title": title,
            "desc": description,
            "payload": json.dumps(payload),
            "evidence": json.dumps(evidence or {}),
            "signals": json.dumps(source_signals or []),
            "conf": confidence,
            "now": _utcnow(),
        },
    )
    return rec_id


def _dedup_key(rec_type: str, payload: dict) -> str:
    for k in ("domain", "accommodation", "tutor", "subject", "level"):
        v = payload.get(k)
        if v:
            return f"{rec_type}:{k}={v}"
    return rec_type


def _regression_recommendations(
    db: Session, learner_id: str, tenant_id: str, existing: set[str]
) -> list[str]:
    rows = db.execute(
        text(
            """SELECT id, domain, mastery_drop, previous_mastery, current_mastery,
                      hypothesis, confidence, detected_at
                 FROM causal_analyses
                WHERE learner_id = :lid AND status = 'DETECTED'
                ORDER BY detected_at DESC LIMIT 10"""
        ),
        {"lid": learner_id},
    ).mappings().all()

    created: list[str] = []
    for r in rows:
        payload = {
            "targetTable": "brain_states",
            "targetField": "mastery_levels",
            "domain": r["domain"],
            "currentValue": r["current_mastery"],
            "proposedValue": r["previous_mastery"],
            "reason": r.get("hypothesis") or "Detected mastery regression",
            "requiresParentApproval": True,
        }
        if _dedup_key("regression_alert", payload) in existing:
            continue
        rec_id = _insert(
            db,
            learner_id=learner_id,
            tenant_id=tenant_id,
            rec_type="regression_alert",
            title=f"Mastery drop detected in {r['domain']}",
            description=(
                f"Mastery in {r['domain']} fell from {r['previous_mastery']:.1f} "
                f"to {r['current_mastery']:.1f} (-{r['mastery_drop']:.1f})."
            ),
            payload=payload,
            evidence={"causalAnalysisId": str(r["id"]), "detectedAt": r["detected_at"].isoformat()},
            source_signals=["causal_analyses"],
            confidence=r.get("confidence"),
        )
        created.append(rec_id)
        existing.add(_dedup_key("regression_alert", payload))
    return created


def _accommodation_gap_recommendations(
    db: Session, learner_id: str, tenant_id: str, existing: set[str]
) -> list[str]:
    brain = db.execute(
        text(
            "SELECT active_accommodations FROM brain_states "
            "WHERE learner_id = :lid AND tenant_id = :tid ORDER BY version DESC LIMIT 1"
        ),
        {"lid": learner_id, "tid": tenant_id},
    ).mappings().first()
    if not brain:
        return []

    active = _json(brain.get("active_accommodations")) or []
    if not isinstance(active, list):
        return []
    active_set = {str(a).strip().lower() for a in active}
    accommodations = _canonical_accommodations(db, learner_id, tenant_id, _utcnow().date())

    created: list[str] = []
    for accommodation in accommodations:
        name = accommodation["name"].strip()
        if not name or name.lower() in active_set:
            continue
        plan_label = "IEP" if accommodation["plan_type"] == "iep" else "Section 504 plan"
        payload = {
            "targetTable": "brain_states",
            "targetField": "active_accommodations",
            "accommodation": name,
            "currentValue": None,
            "proposedValue": name,
            "reason": f"Accommodation on the active {plan_label} is missing from current supports",
            "requiresParentApproval": True,
        }
        if _dedup_key("accommodation_add", payload) in existing:
            continue
        rec_id = _insert(
            db,
            learner_id=learner_id,
            tenant_id=tenant_id,
            rec_type="accommodation_add",
            title=f"Add accommodation: {name}",
            description=f"This accommodation is on your child's {plan_label} and needs a support review.",
            payload=payload,
            evidence={"planId": str(accommodation["plan_id"]), "versionId": str(accommodation["version_id"])},
            source_signals=["sped_accommodations"],
            confidence=0.9,
        )
        created.append(rec_id)
        existing.add(_dedup_key("accommodation_add", payload))
    return created


def _canonical_accommodations(db: Session, learner_id: str, tenant_id: str, as_of: date):
    """Read the version in force per plan type. A scheduled amendment leaves
    the previously activated version in force until the change takes effect.
    """
    return db.execute(text("""
        WITH versions AS (
            SELECT v.id, v.plan_id, p.plan_type, v.version_number, v.activated_at,
                   p.lifecycle_state, v.state, v.effective_start, v.effective_end,
                   (p.lifecycle_state NOT IN ('archived', 'superseded')
                    AND v.state = 'active'
                    AND (p.active_version_id = v.id OR p.active_version_id IS NULL)) AS head
            FROM sped_iep_plans p
            JOIN sped_iep_versions v
              ON v.plan_id = p.id AND v.learner_id = p.learner_id AND v.tenant_id = p.tenant_id
            WHERE p.tenant_id = :tid AND p.learner_id = :lid
              AND p.plan_type IN ('iep', 'section_504')
        ), in_force AS (
            SELECT DISTINCT ON (plan_type) id, plan_id, plan_type
            FROM versions v
            WHERE (v.effective_start IS NULL OR v.effective_start <= :as_of)
              AND (v.effective_end IS NULL OR v.effective_end >= :as_of)
              AND (v.head OR (
                  v.state = 'superseded' AND v.lifecycle_state <> 'archived'
                  AND EXISTS (
                      SELECT 1 FROM versions scheduled
                      WHERE scheduled.plan_type = v.plan_type AND scheduled.head
                        AND scheduled.effective_start > :as_of
                        AND scheduled.activated_at > v.activated_at
                  )
              ))
            ORDER BY plan_type, head DESC, activated_at DESC NULLS LAST, version_number DESC, id
        )
        SELECT a.id, a.name, a.plan_id, a.version_id, v.plan_type
        FROM in_force v
        JOIN sped_accommodations a ON a.plan_id = v.plan_id AND a.version_id = v.id
        WHERE a.tenant_id = :tid AND a.learner_id = :lid
        ORDER BY v.plan_type, a.created_at, a.id
    """), {"lid": learner_id, "tid": tenant_id, "as_of": as_of}).mappings().all()


def _short_recheck_reason(calendar: dict, last_session: date, today: date) -> str | None:
    if last_session >= today:
        return None
    for interval in calendar.get("breaks", []):
        if interval.get("kind") == "summer" and (
            last_session <= date.fromisoformat(interval["start_date"])
            and date.fromisoformat(interval["end_date"]) < today
        ):
            return "after_summer_break"

    day = last_session + timedelta(days=1)
    school_days = 0
    while day < today and school_days <= 21:
        school_days += is_term_school_day(calendar, day)
        day += timedelta(days=1)
    return "after_21_school_days" if school_days > 21 else None


def _last_session_recheck(db: Session, learner_id: str, tenant_id: str, today: date):
    last = db.execute(text("""
        SELECT max(completed_at) FROM lesson_sessions
        WHERE tenant_id = :tid AND learner_id = :lid AND status = 'COMPLETED'
          AND completed_at < :today
    """), {"lid": learner_id, "tid": tenant_id, "today": today}).scalar()
    if last is None:
        return None
    calendar = resolve_effective_calendar(db, learner_id)
    reason = _short_recheck_reason(calendar, last.date(), today) if calendar else None
    return {"reason": reason, "lastSessionAt": last.isoformat()} if reason else None


_REVIEW_FIELDS = {
    "communication": {"speechOptional", "fluencySupport", "speechIntelligibilitySupport"},
    "access": {"confirmBeforeSubmit"},
    "sensory": {"photosensitive", "lowStimulation", "tactileOutput"},
    "energy": {"fatigueSensitive"},
}


def collect_support_review_candidates(db: Session, learner_id: str, tenant_id: str) -> dict | None:
    """Read candidates for the v2 owner to review, with no profile mutation.

    Compare newer governed observations with the persisted revision. Academic
    evidence is subject-keyed and must come from a measured baseline. Return
    its reference for review rather than treating a source value as placement.
    """
    bind_tenant(db, tenant_id)
    params = {"lid": learner_id, "tid": tenant_id}
    learner = db.execute(text("""
        SELECT support_profile, support_profile_version, support_profile_updated_at
        FROM learners WHERE tenant_id = :tid AND id = :lid
    """), params).mappings().one_or_none()
    if learner is None:
        return None

    profile = learner["support_profile"] or {}
    changes = []
    if profile:
        evidence = db.execute(text("""
            SELECT DISTINCT ON (axis, field) id, axis, field, value, source
            FROM learner_support_evidence
            WHERE tenant_id = :tid AND learner_id = :lid AND recorded_at > :last_update
            ORDER BY axis, field, recorded_at DESC, id DESC
        """), {**params, "last_update": learner["support_profile_updated_at"]}).mappings()
        for row in evidence:
            axis, field = row["axis"], row["field"]
            value = row["value"]
            section = profile.get(axis)
            current = section.get(field) if isinstance(section, dict) else None
            if axis == "academic" and row["source"] == "baseline" and isinstance(value, dict):
                if value != current:
                    changes.append({"axis": axis, "subject": field, "evidenceId": str(row["id"])})
            elif (
                field in _REVIEW_FIELDS.get(axis, ())
                and row["source"] in {"iep", "care_team"}
                # Suggested additions only. Continuing or removing a governed
                # accommodation requires its own plan decision.
                and value is True
                and current is not True
            ):
                changes.append({"axis": axis, "field": field, "proposedValue": True, "evidenceId": str(row["id"])})

    return {
        "learnerId": learner_id,
        "tenantId": tenant_id,
        "profileRevision": learner["support_profile_version"],
        "requiresParentApproval": True,
        "changes": changes,
        "activePlanAccommodations": [
            {
                "accommodationId": str(row["id"]),
                "planType": row["plan_type"],
                "planId": str(row["plan_id"]),
                "versionId": str(row["version_id"]),
            }
            for row in _canonical_accommodations(db, learner_id, tenant_id, _utcnow().date())
        ],
        "shortRecheck": _last_session_recheck(db, learner_id, tenant_id, _utcnow().date()),
    }


def _rebaseline_recommendations(
    db: Session, learner_id: str, tenant_id: str, existing: set[str]
) -> list[str]:
    # Suggest rebaseline if the most recent COMPLETED discovery is older than
    # 180 days AND the brain has been parent-approved (not still pending).
    baseline = db.execute(
        text(
            """SELECT created_at FROM assessment_attempts
                WHERE learner_id = :lid AND type = 'discovery_adventure'
                  AND status = 'COMPLETED'
                ORDER BY created_at DESC LIMIT 1"""
        ),
        {"lid": learner_id},
    ).mappings().first()
    brain = db.execute(
        text(
            "SELECT approval_status FROM brain_states "
            "WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"
        ),
        {"lid": learner_id},
    ).mappings().first()
    if not brain:
        return []
    if brain.get("approval_status") != "approved":
        return []
    if "rebaseline" in existing:
        return []
    recheck = _last_session_recheck(db, learner_id, tenant_id, _utcnow().date())
    if recheck:
        title = "A short check-in after time away"
        description = "A short check-in can help confirm which learning supports still fit."
        evidence = recheck
        source_signals = ["lesson_sessions", "school_calendars"]
    else:
        if not baseline:
            return []
        age = _utcnow() - baseline["created_at"]
        if age < timedelta(days=180):
            return []
        title = "Time for a fresh baseline assessment"
        description = f"It's been {age.days} days since the last baseline."
        evidence = {"lastBaselineAt": baseline["created_at"].isoformat(), "ageDays": age.days}
        source_signals = ["assessment_attempts"]
    payload = {
        "targetTable": "assessment_attempts",
        "targetField": "type",
        "currentValue": None,
        "proposedValue": "short_recheck" if recheck else "rebaseline",
        "reason": description,
        "requiresParentApproval": True,
    }
    rec_id = _insert(
        db,
        learner_id=learner_id,
        tenant_id=tenant_id,
        rec_type="rebaseline",
        title=title,
        description=description,
        payload=payload,
        evidence=evidence,
        source_signals=source_signals,
        confidence=0.7,
    )
    existing.add("rebaseline")
    return [rec_id]


def _iep_goal_recommendations(
    db: Session, learner_id: str, tenant_id: str, existing: set[str]
) -> list[str]:
    rows = db.execute(
        text(
            """SELECT id, goal_area, description, status, progress_percent
                FROM iep_goals
                WHERE learner_id = :lid"""
        ),
        {"lid": learner_id},
    ).mappings().all()
    created: list[str] = []
    for g in rows:
        if g.get("status") == "active" and (g.get("progress_percent") or 0) >= 95:
            payload = {
                "targetTable": "iep_goals",
                "targetField": "status",
                "domain": g.get("goal_area"),
                "currentValue": g.get("status"),
                "proposedValue": "met",
                "iepGoalId": str(g["id"]),
                "reason": "Goal at 95%+ progress",
                "requiresParentApproval": True,
            }
            if _dedup_key("iep_goal_met", payload) in existing:
                continue
            rec_id = _insert(
                db,
                learner_id=learner_id,
                tenant_id=tenant_id,
                rec_type="iep_goal_met",
                title=f"Goal met: {g.get('goal_area')}",
                description=(g.get("description") or "")[:200],
                payload=payload,
                evidence={"iepGoalId": str(g["id"]), "progress": g.get("progress_percent")},
                source_signals=["iep_goals"],
                confidence=0.85,
            )
            created.append(rec_id)
            existing.add(_dedup_key("iep_goal_met", payload))
    return created


def _profile_recommendations_v2_enabled() -> bool:
    """Mirror of routes/brain.py — v2 defaults ON when unset."""
    import os

    raw = os.environ.get("AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2", "")
    if not raw.strip():
        return True
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def generate_for_learner(db: Session, learner_id: str) -> dict:
    """Run every generator for a single learner. Returns a summary.

    ADR 0011 §5 — ONE recommendation system of record. When the v2 loop is
    enabled (the production default), this legacy generator STOPS minting
    brain_recommendations rows: regression/rebaseline/plateau detection is
    owned by the Main Brain monitor (recommendation-svc), IEP-affecting
    proposals flow through the Living IEP lifecycle (ADR 0010), and open
    legacy rows were migrated by db migration 0177. brain_upgrade
    (master-template propagation consent) is a separate workflow and is
    unaffected.
    """
    if _profile_recommendations_v2_enabled():
        return {
            "learnerId": learner_id,
            "created": [],
            "count": 0,
            "delegated": "profile_recommendations_v2",
        }
    tenant = db.execute(
        text("SELECT tenant_id FROM learners WHERE id = :lid"),
        {"lid": learner_id},
    ).first()
    if not tenant:
        return {"learnerId": learner_id, "skipped": "learner_not_found", "created": []}
    tenant_id = str(tenant[0])

    existing = _existing_pending_types(db, learner_id)
    created: list[str] = []
    generators: Iterable = (
        _regression_recommendations,
        _accommodation_gap_recommendations,
        _rebaseline_recommendations,
        _iep_goal_recommendations,
    )
    for gen in generators:
        try:
            created.extend(gen(db, learner_id, tenant_id, existing))
        except Exception as exc:
            db.rollback()
            return {"learnerId": learner_id, "created": created, "error": str(exc)}

    db.commit()
    return {"learnerId": learner_id, "created": created, "count": len(created)}

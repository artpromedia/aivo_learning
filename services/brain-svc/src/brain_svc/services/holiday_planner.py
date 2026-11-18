"""Deterministic holiday-learning planner (syllabus-sync WS10).

PURE policy — no LLM, no clock reads, no I/O: the same inputs always produce
the same plan, so every rule is unit-testable and the recommendation is
explainable from its inputs alone. The pacing route gathers real inputs
(break dates, closing-term objectives, mastery evidence, approved LMS items)
and calls :func:`build_holiday_plan_days`; family-svc persists the result
only after explicit parent approval.

Policy rules encoded here (each pinned by tests/test_holiday_planner.py):
  * rest/offline days keep kind "rest"/"offline" and carry NO activities;
  * candidates are ordered lms_due (provider-sourced, read-only) →
    upcoming-unit prerequisites → unmastered required objectives →
    maintenance — never "every unfinished objective becomes work";
  * per-day minutes are clamped to the age workload policy (a parent asking
    for more gets the cap plus a plain-language workload warning);
  * at most two activities per day (one at low frustration tolerance),
    alternating subjects across days, exclude-subjects honored;
  * next-grade (summer-bridge) previews appear ONLY when the parent opted in;
  * everything beyond a day's first activity is optional;
  * rationale strings are plain language without diagnostic claims;
  * a replan never stacks missed work onto one day — remaining unfinished
    items are redistributed across the remaining available days under the
    same caps, and completed/skipped items are preserved byte-identical.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from brain_svc.services.pacing_engine import normalize_grade

HOLIDAY_PLANNER_POLICY_VERSION = "holiday-planner/1"

#: Age-appropriate daily workload caps (minutes) by grade band. Unparseable
#: grades get the most protective cap — never a guessed higher one.
_CAP_YOUNG = 20  # ages <= 8 / grades K-3
_CAP_UPPER_ELEMENTARY = 30  # grades 4-5
_CAP_MIDDLE = 40  # grades 6-8
_CAP_HIGH = 50  # grades 9-12

#: A single activity block never exceeds this many focused minutes.
_ACTIVITY_BLOCK_MINUTES = 15
#: Below this remaining budget a second activity is not worth starting.
_MIN_ACTIVITY_MINUTES = 10
#: Review depth guard: at most this many unmastered-objective candidates per
#: subject — a break plan is targeted practice, not a remediation backlog.
_MAX_REVIEW_PER_SUBJECT = 3

_WEEKDAY_NAMES = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

_MASTERED_OUTCOMES = frozenset({"mastered_independent", "mastered_with_support"})


def workload_cap_for_grade(grade_level: Any) -> int:
    """The policy cap (minutes/day) for a learner's grade."""
    g = normalize_grade(grade_level if grade_level is None else str(grade_level))
    if g is None or g == "K":
        return _CAP_YOUNG
    n = int(g)
    if n <= 3:
        return _CAP_YOUNG
    if n <= 5:
        return _CAP_UPPER_ELEMENTARY
    if n <= 8:
        return _CAP_MIDDLE
    return _CAP_HIGH


def clamp_max_minutes(requested: Any, grade_level: Any) -> tuple[int, dict | None]:
    """Clamp the parent's requested daily minutes to the age policy.

    Returns ``(clamped_minutes, workload_warning | None)`` — the warning is
    plain language and only present when the request exceeded the cap.
    """
    cap = workload_cap_for_grade(grade_level)
    try:
        req = int(requested)
    except (TypeError, ValueError):
        req = cap
    if req <= 0:
        req = cap
    if req > cap:
        return cap, {
            "reason": (
                f"You asked for {req} minutes a day; for this age we keep break "
                f"learning to {cap} minutes, so the plan uses {cap}."
            )
        }
    return req, None


def _canon(subject: Any) -> str:
    return str(subject or "").strip().lower().replace(" ", "_")


def _weekday_name(iso_day: str) -> str:
    return _WEEKDAY_NAMES[date.fromisoformat(iso_day).weekday()]


def _day_matches(iso_day: str, tokens: list[Any] | None) -> bool:
    """True when ``iso_day`` is named by ``tokens`` — either as the exact ISO
    date or as a lowercase weekday name ("saturday")."""
    if not tokens:
        return False
    wd = _weekday_name(iso_day)
    for t in tokens:
        s = str(t or "").strip().lower()
        if s in (iso_day, wd):
            return True
    return False


def _date_range(start: str, end: str) -> list[str]:
    d0 = date.fromisoformat(start)
    d1 = date.fromisoformat(end)
    out: list[str] = []
    cur = d0
    while cur <= d1:
        out.append(cur.isoformat())
        cur = cur + timedelta(days=1)
    return out


def _objective_is_mastered(objective: dict) -> bool:
    """An objective counts as mastered only on explicit mastered_* evidence."""
    for ev in objective.get("masteryEvidence") or []:
        if str(ev.get("outcome") or "") in _MASTERED_OUTCOMES:
            return True
    return False


HOLIDAY_SELECTION_BASES = (
    "teacher_syllabus",
    "skill_graph",
    "unmastered_review",
    "lms_due",
    "maintenance",
)


def _mk_candidate(
    *,
    source_kind: str,
    selection_basis: str,
    subject: str,
    activity_type: str,
    label: str,
    why: str,
    objective_id: str | None = None,
    objective_text: str = "",
    unit_id: str | None = None,
    version_id: str | None = None,
    standard_codes: list | None = None,
    source_item_id: str | None = None,
    priority: int = 0,
) -> dict:
    return {
        "source_kind": source_kind,
        "selection_basis": selection_basis,
        "subject": subject,
        "activity_type": activity_type,
        "label": label,
        "why": why,
        "objective_id": objective_id,
        "objective_text": objective_text,
        "unit_id": unit_id,
        "version_id": version_id,
        "standard_codes": list(standard_codes or []),
        "source_item_id": source_item_id,
        "priority": priority,
    }


def _build_candidates(inputs: dict) -> list[dict]:
    """Ordered activity candidates: lms_due → upcoming_unit → review →
    (opted-in next-grade previews) → maintenance. Excluded subjects are
    dropped; emphasized subjects lead within each class."""
    priorities = inputs.get("subject_priorities") or {}
    exclude = {_canon(s) for s in priorities.get("exclude") or []}
    emphasize = [_canon(s) for s in priorities.get("emphasize") or []]

    candidates: list[dict] = []

    lms_items = sorted(
        inputs.get("approved_lms_items_due") or [],
        key=lambda it: (str(it.get("dueAt") or ""), str(it.get("sourceItemId") or ""), str(it.get("title") or "")),
    )
    for it in lms_items:
        candidates.append(
            _mk_candidate(
                source_kind="lms_due",
                selection_basis="lms_due",
                subject=_canon(it.get("subject")) or "class_assignment",
                activity_type="practice",
                label=str(it.get("title") or "Assigned classwork"),
                why="Classwork from school that comes due during the break.",
                source_item_id=it.get("sourceItemId"),
                priority=300,
            )
        )

    for pre in inputs.get("upcoming_unit_prerequisites") or []:
        pre_source = str(pre.get("source") or "teacher_syllabus")
        if pre_source == "skill_graph":
            pre_basis = "skill_graph"
            pre_why = "A first look at what comes next in this subject's skill path."
        else:
            pre_basis = "teacher_syllabus"
            pre_why = "A head start on what the class works on next."
        candidates.append(
            _mk_candidate(
                source_kind="upcoming_unit",
                selection_basis=pre_basis,
                subject=_canon(pre.get("subject")),
                activity_type="preview",
                label=str(pre.get("text") or "Getting ready for the next unit"),
                why=pre_why,
                objective_id=pre.get("objectiveId"),
                objective_text=str(pre.get("text") or ""),
                unit_id=pre.get("unitId"),
                version_id=pre.get("versionId"),
                standard_codes=pre.get("standardCodes"),
                priority=200,
            )
        )

    review_per_subject: dict[str, int] = {}
    for obj in inputs.get("unmastered_objectives") or []:
        if _objective_is_mastered(obj):
            continue
        subj = _canon(obj.get("subject"))
        taken = review_per_subject.get(subj, 0)
        if taken >= _MAX_REVIEW_PER_SUBJECT:
            # Targeted practice, not a backlog: extra unfinished objectives
            # stay with the classroom plan instead of filling the break.
            continue
        review_per_subject[subj] = taken + 1
        candidates.append(
            _mk_candidate(
                source_kind="unmastered_objective",
                selection_basis="unmastered_review",
                subject=subj,
                activity_type="review",
                label=str(obj.get("text") or "A skill to revisit"),
                why="A little more practice here helps this skill feel stronger.",
                objective_id=obj.get("objectiveId"),
                objective_text=str(obj.get("text") or ""),
                unit_id=obj.get("unitId"),
                version_id=obj.get("versionId"),
                standard_codes=obj.get("standardCodes"),
                priority=100,
            )
        )

    if inputs.get("summer_bridge_opt_in") is True:
        for nx in inputs.get("next_grade_previews") or []:
            # BX08: previews built from the resolver's break target sit one
            # step ahead of the CHILD's own level (not "next year" by
            # default), so their copy says what they are — the class's next
            # unit (teacher syllabus) or what comes next in the skill path.
            preview_source = str(nx.get("source") or "")
            if preview_source == "teacher_syllabus":
                preview_basis = "teacher_syllabus"
                why = "A head start on what the class works on next — you chose to include these."
            elif preview_source:
                preview_basis = "skill_graph"
                why = "An early look at what comes next — you chose to include these."
            else:
                preview_basis = "teacher_syllabus" if nx.get("versionId") else "skill_graph"
                why = "An early look at next year's ideas — you chose to include these."
            candidates.append(
                _mk_candidate(
                    source_kind="upcoming_unit",
                    selection_basis=preview_basis,
                    subject=_canon(nx.get("subject")),
                    activity_type="preview",
                    label=str(nx.get("text") or "A peek at what comes next"),
                    why=why,
                    objective_id=nx.get("objectiveId"),
                    objective_text=str(nx.get("text") or ""),
                    unit_id=nx.get("unitId"),
                    version_id=nx.get("versionId"),
                    standard_codes=nx.get("standardCodes"),
                    priority=50,
                )
            )

    # Maintenance keeps momentum on subjects with no pending work above.
    seen_subjects = [c["subject"] for c in candidates]
    maintenance_subjects = [s for s in emphasize if s not in exclude] or [
        s for s in dict.fromkeys(seen_subjects) if s
    ]
    for subj in dict.fromkeys(maintenance_subjects):
        candidates.append(
            _mk_candidate(
                source_kind="maintenance",
                selection_basis="maintenance",
                subject=subj,
                activity_type="game",
                label=f"Keep {subj.replace('_', ' ')} skills fresh",
                why="A quick, playful practice to keep skills fresh over the break.",
                priority=10,
            )
        )

    filtered = [c for c in candidates if c["subject"] not in exclude]
    # Emphasized subjects lead within each priority class; the sort is stable
    # so the class order above is otherwise preserved (deterministic).
    filtered.sort(
        key=lambda c: (
            -c["priority"],
            0 if c["subject"] in emphasize else 1,
        )
    )
    return filtered


def _day_kind(iso_day: str, inputs: dict) -> str:
    if _day_matches(iso_day, inputs.get("offline_days")):
        return "offline"
    if _day_matches(iso_day, inputs.get("rest_days")):
        return "rest"
    available = inputs.get("available_days") or []
    if available and not _day_matches(iso_day, available):
        return "rest"
    return "activity"


def _max_activities_per_day(inputs: dict) -> int:
    return 1 if str(inputs.get("frustration_tolerance") or "").lower() == "low" else 2


def _activity_from_candidate(candidate: dict, *, day: str, index: int, minutes: int, optional: bool) -> dict:
    return {
        "id": f"{candidate['source_kind']}|{day}|{index}",
        "subject": candidate["subject"],
        "activityType": candidate["activity_type"],
        "minutes": minutes,
        "objectiveId": candidate["objective_id"],
        "objectiveText": candidate["objective_text"],
        "unitId": candidate["unit_id"],
        "versionId": candidate["version_id"],
        "standardCodes": candidate["standard_codes"],
        "sourceItemId": candidate["source_item_id"],
        "whySelected": candidate["why"],
        "selectionBasis": candidate["selection_basis"],
        "adaptationExpected": "AIVO adjusts how each activity is presented as your child works.",
        "optional": optional,
        "status": "planned",
        "priority": candidate["priority"],
        "sourceRef": {"kind": candidate["source_kind"], "label": candidate["label"]},
    }


def _pick_next(queue: list[dict], avoid_subject: str | None) -> dict | None:
    """Pop the next candidate, preferring a subject different from
    ``avoid_subject`` so subjects alternate across days/slots."""
    if not queue:
        return None
    if avoid_subject:
        for i, cand in enumerate(queue):
            if cand["subject"] != avoid_subject:
                return queue.pop(i)
    return queue.pop(0)


def _provenance_inputs(inputs: dict) -> list[str]:
    names = ["break_dates", "availability_preferences", "age_workload_policy"]
    if inputs.get("approved_lms_items_due"):
        names.append("approved_lms_items_due")
    if inputs.get("upcoming_unit_prerequisites"):
        names.append("upcoming_unit_prerequisites")
    if inputs.get("unmastered_objectives"):
        names.append("closing_term_unmastered_objectives")
    if inputs.get("subject_priorities"):
        names.append("subject_priorities")
    if inputs.get("summer_bridge_opt_in") is True:
        names.append("summer_bridge_opt_in")
        if inputs.get("next_grade_previews"):
            names.append("next_grade_previews")
    if inputs.get("break_targets"):
        names.append("break_targets")
    for note in inputs.get("provenance_notes") or []:
        names.append(str(note))
    return names


def build_holiday_plan_days(inputs: dict) -> dict:
    """Build the recommended day/activity structure for a break.

    ``inputs`` (all optional except break_dates):
      break_dates {start, end, timezone}, available_days, rest_days,
      offline_days, preferred_time_windows, max_minutes_per_day,
      subject_priorities {emphasize, exclude, focus}, unmastered_objectives,
      upcoming_unit_prerequisites, approved_lms_items_due, grade_level,
      summer_bridge_opt_in, next_grade_previews, frustration_tolerance,
      provenance_notes, break_targets.

    ``next_grade_previews`` entries (BX08, built by the recommend route from
    the resolver's break target at ``next_delivery_band``): ``{subject,
    text, objectiveId, unitId, versionId, standardCodes, previewBand,
    deliveryLevel, source}`` — used ONLY when ``summer_bridge_opt_in``.
    ``break_targets`` is provenance only (the planner never reads it).

    Returns ``{days, totals, workload_warning, provenance_inputs}``.
    """
    br = inputs.get("break_dates") or {}
    day_list = _date_range(str(br.get("start")), str(br.get("end")))
    cap, warning = clamp_max_minutes(inputs.get("max_minutes_per_day"), inputs.get("grade_level"))
    max_per_day = _max_activities_per_day(inputs)
    queue = _build_candidates(inputs)

    days: list[dict] = []
    prev_day_subject: str | None = None
    for iso_day in day_list:
        kind = _day_kind(iso_day, inputs)
        if kind != "activity":
            days.append({"date": iso_day, "kind": kind, "activities": []})
            continue
        activities: list[dict] = []
        remaining = cap
        day_first_subject: str | None = None
        while len(activities) < max_per_day and remaining >= _MIN_ACTIVITY_MINUTES:
            avoid = day_first_subject if activities else prev_day_subject
            cand = _pick_next(queue, avoid)
            if cand is None:
                break
            minutes = min(_ACTIVITY_BLOCK_MINUTES, remaining)
            activities.append(
                _activity_from_candidate(
                    cand,
                    day=iso_day,
                    index=len(activities),
                    minutes=minutes,
                    optional=len(activities) > 0,
                )
            )
            remaining -= minutes
            if day_first_subject is None:
                day_first_subject = cand["subject"]
        if activities:
            prev_day_subject = day_first_subject
            days.append({"date": iso_day, "kind": "activity", "activities": activities})
        else:
            # An available day with nothing left to place is honestly a rest
            # day — never an empty "activity" shell.
            days.append({"date": iso_day, "kind": "rest", "activities": []})

    return {
        "days": days,
        "totals": _totals(days),
        "workload_warning": warning,
        "provenance_inputs": _provenance_inputs(inputs),
    }


def _totals(days: list[dict]) -> dict:
    planned = 0
    active = 0
    rest = 0
    for d in days:
        if d["kind"] == "activity":
            active += 1
            planned += sum(int(a.get("minutes") or 0) for a in d["activities"])
        else:
            # Offline days count as rest in the totals — both are no-work days.
            rest += 1
    return {"plannedMinutes": planned, "activeDays": active, "restDays": rest}


_FINISHED_STATUSES = frozenset({"completed", "skipped"})


def replan_holiday_plan_days(existing_days: list[dict], inputs: dict) -> dict:
    """Redistribute the remaining unfinished work from ``replan_from`` on.

    Days before ``inputs['replan_from']`` are preserved with their finished
    (completed/skipped) activities byte-identical; their unfinished
    activities join the remaining pool. Days on/after the pivot are rebuilt:
    finished activities stay pinned to their original dates untouched, and
    the unfinished pool is spread across the remaining activity days under
    the same per-day caps — a missed day never stacks onto one day.
    """
    pivot = str(inputs.get("replan_from") or "")
    cap, warning = clamp_max_minutes(inputs.get("max_minutes_per_day"), inputs.get("grade_level"))
    max_per_day = _max_activities_per_day(inputs)

    past_days: list[dict] = []
    pool: list[dict] = []
    pinned: dict[str, list[dict]] = {}
    future_dates: list[str] = []
    for d in existing_days:
        d_date = str(d.get("date"))
        acts = list(d.get("activities") or [])
        if d_date < pivot:
            kept = [a for a in acts if str(a.get("status")) in _FINISHED_STATUSES]
            pool.extend(a for a in acts if str(a.get("status")) not in _FINISHED_STATUSES)
            kind = d.get("kind")
            if kind == "activity" and not kept:
                kind = "rest"
            past_days.append({"date": d_date, "kind": kind, "activities": kept})
        else:
            future_dates.append(d_date)
            pinned[d_date] = [a for a in acts if str(a.get("status")) in _FINISHED_STATUSES]
            pool.extend(a for a in acts if str(a.get("status")) not in _FINISHED_STATUSES)

    rebuilt: list[dict] = []
    prev_day_subject: str | None = None
    for iso_day in future_dates:
        kind = _day_kind(iso_day, inputs)
        activities = list(pinned.get(iso_day) or [])
        if kind != "activity":
            # A finished activity on a now-rest day is history — it stays.
            rebuilt.append({"date": iso_day, "kind": kind if not activities else "activity", "activities": activities})
            continue
        remaining = cap - sum(int(a.get("minutes") or 0) for a in activities)
        day_first_subject: str | None = next(
            (str(a.get("subject")) for a in activities), None
        )
        while len(activities) < max_per_day and remaining >= _MIN_ACTIVITY_MINUTES and pool:
            avoid = day_first_subject if activities else prev_day_subject
            nxt = None
            if avoid:
                for i, a in enumerate(pool):
                    if str(a.get("subject")) != avoid:
                        nxt = pool.pop(i)
                        break
            if nxt is None:
                nxt = pool.pop(0)
            moved = dict(nxt)
            moved["minutes"] = min(int(nxt.get("minutes") or _ACTIVITY_BLOCK_MINUTES), remaining)
            moved["status"] = "planned"
            moved["optional"] = len(activities) > 0
            activities.append(moved)
            remaining -= int(moved["minutes"])
            if day_first_subject is None:
                day_first_subject = str(moved.get("subject"))
        if activities:
            prev_day_subject = day_first_subject
            rebuilt.append({"date": iso_day, "kind": "activity", "activities": activities})
        else:
            rebuilt.append({"date": iso_day, "kind": "rest", "activities": []})

    # Whatever still doesn't fit is let go — a calm replan drops work rather
    # than overloading any single day.
    days = past_days + rebuilt
    return {
        "days": days,
        "totals": _totals(days),
        "workload_warning": warning,
        "provenance_inputs": _provenance_inputs(inputs),
    }

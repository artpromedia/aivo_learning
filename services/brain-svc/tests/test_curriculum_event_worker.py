"""Publication→pacing worker + hierarchical calendar policy (Slice 5, offline).

Pure-function coverage for the WS9 event contract (what dead-letters vs.
what applies) and the WS8 calendar precedence pick; route-shape coverage
for the internal ingest endpoint's auth + dead-letter behavior. The SQL
effects run for real in test_pacing_curriculum_sync_realdb.py.

Run with:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_curriculum_event_worker.py -v
"""
from __future__ import annotations

import asyncio

import pytest
from fastapi import HTTPException

from brain_svc.services.calendar_resolution import (
    CALENDAR_SCOPE_PRECEDENCE,
    select_effective_calendar,
)
from brain_svc.services.curriculum_event_worker import (
    SUPPORTED_EVENT_TYPES,
    validate_curriculum_event,
)

# ---------------------------------------------------------------------------
# WS9 — event validation: what can never succeed must dead-letter (400).
# ---------------------------------------------------------------------------

VALID_PUBLISHED = {
    "assignmentId": "a1",
    "curriculumVersionId": "v1",
    "tenantId": "t1",
    "scopeType": "CLASSROOM",
    "scopeId": "c1",
    "subject": "math",
    "effectiveFrom": "2026-09-01",
    "authorityLevel": "school",
}


def test_supported_event_types_are_exactly_the_publication_outbox_types():
    assert {
        "curriculum.assignment.published",
        "curriculum.assignment.scheduled",
        "curriculum.assignment.superseded",
        "curriculum.assignment.ended",
    } == SUPPORTED_EVENT_TYPES


def test_valid_published_and_scheduled_payloads_pass():
    assert validate_curriculum_event("curriculum.assignment.published", VALID_PUBLISHED) == []
    assert validate_curriculum_event("curriculum.assignment.scheduled", VALID_PUBLISHED) == []


def test_unknown_event_type_is_a_permanent_failure():
    problems = validate_curriculum_event("holiday.plan.approved", VALID_PUBLISHED)
    assert problems and "unsupported eventType" in problems[0]


def test_missing_event_type_and_payload_are_permanent_failures():
    assert validate_curriculum_event(None, VALID_PUBLISHED) == ["eventType is required"]
    assert validate_curriculum_event("curriculum.assignment.published", None) == [
        "payload must be an object"
    ]


def test_pin_events_require_version_scope_and_subject():
    problems = validate_curriculum_event(
        "curriculum.assignment.published", {"assignmentId": "a1"}
    )
    joined = "\n".join(problems)
    assert "curriculumVersionId" in joined
    assert "scopeType" in joined
    assert "scopeId" in joined
    assert "subject" in joined


def test_invalid_scope_type_is_rejected():
    bad = {**VALID_PUBLISHED, "scopeType": "COLOR_GROUP"}
    problems = validate_curriculum_event("curriculum.assignment.published", bad)
    assert any("scopeType" in p for p in problems)


def test_superseded_and_ended_need_only_the_assignment_pin():
    # The pin IS the guard — no scope fan-out, so no scope requirements.
    assert validate_curriculum_event(
        "curriculum.assignment.superseded", {"assignmentId": "a1"}
    ) == []
    assert validate_curriculum_event(
        "curriculum.assignment.ended", {"assignmentId": "a1"}
    ) == []
    assert validate_curriculum_event("curriculum.assignment.ended", {}) == [
        "payload.assignmentId is required"
    ]


# ---------------------------------------------------------------------------
# WS8 — calendar precedence: most specific scope wins outright.
# ---------------------------------------------------------------------------


def _cal(scope: str, cal_id: str) -> dict:
    return {"id": cal_id, "scope_type": scope, "scope_id": "x", "timezone": "America/Chicago"}


def test_precedence_order_is_learner_classroom_school_district():
    assert CALENDAR_SCOPE_PRECEDENCE == ("LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT")


def test_learner_calendar_shields_from_every_wider_scope():
    rows = [_cal("DISTRICT", "d"), _cal("SCHOOL", "s"), _cal("CLASSROOM", "c"), _cal("LEARNER", "l")]
    assert select_effective_calendar(rows)["id"] == "l"


def test_classroom_beats_school_and_district():
    rows = [_cal("DISTRICT", "d"), _cal("SCHOOL", "s"), _cal("CLASSROOM", "c")]
    assert select_effective_calendar(rows)["id"] == "c"


def test_district_calendar_applies_when_nothing_more_specific_exists():
    assert select_effective_calendar([_cal("DISTRICT", "d")])["id"] == "d"
    assert select_effective_calendar([]) is None
    assert select_effective_calendar(None) is None


def test_newest_row_wins_within_one_scope():
    # SQL orders created_at DESC; the pure pick must take the FIRST match.
    rows = [_cal("DISTRICT", "newer"), _cal("DISTRICT", "older")]
    assert select_effective_calendar(rows)["id"] == "newer"


def test_rows_without_scope_type_are_legacy_learner_calendars():
    rows = [{"id": "legacy", "timezone": "America/New_York"}, _cal("DISTRICT", "d")]
    assert select_effective_calendar(rows)["id"] == "legacy"


# ---------------------------------------------------------------------------
# Ingest route: service-only auth, dead-letter contract.
# ---------------------------------------------------------------------------


class _Auth:
    def __init__(self, role: str):
        self.role = role
        self.sub = "u1"
        self.tenant_id = None


class _NeverDB:
    """The route must reject before ANY store access on auth/validation."""

    def execute(self, *a, **k):  # pragma: no cover - reaching this is the bug
        raise AssertionError("store must not be touched")

    def rollback(self):
        return None


def _ingest(role: str, event_type, payload, key="k1"):
    from brain_svc.routes.pacing import CurriculumEventEnvelope, ingest_curriculum_event

    return asyncio.run(
        ingest_curriculum_event(
            CurriculumEventEnvelope(eventType=event_type, payload=payload),
            db=_NeverDB(),
            auth=_Auth(role),
            x_idempotency_key=key,
        )
    )


def test_ingest_refuses_non_service_callers():
    # Even an admin JWT is not the outbox — the route is internal-only.
    for role in ("PARENT", "TEACHER", "DISTRICT_ADMIN", "PLATFORM_ADMIN", "admin"):
        with pytest.raises(HTTPException) as exc:
            _ingest(role, "curriculum.assignment.published", VALID_PUBLISHED)
        assert exc.value.status_code == 403


def test_ingest_dead_letters_invalid_payloads_with_400():
    with pytest.raises(HTTPException) as exc:
        _ingest("service", "some.other.event", VALID_PUBLISHED)
    assert exc.value.status_code == 400
    assert "problems" in exc.value.detail

    with pytest.raises(HTTPException) as exc:
        _ingest("service", "curriculum.assignment.published", {"assignmentId": ""})
    assert exc.value.status_code == 400

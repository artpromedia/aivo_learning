"""BX08 item 1/3/5 (brain-lifecycle) — offline tests.

Pure pacing-refresh policy (plan start, deterministic catalogue scope),
the internal ``pacing.refresh.requested`` route's gates, the repair kill
switch, and the holiday recommend route's break-target previews (the
resolver is monkeypatched with the contract §B.1 ``breakTarget`` shape, so
these pin the ROUTE's behaviour independent of the resolver build).

Run: ``cd services/brain-svc && python3 -m pytest tests/test_bx08_lifecycle_refresh.py -q``
"""

from __future__ import annotations

import asyncio

import pytest
from fastapi import HTTPException

from brain_svc.services.pacing_engine import build_pacing_weeks
from brain_svc.services.pacing_refresh import (
    REFRESH_REASONS,
    SCOPE_SOURCE_JURISDICTION_CATALOGUE,
    compute_relay,
    instruction_weeks_by_term,
    plan_start_for,
    prior_term_unit_weeks,
    refresh_learner_pacing,
    repair_enabled,
    repair_interval_seconds,
    run_pacing_repair_loop,
    scope_from_catalogue_units,
    unit_weeks_before_term,
)

TERMS = [
    {"term_number": 1, "title": "Fall", "start_date": "2026-08-17", "end_date": "2026-12-18"},
    {"term_number": 2, "title": "Spring", "start_date": "2027-01-04", "end_date": "2027-05-28"},
]
BREAKS = [
    {"kind": "break", "name": "Winter break", "start_date": "2026-12-21", "end_date": "2027-01-01"},
    {"kind": "summer", "name": "Summer", "start_date": "2027-06-01", "end_date": "2027-08-14"},
]


# ---------------------------------------------------------------------------
# Pure policy
# ---------------------------------------------------------------------------
def test_reasons_are_the_contract_vocabulary():
    assert REFRESH_REASONS == (
        "calendar_published",
        "calendar_imported",
        "calendar_saved",
        "curriculum_published",
        "classroom_joined",
        "learning_period_created",
        "repair",
        "manual",
    )


def test_plan_start_is_the_term_containing_today():
    assert plan_start_for(TERMS, "2026-10-26") == ("2026-08-17", None)
    assert plan_start_for(TERMS, "2027-03-01") == ("2027-01-04", None)


def test_plan_start_between_terms_is_the_next_term():
    # Winter break: the next term starts the plan (never a guessed date).
    assert plan_start_for(TERMS, "2026-12-28") == ("2027-01-04", None)
    # Before the year starts: the first term.
    assert plan_start_for(TERMS, "2026-07-01") == ("2026-08-17", None)


def test_plan_start_refuses_an_ended_calendar_and_a_termless_one():
    assert plan_start_for(TERMS, "2027-07-01") == (None, "calendar_ended")
    assert plan_start_for([], "2026-10-26") == (None, "no_calendar_terms")


def test_instruction_weeks_skip_break_weeks():
    per_term = instruction_weeks_by_term("2026-08-17", TERMS, BREAKS)
    # Aug 17 - Dec 18 is 18 weeks; the Dec 21 week is the winter break.
    assert per_term[0] == (1, 18)
    # Jan 4 - May 28 is 21 weeks (the May 24 week ends May 30).
    assert per_term[1][0] == 2 and per_term[1][1] == 21


def test_catalogue_scope_spreads_units_over_the_year_and_labels_terms():
    units = [
        {"title": f"Unit {i}", "topics": [f"topic {i}"], "standards": [f"4.NF.A.{i}"]}
        for i in range(1, 5)
    ]
    scope = scope_from_catalogue_units(
        units,
        subject="math",
        grade_band="4",
        plan_start="2026-08-17",
        terms=TERMS,
        breaks=BREAKS,
    )
    assert scope is not None
    assert scope["source"] == SCOPE_SOURCE_JURISDICTION_CATALOGUE
    flat = [u for t in scope["terms"] for u in t["units"]]
    # 39 instruction weeks // 4 units = 9 weeks each.
    assert {u["duration_weeks"] for u in flat} == {9}
    assert flat[0]["learning_objectives"] == ["topic 1"]
    assert flat[0]["standards_addressed"] == ["4.NF.A.1"]
    # Units 1-2 start in term 1 (weeks 0, 9), units 3-4 in term 2 (18, 27).
    assert [(t["term_number"], len(t["units"])) for t in scope["terms"]] == [(1, 2), (2, 2)]


TWO_TERM_SCOPE = {
    "terms": [
        {
            "term_number": 1,
            "units": [
                {"title": "Place value", "duration_weeks": 3},
                {"title": "Multiply and divide", "duration_weeks": 2},
            ],
        },
        {"term_number": 2, "units": [{"title": "Fractions", "duration_weeks": 4}]},
    ]
}


def test_a_plan_laid_at_term_twos_start_begins_with_term_twos_first_unit():
    # IX03 journey (b): a plan laid during the winter break starts at Term
    # 2's first day — on Term 2's first unit, never replaying Term 1's.
    prior = prior_term_unit_weeks(TWO_TERM_SCOPE, TERMS, "2027-01-04")
    assert prior == 5
    weeks = build_pacing_weeks(TWO_TERM_SCOPE, BREAKS, "2027-01-04", skip_unit_weeks=prior)
    first = weeks[0]
    assert (first["week_start"], first["kind"], first["term_number"], first["unit_title"]) == (
        "2027-01-04",
        "instruction",
        2,
        "Fractions",
    )
    assert [w["unit_title"] for w in weeks if w["kind"] == "instruction"] == ["Fractions"] * 4


def test_only_a_later_terms_first_day_skips_earlier_terms():
    assert prior_term_unit_weeks(TWO_TERM_SCOPE, TERMS, "2026-08-17") == 0  # Term 1's start
    assert prior_term_unit_weeks(TWO_TERM_SCOPE, TERMS, "2027-01-11") == 0  # starts no term
    assert prior_term_unit_weeks(TWO_TERM_SCOPE, [], "2027-01-04") == 0
    assert prior_term_unit_weeks(TWO_TERM_SCOPE, TERMS, None) == 0
    unnumbered = [{**t, "term_number": None} for t in TERMS]
    assert prior_term_unit_weeks(TWO_TERM_SCOPE, unnumbered, "2027-01-04") == 0
    # A whole-year syllabus filed under term 1 does not describe these
    # terms: it is laid whole, never skipped to nothing.
    whole_year = {"terms": [{"term_number": 1, "units": [{"title": "All", "duration_weeks": 30}]}]}
    assert prior_term_unit_weeks(whole_year, TERMS, "2027-01-04") == 0


QUARTERS = [
    {"term_number": 1, "start_date": "2026-08-17", "end_date": "2026-10-23"},
    {"term_number": 2, "start_date": "2026-10-26", "end_date": "2026-12-18"},
    {"term_number": 3, "start_date": "2027-01-04", "end_date": "2027-03-19"},
    {"term_number": 4, "start_date": "2027-03-22", "end_date": "2027-05-28"},
]


def test_a_syllabus_that_ran_out_is_never_replayed_as_the_class_work():
    # A fall syllabus (Q1 + Q2 units) on a four-quarter calendar: at Q3's
    # start nothing of it is left — all skipped, so the plan reports no
    # instruction weeks instead of serving Q1's unit as the class's.
    fall = {
        "terms": [
            {"term_number": 1, "units": [{"title": "Q1 unit", "duration_weeks": 2}]},
            {"term_number": 2, "units": [{"title": "Q2 unit", "duration_weeks": 2}]},
        ]
    }
    assert prior_term_unit_weeks(fall, QUARTERS, "2026-10-26") == 2
    assert prior_term_unit_weeks(fall, QUARTERS, "2027-01-04") == 4
    weeks = build_pacing_weeks(fall, [], "2027-01-04", skip_unit_weeks=4)
    assert not [w for w in weeks if w["kind"] == "instruction"]
    # Filed under one later term only: that term ran out too.
    spring = {"terms": [{"term_number": 2, "units": [{"title": "Q2 unit", "duration_weeks": 2}]}]}
    assert unit_weeks_before_term(spring, 3) == 2
    # Filed under term 1 alone (an unnumbered whole-year syllabus): whole.
    whole_year = {"terms": [{"term_number": 1, "units": [{"title": "All", "duration_weeks": 30}]}]}
    assert unit_weeks_before_term(whole_year, 3) == 0
    assert unit_weeks_before_term(fall, None) == 0


class _PreservedWeeksDB:
    """compute_relay's reads: the plan's elapsed weeks, and its first
    stored instruction week (``laid``, the term the plan was laid from)."""

    def __init__(self, preserved, laid=None):
        self.preserved = preserved
        self.laid = laid

    def execute(self, stmt, params=None):
        if "kind = 'instruction'" in str(stmt):
            return _Result([self.laid] if self.laid else [])
        return _Result(self.preserved)


def test_a_relay_skips_earlier_terms_and_re_anchors_a_plan_with_no_elapsed_week():
    # Laid during the break for a Term 2 that has since moved a week earlier.
    plan = {"id": "p1", "plan_start": "2027-01-11"}
    moved = [TERMS[0], {**TERMS[1], "start_date": "2027-01-04"}]
    relay = compute_relay(
        _PreservedWeeksDB([]),
        plan=plan,
        scope=TWO_TERM_SCOPE,
        breaks=BREAKS,
        on_date="2026-12-23",
        terms=moved,
        anchor_start="2027-01-04",
    )
    assert relay["reanchored"] is True and relay["planStart"] == "2027-01-04"
    assert relay["priorUnitWeeks"] == 5
    first = relay["newWeeks"][0]
    assert (first["week_start"], first["term_number"], first["unit_title"]) == (
        "2027-01-04",
        2,
        "Fractions",
    )
    # With elapsed weeks the plan keeps its start; the earlier-term skip
    # still applies on top of what was consumed.
    on_term_two = {"id": "p2", "plan_start": "2027-01-04"}
    elapsed = [{"week_index": 0, "week_end": "2027-01-10", "kind": "instruction"}]
    relay = compute_relay(
        _PreservedWeeksDB(elapsed, laid={"week_index": 0, "term_number": 2}),
        plan=on_term_two,
        scope=TWO_TERM_SCOPE,
        breaks=BREAKS,
        on_date="2027-01-12",
        terms=TERMS,
        anchor_start="2027-01-04",
    )
    assert relay["reanchored"] is False and relay["planStart"] == "2027-01-04"
    assert (relay["priorUnitWeeks"], relay["consumed"]) == (5, 1)
    assert [w["unit_title"] for w in relay["newWeeks"] if w["kind"] == "instruction"] == [
        "Fractions"
    ] * 3


def test_a_relay_keeps_the_term_its_plan_was_laid_from_when_the_term_start_moves():
    # Laid from Term 2 on an LMS calendar (Term 2 Mon Jan 4), one week of
    # Fractions taught; the school calendar it then yields to starts Term 2
    # on Tue Jan 5. The plan's own first week says Term 2: Term 1's units
    # are never re-laid in the middle of Term 2.
    plan = {"id": "p1", "plan_start": "2027-01-04"}
    school_terms = [TERMS[0], {**TERMS[1], "start_date": "2027-01-05"}]
    elapsed = [{"week_index": 0, "week_end": "2027-01-10", "kind": "instruction"}]
    relay = compute_relay(
        _PreservedWeeksDB(elapsed, laid={"week_index": 0, "term_number": 2}),
        plan=plan,
        scope=TWO_TERM_SCOPE,
        breaks=BREAKS,
        on_date="2027-01-12",
        terms=school_terms,
        anchor_start="2027-01-05",
    )
    assert (relay["priorUnitWeeks"], relay["consumed"], relay["reanchored"]) == (5, 1, False)
    first = relay["newWeeks"][0]
    assert (first["week_start"], first["term_number"], first["unit_title"]) == (
        "2027-01-11",
        2,
        "Fractions",
    )


def test_a_relay_keeps_a_plan_that_was_laid_whole_whole():
    # A generated plan (an uploaded syllabus numbered from 1 in the
    # document) started on Term 2's first day was laid whole: its re-lay
    # never drops the first units because the start is a term start.
    plan = {"id": "p1", "plan_start": "2027-01-04"}
    relay = compute_relay(
        _PreservedWeeksDB([], laid={"week_index": 0, "term_number": 1}),
        plan=plan,
        scope=TWO_TERM_SCOPE,
        breaks=BREAKS,
        on_date="2026-12-23",
        terms=TERMS,
    )
    assert relay["priorUnitWeeks"] == 0
    assert relay["newWeeks"][0]["unit_title"] == "Place value"
    # No stored instruction week to go by: the calendar's term decides.
    relay = compute_relay(
        _PreservedWeeksDB([]),
        plan=plan,
        scope=TWO_TERM_SCOPE,
        breaks=BREAKS,
        on_date="2026-12-23",
        terms=TERMS,
    )
    assert relay["priorUnitWeeks"] == 5


def test_catalogue_scope_is_none_without_units():
    assert (
        scope_from_catalogue_units(
            [], subject="math", grade_band="4", plan_start="2026-08-17", terms=TERMS, breaks=[]
        )
        is None
    )


# ---------------------------------------------------------------------------
# Refresh guards (fake store — must write NOTHING for these learners)
# ---------------------------------------------------------------------------
class _Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)

    def scalar(self):
        return None


class _GuardDB:
    def __init__(self, learner):
        self.learner = learner
        self.sql: list[str] = []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        self.sql.append(sql)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner] if self.learner else [])
        return _Result([])


def _writes(db: _GuardDB) -> list[str]:
    return [s for s in db.sql if s.lstrip().upper().startswith(("INSERT", "UPDATE", "DELETE"))]


def test_homeschool_learner_is_never_touched():
    db = _GuardDB({"id": "L1", "tenant_id": "t1", "schooling_mode": "homeschool"})
    out = asyncio.run(refresh_learner_pacing(db, "L1", reason="repair"))
    assert out["skipped"] == [{"subject": None, "reason": "not_school_bound"}]
    assert out["created"] == [] and out["relaid"] == []
    assert _writes(db) == []


def test_school_learner_without_calendar_terms_is_skipped():
    db = _GuardDB({"id": "L1", "tenant_id": "t1", "schooling_mode": "in_school"})
    out = asyncio.run(refresh_learner_pacing(db, "L1", reason="calendar_published"))
    assert out["skipped"] == [{"subject": None, "reason": "no_calendar_terms"}]
    assert _writes(db) == []


def test_unknown_reason_is_a_programming_error():
    with pytest.raises(ValueError):
        asyncio.run(refresh_learner_pacing(_GuardDB(None), "L1", reason="whenever"))


def test_repair_kill_switch_and_interval(monkeypatch):
    assert repair_enabled({}) is True
    assert repair_enabled({"BRAIN_PACING_REPAIR_ENABLED": "false"}) is False
    assert repair_interval_seconds({}) == 86400
    assert repair_interval_seconds({"BRAIN_PACING_REPAIR_INTERVAL_SECONDS": "3600"}) == 3600
    assert repair_interval_seconds({"BRAIN_PACING_REPAIR_INTERVAL_SECONDS": "x"}) == 86400

    monkeypatch.setenv("BRAIN_PACING_REPAIR_ENABLED", "false")

    def _never():  # pragma: no cover - reaching this is the bug
        raise AssertionError("disabled loop must not open a session")

    # Returns immediately (no sleep, no session) when switched off.
    asyncio.run(asyncio.wait_for(run_pacing_repair_loop(_never), timeout=2))


# ---------------------------------------------------------------------------
# The batch refresh runs OFF the event loop
# ---------------------------------------------------------------------------
class _FakeSession:
    def __init__(self, log: list):
        self.log = log

    def commit(self):
        self.log.append("commit")

    def rollback(self):
        self.log.append("rollback")

    def close(self):
        self.log.append("close")


def test_the_batch_refresh_never_blocks_the_event_loop(monkeypatch):
    """Reviewer repro: every learner's sync SQLAlchemy work ran on the
    event loop, stalling the pod for the whole pass. Each learner now runs
    in a worker thread on its own session (commit + close per learner); the
    catalogue fetch is bridged back onto the loop."""
    import threading
    import time

    import brain_svc.services.pacing_refresh as refresh

    main_thread = threading.get_ident()
    log: list = []
    worker_threads: set[int] = set()
    fetch_threads: list[int] = []

    async def _blocking_refresh(db, learner_id, *, fetch_units, **_kw):
        worker_threads.add(threading.get_ident())
        await fetch_units("math", "5", zip_code="77002", district_id=None)
        time.sleep(0.15)  # stands in for the sync DB round trips
        return {"created": ["math"], "relaid": [], "unchanged": [], "skipped": []}

    async def _units(*_a, **_k):
        fetch_threads.append(threading.get_ident())
        return []

    monkeypatch.setattr(refresh, "refresh_learner_pacing", _blocking_refresh)

    async def _main():
        ticks = 0
        stop = asyncio.Event()

        async def _ticker():
            nonlocal ticks
            while not stop.is_set():
                ticks += 1
                await asyncio.sleep(0.01)

        t = asyncio.create_task(_ticker())
        agg = await refresh.refresh_learners_pacing(
            lambda: _FakeSession(log), ["a", "b", "c"], reason="repair", fetch_units=_units
        )
        stop.set()
        await t
        return agg, ticks

    agg, ticks = asyncio.run(_main())
    assert agg["created"] == 3 and agg["refreshed"] == 3 and agg["failed"] == 0
    # ~0.45 s of blocking work; the loop kept ticking through it.
    assert ticks >= 20, ticks
    assert main_thread not in worker_threads
    assert fetch_threads and set(fetch_threads) == {main_thread}
    assert log == ["commit", "close"] * 3


def test_a_failing_learner_rolls_back_only_its_own_session(monkeypatch):
    import brain_svc.services.pacing_refresh as refresh

    log: list = []

    async def _refresh(db, learner_id, **_kw):
        if learner_id == "bad":
            raise RuntimeError("store down")
        return {"created": [], "relaid": [], "unchanged": ["math"], "skipped": []}

    monkeypatch.setattr(refresh, "refresh_learner_pacing", _refresh)
    agg = asyncio.run(
        refresh.refresh_learners_pacing(
            lambda: _FakeSession(log), ["ok1", "bad", "ok2"], reason="repair"
        )
    )
    assert agg["failed"] == 1 and agg["unchanged"] == 2
    assert log == ["commit", "close", "rollback", "close", "commit", "close"]


def test_request_path_triggers_refresh_a_small_batch_and_defer_the_rest(monkeypatch):
    import brain_svc.routes.pacing as pacing_routes

    inline: list = []
    background: list = []

    async def _batch(factory, ids, **kw):
        inline.extend(ids)
        out = dict.fromkeys(
            (
                "learners",
                "refreshed",
                "created",
                "relaid",
                "unchanged",
                "skipped",
                "failed",
                "deferred",
            ),
            0,
        )
        out["learners"] = len(ids)
        return out

    def _schedule(factory, ids, **kw):
        background.extend(ids)
        return len(ids)

    monkeypatch.setattr(pacing_routes, "refresh_learners_pacing", _batch)
    monkeypatch.setattr(pacing_routes, "schedule_background_refresh", _schedule)
    monkeypatch.setattr(pacing_routes, "session_factory_for", lambda db: lambda: db)
    monkeypatch.delenv("BRAIN_PACING_REFRESH_INLINE_LIMIT", raising=False)
    assert pacing_routes._inline_refresh_limit() == 50
    monkeypatch.setenv("BRAIN_PACING_REFRESH_INLINE_LIMIT", "2")
    out = asyncio.run(
        pacing_routes._refresh_pacing_best_effort(
            object(), ["a", "b", "c", "a", "d", "e"], reason="calendar_published"
        )
    )
    assert inline == ["a", "b"]
    assert background == ["c", "d", "e"]
    assert out["learners"] == 2 and out["deferred"] == 3 and out["degraded"] is None


def test_background_refresh_switch_and_no_loop():
    from brain_svc.services.pacing_refresh import (
        background_refresh_enabled,
        schedule_background_refresh,
    )

    assert background_refresh_enabled({}) is True
    assert background_refresh_enabled({"BRAIN_PACING_REFRESH_BACKGROUND": "false"}) is False
    # Outside a running loop nothing is scheduled (the repair converges).
    assert schedule_background_refresh(lambda: None, ["a"], reason="repair") == 0
    assert schedule_background_refresh(lambda: None, [], reason="repair") == 0


# ---------------------------------------------------------------------------
# Internal pacing-refresh route gates
# ---------------------------------------------------------------------------
class _Auth:
    def __init__(self, role: str):
        self.role = role
        self.sub = "u1"
        self.tenant_id = None


class _NeverDB:
    def execute(self, *a, **k):  # pragma: no cover - reaching this is the bug
        raise AssertionError("store must not be touched")

    def rollback(self):
        return None


LID = "00000000-0000-4000-8000-000000000001"
CID = "00000000-0000-4000-8000-0000000000c1"


def _refresh(role: str, event_type, payload):
    from brain_svc.routes.pacing import PacingRefreshEnvelope, ingest_pacing_refresh

    return asyncio.run(
        ingest_pacing_refresh(
            PacingRefreshEnvelope(eventType=event_type, payload=payload),
            db=_NeverDB(),
            auth=_Auth(role),
            x_idempotency_key="k1",
        )
    )


def test_pacing_refresh_route_is_service_only():
    for role in ("PARENT", "TEACHER", "DISTRICT_ADMIN", "PLATFORM_ADMIN", "admin"):
        with pytest.raises(HTTPException) as exc:
            _refresh(
                role,
                "pacing.refresh.requested",
                {"reason": "classroom_joined", "learnerIds": [LID]},
            )
        assert exc.value.status_code == 403


def test_pacing_refresh_route_dead_letters_what_can_never_succeed():
    from brain_svc.routes.pacing import validate_pacing_refresh_event

    bad = [
        ("pacing.something.else", {"reason": "classroom_joined", "learnerIds": [LID]}),
        ("pacing.refresh.requested", {"reason": "because", "learnerIds": [LID]}),
        ("pacing.refresh.requested", {"reason": "classroom_joined"}),
        ("pacing.refresh.requested", {"reason": "classroom_joined", "learnerIds": ["nope"]}),
        ("pacing.refresh.requested", {"reason": "classroom_joined", "scopeType": "CLASSROOM"}),
        (
            "pacing.refresh.requested",
            {"reason": "classroom_joined", "scopeType": "DISTRICT", "scopeId": "x"},
        ),
        (
            "pacing.refresh.requested",
            {"reason": "classroom_joined", "learnerIds": [LID], "tenantId": "t"},
        ),
        # A malformed scope id can never resolve (uuid columns): dead-letter
        # it (400), never a 503 the outbox retries forever.
        (
            "pacing.refresh.requested",
            {"reason": "classroom_joined", "scopeType": "CLASSROOM", "scopeId": "not-a-uuid"},
        ),
        (
            "pacing.refresh.requested",
            {"reason": "learning_period_created", "scopeType": "LEARNER", "scopeId": "c1"},
        ),
    ]
    for event_type, payload in bad:
        assert validate_pacing_refresh_event(event_type, payload), (event_type, payload)
        with pytest.raises(HTTPException) as exc:
            _refresh("service", event_type, payload)
        assert exc.value.status_code == 400
    assert (
        validate_pacing_refresh_event(
            "pacing.refresh.requested",
            {
                "reason": "classroom_joined",
                "learnerIds": [LID],
                "scopeType": "CLASSROOM",
                "scopeId": CID,
            },
        )
        == []
    )
    assert (
        validate_pacing_refresh_event(
            "pacing.refresh.requested",
            {"reason": "learning_period_created", "scopeType": "LEARNER", "scopeId": LID},
        )
        == []
    )


# ---------------------------------------------------------------------------
# Holiday recommend: previews from the resolver's break target
# ---------------------------------------------------------------------------
class _RecommendDB:
    def __init__(self, *, learner, break_row):
        self.learner = learner
        self.break_row = break_row

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner])
        if "FROM school_calendars c" in sql:
            return _Result(
                [
                    {
                        "id": self.break_row["calendar_id"],
                        "scope_type": "DISTRICT",
                        "scope_id": "4823640",
                        "learner_id": None,
                        "name": "District",
                        "academic_year": "2026-27",
                        "timezone": "America/Chicago",
                        "created_at": "2026-08-01",
                        "term_count": 2,
                    }
                ]
            )
        if "FROM school_calendar_breaks b" in sql:
            return _Result([self.break_row])
        if "FROM school_calendar_breaks" in sql:
            return _Result([{**self.break_row}])
        if "bool_or(opt_in_summer_bridge)" in sql:
            return _Result([{"opted": False}])
        if "FROM external_learner_assignments" in sql:
            raise RuntimeError("external tables absent on this tenant")
        return _Result([])

    def rollback(self):
        return None


def _learner(**alignment):
    return {
        "tenant_id": "t1",
        "grade_level": "5",
        "school_id": None,
        "district_id": "4823640",
        "affiliation_status": "confirmed",
        "curriculum_alignment": {"delivery_levels": {"math": "3"}, **alignment},
    }


SUMMER = {
    "id": "brk-summer",
    "calendar_id": "cal-1",
    "kind": "summer",
    "name": "Summer",
    "start_date": "2027-06-01",
    "end_date": "2027-06-07",
    "timezone": "America/Chicago",
}
WINTER = {
    "id": "brk-winter",
    "calendar_id": "cal-1",
    "kind": "break",
    "name": "Winter break",
    "start_date": "2026-12-21",
    "end_date": "2026-12-27",
    "timezone": "America/Chicago",
}


def _break_target(mode: str, *, source: str, objectives: list[dict], unit_id=None, version_id=None):
    return {
        "mode": mode,
        "subject": "math",
        "breakId": "brk",
        "breakName": "Break",
        "breakKind": "summer" if mode == "summer_bridge" else "break",
        "breakStart": "2027-06-01",
        "breakEnd": "2027-06-07",
        "firstSchoolDay": None,
        "calendarId": "cal-1",
        "timezone": "America/Chicago",
        "previewBand": "4",
        "deliveryLevel": "3",
        "enrolledGrade": "5",
        "capped": False,
        "basis": "delivery_level",
        "nextTermSource": source,
        "curriculumVersionId": version_id,
        "assignmentId": None,
        "unitId": unit_id,
        "unitTitle": None,
        "objectives": objectives,
        "standards": [c for o in objectives for c in o.get("standardCodes", [])],
        "focusStandardCodes": [],
        "skillRefs": [],
        "reviewTopics": [],
        "reviewStandards": [],
        "summerBridgeOptIn": mode == "summer_bridge",
    }


@pytest.fixture()
def fake_resolver(monkeypatch):
    import brain_svc.routes.pacing as pacing_routes

    calls: list[tuple[str, str | None]] = []
    targets: dict[str, dict | None] = {}

    async def _resolve(db, learner_id, subject, *, on_date=None, **_kw):
        calls.append((subject, on_date))
        return {"breakTarget": targets.get(subject)}

    monkeypatch.setattr(pacing_routes, "resolve_curriculum_context", _resolve)
    return calls, targets


def _recommend(db, **body):
    from brain_svc.auth import AuthClaims
    from brain_svc.routes.pacing import HolidayPlanRecommendRequest, recommend_holiday_plan

    return asyncio.run(
        recommend_holiday_plan(
            "L1",
            HolidayPlanRecommendRequest(**body),
            db=db,
            auth=AuthClaims(sub="service", email="", role="service"),
        )
    )


def _acts(out):
    return [a for d in out["days"] for a in d["activities"]]


def test_opted_in_summer_previews_sit_at_the_childs_band(fake_resolver):
    calls, targets = fake_resolver
    targets["math"] = _break_target(
        "summer_bridge",
        source="skill_graph",
        objectives=[
            {
                "id": None,
                "text": "Fractions as numbers",
                "standardCodes": ["4.NF.A.1"],
                "focusStandardCodes": ["4.NF.A.1"],
                "skillRefs": [],
                "mappingStatus": None,
            },
        ],
    )
    db = _RecommendDB(learner=_learner(summer_bridge_opt_in=True), break_row=SUMMER)
    out = _recommend(db, break_id="brk-summer")
    # Resolved on the break's first day, for the default subjects.
    assert ("math", "2027-06-01") in calls
    previews = [a for a in _acts(out) if a["standardCodes"] == ["4.NF.A.1"]]
    assert previews, "the grade-4 preview must be planned for a grade-5 child at math delivery 3"
    assert all("what comes next" in a["whySelected"] for a in previews)
    assert all("next year" not in a["whySelected"] for a in previews)
    bt = out["breakTargets"][0]
    assert (bt["previewBand"], bt["deliveryLevel"], bt["enrolledGrade"]) == ("4", "3", "5")
    assert bt["basis"] == "delivery_level" and bt["capped"] is False
    inputs = out["provenance"]["recommendationInputs"]
    assert "summer_bridge_opt_in" in inputs
    assert "next_grade_previews" in inputs
    assert "break_targets" in inputs


def test_summer_without_opt_in_never_previews(fake_resolver):
    calls, _targets = fake_resolver
    db = _RecommendDB(learner=_learner(), break_row=SUMMER)
    out = _recommend(db, break_id="brk-summer")
    # Not opted in and not asked: the resolver is not consulted at all.
    assert calls == []
    assert out["breakTargets"] == []
    assert not any(a["activityType"] == "preview" for a in _acts(out))

    # The proposer asks, but the resolver (one opt-in rule) gives no summer
    # bridge for a learner who did not opt in → still no preview.
    out = _recommend(db, break_id="brk-summer", include_break_targets=True)
    assert calls  # consulted this time
    assert not any(a["activityType"] == "preview" for a in _acts(out))
    assert "next_grade_previews" not in out["provenance"]["recommendationInputs"]


def test_break_target_holiday_prep_fills_next_unit_preview_from_the_syllabus(fake_resolver):
    _calls, targets = fake_resolver
    targets["math"] = _break_target(
        "holiday_prep",
        source="teacher_syllabus",
        unit_id="unit-next",
        version_id="ver-1",
        objectives=[
            {
                "id": "obj-next",
                "text": "Add fractions with like denominators",
                "standardCodes": ["4.NF.B.3"],
                "focusStandardCodes": ["4.NF.B.3"],
                "skillRefs": ["ccss-math.4.NF.B.3"],
                "mappingStatus": "confirmed",
            },
        ],
    )
    db = _RecommendDB(learner=_learner(), break_row=WINTER)
    out = _recommend(db, break_id="brk-winter", include_break_targets=True)
    upcoming = [a for a in _acts(out) if a["objectiveId"] == "obj-next"]
    assert upcoming and upcoming[0]["unitId"] == "unit-next"
    assert upcoming[0]["versionId"] == "ver-1"
    assert upcoming[0]["sourceRef"]["kind"] == "upcoming_unit"
    assert out["breakTargets"][0]["nextTermSource"] == "teacher_syllabus"
    assert "break_targets" in out["provenance"]["recommendationInputs"]
    assert "summer_bridge_opt_in" not in out["provenance"]["recommendationInputs"]


def test_without_the_flag_a_winter_recommendation_is_unchanged(fake_resolver):
    calls, _targets = fake_resolver
    db = _RecommendDB(learner=_learner(), break_row=WINTER)
    out = _recommend(db, break_id="brk-winter")
    assert calls == []
    assert out["breakTargets"] == []
    assert "break_targets" not in out["provenance"]["recommendationInputs"]

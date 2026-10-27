"""BX08 item 1 (contract A.2) — pacing plans cover breaks AND the summer.

The week walk used to stop at the last unit-week, so a summer that starts
after the scope ends had no pacing week and the resolver could not place a
summer date. Trailing breaks now get weeks; a week overlapping a summer
break is kind ``summer``; weeks overlapping nothing are never invented.
"""
from __future__ import annotations

from datetime import date

from brain_svc.services.pacing_engine import (
    BREAK_WEEK_KINDS,
    WEEK_KIND_BREAK,
    WEEK_KIND_SUMMER,
    build_pacing_weeks,
)

# 2026-27: terms Aug 17-Dec 18 and Jan 4-May 28; a 2-week winter break and
# a June-August summer.
WINTER = {"name": "Winter break", "kind": "break", "start_date": "2026-12-21", "end_date": "2027-01-01"}
SUMMER = {"name": "Summer", "kind": "summer", "start_date": "2027-06-01", "end_date": "2027-08-14"}
BREAKS = [WINTER, SUMMER]


def _scope(n_weeks: int) -> dict:
    return {
        "terms": [
            {
                "term_number": 1,
                "units": [
                    {"title": f"Unit {i + 1}", "duration_weeks": 1,
                     "learning_objectives": [f"objective {i + 1}"], "standards_addressed": []}
                    for i in range(n_weeks)
                ],
            }
        ]
    }


def _in(rows, start: str, end: str, kind: str) -> list[dict]:
    lo, hi = date.fromisoformat(start), date.fromisoformat(end)
    return [
        w for w in rows
        if w["kind"] == kind
        and date.fromisoformat(w["week_start"]) <= hi
        and date.fromisoformat(w["week_end"]) >= lo
    ]


def test_short_scope_plan_has_winter_break_and_summer_weeks():
    weeks = build_pacing_weeks(_scope(20), BREAKS, "2026-08-17")
    assert len(_in(weeks, "2026-12-21", "2027-01-01", WEEK_KIND_BREAK)) >= 2
    summer = _in(weeks, "2027-06-01", "2027-08-14", WEEK_KIND_SUMMER)
    assert len(summer) >= 10
    assert all(w["unit_title"] == "Summer" for w in summer)
    # Every unit-week is still placed, in order; nothing is invented between
    # the last unit and the summer.
    instruction = [w for w in weeks if w["kind"] == "instruction"]
    assert [w["unit_title"] for w in instruction] == [f"Unit {i + 1}" for i in range(20)]
    last_unit_end = instruction[-1]["week_end"]
    gap = [w for w in weeks if last_unit_end < w["week_start"] < "2027-05-25"]
    assert gap == []
    # Indices stay contiguous even though the dates skip.
    assert [w["week_index"] for w in weeks] == list(range(len(weeks)))


def test_a_date_in_july_is_covered_by_a_summer_week():
    weeks = build_pacing_weeks(_scope(20), BREAKS, "2026-08-17")
    july = [w for w in weeks if w["week_start"] <= "2027-07-15" <= w["week_end"]]
    assert len(july) == 1 and july[0]["kind"] == WEEK_KIND_SUMMER
    assert july[0]["kind"] in BREAK_WEEK_KINDS


def test_full_year_scope_still_gets_the_trailing_summer():
    weeks = build_pacing_weeks(_scope(36), BREAKS, "2026-08-17")
    assert _in(weeks, "2027-06-01", "2027-08-14", WEEK_KIND_SUMMER)


def test_a_mid_plan_summer_week_is_kind_summer_and_instruction_resumes():
    weeks = build_pacing_weeks(_scope(52), [SUMMER], "2027-03-01")
    kinds = [w["kind"] for w in weeks]
    assert WEEK_KIND_SUMMER in kinds and WEEK_KIND_BREAK not in kinds
    first_summer = kinds.index(WEEK_KIND_SUMMER)
    assert "instruction" in kinds[first_summer:]


def test_summer_wins_when_a_week_overlaps_a_summer_and_a_generic_break():
    holiday = {"name": "Juneteenth", "kind": "holiday", "start_date": "2027-06-18", "end_date": "2027-06-18"}
    weeks = build_pacing_weeks(_scope(2), [holiday, SUMMER], "2027-05-17")
    june = [w for w in weeks if w["week_start"] <= "2027-06-18" <= w["week_end"]]
    assert june[0]["kind"] == WEEK_KIND_SUMMER and june[0]["unit_title"] == "Summer"


def test_trailing_pass_is_bounded_by_horizon_and_max_weeks():
    far = {"name": "Far", "kind": "break", "start_date": "2029-01-01", "end_date": "2029-01-05"}
    weeks = build_pacing_weeks(_scope(2), [far], "2027-01-04")
    assert all(w["kind"] == "instruction" for w in weeks)
    # A malformed decade-long break never spins the walk: max_weeks caps it.
    endless = {"name": "Endless", "kind": "summer", "start_date": "2027-02-01", "end_date": "2037-01-01"}
    capped = build_pacing_weeks(_scope(2), [endless], "2027-01-04", max_weeks=30)
    assert len(capped) == 30


def test_trailing_off_restores_the_old_walk():
    weeks = build_pacing_weeks(_scope(20), BREAKS, "2026-08-17", trailing_breaks=False)
    assert not _in(weeks, "2027-06-01", "2027-08-14", WEEK_KIND_SUMMER)


def test_empty_scope_invents_nothing_even_with_breaks():
    assert build_pacing_weeks({"terms": []}, BREAKS, "2026-08-17") == []


def test_rebase_after_the_last_unit_still_lays_the_summer():
    # A re-lay that skips every taught unit-week keeps numbering after the
    # preserved history and still covers the coming summer.
    weeks = build_pacing_weeks(
        _scope(20), BREAKS, "2027-05-03", skip_unit_weeks=20, start_week_index=40
    )
    assert weeks and weeks[0]["week_index"] == 40
    assert {w["kind"] for w in weeks} == {WEEK_KIND_SUMMER}

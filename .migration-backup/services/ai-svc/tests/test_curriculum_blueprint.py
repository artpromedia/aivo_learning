"""F12-3 — select_blueprint replaces the first-five-lexicographic slice with
a deterministic, objective-balanced assessment blueprint: foundation-first,
strand-deduplicated, id-ordered on every tie, pure.

Run with:  pytest services/ai-svc/tests/test_curriculum_blueprint.py -v
"""

from __future__ import annotations

import copy
import random

from ai_svc.services.curriculum_client import BLUEPRINT_VERSION, select_blueprint


def _skill(sid: str, *prereqs: str) -> dict:
    return {"id": sid, "label": sid, "summary": "", "prerequisites": list(prereqs)}


#: 12 skills where the naive first-five slice takes five siblings of ONE
#: strand (a.a1..a.a5 sort first) and never samples strands b/c/d/e.
SIBLING_HEAVY = [
    _skill("a.a1", "a.zroot"),
    _skill("a.a2", "a.zroot"),
    _skill("a.a3", "a.zroot"),
    _skill("a.a4", "a.zroot"),
    _skill("a.a5", "a.zroot"),
    _skill("a.zroot"),
    _skill("b.b1", "b.zroot"),
    _skill("b.zroot"),
    _skill("c.c1", "c.zroot"),
    _skill("c.zroot"),
    _skill("d.d1"),
    _skill("e.e1"),
]


def ids(skills: list[dict]) -> list[str]:
    return [s["id"] for s in skills]


def test_blueprint_version_is_pinned():
    assert BLUEPRINT_VERSION == "balanced-blueprint/1"


def test_five_siblings_are_never_all_taken():
    naive = ids(sorted(SIBLING_HEAVY, key=lambda s: s["id"])[:5])
    assert naive == ["a.a1", "a.a2", "a.a3", "a.a4", "a.a5"]  # the defect being replaced
    picked = ids(select_blueprint(SIBLING_HEAVY, 5))
    # One skill per strand, and each strand is sampled from its foundation.
    assert picked == ["a.zroot", "b.zroot", "c.zroot", "d.d1", "e.e1"]


def test_foundations_come_before_dependents_within_a_strand():
    chain = [_skill("m.c", "m.b"), _skill("m.b", "m.a"), _skill("m.a")]
    assert ids(select_blueprint(chain, 3)) == ["m.a", "m.b", "m.c"]


def test_round_robin_continues_past_one_per_strand():
    picked = ids(select_blueprint(SIBLING_HEAVY, 8))
    assert picked[:5] == ["a.zroot", "b.zroot", "c.zroot", "d.d1", "e.e1"]
    # Second pass: the next-shallowest per strand, id order breaking ties.
    assert picked[5:] == ["a.a1", "b.b1", "c.c1"]


def test_deterministic_under_input_shuffle():
    expected = ids(select_blueprint(SIBLING_HEAVY, 5))
    rng = random.Random(7)
    for _ in range(10):
        shuffled = SIBLING_HEAVY[:]
        rng.shuffle(shuffled)
        assert ids(select_blueprint(shuffled, 5)) == expected


def test_no_prerequisites_degrades_to_sorted_id_order():
    flat = [_skill(sid) for sid in ("z.9", "a.1", "m.5", "b.2")]
    assert ids(select_blueprint(flat, 3)) == ["a.1", "b.2", "m.5"]


def test_prerequisites_outside_the_set_do_not_chain():
    # b's prerequisite is not in the returned set: b is its own strand root.
    skills = [_skill("a.1"), _skill("b.2", "external.skill")]
    assert ids(select_blueprint(skills, 2)) == ["a.1", "b.2"]


def test_cycles_do_not_crash_and_stay_deterministic():
    cyclic = [_skill("x.a", "x.b"), _skill("x.b", "x.a"), _skill("y.c")]
    first = ids(select_blueprint(cyclic, 3))
    assert first == ids(select_blueprint(list(reversed(cyclic)), 3))
    assert set(first) == {"x.a", "x.b", "y.c"}


def test_pure_input_not_mutated_and_malformed_entries_skipped():
    skills = [*copy.deepcopy(SIBLING_HEAVY), {"label": "no id"}, "not a dict", None]
    snapshot = copy.deepcopy(skills)
    out = select_blueprint(skills, 5)
    assert skills == snapshot
    assert ids(out) == ["a.zroot", "b.zroot", "c.zroot", "d.d1", "e.e1"]
    assert select_blueprint([], 5) == []
    assert select_blueprint(SIBLING_HEAVY, 0) == []

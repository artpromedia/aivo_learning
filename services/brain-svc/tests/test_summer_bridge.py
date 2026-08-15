"""Wave D (G6) — summer-bridge engine rules.

Pinned behaviors: the full K-12 grade ladder (every promotion boundary works;
only grade 12 is terminal — never guess), catalogue-unit grouping into opening
preview units, and the pure bridge payload (closing-grade review + next-grade
preview; NO units → None so the route falls back to plain holiday prep instead
of inventing content).

Run with:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_summer_bridge.py -v
"""
from __future__ import annotations

from brain_svc.services.next_grade import catalogue_subject, group_skills_into_units
from brain_svc.services.pacing_engine import (
    GRADE_TERMINAL,
    build_summer_bridge,
    grade_band_of,
    grade_transition,
    next_grade_band,
)


def test_next_grade_band_walks_the_full_k12_ladder():
    # The ladder must NOT cap at grade 8 — secondary learners promote too.
    assert next_grade_band("K") == "1"
    assert next_grade_band("k") == "1"
    assert next_grade_band("3") == "4"
    assert next_grade_band("Grade 7") == "8"
    assert next_grade_band("8") == "9"  # middle → high, NOT a dead end
    assert next_grade_band("Grade 11") == "12"
    assert next_grade_band("12") is None  # terminal — see grade_transition
    assert next_grade_band(None) is None
    assert next_grade_band("unknown") is None


def test_grade_band_of_groups_into_elementary_middle_high():
    assert grade_band_of("K") == "elementary"
    assert grade_band_of("5") == "elementary"
    assert grade_band_of("6") == "middle"
    assert grade_band_of("8") == "middle"
    assert grade_band_of("9") == "high"
    assert grade_band_of("12") == "high"
    assert grade_band_of("nonsense") is None


def test_grade_transition_classifies_every_supported_boundary():
    assert grade_transition("K")["boundary"] == "k_to_1"
    assert grade_transition("K")["upcoming"] == "1"
    # within a band
    assert grade_transition("2")["boundary"] == "within_band"
    # elementary → middle (grade 5 → 6)
    t56 = grade_transition("5")
    assert t56["boundary"] == "elementary_to_middle" and t56["upcoming"] == "6"
    # middle → high (grade 8 → 9): the boundary the old K-8 cap silently dropped
    t89 = grade_transition("8")
    assert t89["boundary"] == "middle_to_high" and t89["upcoming"] == "9"
    # terminal: grade 12 → configured post-secondary / transition path
    t12 = grade_transition("12")
    assert t12["terminal"] is True
    assert t12["boundary"] == "terminal"
    assert t12["upcoming"] == GRADE_TERMINAL
    # unparseable
    assert grade_transition("???")["boundary"] == "unknown"


def test_catalogue_subject_maps_pacing_names():
    assert catalogue_subject("reading") == "ela"
    assert catalogue_subject("math") == "math"
    assert catalogue_subject("ELA") == "ela"
    # Sage's umbrella tutor domain (learning-svc sessions) lands on the
    # same CCSS strand as its constituent subjects.
    assert catalogue_subject("Reading & Writing") == "ela"
    assert catalogue_subject("Reading and Writing") == "ela"


def _skill(sid: str, label: str, source: str) -> dict:
    return {"id": sid, "label": label, "source": source}


def test_group_skills_into_units_takes_opening_domains_with_cluster_titles():
    skills = [
        _skill("ccss.math.4.nbt.a", "Generalize place value understanding", "CCSS.Math.Content.4.NBT.A"),
        _skill("ccss.math.4.nbt.a.1", "Recognize place value relationships", "CCSS.Math.Content.4.NBT.A.1"),
        _skill("ccss.math.4.nbt.a.2", "Read and write multi-digit numbers", "CCSS.Math.Content.4.NBT.A.2"),
        _skill("ccss.math.4.nf.a.1", "Explain fraction equivalence", "CCSS.Math.Content.4.NF.A.1"),
        _skill("ccss.math.4.oa.a.1", "Interpret multiplication equations", "CCSS.Math.Content.4.OA.A.1"),
    ]
    units = group_skills_into_units(skills, "math", "4")
    assert len(units) == 2  # OPENING_DOMAINS
    assert units[0]["title"] == "Generalize place value understanding"  # cluster row
    assert units[0]["grade_band"] == "4"
    assert "Read and write multi-digit numbers" in units[0]["topics"]
    # Cluster rows title the unit but numbered standards drive the topics.
    assert "Generalize place value understanding" not in units[0]["topics"]
    assert units[1]["title"].startswith("Grade 4")  # no cluster row for nf here
    # ELA domain position differs — grouping still works.
    ela_units = group_skills_into_units(
        [_skill("ccss.ela.rf.4.3", "Phonics and word recognition", "CCSS.ELA-Literacy.RF.4.3")],
        "ela",
        "4",
    )
    assert ela_units[0]["topics"] == ["Phonics and word recognition"]


_WEEKS = [
    {"week_index": 1, "kind": "instruction", "unit_title": "Fractions II",
     "topics": ["compare fractions"], "standards": ["3.NF.A.3"], "vocabulary": ["numerator"]},
    {"week_index": 2, "kind": "instruction", "unit_title": "Measurement",
     "topics": ["tell time"], "standards": ["3.MD.A.1"], "vocabulary": ["minute"]},
    {"week_index": 3, "kind": "break", "unit_title": None,
     "topics": [], "standards": [], "vocabulary": []},
]

_UNITS = [
    {"title": "Grade 4 place value", "grade_band": "4",
     "topics": ["multi-digit numbers"], "standards": ["CCSS.Math.Content.4.NBT.A.1"],
     "vocabulary": []},
]


def test_build_summer_bridge_reviews_closing_grade_and_previews_next_grade():
    bridge = build_summer_bridge(_WEEKS, 3, _UNITS)
    assert bridge is not None
    # Review = most recent instruction weeks before the break.
    assert "tell time" in bridge["review_topics"]
    assert bridge["prior_unit_title"] == "Measurement"
    # Preview = the NEXT grade's catalogue units, verbatim.
    assert bridge["next_grade_band"] == "4"
    assert bridge["preview_topics"] == ["multi-digit numbers"]
    assert bridge["preview_standards"] == ["CCSS.Math.Content.4.NBT.A.1"]
    assert bridge["next_unit_title"] == "Grade 4 place value"


def test_build_summer_bridge_returns_none_without_next_grade_units():
    assert build_summer_bridge(_WEEKS, 3, []) is None
    assert build_summer_bridge(_WEEKS, 3, [{"title": "", "topics": []}]) is None


def test_build_summer_bridge_tolerates_missing_review_weeks():
    bridge = build_summer_bridge([_WEEKS[2]], 3, _UNITS)
    assert bridge is not None
    assert bridge["review_topics"] == []
    assert bridge["preview_topics"] == ["multi-digit numbers"]

import json
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from brain_svc.routes.brain import master_upgrade
from brain_svc.services.master_brain import (
    apply_delta_to_brain,
    classify_learners_for_upgrade,
    default_master_templates,
    delta_is_empty,
    diff_template,
    propagate_upgrade,
    seed_master_brain,
)


def test_default_master_templates_cover_all_levels_without_prior_overrides():
    tpls = default_master_templates()
    for level in ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        assert level in tpls
        assert "mastery_levels" in tpls[level]["template"]
        assert tpls[level]["kt_priors"] == {}


def test_seed_master_brain_writes_no_prior_overrides():
    db = Mock()
    db.execute.return_value.first.return_value = None

    written = seed_master_brain(db)

    inserts = [
        call.args[1]
        for call in db.execute.call_args_list
        if "INSERT INTO brain_seed_templates" in str(call.args[0])
    ]
    assert len(inserts) == written == len(default_master_templates())
    assert all(json.loads(row["kt"]) == {} for row in inserts)
    db.commit.assert_called_once()


def test_master_upgrade_writes_no_prior_override():
    db = Mock()
    rows = db.execute.return_value.mappings.return_value
    rows.first.return_value = None
    rows.all.return_value = []
    template = default_master_templates()["NON_VERBAL"]["template"]

    propagate_upgrade(db, "NON_VERBAL", template)

    inserts = [
        call.args[1]
        for call in db.execute.call_args_list
        if "INSERT INTO brain_seed_templates" in str(call.args[0])
    ]
    assert len(inserts) == 1
    assert json.loads(inserts[0]["kt"]) == {}
    db.commit.assert_called_once()


@pytest.mark.asyncio
async def test_master_upgrade_rejects_level_specific_prior_overrides():
    db = Mock()
    with pytest.raises(HTTPException) as exc:
        await master_upgrade(
            "NON_VERBAL",
            {"template": {}, "kt_priors": {"p_init": 0.08}},
            db=db,
            auth=SimpleNamespace(role="service"),
        )
    assert exc.value.status_code == 400
    db.execute.assert_not_called()


def test_diff_template_is_additive_only():
    old = {"mastery_levels": {"math": 0.0}, "active_accommodations": ["a1"], "active_tutors": ["nova"], "functional_curriculum": {}}
    new = {
        "mastery_levels": {"math": 0.0, "science": 0.0},
        "active_accommodations": ["a1", "a2"],
        "active_tutors": ["nova", "atlas"],
        "functional_curriculum": {"focus": "stem"},
    }
    delta = diff_template(old, new)
    assert delta["added_skills"] == ["science"]
    assert delta["added_accommodations"] == ["a2"]
    assert delta["added_tutors"] == ["atlas"]
    assert delta["curriculum_changes"] == {"focus": "stem"}
    assert not delta_is_empty(delta)


def test_diff_template_no_change_is_empty():
    t = {"mastery_levels": {"math": 0.0}, "active_accommodations": [], "active_tutors": [], "functional_curriculum": {}}
    assert delta_is_empty(diff_template(t, t))


def test_apply_delta_preserves_earned_mastery_and_unions_lists():
    brain = {
        "mastery_levels": {"math": 0.82},  # earned — must be preserved
        "active_accommodations": ["a1"],
        "active_tutors": ["nova"],
        "functional_curriculum": {},
    }
    delta = {
        "added_skills": ["science", "math"],  # math already present → not reset
        "added_accommodations": ["a2", "a1"],
        "added_tutors": ["atlas"],
        "curriculum_changes": {"focus": "stem"},
    }
    out = apply_delta_to_brain(brain, delta)
    assert out["mastery_levels"]["math"] == 0.82  # earned mastery untouched
    assert out["mastery_levels"]["science"] == 0.0  # new capability starts un-mastered
    assert out["active_accommodations"] == ["a1", "a2"]  # union, no duplicate
    assert out["active_tutors"] == ["nova", "atlas"]
    assert out["functional_curriculum"] == {"focus": "stem"}


def test_classify_learners_by_approval_status():
    rows = [
        {"learner_id": "L1", "approval_status": "approved"},
        {"learner_id": "L2", "approval_status": "pending_parent_review"},
        {"learner_id": "L3", "approval_status": "amended"},
    ]
    plan = classify_learners_for_upgrade(rows)
    assert plan["recommend"] == ["L1", "L3"]  # approved/amended → propose
    assert plan["apply_direct"] == ["L2"]  # pending → direct

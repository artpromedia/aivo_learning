from ai_svc.prompts.versions import PROMPT_VERSIONS
from ai_svc.services.lesson_shell_activities import (
    ACTIVITY_PLAN_VERSION,
    GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
    V2_NEW_TEMPLATE_TAGS,
    V2_PLANNER_DISABLED_TAGS,
    V2_RETAINED_V2_TAGS,
    validate_activity_plan,
    validate_muse_step_v2,
    validate_spark_k5_predict_first_v2,
    validate_spark_k5_read_the_results_v2,
    validate_v2_plan,
)


def test_v2_contract_and_prompt_version():
    assert GENERATED_ACTIVITY_CONTRACT_VERSION_V2 == "generated-activity/v2"
    assert len(V2_NEW_TEMPLATE_TAGS) == 18
    assert len(V2_RETAINED_V2_TAGS) == 11
    assert len(V2_PLANNER_DISABLED_TAGS) == 9
    assert "lesson_shell_v2" in PROMPT_VERSIONS


def test_v2_selection_cap_and_disabled_tags():
    ok_slots = [
        {"id": "s1", "kind": "welcome", "stage": "start", "role": "intro", "template": None},
        {"id": "s2", "kind": "mcq", "stage": "start", "role": "warmup", "template": {"id": "choose-answer", "version": 1}},
        {"id": "s3", "kind": "teach", "stage": "learn", "role": "model", "template": None},
        {"id": "s4", "kind": "guided", "stage": "guided", "role": "guided", "template": {"id": "work-it-together", "version": 1}},
        {"id": "s5", "kind": "manipulate", "stage": "practice", "role": "practice", "template": {"id": "split-into-parts", "version": 1}},
        {"id": "s7", "kind": "manipulate", "stage": "show", "role": "independent_check", "template": {"id": "share-out", "version": 1}},
    ]
    assert validate_v2_plan(ok_slots) == []

    # validate_activity_plan wires validate_v2_plan for generated-activity/v2 plans
    v2_plan = {
        "version": ACTIVITY_PLAN_VERSION,
        "contractVersion": GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
        "band": "6-8",
        "limits": {"maxChoices": 4, "maxItems": 4, "maxGroups": 3, "maxParts": 4, "maxOrderItems": 4},
        "checkSlotId": "s7",
        "slots": ok_slots,
    }
    # The contract names split-into-parts@1 and share-out@1, but this build has
    # no prompt rules or example for them: the plan is refused, not crashed on.
    problems = validate_activity_plan(v2_plan)
    assert any("split-into-parts@1" in p and "not held by this build" in p for p in problems)
    assert any("share-out@1" in p and "not held by this build" in p for p in problems)

    bad_cap = [*ok_slots, {"id": "s6", "kind": "mcq", "stage": "practice", "role": "practice", "template": {"id": "choose-answer", "version": 1}}]
    assert any("selection" in p for p in validate_activity_plan({**v2_plan, "slots": bad_cap}))

    bad_tag = [*ok_slots[:-1], {"id": "s7", "kind": "order", "stage": "show", "role": "independent_check", "template": {"id": "first-then", "version": 1}}]
    assert any("first-then@1" in p for p in validate_activity_plan({**v2_plan, "slots": bad_tag}))


def test_spark_k5_and_muse_rules():
    assert (
        validate_spark_k5_predict_first_v2(
            band="k5", tutor_slug="spark", objects=["block"], zones=["sink", "float"], scoring="unscored"
        )
        == []
    )
    assert validate_spark_k5_predict_first_v2(
        band="k5", tutor_slug="nova", objects=["block"], zones=["sink", "float"], scoring="unscored"
    )
    assert (
        validate_spark_k5_read_the_results_v2(
            band="k5", tutor_slug="spark", readings=[2, 6, 9], unit="cm", question="highest"
        )
        == []
    )
    assert validate_spark_k5_read_the_results_v2(
        band="k5", tutor_slug="spark", readings=[9, 9, 3], unit="cm", question="highest"
    )
    # D7-B6 approved unscored alternative: Muse V2 s7 stays unscored with mastery_delta == 0
    assert validate_muse_step_v2(tutor_slug="muse", slot_id="s7", scoring="unscored", mastery_delta=0) == []
    assert validate_muse_step_v2(tutor_slug="muse", slot_id="s7", scoring="keyed", mastery_delta=0)
    assert validate_muse_step_v2(tutor_slug="muse", slot_id="s7", scoring="unscored", mastery_delta=6)

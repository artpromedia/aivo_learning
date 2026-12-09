"""Exercise v1 accessible actions through the real generator, with no model calls."""

import copy
import json
import unittest
from pathlib import Path

from ai_svc.services import lesson_shell_activities as activities
from ai_svc.services.prompt_builder import build_content_generation_prompt


_FIXTURE = Path(__file__).resolve().parents[3] / "packages/lesson-shell/fixtures/generated-activity-contract.json"
_CASES = json.loads(_FIXTURE.read_text(encoding="utf-8"))["cases"]


def _context(mode):
    return {
        "version": activities.LEARNER_CONTEXT_VERSION,
        "profileStatus": "none_on_file",
        "response": {"mode": mode},
        "reading": {"readingDemand": "2", "languageComplexity": "2"},
        "supports": {
            "hintPolicy": "on_request", "stepSize": "standard", "examplesRequired": 1,
            "scaffoldLevel": "light", "audioSupport": True, "visualSupport": "light", "choiceCount": 2,
        },
        "accommodations": {"required": [], "requiredByIep": [], "active": []},
        "iep": {"state": "not_read"},
        "fingerprint": "sha256:" + "0" * 64,
    }


def _prompt(plan, mode):
    ctx = _context(mode)
    return build_content_generation_prompt(
        subject="Mathematics", topic="Sequence the steps of long division",
        grade_target=plan["gradeGoal"]["gradeTarget"], delivery_level="2",
        functioning_level="STANDARD", brain_context={"access_plan": {"choiceCount": 2}},
        content_type="LESSON_SHELL", activity_plan=plan, learner_context=ctx,
    )[1]


def _guided_plan():
    plan = activities.default_activity_plan("7", "2")
    plan["accessibleActions"] = True
    plan["slots"][3].update(kind="order", template={"id": "put-in-order", "version": 1})
    return plan


class AccessibleActionsTest(unittest.TestCase):
    def test_procedure_has_guidance_and_fresh_ordering_with_the_same_scoring(self):
        plan = _guided_plan()
        self.assertEqual(activities.validate_activity_plan(plan), [])
        text = _prompt(plan, "switch")
        steps = activities.extract_lesson_example(text)["steps"]
        self.assertEqual([s["id"] for s in steps], [f"s{i}" for i in range(1, 9)])
        self.assertEqual([s["id"] for s in steps if s.get("isCheck")], ["s7"])
        guided, practice, check = steps[3], steps[5], steps[6]
        self.assertEqual([s["masteryDelta"] for s in (guided, practice, check)], [8, 12, 12])
        self.assertEqual(len(guided["hints"]), 2)
        self.assertTrue(guided["anotherWay"])
        self.assertEqual(len(check["hints"]), 1)
        self.assertNotIn("anotherWay", check)
        self.assertIn("worked example", text)
        self.assertIn("source indexes", text)
        labels = set()
        for step in (guided, practice, check):
            self.assertEqual(step["activity"], {"template": "put-in-order@1"})
            self.assertNotIn("choices", step)
            indexes = list(range(len(step["items"])))
            self.assertEqual(sorted(step["answer"]), indexes)
            self.assertNotEqual(step["answer"], indexes)
            for item in step["items"]:
                self.assertNotRegex(item["t"], r"\b(first|second|last)\b")
                self.assertNotIn(item["t"], labels)
                labels.add(item["t"])

    def test_all_legacy_access_cases_keep_their_keys_when_real_controls_are_available(self):
        checked = set()
        for case in _CASES:
            plan = copy.deepcopy(case["plan"])
            if plan["accessClass"] != "aac_first":
                continue
            plan["accessibleActions"] = True
            for slot in plan["slots"]:
                alternate = slot.get("alternateOf", {})
                source = alternate.get("template")
                tag = activities.template_tag(source)
                if alternate.get("reason") == "access_surface_unavailable" and tag in {
                    "put-in-order@1", "sort-into-groups@1", "build-the-model@1",
                    "draw-to-show@1", "explain-your-thinking@1",
                }:
                    slot.update(template=source, kind=activities.TEMPLATES[tag]["kind"])
                    del slot["alternateOf"]
                    checked.add(tag)
            self.assertEqual(activities.validate_activity_plan(plan), [], case["name"])
            before = copy.deepcopy(plan)
            for mode in ("switch", "aac", "eye_gaze", "partner_assisted"):
                with self.subTest(case=case["name"], mode=mode):
                    text = _prompt(plan, mode)
                    self.assertNotIn("every answer must be a", text)
                    self.assertIn("one item at a time", text)
                    self.assertIn("at most 2 choices", text)
                    steps = activities.extract_lesson_example(text)["steps"]
                    self.assertEqual(len(steps), 8)
                    for slot, step in zip(plan["slots"], steps, strict=True):
                        self.assertEqual(step["kind"], slot["kind"])
                        if step["kind"] in ("ink", "speak"):
                            self.assertNotIn("masteryDelta", step)
                            self.assertNotIn("choices", step)
                            self.assertIn("with symbols", text)
                            field = "describeInstead" if step["kind"] == "ink" else "frames"
                            self.assertTrue(step["activity"][field])
                            self.assertIn("symbols", step["activity"].get("describeInstead", step["prompt"]))
                        if step["kind"] not in ("order", "manipulate"):
                            continue
                        self.assertNotIn("choices", step)
                        content = step["activity"]
                        self.assertEqual(content["template"], activities.template_tag(slot["template"]))
                        if "groups" in content:
                            self.assertEqual({i["group"] for i in content["items"]}, {g["id"] for g in content["groups"]})
                        elif "parts" in content:
                            self.assertEqual(len({p["role"] for p in content["parts"]}), len(content["parts"]))
                        else:
                            self.assertEqual(sorted(step["answer"]), list(range(len(step["items"]))))
            self.assertEqual(plan, before)
        self.assertEqual(checked, {
            "put-in-order@1", "sort-into-groups@1", "build-the-model@1",
            "draw-to-show@1", "explain-your-thinking@1",
        })

    def test_malformed_actions_cannot_change_slots_roles_or_answer_space(self):
        for mutate in (
            lambda p: p.pop("accessibleActions"),
            lambda p: p.update(accessibleActions="true"),
            lambda p: p.update(accessibleActions=False),
            lambda p: p["slots"].pop(2),
            lambda p: p["slots"][3].update(stage="practice"),
            lambda p: p["slots"][3].update(role="practice"),
            lambda p: p["slots"][3].update(alternateOf={
                "template": {"id": "draw-to-show", "version": 1}, "reason": "access_surface_unavailable",
            }),
            lambda p: p["slots"][5].update(tier="core"),
            lambda p: p["slots"][4].update(kind="welcome", template=None),
            lambda p: p["slots"][6].update(kind="mcq", template={"id": "choose-answer", "version": 1},
                                           alternateOf={"template": {"id": "put-in-order", "version": 1},
                                                        "reason": "unscored_construct"}),
            lambda p: p["limits"].update(maxOrderItems=2),
        ):
            plan = _guided_plan()
            mutate(plan)
            with self.subTest(plan=plan):
                self.assertTrue(activities.validate_activity_plan(plan))
        for grade, field, cap in (("3", "maxItems", 3), ("10", "maxParts", 2)):
            plan = activities.default_activity_plan(grade, "2")
            plan["accessibleActions"] = True
            plan["limits"][field] = cap
            self.assertTrue(activities.validate_activity_plan(plan))

    def test_unmarked_and_explicitly_disabled_plans_keep_the_original_prompt_and_examples(self):
        for case in _CASES:
            plan = copy.deepcopy(case["plan"])
            original = _prompt(plan, "aac")
            self.assertEqual(activities.extract_lesson_example(original), case["example"])
            plan["accessibleActions"] = False
            self.assertEqual(activities.validate_activity_plan(plan), [])
            self.assertEqual(_prompt(plan, "aac"), original)

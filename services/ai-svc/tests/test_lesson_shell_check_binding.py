"""A generated lesson must bind its practice to a single independent check."""

import json
import unittest
from pathlib import Path

from ai_svc.services import lesson_shell_activities as activities


class ActivityCheckBindingTest(unittest.TestCase):
    def test_valid_shared_plans_keep_their_examples(self):
        fixture = Path(__file__).resolve().parents[3] / "packages/lesson-shell/fixtures/generated-activity-contract.json"
        payload = json.loads(fixture.read_text(encoding="utf-8"))
        for case in payload["cases"]:
            with self.subTest(name=case["name"]):
                self.assertEqual(activities.validate_activity_plan(case["plan"]), [])
                prompt = activities.build_lesson_shell_contract(case["plan"])
                self.assertEqual(activities.extract_lesson_example(prompt), case["example"])

    def test_check_must_name_the_independent_slot(self):
        plan = activities.default_activity_plan("K", "K")
        for target in [None, [], {}, "missing", "s1", "s5", "s8"]:
            with self.subTest(target=target):
                plan["checkSlotId"] = target
                self.assertTrue(activities.validate_activity_plan(plan))

    def test_rejects_multiple_wrong_stage_guided_and_unscored_checks(self):
        for index, edits in [
            (4, {"role": "independent_check"}),
            (6, {"stage": "practice"}),
            (6, {"kind": "guided", "template": {"id": "work-it-together", "version": 1}}),
            (6, {"kind": "ink", "template": {"id": "draw-to-show", "version": 1}}),
            (6, {"role": []}),
            (6, {"alternateOf": {"template": {"id": "draw-to-show", "version": 1}, "reason": []}}),
        ]:
            with self.subTest(edits=edits):
                plan = activities.default_activity_plan("K", "K")
                plan["slots"][index].update(edits)
                self.assertTrue(activities.validate_activity_plan(plan))

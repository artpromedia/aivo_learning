"""The lesson-shell prompt states learning-svc's label caps (2026-12-13).

learning-svc's activity parser refuses a sort-group, sort-item or model-part
label over 40 characters and a model-part role over 80. The prompt did not say
so, and on staging every draft for ccss-math.4.NF.B.3d that passed ai-svc was
refused there (``lesson_gen.schema_invalid``: every ``items.N.label`` of steps
s5 and s7). The caps stated in the prompt are pinned here to the parser's.
"""

from __future__ import annotations

import re
from pathlib import Path

from ai_svc.services import lesson_shell_activities as lsa

_CONTRACT_TS = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "lesson-shell"
    / "src"
    / "generated-activity-contract.ts"
)


def _parser_caps() -> dict[str, int]:
    source = _CONTRACT_TS.read_text(encoding="utf-8")
    caps: dict[str, int] = {}
    for field, pattern in (
        ("group label", r"groups:\s*z\.array\(z\.object\(\{[^}]*label:\s*line\((\d+)\)"),
        ("item label", r"items:\s*z\.array\(z\.object\(\{\s*label:\s*line\((\d+)\)"),
        ("part label", r"parts:\s*z\.array\(z\.object\(\{\s*label:\s*line\((\d+)\)"),
        ("part role", r"parts:\s*z\.array\(z\.object\(\{[^}]*role:\s*line\((\d+)\)"),
    ):
        match = re.search(pattern, source)
        assert match, f"the parser no longer declares the {field} as line(N)"
        caps[field] = int(match.group(1))
    return caps


def test_the_prompt_caps_are_the_parser_caps():
    caps = _parser_caps()
    assert caps == {
        "group label": lsa.LABEL_MAX_CHARS,
        "item label": lsa.LABEL_MAX_CHARS,
        "part label": lsa.LABEL_MAX_CHARS,
        "part role": lsa.ROLE_MAX_CHARS,
    }


def _contract_for(template: str) -> str:
    plan = lsa.default_activity_plan("4", "4")
    if template == "build-the-model@1":
        plan = lsa.default_activity_plan("10", "8")
    return lsa.build_lesson_shell_contract(plan)


def test_the_sort_and_model_rules_state_the_caps():
    sort_rules = [
        line for line in _contract_for("sort-into-groups@1").splitlines()
        if line.startswith("- sort-into-groups@1:")
    ]
    assert any(
        "every group and item label is at most 40 characters" in line for line in sort_rules
    ), sort_rules
    model_rules = [
        line for line in _contract_for("build-the-model@1").splitlines()
        if line.startswith("- build-the-model@1:")
    ]
    assert any(
        "every part label is at most 40 characters and every role at most 80" in line
        for line in model_rules
    ), model_rules


def test_the_examples_shown_to_the_model_keep_within_the_caps():
    for grade in ("4", "7", "10"):
        example = lsa.lesson_example(lsa.default_activity_plan(grade, grade))
        for step in example["steps"]:
            activity = step.get("activity") or {}
            for key in ("groups", "items", "parts"):
                for entry in activity.get(key, []):
                    assert len(entry["label"]) <= lsa.LABEL_MAX_CHARS, entry
                    if "role" in entry:
                        assert len(entry["role"]) <= lsa.ROLE_MAX_CHARS, entry

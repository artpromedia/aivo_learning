"""The Mobile E2E fixture syllabus must parse into objectives.

The staging fixture controller (scripts/ops/staging-fixture-controller-core.mts,
``curriculumFixtureSource``) uploads a small syllabus as the fixture teacher
and needs the draft it becomes to carry an objective 1-1 with a source anchor:
the teacher-curriculum device flows edit and publish that objective. On
staging no model serves the term parser, so the deterministic heuristic
answers.

On 2026-11-15 two Mobile E2E runs (43722369874, 43732098961) stopped at the
fixture preflight with "version … has no objective 1-1 for the flows to
edit": the fixture listed its objectives as bare bullets under each unit
heading, which the heuristic reads as topics. This test runs the controller's
own text through the heuristic so the two files cannot drift apart again.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from ai_svc.services import term_syllabus_parser as tsp

_CONTROLLER = (
    Path(__file__).resolve().parents[3] / "scripts" / "ops" / "staging-fixture-controller-core.mts"
)


def _controller_source() -> str:
    if not _CONTROLLER.is_file():
        pytest.skip(f"{_CONTROLLER} is not in this checkout (service-only context)")
    return _CONTROLLER.read_text(encoding="utf-8")


def _fixture_lines(source: str) -> list[str]:
    """The string literals of the array ``curriculumFixtureSource`` joins."""
    start = source.index("export function curriculumFixtureSource(")
    body = source[start : source.index('].join("\\n")', start)]
    array = body[body.rindex("return [") + len("return [") :]
    lines: list[str] = []
    for raw in array.splitlines():
        item = raw.strip().rstrip(",")
        if not item or item.startswith("//"):
            continue
        if item == "title":
            lines.append("E2E contract curriculum dirty android")
            continue
        assert item.startswith('"') and item.endswith('"'), (
            f"unexpected fixture array item: {raw!r}"
        )
        lines.append(json.loads(item))
    return lines


def _flow_authored_text(source: str) -> str:
    m = re.search(r'export const CURRICULUM_FLOW_AUTHORED_TEXT = ("(?:[^"\\]|\\.)*");', source)
    assert m, "CURRICULUM_FLOW_AUTHORED_TEXT not found in the fixture controller"
    return json.loads(m.group(1))


def test_fixture_syllabus_text_is_found_in_the_controller() -> None:
    lines = _fixture_lines(_controller_source())
    assert lines[0].startswith("E2E "), lines
    assert any(line.startswith("Unit 1:") for line in lines), lines


def test_heuristic_reads_objective_1_1_with_an_anchor_from_the_fixture_syllabus() -> None:
    source = _controller_source()
    text = "\n".join(_fixture_lines(source))
    scope = tsp.parse_term_syllabus_heuristic(text, subject="math", term_count=1)
    units = [u for t in scope["terms"] for u in t["units"]]
    assert units, "the fixture syllabus parsed into no units"
    first = units[0]
    assert first["learning_objectives"], (
        "unit 1 of the fixture syllabus has no objectives: the device flows need an objective 1-1 "
        "(state the objectives under an 'Objectives:' heading)"
    )
    assert len(first["objective_anchors"]) == len(first["learning_objectives"]), first
    # Typing the flows' text into objective 1-1 must change it, or the draft never turns dirty.
    assert first["learning_objectives"][0].strip() != _flow_authored_text(source)
    # Every unit the fixture states keeps at least one objective.
    assert all(u["learning_objectives"] for u in units), [
        u["title"] for u in units if not u["learning_objectives"]
    ]


def test_a_bare_bullet_under_a_unit_heading_is_still_only_a_topic() -> None:
    """Pins the parser rule the fixture has to follow (source fidelity)."""
    text = "\n".join(
        [
            "E2E contract curriculum dirty android",
            "Subject: math  Grade: 3",
            "",
            "Unit 1: Comparing fractions (term 1, 3w)",
            "  - Compare two fractions with the same denominator on a number line.",
            "",
        ]
    )
    units = [
        u
        for t in tsp.parse_term_syllabus_heuristic(text, subject="math")["terms"]
        for u in t["units"]
    ]
    assert units and units[0]["learning_objectives"] == []

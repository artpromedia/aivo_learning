"""Shared cases for the LESSON_STUDIO_V1 suites (test data, no assertions).

``ENVELOPE_PARITY_CASES`` — one change to the kit's ``lever-trial`` example
request and whether the kit's builder (``safeContext`` in ``generate.ts``,
reachable through ``node aivo-lesson.cjs messages``) accepts the result. The
envelope validator in ``ai_svc.services.lesson_studio`` is a port of that
function; ``tests/test_lesson_studio_v1.py`` asserts the pinned verdict for
every case and, when Node is available, asks the reference CLI the same
question.

Characters outside ASCII are built with ``chr`` so the file states exactly
which code points a case uses.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

Mutation = Callable[[dict[str, Any]], Any]

NBSP = chr(0xA0)
BOM = chr(0xFEFF)
LONG_S = chr(0x17F)  # folds to "s" under case-insensitive matching
E_ACUTE = chr(0xE9)
SEEDLING = chr(0x1F331)  # outside the BMP: two UTF-16 code units
CJK = chr(0x690D) + chr(0x7269)


def _ctx(key: str, value: Any) -> Mutation:
    return lambda e: e["context"].__setitem__(key, value)


def _drop(key: str) -> Mutation:
    return lambda e: e["context"].pop(key)


def _support(text: Any) -> Mutation:
    return lambda e: e["context"].__setitem__("supports", [text])


def _assets(kind: str, aliases: Any) -> Mutation:
    return lambda e: e["context"]["allowedAssets"].__setitem__(kind, aliases)


def _sources(value: Any) -> Mutation:
    return lambda e: e["context"].__setitem__("sourceMaterials", value)


def _source_text(text: Any) -> Mutation:
    return _sources([{"label": "Lab notes", "text": text}])


def _reverse_keys(e: dict[str, Any]) -> None:
    e["context"] = dict(reversed(list(e["context"].items())))


ENVELOPE_PARITY_CASES: dict[str, tuple[Mutation, bool]] = {
    # ── accepted ──
    "unchanged": (lambda e: None, True),
    "context keys in another order": (_reverse_keys, True),
    "optional audienceBand omitted": (_drop("audienceBand"), True),
    "optional sourceMaterials omitted": (_drop("sourceMaterials"), True),
    "empty supports": (_ctx("supports", []), True),
    "empty sourceMaterials": (_sources([]), True),
    "excerpt with paragraph breaks": (_source_text("Trial one.\nTrial two.\r\nTrial three."), True),
    "text outside the BMP": (
        _ctx("objective", f"Grow a seedling {SEEDLING} and measure it."),
        True,
    ),
    "accented and CJK text": (_ctx("objective", f"Mide la palanca {E_ACUTE} {CJK}."), True),
    "quotes and backslashes": (_ctx("objective", 'Explain "force" and the \\ sign.'), True),
    "objective at the 900 limit": (_ctx("objective", "a" * 900), True),
    "900 UTF-16 units of astral text": (_ctx("objective", SEEDLING * 450), True),
    "all seven tools": (
        _ctx("allowedTools", ["mark", "order", "model", "compose", "sketch", "board", "observe"]),
        True,
    ),
    "maxChoices 12": (_ctx("maxChoices", 12), True),
    "maxChoices written 2.0": (_ctx("maxChoices", 2.0), True),
    "stepCount 8": (_ctx("stepCount", 8), True),
    "target grade Pre-K": (_ctx("targetGrade", "Pre-K"), True),
    "target grade 12": (_ctx("targetGrade", "12"), True),
    "one-letter alias": (_assets("imageAsset", ["a"]), True),
    "64 aliases": (_assets("audioAsset", [f"clip_{i}" for i in range(64)]), True),
    "the word email without an address": (
        _support("Email the teacher when the table is done."),
        True,
    ),
    "digits that are not an SSN shape": (_support("Use trial 123-456-789 from the sheet."), True),
    "SSN shape inside a word": (_support("Use part x123-45-6789 only."), True),
    "telephone as a topic": (_support("Read the passage about telephone poles."), True),
    # ── refused: undeclared fields ──
    "unknown context field": (_ctx("colour", "blue"), False),
    "learner identifier field": (_ctx("learnerId", "L-1"), False),
    "contact field": (_ctx("guardianEmail", "family@example.org"), False),
    "raw IEP field": (_ctx("iepGoals", ["Reads 40 words a minute."]), False),
    "scoring key field": (_ctx("answerKey", {"1": "longer arm"}), False),
    "prototype key": (_ctx("__proto__", {"x": 1}), False),
    "unknown asset kind": (lambda e: e["context"]["allowedAssets"].update(videoAsset=[]), False),
    "unknown source field": (_sources([{"label": "A", "text": "B", "sourceId": "S1"}]), False),
    "unknown envelope field": (lambda e: e.update(note="x"), False),
    "context is a list": (lambda e: e.update(context=[]), False),
    # ── refused: text the builder will not send ──
    "trailing space": (_ctx("objective", "Infer the trend. "), False),
    "leading no-break space": (_ctx("objective", NBSP + "Infer the trend."), False),
    "trailing byte-order mark": (_ctx("objective", "Infer the trend." + BOM), False),
    "tab inside text": (_ctx("objective", "Infer\tthe trend."), False),
    "line break outside an excerpt": (_ctx("objective", "Infer the trend.\nThen predict."), False),
    "delete character": (_ctx("objective", "Infer the trend." + chr(0x7F) + "x"), False),
    "empty objective": (_ctx("objective", ""), False),
    "objective over the limit": (_ctx("objective", "a" * 901), False),
    "902 UTF-16 units of astral text": (_ctx("objective", SEEDLING * 451), False),
    "email address": (_support("Send the table to jo.smith@example.org."), False),
    "www address": (_support("See www.example.org for the table."), False),
    "http address": (_support("See https://example.org/table."), False),
    "other scheme": (_support("Open ftp://files.example/table."), False),
    "mailto": (_support("Use mailto:teacher@school for help."), False),
    "data URI": (_support("Embed data:text/plain,hello here."), False),
    "file path URI": (_support("Read file:/home/learner/notes."), False),
    "SSN shape": (_support("Record 123-45-6789 on the sheet."), False),
    "SSN shape after an accented letter": (
        _support(f"Caf{E_ACUTE}123-45-6789 on the sheet."),
        False,
    ),
    "UUID": (_support("Profile 3f2b8c1e-9d4a-4c6b-8f1e-2a7d9c0b5e44 needs chunking."), False),
    "labelled telephone": (_support("Telephone: ask the office."), False),
    "labelled student id": (_support("Student ID: 48213 uses a reader."), False),
    "labelled learner id": (_support("learner_id=7 uses a reader."), False),
    "labelled learner id, long s": (_support(f"{LONG_S}tudent id: 7 uses a reader."), False),
    "labelled email address": (_support("Email address: ask the office."), False),
    "audienceBand null": (_ctx("audienceBand", None), False),
    "priorEvidence null": (_ctx("priorEvidence", None), False),
    "language not a string": (_ctx("language", 7), False),
    # ── refused: lists ──
    "no rubric criteria": (_ctx("rubricCriteria", []), False),
    "thirteen rubric criteria": (
        _ctx("rubricCriteria", [f"Criterion {i}." for i in range(13)]),
        False,
    ),
    "duplicate rubric criteria": (
        _ctx("rubricCriteria", ["Cite two pairs.", "Cite two pairs."]),
        False,
    ),
    "nineteen supports": (_ctx("supports", [f"Support {i}." for i in range(19)]), False),
    "support not a string": (_support({"text": "Chunk the source."}), False),
    "supports missing": (_drop("supports"), False),
    # ── refused: numbers and grades ──
    "maxChoices 0": (_ctx("maxChoices", 0), False),
    "maxChoices 13": (_ctx("maxChoices", 13), False),
    "maxChoices 2.5": (_ctx("maxChoices", 2.5), False),
    "maxChoices as text": (_ctx("maxChoices", "2"), False),
    "maxChoices true": (_ctx("maxChoices", True), False),
    "maxChoices null": (_ctx("maxChoices", None), False),
    "stepCount 0": (_ctx("stepCount", 0), False),
    "stepCount 9": (_ctx("stepCount", 9), False),
    "stepCount missing": (_drop("stepCount"), False),
    "target grade 13": (_ctx("targetGrade", "13"), False),
    "target grade 0": (_ctx("targetGrade", "0"), False),
    "target grade PreK": (_ctx("targetGrade", "PreK"), False),
    "target grade lower-case k": (_ctx("targetGrade", "k"), False),
    "target grade as a number": (_ctx("targetGrade", 8), False),
    "target grade with a line break": (_ctx("targetGrade", "8\n"), False),
    # ── refused: tools and assets ──
    "no tools": (_ctx("allowedTools", []), False),
    "duplicate tools": (_ctx("allowedTools", ["compose", "compose"]), False),
    "unknown tool": (_ctx("allowedTools", ["quiz"]), False),
    "tool not a string": (_ctx("allowedTools", [1]), False),
    "asset kind missing": (lambda e: e["context"]["allowedAssets"].pop("audioAsset"), False),
    "assets not an object": (_ctx("allowedAssets", []), False),
    "upper-case alias": (_assets("audioAsset", ["Beat"]), False),
    "URL as an alias": (_assets("audioAsset", ["https://example.org/a.mp3"]), False),
    "alias of 65 characters": (_assets("audioAsset", ["a" * 65]), False),
    "reserved alias": (_assets("imageAsset", ["constructor"]), False),
    "duplicate aliases": (_assets("imageAsset", ["map", "map"]), False),
    "65 aliases": (_assets("audioAsset", [f"clip_{i}" for i in range(65)]), False),
    # ── refused: source materials ──
    "nine excerpts": (_sources([{"label": f"S{i}", "text": "Text."} for i in range(9)]), False),
    "label over 160": (_sources([{"label": "L" * 161, "text": "Text."}]), False),
    "excerpt over 4000": (_source_text("t" * 4001), False),
    "excerpts over 12000 in total": (
        _sources([{"label": f"S{i}", "text": "t" * 4000} for i in range(3)]),
        False,
    ),
    "excerpt missing its text": (_sources([{"label": "Lab notes"}]), False),
    "excerpt text not a string": (_source_text(["Trial one."]), False),
    "excerpt with a URL": (_source_text("Trial one. See https://example.org."), False),
    "excerpt ending in a line break": (_source_text("Trial one.\n"), False),
    "excerpt with a bare carriage return": (_source_text("Trial one.\rTrial two."), False),
    "sourceMaterials null": (_sources(None), False),
}

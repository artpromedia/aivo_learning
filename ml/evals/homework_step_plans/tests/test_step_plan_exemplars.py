"""Validate LJ WS5 homework step-plan exemplars against homework-step-plan/1."""

from __future__ import annotations

import json
import re
from pathlib import Path

EXEMPLARS_PATH = Path(__file__).resolve().parents[1] / "exemplars.json"
REQUIRED_PHASES = ["understand", "plan", "solve", "check"]
REQUIRED_SUBJECTS = {"math", "reading", "writing", "science"}


def test_step_plan_exemplars_match_homework_step_plan_v1_contract() -> None:
    payload = json.loads(EXEMPLARS_PATH.read_text(encoding="utf-8"))
    assert payload["contract"] == "homework-step-plan/1"
    assert payload["dataOrigin"] == "synthetic"
    assert payload["reviewStatus"] == "pending_human_review"
    assert payload["approvedBy"] is None

    exemplars = payload["exemplars"]
    subjects = {e["subject"] for e in exemplars}
    assert REQUIRED_SUBJECTS.issubset(subjects)

    # Every required subject has both English and Spanish exemplars
    for subj in REQUIRED_SUBJECTS:
        locales = {e["locale"] for e in exemplars if e["subject"] == subj}
        assert {"en", "es"}.issubset(locales), f"{subj} missing en or es exemplar"

    ids = set()
    for ex in exemplars:
        assert ex["id"] not in ids
        ids.add(ex["id"])
        assert ex["source"] == "deterministic"
        steps = ex["steps"]
        assert [s["phase"] for s in steps] == REQUIRED_PHASES
        for step in steps:
            prompt = step["learnerPrompt"]
            assert isinstance(prompt, str) and 1 <= len(prompt) <= 220
            # Never embed concrete homework answers in reviewed step prompts
            assert not re.search(r"\b(?:answer\s+is|respuesta\s+es|x\s*=\s*\d)\b", prompt, re.IGNORECASE)

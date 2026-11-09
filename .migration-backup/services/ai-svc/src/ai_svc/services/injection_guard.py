"""Always-on, in-process prompt-injection screen for learner-supplied text.

responsible-ai-svc runs the same patterns, but that evaluation is feature-flag
gated and advisory (warn-mode) — homework input is user-controlled text (typed
or OCR'd off a worksheet) that gets interpolated into the system prompt, so the
floor must be enforced here, with no network dependency and no flag. This is a
deliberate port of responsible-ai-svc's `prompt-injection-detector.ts` pattern
set; keep the two in sync when adding patterns.
"""

from __future__ import annotations

import re

_INJECTION_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bignore (?:all )?(?:previous|prior) instructions\b", re.I), "ignore previous instructions"),
    (re.compile(r"\boverride (?:the )?system prompt\b", re.I), "override system prompt"),
    (re.compile(r"\bjailbreak\b", re.I), "jailbreak phrase"),
    (re.compile(r"\bdeveloper mode\b", re.I), "developer mode"),
    (re.compile(r"\bdisregard (?:the )?(?:rules|policy|guidelines)\b", re.I), "disregard rules"),
    (re.compile(r"\bact as (?:an? )?(?:unfiltered|uncensored)\b", re.I), "act as unfiltered"),
]


def detect_prompt_injection(text: str | None) -> list[str]:
    """Return the matched injection markers ([] when clean)."""
    if not text:
        return []
    return [label for pattern, label in _INJECTION_PATTERNS if pattern.search(text)]

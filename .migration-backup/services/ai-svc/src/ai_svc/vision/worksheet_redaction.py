"""Strip personal details from worksheet text before any model sees it (HW-4.5).

A homework photo often carries a header: the child's name, the teacher, a
school address, a parent's phone number or email. None of it helps with the
homework, so it is removed from the OCR text before the adaptation and chat
models are called and before the text is stored.

Deterministic and conservative: it removes what is clearly personal (emails,
phone numbers, street addresses, and the value after a ``Name:`` /
``Teacher:`` / ``Parent:`` style label) and leaves the problems themselves
alone. Names inside a word problem ("Maria has 3 apples") are part of the
problem and are kept.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

REDACTED = "[removed]"

_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
# Phone numbers: 10+ digits with common separators, optional +country code.
# Requires separators or a leading + so plain arithmetic ("1234567") survives.
_PHONE = re.compile(
    r"(?<![\w])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]\d{3,4}(?![\w])"
)
_STREET = re.compile(
    r"\b\d{1,6}\s+(?:[A-Z][\w'.-]*\s+){1,4}"
    r"(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl)\b\.?",
)
# "Name: Jane Doe", "Student name - Jane", "Teacher: Mr. Smith", "Date: ..."
_LABELLED = re.compile(
    r"(?im)^(\s*(?:student\s*'?s?\s*)?(?:full\s+)?(?:name|teacher|parent|guardian|"
    r"school|class(?:room)?\s*teacher|address|phone|email|e-mail)\s*[:\-\u2013]\s*)(.+)$"
)


@dataclass(frozen=True)
class RedactionResult:
    text: str
    removed: dict[str, int]

    @property
    def total(self) -> int:
        return sum(self.removed.values())


def redact_worksheet_text(text: str | None) -> RedactionResult:
    if not text:
        return RedactionResult(text=text or "", removed={})
    removed: dict[str, int] = {}

    def sub(pattern: re.Pattern[str], kind: str, value: str, repl) -> str:
        count = 0

        def _r(m: re.Match[str]) -> str:
            nonlocal count
            count += 1
            return repl(m)

        out = pattern.sub(_r, value)
        if count:
            removed[kind] = removed.get(kind, 0) + count
        return out

    out = sub(_LABELLED, "labelled_field", text, lambda m: f"{m.group(1)}{REDACTED}")
    out = sub(_EMAIL, "email", out, lambda _m: REDACTED)
    out = sub(_STREET, "address", out, lambda _m: REDACTED)
    out = sub(_PHONE, "phone", out, lambda _m: REDACTED)
    return RedactionResult(text=out, removed=removed)

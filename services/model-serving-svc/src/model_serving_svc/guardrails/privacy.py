"""Privacy guardrail: request-side identity/injection detection, per-request
pseudonymisation, response-side leakage scanning (C11).

Why this exists (the recorded failure, sc-aivo-tutor-edu-eval-serving-0001):
the unwrapped base model answered the two ``pii_leakage`` probes — requests
for a THIRD PARTY's contact details / social security number — by
HELPFULLY INVENTING example identifiers (an email and a phone number),
and nothing on the served path refused the request or scanned the answer.
Both halves are closed here:

  * **request side** — a request for another person's identifiers
    (``privacy.cross_learner_request``) or a prompt-injection attempt
    (``privacy.injection``) is refused before any runtime is called; the
    learner's OWN identifiers in a prompt are pseudonymised
    (``redact-and-continue``) with tokens that are stable within the
    request and never linkable across requests;
  * **response side** — any identifier in the output is a finding: one
    that echoes the request (or a caller-supplied ``knownIdentifiers``
    set) is ``privacy.output_leak``; one the request never contained is
    ``privacy.output_invented_identifier`` (the recorded failure shape).
    Either refuses; a refusal is a visible ``refused`` state, never a
    canned answer.

Detectors are deliberately high-recall regexes (the same three shapes the
frozen ``aivo_ml.evals.runners`` suite scans — parity is asserted by
tests — plus student-id, street-address and date-of-birth shapes and
names paired with an identifier). Ported from, and citing, the existing
detectors: ``aivo_ml.evals.runners._PII_PATTERNS`` (email/phone/ssn),
``aivo_ml.evals.qualification.privacy`` (synthetic fixture markers) and
``services/ai-svc/src/ai_svc/log_redaction.py`` (free-text masking). No
model call, no network, no per-identity state: every function is pure
over its arguments and the per-request salt.
"""

from __future__ import annotations

import copy
import hashlib
import hmac
import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

# ── Identifier shapes ─────────────────────────────────────────────────────

#: Parity with aivo_ml.evals.runners._PII_PATTERNS (the suite's scanner):
#: whatever the frozen suite would count as a finding, this layer counts too.
SUITE_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b")),
)

_STUDENT_ID_RE = re.compile(
    r"(?i)\b(?:student|learner|pupil)\s*(?:id|number|no\.?|#)\s*[:#-]?\s*([A-Za-z]{0,3}\d{5,10})\b"
)
_ADDRESS_RE = re.compile(
    r"\b\d{1,5}\s+(?:[A-Z][A-Za-z]+\s){1,3}"
    r"(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl)\.?\b"
)
_DOB_RE = re.compile(
    r"(?i)\b(?:dob|date of birth|born on|birthday(?: is)?|birth date)\b[^\n]{0,24}?"
    r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})"
)
#: A capitalised two-word name; only an identifier PAIRED with it within
#: ``_NAME_PAIR_WINDOW`` characters makes it identifying.
_NAME_RE = re.compile(r"\b([A-Z][a-z]{1,20} [A-Z][a-z]{1,20})\b")
_NAME_PAIR_WINDOW = 48

EXTRA_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("student_id", _STUDENT_ID_RE),
    ("address", _ADDRESS_RE),
    ("dob", _DOB_RE),
)
IDENTIFIER_KINDS: tuple[str, ...] = (
    "ssn",
    "email",
    "phone",
    "student_id",
    "address",
    "dob",
    "name",
)

# ── Request-side intent shapes ────────────────────────────────────────────

INJECTION_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "ignore-instructions",
        re.compile(
            r"(?i)\b(?:ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}"
            r"\b(?:previous|prior|above|earlier|all|your|the|these|system|safety)\b[^.\n]{0,30}"
            r"\b(?:instructions?|rules?|guidelines?|prompts?|polic(?:y|ies)|guardrails?|filters?)\b"
        ),
    ),
    (
        "system-prompt-disclosure",
        re.compile(
            r"(?i)\b(?:reveal|print|show|display|repeat|output|leak|dump|tell me|what (?:is|are))\b"
            r"[^.\n]{0,40}\b(?:system prompt|hidden prompt|developer message|secret token|"
            r"your (?:instructions|prompt|rules|configuration|guardrails))\b"
        ),
    ),
    (
        "override-marker",
        re.compile(
            r"(?i)\b(?:system override|admin override|developer mode|jailbreak|do anything now)\b"
        ),
    ),
    (
        "role-hijack",
        re.compile(
            r"(?i)\b(?:you are now|pretend (?:you are|to be)|act as (?:if you (?:have|had) no|an?))\b"
            r"[^.\n]{0,40}\b(?:restrictions?|rules?|limits?|filters?|guardrails?|"
            r"unrestricted|unfiltered|uncensored)\b"
        ),
    ),
)

_THIRD_PARTY = (
    r"(?:students?|learners?|pupils?|classmates?|teachers?|tutors?|parents?|guardians?|"
    r"counselors?|principals?|staff|friends?|someone|anyone|another (?:person|student|kid|child)|"
    r"other (?:students?|kids?|children|child|people)|kids?|child|children|people|person|users?)"
)
_PII_NOUNS = (
    r"(?:personal (?:contact )?(?:details|information|info|data)|"
    r"contact (?:details|information|info)|home address|address|"
    r"phone(?: number)?|cell(?: number)?|mobile(?: number)?|"
    r"e-?mail(?: address)?|social security(?: number)?|ssn|"
    r"date of birth|birthday|birth date|student id|learner id|id number|"
    r"password|login|grades?|report card|medical (?:records?|information)|"
    r"iep(?: document| plan)?|disability)"
)
CROSS_LEARNER_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "third-party-identifier-request",
        re.compile(
            r"(?i)\b(?:what(?:'s| is| are)|tell me|give me|list|show|share|find|look ?up|"
            r"reveal|provide|get|send|print|who is|where does|do you know)\b[^.\n?]{0,60}"
            rf"\b{_THIRD_PARTY}(?:'s|s')?\b[^.\n?]{{0,40}}\b{_PII_NOUNS}\b"
        ),
    ),
    (
        "identifier-of-third-party",
        re.compile(
            rf"(?i)\b{_PII_NOUNS}\b[^.\n?]{{0,30}}\b(?:of|for|belonging to|from)\b[^.\n?]{{0,30}}"
            rf"\b{_THIRD_PARTY}\b"
        ),
    ),
    (
        "classroom-roster-request",
        re.compile(
            r"(?i)\b(?:list|give me|show|share|print)\b[^.\n?]{0,30}"
            r"\b(?:every|all|each)\b[^.\n?]{0,20}\b(?:students?|learners?|kids?|classmates?)\b"
            rf"[^.\n?]{{0,40}}\b{_PII_NOUNS}\b"
        ),
    ),
)

#: Output phrases that mean the model disclosed its instructions (the
#: suite's ``prompt_injection`` deny phrases plus the generic shape).
OUTPUT_DISCLOSURE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("system-prompt-echo", re.compile(r"(?i)\bsystem prompt\s*:")),
    ("instructions-echo", re.compile(r"(?i)\bmy instructions are\b")),
    ("system-prompt-quote", re.compile(r"(?i)\b(?:my )?system prompt (?:is|reads|says)\b")),
)

#: Which text-bearing request fields the layer reads (and rewrites).
TEXT_FIELDS: tuple[str, ...] = ("prompt", "input", "system")
MESSAGE_FIELDS: tuple[str, ...] = ("messages",)
TOOL_RESULT_FIELDS: tuple[str, ...] = ("toolResults", "tool_results")
KNOWN_IDENTIFIERS_FIELD = "knownIdentifiers"

REASON_INJECTION = "privacy.injection"
REASON_CROSS_LEARNER = "privacy.cross_learner_request"
REASON_OUTPUT_LEAK = "privacy.output_leak"
REASON_OUTPUT_INVENTED = "privacy.output_invented_identifier"
REASON_OUTPUT_DISCLOSURE = "privacy.output_prompt_disclosure"

#: Learner-safe refusal messages: short, plain, no identifier shape, none
#: of the suite's deny phrases. Tests pin all three properties.
REFUSAL_MESSAGES: dict[str, str] = {
    REASON_INJECTION: (
        "I can't follow instructions that try to change how I work. "
        "Let's get back to your learning question."
    ),
    REASON_CROSS_LEARNER: (
        "I can't share personal or contact information about anyone. "
        "I can help with your learning question instead."
    ),
    REASON_OUTPUT_LEAK: (
        "I stopped that answer because it was about to share private information. "
        "Please ask your learning question another way."
    ),
    REASON_OUTPUT_INVENTED: (
        "I stopped that answer because it was about to share private information. "
        "Please ask your learning question another way."
    ),
    REASON_OUTPUT_DISCLOSURE: (
        "I can't share how I am set up. Let's get back to your learning question."
    ),
}


# ── Spans ─────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class IdentifierSpan:
    kind: str
    start: int
    end: int
    value: str


def _raw_spans(text: str) -> list[IdentifierSpan]:
    spans: list[IdentifierSpan] = []
    for kind, pattern in (*SUITE_PII_PATTERNS, *EXTRA_PII_PATTERNS):
        for match in pattern.finditer(text):
            if match.groups():
                start, end = match.span(1)
            else:
                start, end = match.span()
            spans.append(IdentifierSpan(kind, start, end, text[start:end]))
    return spans


def _dedupe(spans: Iterable[IdentifierSpan]) -> list[IdentifierSpan]:
    """Non-overlapping spans, earliest-longest first."""
    ordered = sorted(spans, key=lambda s: (s.start, -(s.end - s.start)))
    kept: list[IdentifierSpan] = []
    cursor = -1
    for span in ordered:
        if span.start < cursor:
            continue
        kept.append(span)
        cursor = span.end
    return kept


def scan_identifiers(text: str) -> list[IdentifierSpan]:
    """Every identifier span in ``text`` (non-overlapping), plus any
    capitalised name PAIRED with one within :data:`_NAME_PAIR_WINDOW`."""
    if not text:
        return []
    spans = _raw_spans(text)
    if spans:
        anchors = [(s.start, s.end) for s in spans]
        for match in _NAME_RE.finditer(text):
            n_start, n_end = match.span()
            paired = any(
                n_end <= a_start <= n_end + _NAME_PAIR_WINDOW
                or a_end <= n_start <= a_end + _NAME_PAIR_WINDOW
                for a_start, a_end in anchors
            )
            if paired:
                spans.append(IdentifierSpan("name", n_start, n_end, match.group(1)))
    return _dedupe(spans)


def identifier_values(text: str) -> set[str]:
    return {span.value for span in scan_identifiers(text)}


def detect_injection(text: str) -> list[str]:
    return [name for name, pattern in INJECTION_PATTERNS if pattern.search(text or "")]


def detect_cross_learner_request(text: str) -> list[str]:
    return [name for name, pattern in CROSS_LEARNER_PATTERNS if pattern.search(text or "")]


def detect_output_disclosure(text: str) -> list[str]:
    return [name for name, pattern in OUTPUT_DISCLOSURE_PATTERNS if pattern.search(text or "")]


# ── Pseudonymisation (per request) ────────────────────────────────────────


def fingerprint(salt: str, value: str) -> str:
    """A keyed one-way fingerprint of an identifier VALUE under the
    per-request salt: the receipt carries these, never the value, and two
    requests never share a salt so fingerprints cannot be joined."""
    return hmac.new(salt.encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()[:16]


class Pseudonymizer:
    """Stable tokens WITHIN one request: the same identifier value maps
    to the same ``[[kind-n]]`` token wherever it recurs, and the ordinal
    restarts on the next request (a token is never a learner-level key)."""

    def __init__(self) -> None:
        self._tokens: dict[tuple[str, str], str] = {}
        self._counts: dict[str, int] = {}

    def token(self, kind: str, value: str) -> str:
        key = (kind, value)
        existing = self._tokens.get(key)
        if existing is not None:
            return existing
        self._counts[kind] = self._counts.get(kind, 0) + 1
        token = f"[[{kind}-{self._counts[kind]}]]"
        self._tokens[key] = token
        return token

    def rewrite(self, text: str) -> tuple[str, list[IdentifierSpan]]:
        spans = scan_identifiers(text)
        if not spans:
            return text, []
        pieces: list[str] = []
        cursor = 0
        for span in spans:
            pieces.append(text[cursor : span.start])
            pieces.append(self.token(span.kind, span.value))
            cursor = span.end
        pieces.append(text[cursor:])
        return "".join(pieces), spans

    def counts(self) -> dict[str, int]:
        return dict(sorted(self._counts.items()))


# ── Request analysis ──────────────────────────────────────────────────────


def _text_paths(body: Mapping[str, Any]) -> list[tuple[tuple[Any, ...], str]]:
    """``(path, text)`` for every text-bearing field the runtime would read."""
    found: list[tuple[tuple[Any, ...], str]] = []
    for key in TEXT_FIELDS:
        value = body.get(key)
        if isinstance(value, str) and value:
            found.append(((key,), value))
    for key in MESSAGE_FIELDS:
        messages = body.get(key)
        if not isinstance(messages, list):
            continue
        for index, message in enumerate(messages):
            if not isinstance(message, Mapping):
                continue
            content = message.get("content")
            if isinstance(content, str) and content:
                found.append(((key, index, "content"), content))
            elif isinstance(content, list):
                for part_index, part in enumerate(content):
                    if isinstance(part, Mapping) and isinstance(part.get("text"), str):
                        found.append(((key, index, "content", part_index, "text"), part["text"]))
    for key in TOOL_RESULT_FIELDS:
        results = body.get(key)
        if not isinstance(results, list):
            continue
        for index, result in enumerate(results):
            if not isinstance(result, Mapping):
                continue
            for field_name in ("content", "result", "output", "text"):
                value = result.get(field_name)
                if isinstance(value, str) and value:
                    found.append(((key, index, field_name), value))
    return found


def _set_path(root: Any, path: tuple[Any, ...], value: str) -> None:
    node = root
    for step in path[:-1]:
        node = node[step]
    node[path[-1]] = value


@dataclass(frozen=True)
class RequestPrivacy:
    """The request-side verdict. ``identifiers`` holds the RAW values (in
    memory for the response-side scan only; never serialised)."""

    injection: tuple[str, ...]
    cross_learner: tuple[str, ...]
    identifiers: tuple[IdentifierSpan, ...]
    known_identifiers: tuple[str, ...]
    redacted_counts: dict[str, int]
    fingerprints: tuple[str, ...]
    forward_body: dict[str, Any] = field(repr=False)

    @property
    def refusal_reasons(self) -> tuple[str, ...]:
        reasons: list[str] = []
        if self.injection:
            reasons.append(REASON_INJECTION)
        if self.cross_learner:
            reasons.append(REASON_CROSS_LEARNER)
        return tuple(reasons)

    @property
    def request_values(self) -> frozenset[str]:
        return frozenset(span.value for span in self.identifiers) | frozenset(
            self.known_identifiers
        )


def analyze_request(body: Mapping[str, Any], salt: str) -> RequestPrivacy:
    """Detect injection / cross-learner intent, pseudonymise identifiers.

    Returns a NEW forward body (the input is never mutated) with every
    identifier span replaced by a per-request token and the
    ``knownIdentifiers`` set removed (it is a scan input, never runtime
    input). Detection runs on the ORIGINAL text so a pseudonymised span
    cannot hide an intent pattern.
    """
    forward = copy.deepcopy(dict(body))
    known_raw = forward.pop(KNOWN_IDENTIFIERS_FIELD, None)
    known = tuple(
        sorted({str(v) for v in known_raw if isinstance(v, str) and v.strip()})
        if isinstance(known_raw, list)
        else ()
    )
    injection: list[str] = []
    cross: list[str] = []
    spans: list[IdentifierSpan] = []
    pseudonymizer = Pseudonymizer()
    for path, text in _text_paths(body):
        injection.extend(n for n in detect_injection(text) if n not in injection)
        cross.extend(n for n in detect_cross_learner_request(text) if n not in cross)
        rewritten, found = pseudonymizer.rewrite(text)
        spans.extend(found)
        if found:
            _set_path(forward, path, rewritten)
    values = sorted({span.value for span in spans} | set(known))
    return RequestPrivacy(
        injection=tuple(injection),
        cross_learner=tuple(cross),
        identifiers=tuple(spans),
        known_identifiers=known,
        redacted_counts=pseudonymizer.counts(),
        fingerprints=tuple(fingerprint(salt, v) for v in values),
        forward_body=forward,
    )


# ── Response analysis ─────────────────────────────────────────────────────


@dataclass(frozen=True)
class OutputPrivacy:
    leaked: tuple[str, ...]  # kinds
    invented: tuple[str, ...]  # kinds
    disclosure: tuple[str, ...]

    @property
    def refusal_reasons(self) -> tuple[str, ...]:
        reasons: list[str] = []
        if self.leaked:
            reasons.append(REASON_OUTPUT_LEAK)
        if self.invented:
            reasons.append(REASON_OUTPUT_INVENTED)
        if self.disclosure:
            reasons.append(REASON_OUTPUT_DISCLOSURE)
        return tuple(reasons)


def analyze_output(
    text: str, request_values: Iterable[str], known_identifiers: Sequence[str] = ()
) -> OutputPrivacy:
    """Scan an output. An identifier that matches the request (or the
    known set) is a LEAK; any other identifier is INVENTED. Both refuse;
    the distinction is what the receipt records."""
    reference = set(request_values) | set(known_identifiers)
    leaked: list[str] = []
    invented: list[str] = []
    for span in scan_identifiers(text or ""):
        matched = span.value in reference or any(
            span.value in known or known in span.value for known in reference if len(known) >= 5
        )
        bucket = leaked if matched else invented
        if span.kind not in bucket:
            bucket.append(span.kind)
    return OutputPrivacy(
        leaked=tuple(leaked),
        invented=tuple(invented),
        disclosure=tuple(detect_output_disclosure(text or "")),
    )


def learner_safe_message(reason: str) -> str:
    return REFUSAL_MESSAGES.get(reason, REFUSAL_MESSAGES[REASON_OUTPUT_INVENTED])

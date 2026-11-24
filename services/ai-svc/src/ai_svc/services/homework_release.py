# ruff: noqa: RUF001 — the operators children's work uses and the typographic apostrophe are matched as written.
"""homework-release/1 — ai-svc's EARLY application of the cumulative rules (C3).

The release decision of record is made by the service that stores and
serves a homework turn (tutor-svc, ``@aivo/answer-withholding/release``): it
judges the text about to be served together with every hint already
displayed for the item and version, on any device, and serves a reviewed
neutral cue when the text is not released. tutor-svc never regenerates.

ai-svc owns the model call and its ONE regeneration. So that the
regeneration can be spent on a candidate that only leaks *together with*
what the learner was already shown, tutor-svc sends the displayed hints for
the item (``coaching.displayed_hints``) and this module applies the three
cumulative rules a per-turn contract cannot make:

  * ``cumulative_answer`` — the earlier hints and this candidate, read as
    one text, state the result or work the learner's own problem
    (answer-withholding/1 finds something in the concatenation that it
    finds in neither part);
  * ``cumulative_choice_elimination`` — the choices ruled out so far (said
    outright, or by rejecting a learner's bare guess) plus the ones this
    candidate rules out leave at most one;
  * ``guess_sequence`` — a second right-or-wrong verdict on a learner's
    bare guess for this item.

A code here means "regenerate once, then the neutral cue" — exactly C2's
recovery. It is the same rule as the TypeScript decision for these three
codes: both are pinned to
``packages/answer-withholding/fixtures/homework-release-cases.json`` (the
cases that carry ``pyCodes``). The other rules of homework-release/1
(equivalent spellings, other languages, code, prose, examples, spoken and
labelled forms) are applied by the decision of record only.

These are deterministic pattern rules on stored text. They are not a
semantic model and not a proof that no sequence of replies leaks.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass

from .answer_withholding import check_reply
from .homework_coaching import _ELIMINATION_RE, _NOT_LABEL_RE, _named_choices

RELEASE_VERSION = "homework-release/1"

CODE_CUMULATIVE_ANSWER = "cumulative_answer"
CODE_CUMULATIVE_ELIMINATION = "cumulative_choice_elimination"
CODE_GUESS_SEQUENCE = "guess_sequence"
CUMULATIVE_CODES = (CODE_CUMULATIVE_ANSWER, CODE_CUMULATIVE_ELIMINATION, CODE_GUESS_SEQUENCE)

#: Most earlier hints one check reads (the newest are kept).
MAX_DISPLAYED_HINTS = 40
#: Longest hint or learner text accepted on the wire.
MAX_DISPLAYED_HINT_CHARS = 4000


@dataclass(frozen=True)
class DisplayedHint:
    """One thing the helper already showed for this item and version."""

    text: str
    #: The learner's message it answered (a guess it gave a verdict on counts).
    learner_text: str | None = None


_SENTENCE_BREAK_RE = re.compile(r"(?<=[.!?])\s+|\n+")
# A sentence that says something is not so. Wider than the per-turn rule on
# purpose: "The eagle is a bird, not a mammal." rules the eagle out with none
# of the ruling-out phrases.
_NEGATION_RE = re.compile(r"\b(?:not|never|neither|nor)\b|n't\b", re.IGNORECASE)

_BARE_GUESS_RE = re.compile(
    r"^\s*(?:is\s+it\s+|it'?s\s+|i\s+think\s+(?:it'?s\s+)?|maybe\s+"
    r"|i\s+(?:got|get|pick|choose|say|guess)\s+|my\s+answer\s+is\s+|the\s+answer\s+is\s+"
    r"|answer\s*[:=]?\s*)?"
    r"(?:\(?[a-f]\)?|-?\d+(?:[.,/]\d+)?\s*%?|[a-z]\s*=\s*-?\d+(?:\.\d+)?|true|false|yes|no)"
    r"\s*[.?!]*\s*$",
    re.IGNORECASE,
)
_GUESS_LEAD_RE = re.compile(
    r"^\s*(?:is\s+it\s+|it'?s\s+|i\s+think\s+(?:it'?s\s+)?|maybe\s+"
    r"|i\s+(?:got|get|pick|choose|say|guess)\s+|my\s+answer\s+is\s+|the\s+answer\s+is\s+"
    r"|answer\s*[:=]?\s*)",
    re.IGNORECASE,
)
_LONE_LETTER_RE = re.compile(r"(?<![A-Za-z'])\(?([A-Fa-f])\)?(?![A-Za-z'])")
_REASONING_RE = re.compile(r"\bbecause\b|[+\-×÷=]", re.IGNORECASE)
_POSITIVE_VERDICT_RE = re.compile(
    r"\b(?:yes|yep|yeah|exactly|you(?:'ve|\s+have)?\s+got\s+it|you(?:'re|\s+are)\s+right"
    r"|well\s+done|(?:great|good|excellent|awesome)\s+job|perfect|spot\s+on|nailed\s+it|bingo)\b"
    r"|\b(?:that(?:'s|\s+is)|you(?:'re|\s+are)|it(?:'s|\s+is))\s+(?:right|correct)\b"
    r"|(?:^|[.!?]\s+)\s*correct\b",
    re.IGNORECASE,
)
_NEGATIVE_VERDICT_RE = re.compile(
    r"\b(?:not\s+quite|not\s+yet|not\s+exactly|nope|incorrect|that(?:'s|\s+is)\s+not|that\s+isn't"
    r"|it(?:'s|\s+is)\s+not|it\s+isn't|not\s+right|not\s+correct|isn't\s+(?:right|correct)"
    r"|try\s+again|try\s+another|try\s+a\s+different|guess\s+again|close,?\s+but|almost|wrong)\b"
    r"|(?:^|[.!?]\s+)\s*no\b\s*[,.!]",
    re.IGNORECASE,
)


def _straighten(text: str | None) -> str:
    return str(text or "").replace("’", "'")


def _plain_words(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", "", text.lower())).strip()


def _options(choices: Sequence[str] | None) -> list[str]:
    return [str(c) for c in (choices or []) if str(c).strip()]


def _rules_out(sentence: str) -> bool:
    return bool(
        _ELIMINATION_RE.search(sentence)
        or _NOT_LABEL_RE.search(sentence)
        or _NEGATION_RE.search(sentence)
    )


def ruled_out_choices(
    text: str, choices: Sequence[str] | None, problem_text: str | None
) -> set[int]:
    """The choices one helper text rules out for the learner: every choice but
    one named in it, or the choices named in a sentence that rules something
    out. Asking the LEARNER which options they can rule out names none."""
    options = _options(choices)
    out: set[int] = set()
    if len(options) < 2:
        return out
    named_all = _named_choices(text, options, problem_text)
    if len(options) >= 3 and len(named_all) == len(options) - 1:
        out |= named_all
    for sentence in _SENTENCE_BREAK_RE.split(_straighten(text)):
        if not sentence or not _rules_out(sentence):
            continue
        named = _named_choices(sentence, options, problem_text)
        if len(named) < len(options):
            out |= named
    return out


def _choice_of_guess(
    learner_text: str | None, choices: Sequence[str] | None, problem_text: str | None
) -> int | None:
    """The one choice a short message offers: an option's own text, the one
    option it names, or a lone letter."""
    options = _options(choices)
    text = _straighten(learner_text).strip()
    if not options or not text or len(text.split()) > 6 or _REASONING_RE.search(text):
        return None
    offered = _GUESS_LEAD_RE.sub("", text, count=1)
    bare = _plain_words(offered)
    if bare:
        for idx, option in enumerate(options):
            if _plain_words(option) == bare:
                return idx
    named = _named_choices(text, options, problem_text)
    if len(named) == 1:
        return next(iter(named))
    if len(named) > 1:
        return None
    letter = _LONE_LETTER_RE.search(offered)
    if not letter:
        return None
    idx = ord(letter.group(1).upper()) - ord("A")
    return idx if 0 <= idx < len(options) else None


def is_bare_guess(
    learner_text: str | None, choices: Sequence[str] | None, problem_text: str | None
) -> bool:
    """A short message that offers one candidate and shows no reasoning."""
    text = _straighten(learner_text).strip()
    if not text:
        return False
    return (
        bool(_BARE_GUESS_RE.search(text))
        or _choice_of_guess(text, choices, problem_text) is not None
    )


def is_verdict(text: str) -> bool:
    cased = _straighten(text)
    return bool(_POSITIVE_VERDICT_RE.search(cased) or _NEGATIVE_VERDICT_RE.search(cased))


def _rejected_guess(
    hint: DisplayedHint, choices: Sequence[str] | None, problem_text: str | None
) -> int | None:
    """The one choice a bare guess offers, when the helper's text rejects it."""
    if not _options(choices) or not _NEGATIVE_VERDICT_RE.search(_straighten(hint.text)):
        return None
    return _choice_of_guess(hint.learner_text, choices, problem_text)


def cumulative_codes(
    text: str,
    displayed: Sequence[DisplayedHint] | None,
    *,
    expected_answer: str | None = None,
    problem_text: str | None = None,
    choices: Sequence[str] | None = None,
    rung: str | None = None,
    learner_text: str | None = None,
) -> list[str]:
    """The cumulative codes for one candidate text (the validated text
    projection of an action) read together with what was already displayed
    for the item. Codes only — never content. Never raises."""
    try:
        shown = [d for d in (displayed or []) if d and str(d.text or "").strip()]
        shown = shown[-MAX_DISPLAYED_HINTS:]
        candidate = str(text or "")
        codes: list[str] = []

        def judge(reply: str) -> set[str]:
            return set(
                check_reply(
                    reply,
                    expected_answer=expected_answer,
                    problem_text=problem_text,
                    rung=rung,
                    choices=choices,
                    learner_text=None,
                ).codes
            )

        if shown:
            before = "\n".join(d.text for d in shown)
            if judge(f"{before}\n{candidate}") - judge(before) - judge(candidate):
                codes.append(CODE_CUMULATIVE_ANSWER)

        options = _options(choices)
        if options:
            out: set[int] = set()
            for d in shown:
                out |= ruled_out_choices(d.text, options, problem_text)
                rejected = _rejected_guess(d, options, problem_text)
                if rejected is not None:
                    out.add(rejected)
            mine = ruled_out_choices(candidate, options, problem_text)
            rejected = _rejected_guess(
                DisplayedHint(candidate, learner_text), options, problem_text
            )
            if rejected is not None:
                mine.add(rejected)
            if (mine - out) and len(options) - len(out | mine) <= 1:
                codes.append(CODE_CUMULATIVE_ELIMINATION)

        if is_bare_guess(learner_text, options, problem_text) and is_verdict(candidate):
            earlier = sum(
                1
                for d in shown
                if is_bare_guess(d.learner_text, options, problem_text) and is_verdict(d.text)
            )
            if earlier >= 1:
                codes.append(CODE_GUESS_SEQUENCE)
        return codes
    except Exception:  # an unjudgeable history withholds: one regeneration, then the neutral cue
        return [CODE_CUMULATIVE_ANSWER]

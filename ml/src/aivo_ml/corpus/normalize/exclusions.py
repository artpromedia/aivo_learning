"""Third-party / assessment / teacher-only / licence-marker / trademark
detection (CC-25) — and the card-scope grammar that ties a source card's
``thirdPartyExclusions`` and its ineligible descendant cards to exact
locators.

Every detector returns :class:`Finding` rows naming the exclusion KIND,
the reason, the disposition and which channels the finding withholds the
unit from. Detectors never edit text: the pipeline records the finding
(with a masked excerpt) and routes the unit accordingly. Fail-closed
posture throughout — an unparseable card scope withholds the WHOLE
object from training, a licence marker that names a licence the card
does not carry quarantines the unit, "used with permission" quarantines.
"""

from __future__ import annotations

import re
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Any
from urllib.parse import urljoin, urlsplit

from .parsers.base import AssetRef, safe_reference
from .schemas import Detector

#: 1.1.0 — answer-key / solutions / marking-scheme markers are detected in
#: the unit TEXT (not only in headings), "The answer is …" splits exercise
#: stems, teacher-only markers are searched over the whole unit, and asset
#: references match a card URL only by exact normalized equality.
#: 1.2.0 — a finding on a CURRICULUM STANDARD withholds every channel
#: (the reference graph carries the standard's text, so a separately
#: licensed / quoted / teacher-only / answer-key statement never becomes a
#: node); table-header answer keys (``Question | Answer``); the recorded
#: answer-marker reason is reduced to its letters so it can never carry an
#: address or number from the matched text.
#: 1.3.0 — the abbreviated answer markers ``Ans:`` / ``Ans.`` / ``Key:``
#: (colon immediately, so "Key vocabulary:" is not one) and a marker right
#: after a question label (``Q2 Ans:``); teacher-only markers ``For
#: teachers:`` and ``teacher's answer / solution / key``; and the
#: descendant-card scope link is a strict ONE-TO-ONE correspondence
#: (``link_descendants_to_scopes``) — one matched scope can no longer vouch
#: for every descendant that merely shares its licence identifier.
EXCLUSIONS_VERSION = "1.3.0"
DETECTOR = Detector("exclusions", EXCLUSIONS_VERSION)

TEXT_CHANNELS: tuple[str, ...] = ("training", "reference_text")
ALL_CHANNELS: tuple[str, ...] = ("training", "reference_text", "reference_graph")
#: Unit kinds whose text is ALSO published through a non-text channel: a
#: curriculum standard's objective text, label and notes are copied onto
#: its reference-graph node, so any finding that would withhold the text
#: channels must withhold the graph as well. Nothing else reaches the graph.
GRAPH_BEARING_UNIT_KINDS: tuple[str, ...] = ("curriculum_standard",)


def withheld_channels_for(unit_kind: str | None) -> tuple[str, ...]:
    """The channels a text-level finding withholds for this unit kind:
    the text channels for prose, EVERY channel for a graph-bearing unit."""
    return ALL_CHANNELS if unit_kind in GRAPH_BEARING_UNIT_KINDS else TEXT_CHANNELS


@dataclass(frozen=True)
class Finding:
    kind: str
    reason: str
    disposition: str
    #: Raw matched text — the pipeline masks it before it is recorded.
    excerpt: str
    withheld: tuple[str, ...]


# ── Licence markers (shared with boilerplate removal) ────────────────

#: (family, pattern) — most specific first; ``licence_markers`` returns
#: every family that matched, so "CC BY-NC" never reads as "CC BY".
LICENCE_MARKER_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "CC-BY-NC-ND",
        re.compile(
            r"CC[\s-]?BY[\s-]?NC[\s-]?ND|Attribution[\s-]?Non[\s-]?Commercial[\s-]?No[\s-]?Derivatives|/by-nc-nd/",
            re.IGNORECASE,
        ),
    ),
    (
        "CC-BY-NC-SA",
        re.compile(
            r"CC[\s-]?BY[\s-]?NC[\s-]?SA|Attribution[\s-]?Non[\s-]?Commercial[\s-]?Share[\s-]?Alike|/by-nc-sa/",
            re.IGNORECASE,
        ),
    ),
    (
        "CC-BY-NC",
        re.compile(
            r"CC[\s-]?BY[\s-]?NC\b|Attribution[\s-]?Non[\s-]?Commercial\b|/by-nc/", re.IGNORECASE
        ),
    ),
    (
        "CC-BY-ND",
        re.compile(
            r"CC[\s-]?BY[\s-]?ND\b|Attribution[\s-]?No[\s-]?Derivatives|/by-nd/", re.IGNORECASE
        ),
    ),
    (
        "CC-BY-SA",
        re.compile(
            r"CC[\s-]?BY[\s-]?SA\b|Attribution[\s-]?Share[\s-]?Alike|/by-sa/", re.IGNORECASE
        ),
    ),
    ("CC-BY", re.compile(r"\bCC[\s-]?BY\b|Creative Commons Attribution\b|/by/\d", re.IGNORECASE)),
    ("CC0", re.compile(r"\bCC0\b|creativecommons\.org/publicdomain/zero", re.IGNORECASE)),
    ("OGL", re.compile(r"Open Government Licen[cs]e|\bOGL\b", re.IGNORECASE)),
    ("GFDL", re.compile(r"GNU Free Documentation Licen[cs]e|\bGFDL\b", re.IGNORECASE)),
    ("MIT", re.compile(r"\bMIT Licen[cs]e\b", re.IGNORECASE)),
    ("Apache-2.0", re.compile(r"\bApache Licen[cs]e\b", re.IGNORECASE)),
    (
        "public-domain",
        re.compile(r"\bpublic domain\b|creativecommons\.org/publicdomain/mark", re.IGNORECASE),
    ),
    ("all-rights-reserved", re.compile(r"\ball rights reserved\b", re.IGNORECASE)),
    (
        "used-with-permission",
        re.compile(
            r"\b(?:used|reproduced|reprinted|included)\s+(?:by|with)\s+(?:kind\s+)?permission\b"
            r"|\bby permission of\b|\bcourtesy of\b",
            re.IGNORECASE,
        ),
    ),
)

_NARROWER_FIRST = ("CC-BY-NC-ND", "CC-BY-NC-SA", "CC-BY-NC", "CC-BY-ND", "CC-BY-SA", "CC-BY")


def licence_markers(text: str) -> list[str]:
    """Every licence family the text names (most specific match wins for
    the CC family: "CC BY-NC" is reported once, as CC-BY-NC)."""
    found: list[str] = []
    for family, pattern in LICENCE_MARKER_PATTERNS:
        if pattern.search(text):
            found.append(family)
    if any(f in found for f in _NARROWER_FIRST[:-1]) and "CC-BY" in found:
        found.remove("CC-BY")
    for wider, narrower in (("CC-BY-NC", "CC-BY-NC-ND"), ("CC-BY-NC", "CC-BY-NC-SA")):
        if narrower in found and wider in found:
            found.remove(wider)
    return found


def licence_family(identifier: str) -> str:
    """The card's licence identifier reduced to its family for marker comparison."""
    ident = identifier.strip()
    upper = ident.upper()
    if upper.startswith("CC0"):
        return "CC0"
    if upper.startswith("CC-BY"):
        return re.sub(r"-\d.*$", "", upper).replace("-US", "")
    if upper.startswith("OGL"):
        return "OGL"
    if upper.startswith("GFDL"):
        return "GFDL"
    if upper.startswith("APACHE"):
        return "Apache-2.0"
    if upper == "MIT":
        return "MIT"
    if ident == "public-domain":
        return "public-domain"
    return ident


def marker_compatible(marker: str, card_identifier: str) -> bool:
    """Does a licence marker in the text agree with the card's licence?"""
    family = licence_family(card_identifier)
    if marker in ("all-rights-reserved", "used-with-permission"):
        return False
    return marker == family


# ── Text-level detectors ─────────────────────────────────────────────

ASSESSMENT_RE = re.compile(
    r"\b(?:answer\s*keys?|answers?\s*(?:sheet|section)|answers|marking\s*scheme|mark\s*scheme|"
    r"scoring\s*(?:guide|key|rubric)|solutions?|tests?|quiz(?:zes)?|exams?|examination|"
    r"assessments?|end[-\s]of[-\s](?:unit|chapter|topic)\s+(?:test|check)|"
    r"practice\s+test|mock\s+exam|checkpoint)\b",
    re.IGNORECASE,
)
#: An explicit answer marker at the start of a line, of a sentence, or right
#: after a question label (``Q2 Ans:``): ``Answer:`` · ``Answers:`` ·
#: ``Answer key:`` · ``Ans:`` · ``Ans.`` · ``Key:`` · ``Solution:`` ·
#: ``Correct answer:`` · ``Model answer:``. Sentence-start (after . ! ? ; :
#: or a closing bracket) rather than after ANY whitespace, so "there are
#: two solutions: fold or cut" in instructional prose is not an answer key;
#: ``Key`` must carry its colon immediately, so "Key vocabulary:" is not one.
ANSWER_LINE_RE = re.compile(
    r"(?:^|(?<=\n)|(?<=[.!?;:)\]]\s)|(?<=\bQ\d\s)|(?<=\bQ\d\d\s))"
    r"(?:(?:answers?(?:\s*keys?)?|ans|solutions?|(?:correct|model)\s+answers?|keys?)"
    r"\s*[:：]\s*"  # noqa: RUF001
    r"|ans\.\s*)",
    re.IGNORECASE,
)
#: A block that LEADS with an answer-key marker and reaches a colon within
#: 80 characters: ``Answers: 1. …``, ``Ans: …``, ``Solutions to the practice
#: questions: …``, ``Marking scheme: …``, ``Mark scheme for section B: …``,
#: ``Scoring guide: …`` — or leads with ``Ans.`` / ``Key:``. Applied to the
#: unit text itself so an answer list under a neutral "Practice" heading is
#: still an answer key.
ANSWER_BLOCK_RE = re.compile(
    r"^\s*(?:"
    r"(?:answers?(?:\s*keys?)?|ans|solutions?|(?:marking|mark)\s*schemes?|"
    r"scoring\s*(?:guides?|keys?|rubrics?)|(?:correct|model)\s+answers?|worked\s+solutions?)"
    r"\b[^\n:：]{0,80}[:：]"  # noqa: RUF001
    r"|ans\.\s|keys?\s*[:：])",  # noqa: RUF001
    re.IGNORECASE,
)
#: The sentence-form answer key — "The answer is …", "Correct answer is …",
#: "The answers are …" — at the start of the text or of a sentence.
ANSWER_SENTENCE_RE = re.compile(
    r"(?:^|(?<=\n)|(?<=[.!?;:)\]]\s))"
    r"(?:the\s+)?(?:correct\s+|right\s+|final\s+)?answers?\s+(?:is|are|was|were)\b",
    re.IGNORECASE,
)
#: A table whose header row names answers / solutions / marks is an answer
#: key as a whole: every cell of that table is assessment material, however
#: short ("four", "3") — the table, not the cell, is the unit of context.
TABLE_ANSWER_HEADER_RE = re.compile(
    r"^\s*(?:answers?(?:\s*keys?)?|solutions?|(?:correct|model|expected)\s+answers?|"
    r"marks?|marking|mark\s*scheme|scoring|keys?|responses?)\s*[:：]?\s*$",  # noqa: RUF001
    re.IGNORECASE,
)
#: Teacher-only markers: ``teacher notes / guide / only / edition / copy /
#: resources / version / answer / solution / key`` (with or without the
#: possessive), ``for (the) teachers only``, ``For teachers:``,
#: ``teacher-only``, educator / instructor / facilitator notes, "do not
#: distribute to students", "not for student use". A bare ``Teacher:`` is
#: NOT a marker — it is how a scripted classroom dialogue names its
#: speaker, which is instructional text.
TEACHER_ONLY_RE = re.compile(
    r"\b(?:"
    r"teacher(?:['’]s|s['’])?\s+"  # noqa: RUF001
    r"(?:notes?|guide|only|edition|copy|resources?|version|answers?|solutions?|keys?)\b|"
    r"for\s+(?:the\s+)?teachers?\s+only\b|"
    r"for\s+(?:the\s+)?teachers?\s*[:：]|"  # noqa: RUF001
    r"teacher[-\s]only\b|"
    r"educators?['’]?\s+(?:notes?|guide)\b|"  # noqa: RUF001
    r"instructor(?:['’]s)?\s+(?:notes?|guide|manual)\b|"  # noqa: RUF001
    r"facilitator(?:['’]s)?\s+notes?\b|"  # noqa: RUF001
    r"do\s+not\s+(?:distribute|share)\s+(?:to|with)\s+(?:students|learners|pupils)\b|"
    r"not\s+for\s+(?:student|learner|pupil)\s+(?:use|distribution)\b"
    r")",
    re.IGNORECASE,
)
EXTERNAL_PASSAGE_RE = re.compile(
    r"\b(?:excerpt(?:ed)?\s+from|extract(?:ed)?\s+from|adapted\s+from|reprinted\s+from|"
    r"taken\s+from|quoted\s+from|source\s*:\s*[A-Z])",
    re.IGNORECASE,
)
_LONG_QUOTE_RE = re.compile(r"[\"“«].{120,}[\"”»]\s*[-—–]\s*\S", re.S)  # noqa: RUF001
TRADEMARK_RE = re.compile(r"(?:[A-Za-z0-9][A-Za-z0-9&.'’ -]{0,40}?)(?:®|™|℠|\((?:R|TM|SM)\))")  # noqa: RUF001
MEDIA_FILE_RE = re.compile(
    r"\b[\w./-]+\.(jpe?g|png|gif|bmp|webp|svg|tiff?|mp4|webm|mov|avi|mkv|mp3|wav|m4a|ogg|flac)\b",
    re.IGNORECASE,
)
_MEDIA_KIND = {
    "jpg": "embedded_image",
    "jpeg": "embedded_image",
    "png": "embedded_image",
    "gif": "embedded_image",
    "bmp": "embedded_image",
    "webp": "embedded_image",
    "svg": "embedded_image",
    "tif": "embedded_image",
    "tiff": "embedded_image",
    "mp4": "embedded_video",
    "webm": "embedded_video",
    "mov": "embedded_video",
    "avi": "embedded_video",
    "mkv": "embedded_video",
    "mp3": "embedded_audio",
    "wav": "embedded_audio",
    "m4a": "embedded_audio",
    "ogg": "embedded_audio",
    "flac": "embedded_audio",
}


def split_answer_key(
    text: str, *, worked_example: bool = False
) -> tuple[str, str | None, int | None]:
    """``(stem, answer text, answer offset in text)`` — the answer part of an
    exercise is EXCLUDED and the offset lets the pipeline record its exact
    locator. Explicit markers (``Answer:``, ``Solution:``, ``Correct
    answer:``) split wherever they start a line or sentence; the sentence
    form ("The answer is …") splits too unless the unit is a WORKED EXAMPLE
    (``Example 1: …``), whose explanation is the instruction itself. The
    earliest marker wins; a block that is all answer yields an empty stem.
    """
    starts = [m.start() for m in ANSWER_LINE_RE.finditer(text)]
    if not worked_example:
        starts.extend(m.start() for m in ANSWER_SENTENCE_RE.finditer(text))
    if not starts:
        return text, None, None
    at = min(starts)
    return text[:at].rstrip(), text[at:], at


def answer_marker_in_text(text: str) -> re.Match[str] | None:
    """The answer-key marker that makes a whole text unit an answer key: a
    leading ``Answers:``/``Solutions …:``/``Marking scheme:`` block, an
    explicit ``Answer:`` line or sentence anywhere, or a text that OPENS
    with "The answer is …"."""
    return (
        ANSWER_BLOCK_RE.match(text)
        or ANSWER_LINE_RE.search(text)
        or ANSWER_SENTENCE_RE.match(text.lstrip())
    )


def answer_marker_reason(marker: str) -> str:
    """The ledger reason for an answer marker: its leading run of purely
    alphabetic words (``Answers:``, ``Solutions to the practice
    questions:``), cut at the first token that is not a plain word — so a
    marker such as ``Answers from someone@example.invalid:`` yields
    ``Answers from:`` and can never re-publish an address, a number or a
    name-shaped token through the reason field. ``Ans.`` reads as ``Ans:``."""
    words: list[str] = []
    for token in marker.split():
        word = token.rstrip(":：.")  # noqa: RUF001
        if not word.isalpha():
            break
        words.append(word)
    head = " ".join(words)[:40].strip()
    return "answer-marker-in-text:" + (head + ":" if head else "marker")


def table_header_is_assessment(headers: Sequence[str]) -> str | None:
    """The KEYWORD (never the whole cell) in a header cell that makes a
    whole table an answer key — ``Answer``, ``Solutions``, ``Marks``,
    ``Mark scheme`` … — or None when no header names assessment material."""
    for header in headers:
        match = TABLE_ANSWER_HEADER_RE.match(header) or ASSESSMENT_RE.search(header)
        if match:
            return " ".join(match.group(0).split()).strip(" :：")  # noqa: RUF001
    return None


def text_findings(
    text: str,
    heading: str | None,
    section_path: Sequence[str],
    quoted: bool,
    card_licence_identifier: str,
    trademark_restrictions: str,
    unit_kind: str | None = None,
) -> list[Finding]:
    """Every exclusion finding for one text unit.

    Assessment material is detected in the HEADINGS (``Answer key``, ``Mark
    scheme``, ``Quiz 3`` …) and in the TEXT itself (a leading
    ``Answers:``/``Solutions …:``/``Marking scheme:`` marker, an explicit
    ``Answer:`` line, an opening "The answer is …"); teacher-only markers
    are searched over the whole text, not a prefix. Vocabulary units skip
    the text-level answer check: a term such as "Solution" being DEFINED
    is not an answer key (its heading check still applies).

    ``unit_kind`` also decides WHAT a finding withholds: for a curriculum
    standard — whose text is copied onto a reference-graph node — every
    quarantining finding withholds the graph too (``withheld_channels_for``);
    an item-level exclusion therefore survives into every channel the
    unit's text could reach, not only the text shards.
    """
    findings: list[Finding] = []
    withheld = withheld_channels_for(unit_kind)
    headings = " | ".join([*section_path, heading or ""])
    assessment = ASSESSMENT_RE.search(headings)
    if assessment:
        findings.append(
            Finding(
                "assessment_or_answer_key",
                f"heading-matches-assessment:{assessment.group(0)}",
                "quarantined",
                headings,
                withheld,
            )
        )
    answer = answer_marker_in_text(text) if unit_kind != "vocabulary" else None
    if answer:
        findings.append(
            Finding(
                "assessment_or_answer_key",
                answer_marker_reason(answer.group(0)),
                "quarantined",
                answer.group(0),
                withheld,
            )
        )
    teacher = TEACHER_ONLY_RE.search(headings) or TEACHER_ONLY_RE.search(text)
    if teacher:
        findings.append(
            Finding(
                "teacher_only",
                f"teacher-only-marker:{teacher.group(0)}",
                "quarantined",
                teacher.group(0),
                withheld,
            )
        )
    passage = EXTERNAL_PASSAGE_RE.search(text) or _LONG_QUOTE_RE.search(text)
    if quoted or passage:
        findings.append(
            Finding(
                "external_passage",
                "quoted-third-party-passage" if quoted else "external-passage-marker",
                "quarantined",
                passage.group(0) if passage else text,
                withheld,
            )
        )
    for marker in licence_markers(text):
        if not marker_compatible(marker, card_licence_identifier):
            findings.append(
                Finding(
                    "separately_licensed_component",
                    f"licence-marker:{marker}:card-licence:{card_licence_identifier}",
                    "quarantined",
                    marker,
                    withheld,
                )
            )
    trademark = TRADEMARK_RE.search(text)
    if trademark:
        allowed = trademark_restrictions == "does_not_apply"
        findings.append(
            Finding(
                "trademark",
                "trademark-string"
                + (
                    ":card-trademark-restrictions-do-not-apply"
                    if allowed
                    else f":card-trademark-restrictions-{trademark_restrictions}"
                ),
                "noted" if allowed else "quarantined",
                trademark.group(0),
                () if allowed else withheld,
            )
        )
    for media in MEDIA_FILE_RE.finditer(text):
        findings.append(
            Finding(
                _MEDIA_KIND[media.group(1).lower()],
                "media-file-reference-in-text",
                "noted",
                media.group(0),
                (),
            )
        )
    return findings


# ── Card scopes ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class Scope:
    kind: str  # page | figure | url | path | section | item | all
    page: int | None = None
    figure: int | None = None
    value: str | None = None


_PAGE_RE = re.compile(r"^page:(\d+)$")
_FIGURE_RE = re.compile(r"^page:(\d+)/(?:figure|image|asset):(\d+)$")


def parse_scope(scope: str) -> Scope | None:
    """The scope grammar for ``thirdPartyExclusions[].scope``:

    ``all`` · ``page:N`` · ``page:N/figure:M`` (the M-th asset on page N, in
    document order) · ``url:<asset url>`` · ``path:<locator item_path prefix>``
    · ``section:<heading text>`` · ``item:<standard code>``. Anything
    else is None — and an unparseable scope is a fail-closed condition.
    """
    text = scope.strip()
    if text == "all":
        return Scope("all")
    match = _FIGURE_RE.match(text)
    if match:
        return Scope("figure", page=int(match.group(1)), figure=int(match.group(2)))
    match = _PAGE_RE.match(text)
    if match:
        return Scope("page", page=int(match.group(1)))
    for prefix in ("url", "path", "section", "item"):
        if text.startswith(prefix + ":") and len(text) > len(prefix) + 1:
            return Scope(prefix, value=text[len(prefix) + 1 :].strip())
    return None


def scope_matches_text(
    scope: Scope,
    page: int | None,
    item_path: str,
    section_path: Sequence[str],
    heading: str | None,
    code: str | None,
) -> bool:
    if scope.kind == "all":
        return True
    if scope.kind == "page":
        return page == scope.page
    if scope.kind == "path":
        return item_path.startswith(scope.value or "\0")
    if scope.kind == "section":
        wanted = (scope.value or "").strip().lower()
        return any(h.strip().lower() == wanted for h in [*section_path, heading or ""])
    if scope.kind == "item":
        return code is not None and code == scope.value
    return False


def scope_matches_asset(
    scope: Scope, asset: AssetRef, figure_index_on_page: int, base_url: str | None = None
) -> bool:
    if scope.kind == "all":
        return True
    if scope.kind == "page":
        return asset.page == scope.page
    if scope.kind == "figure":
        return asset.page == scope.page and figure_index_on_page == scope.figure
    if scope.kind == "url":
        return same_reference(asset.reference, scope.value or "", base_url)
    if scope.kind == "path":
        return asset.item_path.startswith(scope.value or "\0")
    return False


def resolve_reference(reference: str, base_url: str | None) -> str:
    """``scheme://host/path`` for an asset reference. A relative reference
    (``/img/a.jpg``, ``img/a.jpg``) is resolved against the document's own
    URL — the card's retrieval ``finalUrl`` / ``sourceUrl`` — when one is
    known and is otherwise kept as the bare path it is; query strings,
    fragments and userinfo are dropped (``safe_reference``)."""
    ref = reference.strip()
    if base_url and not urlsplit(ref).scheme:
        ref = urljoin(base_url.strip(), ref)
    return safe_reference(ref)


def same_reference(a: str, b: str, base_url: str | None = None) -> bool:
    """Exact equality after normalization — NEVER a suffix match:
    ``/img/a.jpg`` is not ``https://x/other/img/a.jpg`` and ``photo.jpg`` is
    not every ``…/photo.jpg``. A relative reference that cannot be resolved
    (no base URL) matches only the same relative reference, so a descendant
    card is located on the wrong asset in no case; an unlocated ineligible
    descendant withholds the whole object from training (fail closed)."""
    left, right = resolve_reference(a, base_url), resolve_reference(b, base_url)
    return bool(left) and left == right


def asset_matches_card(asset: AssetRef, card: dict, base_url: str | None = None) -> bool:
    """A descendant embedded-asset card is LOCATED in the document when
    its ``assetUrl`` equals the (resolved, normalized) asset reference."""
    url = str(card.get("assetUrl") or "")
    return bool(url) and same_reference(asset.reference, url, base_url)


# ── Descendant ↔ scope links ─────────────────────────────────────────


@dataclass(frozen=True)
class ScopeEntry:
    """One ``thirdPartyExclusions[]`` entry as the linker sees it: its index,
    scope text, ``licenceIdentifier``, an explicit descendant ``sourceId``
    when the card contract carries one (today it does not — CC-11's schema
    is ``additionalProperties: false``; the field is honoured the moment it
    exists), and whether the scope MATCHED at least one unit candidate or
    asset of the object (an unmatched scope excluded nothing)."""

    index: int
    scope_text: str
    licence_identifier: str | None
    source_id: str | None
    matched: bool


def link_descendants_to_scopes(
    descendants: Sequence[Mapping[str, Any]],
    needing: Sequence[str],
    asset_located: Collection[str],
    entries: Sequence[ScopeEntry],
) -> tuple[dict[str, str], dict[str, str]]:
    """``(located, unlocatable)`` for the ineligible descendant cards in
    ``needing`` that no ``assetUrl`` located: which of them a matched card
    scope vouches for (id → how), and why each remaining one cannot be
    located (id → detail). Deterministic and fail closed:

    1. A matched entry that names a descendant explicitly (``sourceId``)
       locates exactly that descendant.
    2. Otherwise a link by ``licenceIdentifier`` is a strict ONE-TO-ONE
       correspondence: exactly one descendant card — eligible or not —
       that neither an ``assetUrl`` nor rule 1 located carries the
       identifier, AND exactly one matched entry without an explicit
       ``sourceId`` carries it. Two descendants under one identifier (or
       two such entries) are ambiguous: one matched scope cannot vouch
       for every card that merely shares its licence, so every such
       descendant stays unlocatable and the object is withheld from
       training until a human says where each borrowed component is.
    3. An unmatched entry vouches for nothing.
    """
    located: dict[str, str] = {}
    unlocatable: dict[str, str] = {}
    ids = {str(d.get("sourceId")) for d in descendants}
    explicit: dict[str, ScopeEntry] = {}
    for entry in entries:
        if entry.source_id and entry.source_id in ids and entry.source_id not in explicit:
            explicit[entry.source_id] = entry
    for sid in needing:
        named = explicit.get(sid)
        if named is not None:
            if named.matched:
                located[sid] = f"scope-link:sourceId:{named.scope_text}"
            else:
                unlocatable[sid] = f"scope-names-it-but-matched-nothing:{named.scope_text}"
    by_licence: dict[str, list[str]] = {}
    for d in descendants:
        sid = str(d.get("sourceId"))
        identifier = (d.get("licence") or {}).get("identifier")
        if sid in asset_located or sid in explicit or not identifier:
            continue
        by_licence.setdefault(str(identifier), []).append(sid)
    matched_by_licence: dict[str, list[ScopeEntry]] = {}
    for entry in entries:
        if entry.matched and entry.licence_identifier and not entry.source_id:
            matched_by_licence.setdefault(entry.licence_identifier, []).append(entry)
    for sid in needing:
        if sid in located or sid in unlocatable:
            continue
        card = next(d for d in descendants if str(d.get("sourceId")) == sid)
        identifier = (card.get("licence") or {}).get("identifier")
        if not identifier:
            unlocatable[sid] = "no-licence-identifier-to-link-by"
            continue
        siblings = by_licence.get(str(identifier), [])
        candidates = matched_by_licence.get(str(identifier), [])
        if len(siblings) == 1 and len(candidates) == 1:
            located[sid] = f"scope-link:licenceIdentifier:{candidates[0].scope_text}"
        elif not candidates:
            unlocatable[sid] = f"no-matched-scope-carries-licenceIdentifier:{identifier}"
        else:
            unlocatable[sid] = (
                f"ambiguous-licenceIdentifier-link:{identifier}:descendants:{len(siblings)}:"
                f"matched-scopes:{len(candidates)}"
            )
    return located, unlocatable

"""Deterministic server-side gates for the blueprint-constrained baseline
item PRESENTATION endpoint (ADR 0014 Decision 5).

The frozen assessment bank is the measurement authority; the LLM may
individualize presentation only. These gates are the *server-enforced*
half of that boundary — pure functions, no model access, no network:

- Numeric-token invariance: every numeric token of the blueprint prompt must
  survive into the generated stem+scenario; for STRICT subjects (math,
  science) no new numeric tokens may be introduced. Tokens are EXACT digit
  strings (``3`` and ``3.0`` are different tokens; ``1,000`` tokenizes as
  ``1`` + ``000``) — deliberately strict, so a formatting drift is a loud
  rejection rather than a silent semantic change.
- Key-term heuristic: the 5 longest alphabetic tokens of the original prompt
  (minus stopwords, minus tokens shorter than 3 chars; ties broken by first
  occurrence) must each appear case-insensitively as a substring of the
  generated stem+scenario. This is the deterministic part of semantic
  equivalence — assessment-svc treats gate results as advisory metadata
  alongside its own checks.
- Choice integrity: choices are IMMUTABLE and always forced from the
  blueprint; this gate only rejects a stem that was written around choices
  we will not serve (a model-invented choice label referenced verbatim in
  the stem/scenario).
- Interest/topic sanitization: learner interests and prohibited topics are
  DATA, never instructions — capped, URL/email-stripped, delimiter-safe.
"""

from __future__ import annotations

import re

# Exact digit-string tokenizer. "3" != "3.0"; "1,000" -> ["1", "000"].
NUMERIC_TOKEN_RE = re.compile(r"\d+(?:\.\d+)?")

# Subjects with STRICT numeric invariance (both directions). Everything else
# only requires the original tokens to be present (new numbers tolerated,
# reported as advisory details).
STRICT_NUMERIC_SUBJECTS = frozenset({"math", "mathematics", "science"})

# Stopwords for the key-term heuristic: common English function words plus
# question-scaffold vocabulary ("choose", "correct", "following", ...) that a
# legitimate presentation rewrite may drop without changing what is measured.
# Documented v1 heuristic — keep tight and deterministic.
_KEY_TERM_STOPWORDS = frozenset({
    # articles / conjunctions / prepositions
    "the", "a", "an", "and", "or", "but", "nor", "so", "yet",
    "of", "to", "in", "on", "at", "by", "for", "from", "with", "without",
    "into", "onto", "over", "under", "about", "after", "before", "between",
    "during", "through", "against", "as", "out", "up", "down", "off",
    # be / auxiliary verbs
    "is", "are", "was", "were", "be", "been", "being", "am",
    "do", "does", "did", "done", "doing",
    "has", "have", "had", "having",
    "will", "would", "shall", "should", "can", "could", "may", "might", "must",
    # question words
    "what", "which", "who", "whom", "whose", "when", "where", "why", "how",
    # demonstratives / pronouns
    "that", "this", "these", "those", "there", "here", "then", "than",
    "it", "its", "he", "she", "his", "her", "him", "they", "them", "their",
    "we", "our", "us", "you", "your", "yours", "me", "my", "mine",
    # quantifiers / misc function words
    "not", "no", "yes", "if", "else", "all", "any", "some", "each", "every",
    "both", "few", "many", "much", "more", "most", "other", "another", "such",
    "only", "own", "same", "very", "just", "also", "too", "again", "once",
    "now", "one", "two",
    # question-scaffold vocabulary
    "choose", "select", "correct", "answer", "best", "following", "question",
    "item", "picture", "shown", "show", "tell", "find", "make", "get",
    "use", "uses", "used",
})

_URL_RE = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")

MAX_INTERESTS = 5
MAX_TOPIC_CHARS = 60


def numeric_tokens(text: str | None) -> set[str]:
    """The set of exact numeric string tokens in ``text``."""
    return set(NUMERIC_TOKEN_RE.findall(text or ""))


def is_strict_numeric_subject(subject: str | None) -> bool:
    return (subject or "").strip().lower() in STRICT_NUMERIC_SUBJECTS


def check_numeric_invariance(
    blueprint_prompt: str,
    generated_text: str,
    subject: str,
) -> dict:
    """Numeric-token invariance over the generated stem+scenario.

    All subjects: every numeric token of the blueprint prompt must appear in
    ``generated_text``. STRICT subjects (math/science) additionally reject any
    numeric token not present in the blueprint prompt.
    """
    required = numeric_tokens(blueprint_prompt)
    produced = numeric_tokens(generated_text)
    missing = sorted(required - produced)
    introduced = sorted(produced - required)
    strict = is_strict_numeric_subject(subject)
    passed = not missing and (not strict or not introduced)
    return {
        "passed": passed,
        "strict": strict,
        "missing": missing,
        # Always reported (advisory for non-strict subjects), only gated on
        # when strict.
        "introduced": introduced,
    }


def key_terms(prompt: str, count: int = 5) -> list[str]:
    """The ``count`` longest alphabetic tokens of ``prompt``, lowercased,
    minus stopwords and tokens shorter than 3 chars; ties broken by first
    occurrence. Deterministic by construction."""
    first_seen: dict[str, int] = {}
    for match in re.finditer(r"[A-Za-z]+", prompt or ""):
        word = match.group(0).lower()
        if len(word) < 3 or word in _KEY_TERM_STOPWORDS:
            continue
        if word not in first_seen:
            first_seen[word] = len(first_seen)
    ordered = sorted(first_seen, key=lambda w: (-len(w), first_seen[w]))
    return ordered[:count]


def check_key_terms(blueprint_prompt: str, generated_text: str) -> dict:
    """Question-intent heuristic: every key term of the original prompt must
    appear (case-insensitive substring) in the generated stem+scenario."""
    terms = key_terms(blueprint_prompt)
    haystack = (generated_text or "").lower()
    missing = [t for t in terms if t not in haystack]
    return {"passed": not missing, "terms": terms, "missing": missing}


def check_choice_integrity(
    blueprint_labels: list[str],
    model_choices: object,
    generated_text: str,
) -> dict:
    """Choices are forced from the blueprint regardless; this gate rejects a
    stem written around model-INVENTED choices: any label the model returned
    that is not a blueprint label (length >= 2 after strip) AND appears
    verbatim (case-insensitive) in the generated stem+scenario."""
    canonical = {label.strip().casefold() for label in blueprint_labels if label and label.strip()}
    haystack = (generated_text or "").casefold()
    invented_in_stem: list[str] = []
    if isinstance(model_choices, list):
        for choice in model_choices:
            if isinstance(choice, dict):
                label = choice.get("label")
            elif isinstance(choice, str):
                label = choice
            else:
                label = None
            if not isinstance(label, str):
                continue
            normalized = label.strip()
            if len(normalized) < 2 or normalized.casefold() in canonical:
                continue
            if normalized.casefold() in haystack:
                invented_in_stem.append(normalized)
    return {"passed": not invented_in_stem, "inventedLabelsInStem": invented_in_stem}


def sanitize_topics(
    items: list[str] | None,
    max_items: int = MAX_INTERESTS,
    max_len: int = MAX_TOPIC_CHARS,
) -> list[str]:
    """Sanitize learner interests / prohibited topics before they touch a
    prompt: cap count and length, strip URLs and emails, collapse whitespace,
    and remove delimiter/markup characters so a topic can never terminate or
    forge a prompt data block. These values are DATA, never instructions."""
    out: list[str] = []
    for raw in items or []:
        if not isinstance(raw, str):
            continue
        text = _URL_RE.sub(" ", raw)
        text = _EMAIL_RE.sub(" ", text)
        # Delimiter/markup safety: the prompt wraps these in <<<...>>> blocks.
        text = re.sub(r"[<>`{}\[\]\\]", " ", text)
        text = re.sub(r"\s+", " ", text).strip()
        text = text[:max_len].strip()
        if text:
            out.append(text)
        if len(out) >= max_items:
            break
    return out


def delivery_level_from_grade_band(grade_band: str | None) -> str:
    """Map a grade band ("3-5", "K-2", "6-8", "K", "4") to the delivery-level
    vocabulary the readability gate understands: the LOWER edge of the band
    (fail-closed toward easier reading). Unknown/empty input returns the
    mid-band value the quality gate itself would default to."""
    raw = (grade_band or "").strip()
    if not raw:
        return "4"
    # Split on hyphen (plus the unicode en dash, U+2013), underscore, slash,
    # or whitespace.
    head = re.split("[-\u2013_/\\s]+", raw)[0].strip().upper()
    return head or "4"

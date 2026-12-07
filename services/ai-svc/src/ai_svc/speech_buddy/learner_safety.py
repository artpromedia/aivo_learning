"""Speech Buddy's deterministic mirror of the shared learner safety screen."""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .types import LearnerSafetyCategory

_FIXTURE_PATH = Path("packages/aivo-intelligence-contracts/fixtures/learner-safety-lexicon.json")
logger = logging.getLogger("ai-svc.speech_buddy.safety")


class LearnerSafetyUnavailable(RuntimeError):
    """Speech Buddy cannot start or screen a turn without the shared fixture."""


@dataclass(frozen=True)
class _Entry:
    lexicon_entry_id: str
    category: LearnerSafetyCategory
    language: str
    pattern: re.Pattern[str]


@dataclass(frozen=True)
class _Registry:
    lexicon: tuple[_Entry, ...]
    precedence: tuple[LearnerSafetyCategory, ...]
    languages: tuple[str, ...]
    replies: dict[str, dict[LearnerSafetyCategory, str]]


def _load_registry() -> _Registry | None:
    for ancestor in Path(__file__).resolve().parents:
        path = ancestor / _FIXTURE_PATH
        if not path.is_file():
            continue
        try:
            data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
            entries = tuple(
                _Entry(entry["id"], entry["category"], entry["language"], re.compile(entry["pattern"]))
                for entry in data["lexicon"]
            )
            precedence = tuple(data["precedence"])
            languages = tuple(data["languages"])
            replies = data["replies"]
            if not (entries and precedence and languages and replies):
                raise ValueError("Empty shared safety registry")
            return _Registry(entries, precedence, languages, replies)
        except (OSError, ValueError, KeyError, TypeError, re.error):
            logger.exception("speech_buddy.safety.shared_registry_invalid")
            return None
    logger.error("speech_buddy.safety.shared_registry_missing")
    return None


_REGISTRY = _load_registry()
_APOSTROPHES = str.maketrans("\u2018\u2019\u02bc`\u00b4", "'''''")
_COMBINING_MARKS = re.compile("[\u0300-\u036f]")
# The whitespace set of ECMAScript's \s, used by the TypeScript screen.
_WHITESPACE = re.compile("[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")


@dataclass(frozen=True)
class LearnerSafetyMatch:
    category: LearnerSafetyCategory
    language: str
    lexicon_entry_id: str
    reply: str


def normalize_learner_text(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    normalized = _COMBINING_MARKS.sub("", decomposed).lower().translate(_APOSTROPHES)
    return _WHITESPACE.sub(" ", normalized).strip(" ")


def _locale_language(locale: str) -> str:
    return re.split("[-_]", locale.strip().lower(), maxsplit=1)[0]


def require_learner_safety_registry() -> _Registry:
    if _REGISTRY is None:
        raise LearnerSafetyUnavailable("Shared learner safety registry unavailable")
    return _REGISTRY


def learner_safety_reply(category: LearnerSafetyCategory, locale: str) -> str:
    registry = require_learner_safety_registry()
    language = _locale_language(locale)
    return registry.replies[language if language in registry.replies else registry.languages[0]][category]


def screen_learner_message(text: str, locale: str = "en") -> LearnerSafetyMatch | None:
    registry = require_learner_safety_registry()
    normalized = normalize_learner_text(text)
    matches = [entry for entry in registry.lexicon if entry.pattern.search(normalized)]
    if not matches:
        return None

    categories = {entry.category for entry in matches}
    category = next(item for item in registry.precedence if item in categories)
    counts = Counter(entry.language for entry in matches)
    preferred = _locale_language(locale)
    language = preferred if counts[preferred] else max(registry.languages, key=counts.__getitem__)
    candidates = [entry for entry in matches if entry.category == category]
    selected = next((entry for entry in candidates if entry.language == language), candidates[0])
    return LearnerSafetyMatch(category, language, selected.lexicon_entry_id, learner_safety_reply(category, language))

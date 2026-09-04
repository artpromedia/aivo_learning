"""Deterministic language / script detection (CC-25).

Two layers, both stdlib and both auditable pattern by pattern:

  1. **Script** — every letter is classed by the first word of its Unicode
     name (``LATIN``, ``CYRILLIC``, ``ARABIC``, ``CJK``, ``HIRAGANA`` …);
     the dominant script decides the ISO 15924 tag and, for scripts that
     map to one language in this program's jurisdictions, the language.
  2. **Stopword tables** — for Latin script a small closed table per
     language (en, fr, de, es, pt, it, nl, sw, tl, af) is scored by the
     share of tokens it covers; the winner needs a minimum share AND a
     margin over the runner-up, otherwise the result is ``und-Latn``.

The method and its confidence are recorded on every unit. Nothing here
translates, and a detection never overrides the card's declared language
— a disagreement is a ``mismatch`` flag for a human, not a correction.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .schemas import Detector, LanguageDetection

LANGUAGE_DETECTOR_VERSION = "1.0.0"
METHOD = f"unicode-script+stopword-tables/{LANGUAGE_DETECTOR_VERSION}"
DETECTOR = Detector("language", LANGUAGE_DETECTOR_VERSION)

DEFAULT_MIN_CONFIDENCE = 0.08
DEFAULT_MIN_MARGIN = 0.02
MIN_TOKENS = 4

#: Unicode-name prefix → ISO 15924 script tag.
SCRIPT_TAGS: dict[str, str] = {
    "LATIN": "Latn",
    "CYRILLIC": "Cyrl",
    "GREEK": "Grek",
    "ARABIC": "Arab",
    "HEBREW": "Hebr",
    "DEVANAGARI": "Deva",
    "BENGALI": "Beng",
    "GURMUKHI": "Guru",
    "GUJARATI": "Gujr",
    "TAMIL": "Taml",
    "TELUGU": "Telu",
    "KANNADA": "Knda",
    "MALAYALAM": "Mlym",
    "SINHALA": "Sinh",
    "THAI": "Thai",
    "LAO": "Laoo",
    "TIBETAN": "Tibt",
    "MYANMAR": "Mymr",
    "KHMER": "Khmr",
    "GEORGIAN": "Geor",
    "ARMENIAN": "Armn",
    "ETHIOPIC": "Ethi",
    "CJK": "Hani",
    "HIRAGANA": "Hira",
    "KATAKANA": "Kana",
    "HANGUL": "Hang",
    "MONGOLIAN": "Mong",
}

#: Scripts that identify one language for this program's jurisdictions.
#: Anything else stays ``und-<Script>`` rather than guessing.
SCRIPT_LANGUAGE: dict[str, str] = {
    "Arab": "ar",
    "Deva": "hi",
    "Hang": "ko",
    "Hira": "ja",
    "Kana": "ja",
    "Hani": "zh",
    "Thai": "th",
    "Grek": "el",
    "Hebr": "he",
    "Beng": "bn",
    "Taml": "ta",
    "Telu": "te",
    "Knda": "kn",
    "Mlym": "ml",
    "Gujr": "gu",
    "Guru": "pa",
    "Sinh": "si",
    "Khmr": "km",
    "Laoo": "lo",
    "Mymr": "my",
    "Geor": "ka",
    "Armn": "hy",
    "Ethi": "am",
}
#: Confidence recorded for a script-only decision (no stopword evidence).
SCRIPT_ONLY_CONFIDENCE = 0.6

STOPWORDS: dict[str, frozenset[str]] = {
    "en": frozenset(
        [
            "the",
            "a",
            "and",
            "of",
            "to",
            "in",
            "is",
            "that",
            "for",
            "with",
            "as",
            "are",
            "this",
            "by",
            "from",
            "or",
            "an",
            "be",
            "on",
            "at",
            "which",
            "not",
            "have",
            "has",
            "students",
            "will",
            "can",
            "their",
            "they",
            "it",
            "was",
            "each",
            "when",
            "about",
            "into",
            "more",
            "than",
            "one",
            "two",
            "all",
            "any",
            "how",
            "what",
            "where",
            "who",
            "use",
            "used",
            "should",
            "could",
            "would",
            "may",
            "also",
            "these",
            "those",
            "there",
            "learners",
            "pupils",
            "teacher",
        ]
    ),
    "fr": frozenset(
        [
            "le",
            "la",
            "les",
            "des",
            "une",
            "du",
            "est",
            "et",
            "dans",
            "pour",
            "que",
            "qui",
            "sur",
            "avec",
            "pas",
            "sont",
            "ce",
            "cette",
            "aux",
            "par",
            "plus",
            "ou",
            "nous",
            "vous",
            "leur",
            "être",
            "élèves",
            "au",
            "se",
            "ne",
            "également",
        ]
    ),
    "de": frozenset(
        [
            "der",
            "die",
            "das",
            "und",
            "ist",
            "nicht",
            "ein",
            "eine",
            "zu",
            "den",
            "mit",
            "von",
            "sich",
            "auf",
            "für",
            "dem",
            "des",
            "im",
            "sie",
            "es",
            "wird",
            "werden",
            "auch",
            "oder",
            "aus",
            "bei",
            "nach",
            "wie",
            "nur",
            "schüler",
            "können",
        ]
    ),
    "es": frozenset(
        [
            "el",
            "la",
            "los",
            "las",
            "de",
            "que",
            "y",
            "en",
            "un",
            "una",
            "es",
            "por",
            "con",
            "para",
            "del",
            "se",
            "no",
            "su",
            "al",
            "como",
            "más",
            "pero",
            "sus",
            "este",
            "esta",
            "son",
            "lo",
            "entre",
            "estudiantes",
            "ser",
            "puede",
        ]
    ),
    "pt": frozenset(
        [
            "o",
            "a",
            "os",
            "as",
            "de",
            "que",
            "e",
            "em",
            "um",
            "uma",
            "é",
            "do",
            "da",
            "dos",
            "das",
            "para",
            "com",
            "não",
            "se",
            "por",
            "mais",
            "como",
            "ao",
            "seu",
            "sua",
            "são",
            "pelo",
            "pela",
            "alunos",
            "ser",
            "pode",
        ]
    ),
    "it": frozenset(
        [
            "il",
            "la",
            "di",
            "che",
            "e",
            "è",
            "un",
            "una",
            "per",
            "non",
            "in",
            "del",
            "della",
            "con",
            "si",
            "da",
            "le",
            "gli",
            "i",
            "dei",
            "delle",
            "come",
            "più",
            "al",
            "sono",
            "anche",
            "questo",
            "questa",
            "studenti",
            "essere",
        ]
    ),
    "nl": frozenset(
        [
            "de",
            "het",
            "een",
            "en",
            "van",
            "is",
            "in",
            "dat",
            "op",
            "te",
            "zijn",
            "met",
            "voor",
            "niet",
            "aan",
            "er",
            "ook",
            "als",
            "bij",
            "door",
            "naar",
            "om",
            "dan",
            "maar",
            "worden",
            "wordt",
            "leerlingen",
            "deze",
            "dit",
            "hun",
        ]
    ),
    "sw": frozenset(
        [
            "na",
            "ya",
            "wa",
            "kwa",
            "ni",
            "katika",
            "za",
            "la",
            "kuwa",
            "hii",
            "kama",
            "cha",
            "au",
            "hiyo",
            "wanafunzi",
            "ili",
            "hata",
            "pia",
            "sana",
            "lakini",
            "kwamba",
            "yake",
            "wake",
            "zake",
            "mwalimu",
            "watoto",
            "kila",
            "moja",
            "mbili",
            "tatu",
        ]
    ),
    "tl": frozenset(
        [
            "ang",
            "ng",
            "sa",
            "mga",
            "at",
            "ay",
            "na",
            "ito",
            "para",
            "hindi",
            "ko",
            "mo",
            "niya",
            "kanila",
            "mag-aaral",
            "kung",
            "upang",
            "dahil",
            "siya",
            "sila",
            "ako",
            "ikaw",
            "tayo",
            "iyon",
            "din",
            "rin",
            "may",
            "lang",
            "kaya",
            "pero",
        ]
    ),
    "af": frozenset(
        [
            "die",
            "en",
            "van",
            "is",
            "nie",
            "het",
            "in",
            "om",
            "te",
            "dat",
            "vir",
            "met",
            "wat",
            "hulle",
            "sy",
            "hy",
            "ons",
            "ook",
            "word",
            "kan",
            "sal",
            "by",
            "na",
            "aan",
            "leerders",
            "hierdie",
            "meer",
            "as",
            "maar",
            "tot",
        ]
    ),
}

_TOKEN_RE = re.compile(r"[^\W\d_]+(?:[-'’][^\W\d_]+)*", re.UNICODE)  # noqa: RUF001


@dataclass(frozen=True)
class ScriptProfile:
    counts: dict[str, int]
    letters: int

    @property
    def dominant(self) -> str | None:
        if not self.counts:
            return None
        return max(sorted(self.counts), key=lambda k: self.counts[k])

    def share(self, tag: str) -> float:
        return self.counts.get(tag, 0) / self.letters if self.letters else 0.0


def script_profile(text: str) -> ScriptProfile:
    counts: dict[str, int] = {}
    letters = 0
    for ch in text:
        if not ch.isalpha():
            continue
        name = unicodedata.name(ch, "")
        prefix = name.split(" ", 1)[0] if name else ""
        tag = SCRIPT_TAGS.get(prefix)
        if tag is None:
            continue
        letters += 1
        counts[tag] = counts.get(tag, 0) + 1
    return ScriptProfile(counts, letters)


def _latin_language(text: str, min_confidence: float, min_margin: float) -> tuple[str, float]:
    tokens = [t.lower() for t in _TOKEN_RE.findall(text)]
    if len(tokens) < MIN_TOKENS:
        return "und", 0.0
    scores = {
        lang: sum(1 for t in tokens if t in words) / len(tokens)
        for lang, words in STOPWORDS.items()
    }
    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))
    best_lang, best = ranked[0]
    runner = ranked[1][1] if len(ranked) > 1 else 0.0
    if best < min_confidence or best - runner < min_margin:
        return "und", round(best, 4)
    return best_lang, round(min(1.0, best), 4)


def detect_language(
    text: str,
    declared: str | None = None,
    min_confidence: float = DEFAULT_MIN_CONFIDENCE,
    min_margin: float = DEFAULT_MIN_MARGIN,
) -> LanguageDetection:
    """Detect script + language; never translate; flag disagreement."""
    profile = script_profile(text)
    dominant = profile.dominant
    if dominant is None:
        return LanguageDetection(declared, "und", "Zyyy", METHOD, 0.0, False)
    if dominant == "Latn":
        language, confidence = _latin_language(text, min_confidence, min_margin)
        detected = language if language != "und" else "und-Latn"
    elif dominant in ("Hani", "Hira", "Kana") and (
        profile.counts.get("Hira") or profile.counts.get("Kana")
    ):
        japanese = sum(profile.share(tag) for tag in ("Hani", "Hira", "Kana"))
        detected, confidence = "ja", round(SCRIPT_ONLY_CONFIDENCE * japanese, 4)
    elif dominant in SCRIPT_LANGUAGE:
        detected = SCRIPT_LANGUAGE[dominant]
        confidence = round(SCRIPT_ONLY_CONFIDENCE * profile.share(dominant), 4)
    else:
        detected, confidence = f"und-{dominant}", round(profile.share(dominant), 4)
    mismatch = _mismatch(declared, detected)
    return LanguageDetection(declared, detected, dominant, METHOD, confidence, mismatch)


def _primary(tag: str | None) -> str:
    return (tag or "").split("-", 1)[0].lower()


def _mismatch(declared: str | None, detected: str) -> bool:
    if declared is None or _primary(detected) in ("", "und"):
        return False
    return _primary(declared) != _primary(detected)

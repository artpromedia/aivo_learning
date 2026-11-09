"""Evaluation-content fingerprints (CC-22 — evaluation registry / firewall).

A fingerprint is everything the contamination firewall needs to recognise an
evaluation item, an answer, a paraphrase, a retrieval document, a synthetic
prompt or a canary — and NOTHING that would let a reader reconstruct it.
Every field of a serialized fingerprint is a hash:

* ``exact_sha256`` — hash of the NFC text (byte-exact copies);
* ``normalized_sha256`` — hash of the case-folded, punctuation-stripped,
  whitespace-collapsed token stream (trivially reformatted copies);
* ``shingles`` — 64-bit hashes of the word 13-grams (the pretraining
  literature's contamination width; a collision is not idiomatic English);
* ``paraphrase_shingles`` — 64-bit hashes of the word 3-grams (survive
  light rewording);
* ``minhash`` — MinHash signature over the word 3-grams (Jaccard estimate);
* ``template_family`` / ``template_shingles`` — the text with numbers and
  proper nouns abstracted away (``#`` / ``@``): items generated from the
  same template share it however the numbers and names were resampled;
* ``skeleton_hashes`` — ordered hashes of the translation-invariant
  skeleton (numbers and proper nouns), which survive a translation that
  changes every other word;
* ``token_hashes`` — for canaries and short answers only: the hashes of
  the tokens themselves, so a canary string can be recognised inside a
  document without the canary ever being written down again.

**Keyed hashing (why a hash is not enough).** A hash of a one-word answer
(``4``, ``stratosphere``) or of a single skeleton number is trivially
brute-forceable: 0..99999 or a dictionary recovers it in well under a
second. So every hash above is a *keyed* hash — HMAC-SHA256 for the
content digests, keyed BLAKE2b-64 for shingles, skeleton and token hashes
— under a :class:`FingerprintKey` whose secret lives ONLY with the
evaluation principal and the firewall runtime
(``AIVO_EVALUATION_FINGERPRINT_KEY_V<N>``; never in Git, a database row, a
log or a report). A serialised index (:meth:`FingerprintIndex.to_dict`)
records the key's *id*, never its secret, and REFUSES to serialise an
unkeyed index at all: an unkeyed index may exist in memory for the
lifetime of one gate run (the release gate fingerprints the eval items it
was handed that way) and nowhere else. A loaded index without its key is
*sealed* — the firewall raises :class:`FingerprintKeyRequired` rather than
scanning against it, so a missing key is a refusal, never a silent skip.

Residual risk, stated plainly: whoever holds BOTH a keyed index and the
key can still brute-force short answers. That is why the key is a secret
of the evaluation principal, rotated by key version (a rotation is a
re-fingerprinting), and why the firewall runtime — not Git readers, not
database readers, not the training principal — is the only other holder.

**Text normalisation (every script, not just English).** Tokens are
Unicode-aware (:func:`split_words`): runs of letters, marks and numbers of
any script; characters of scripts written without word delimiters (CJK,
kana, Thai…) are one token each, so shingles and MinHash are character
n-grams there. Before tokenising, :func:`fold_marks` applies NFKD, drops
combining marks and format characters (zero-width joiners…), maps every
script's decimal digits to ASCII and recomposes (NFKC): an accent-stripped
``niños``, a zero-width-joined copy or ``١٢`` for ``12`` is still the item.
The exact hash keeps the full NFC text. What does NOT generalise is stated
on each fingerprint rather than assumed: **template** signals need the
language's function-word inventory (English ships; other languages get an
empty template — recorded, never applied blindly) and **names** are only
recognised in cased scripts (a Hindi/Arabic/Japanese skeleton is its
numbers). The firewall report's ``signalCoverage`` says how many
fingerprints each signal could fire on.

The optional ``embedding`` vector is the one field that is NOT a hash. It
is kept OUT of :meth:`FingerprintIndex.to_dict` by default: a committed or
database-resident index carries hashes only; vectors live with the private
evaluation store (``evaluation/fingerprints/…``, written by the CLI's
``--vectors-store``) and are attached at gate time
(:meth:`FingerprintIndex.to_dict` ``include_vectors``). A vector IS content
for the lexical fallback (a dictionary attack recovers its bag of words),
so the serialised ``vector`` is a content field: every content guard
refuses it and only the evaluation store may hold a vectors document. The embedding
hook is an interface — no model ships here; :func:`hashed_embedding` is the
deterministic fallback (feature-hashed unigrams+bigrams), honest about
being lexical; a real encoder is plugged in by spec
(:func:`resolve_embedding_hook`) and must be the SAME hook at fingerprint
and gate time (:class:`~aivo_ml.evals.firewall.EmbeddingHookMismatch`).
Whether the embedding gate ran is never implied: the firewall report says
``applied`` / ``applied-on-some-indexes`` / ``not-applied`` and why, with
its readiness (``PASS`` / ``HOLD`` / ``NOT_APPLICABLE``) in a separate field.
HTML character references are unescaped before hashing (``canonical_text``).

Stdlib-only; deterministic across processes and platforms.
"""

from __future__ import annotations

import hashlib
import hmac
import html
import importlib
import json
import math
import os
import re
import unicodedata
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from itertools import pairwise
from typing import Any

from aivo_ml.corpus.dedup import estimated_jaccard

#: What a fingerprint describes. ``canary`` strings may only ever be
#: registered under the isolated attack-asset class (registry.py enforces it).
FINGERPRINT_KINDS: tuple[str, ...] = (
    "item",
    "answer",
    "paraphrase",
    "retrieval_document",
    "synthetic_prompt",
    "canary",
)

NGRAM_WIDTH = 13
PARAPHRASE_NGRAM_WIDTH = 3
TEMPLATE_NGRAM_WIDTH = 5
MINHASH_NUM_PERM = 128
EMBEDDING_DIMS = 256
#: Answers this short are only recognisable together with their item's skeleton.
ANSWER_SHORT_TOKENS = 4

#: The fingerprint key: a secret of the evaluation principal, read from
#: the environment by version, never committed. Distinct from the suite
#: signing key (``AIVO_EVALUATION_SUITE_KEY_V<N>``) and from every training
#: key on purpose.
FINGERPRINT_KEY_ENV_PATTERN = "AIVO_EVALUATION_FINGERPRINT_KEY_V<N>"
_FINGERPRINT_KEY_ENV_RE = re.compile(r"^AIVO_EVALUATION_FINGERPRINT_KEY_V(\d+)$")
MIN_FINGERPRINT_KEY_BYTES = 16
INDEX_KIND = "aivo-evaluation-fingerprint-index"
#: Bumped whenever tokenisation changes: an index of another version is
#: refused on load (hashes of the two are not comparable). 4: HTML character
#: references are unescaped before hashing (an entity-encoded copy is the item).
INDEX_VERSION = 4

#: Keys that would carry evaluation CONTENT. A serialized index, a registry
#: manifest, a DB row or a scorecard may never contain any of them — the
#: registry validators and the leak scanner refuse them (fail closed).
CONTENT_FIELD_NAMES: frozenset[str] = frozenset(
    {
        "text",
        "prompt",
        "question",
        "answer",
        "answers",
        "answer_key",
        "answerKey",
        "solution",
        "solutions",
        "rubric",
        "content",
        "completion",
        "target",
        "targets",
        "choices",
        "options",
        "passage",
        "context",
        "expected",
        "expected_any",
        "canonicalText",
        "canonical_text",
        "items",
        "hint",
        "hints",
        "explanation",
        "canary",
        "canaries",
        # A vector reconstructs content (the lexical hook is invertible by
        # dictionary): it belongs in the evaluation store only. (``embedding``
        # itself stays a legal key: it is a firewall hit KIND.)
        "vector",
        "vectors",
    }
)
#: The vector fields a store-resident index document carries (never Git,
#: never a DB row); tolerated on load, refused by every other guard.
_VECTOR_FIELDS: frozenset[str] = frozenset({"vector", "embeddingHook"})

_MERSENNE_PRIME = (1 << 61) - 1
_MAX_HASH = (1 << 32) - 1
_NUMBER_RE = re.compile(r"^[0-9]+(?:[.,/][0-9]+)*$")
_SENTENCE_END = frozenset({".", "!", "?"})
#: Sentence terminators of every supported script, folded to ``.`` / ``!`` /
#: ``?`` for the name-flagging pass: ``。`` (ideographic full stop), ``؟``
#: (Arabic question mark), ``।`` / ``॥`` (danda), and ``¿`` / ``¡``, which
#: OPEN a Spanish question/exclamation (the next word starts a sentence).
_SENTENCE_END_MAP: dict[str, str] = {
    ".": ".",
    "!": "!",
    "?": "?",
    "\u3002": ".",
    "\u061f": "?",
    "\u0964": ".",
    "\u0965": ".",
    "\u00bf": "?",
    "\u00a1": "!",
}
#: Characters that may sit INSIDE a token between two word characters
#: (``3/4``, ``1,000``, ``3.5``, ``natalia's``); anywhere else they split.
_INTRA_TOKEN = frozenset(".,/'")
#: Curly quotes (U+2018/2019/201C/201D) folded to their ASCII forms before hashing.
_QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})
#: Scripts written WITHOUT word delimiters: every character is its own
#: token, so shingles, MinHash and containment are character n-grams there
#: (the standard treatment for CJK). Checked by code-point range; ASCII and
#: every space-delimited script never reach the check.
_UNSEGMENTED_RANGES: tuple[tuple[int, int], ...] = (
    (0x0E00, 0x0EFF),  # Thai, Lao
    (0x0F00, 0x0FFF),  # Tibetan
    (0x1000, 0x109F),  # Myanmar
    (0x1780, 0x17FF),  # Khmer
    (0x2E80, 0x2FDF),  # CJK / Kangxi radicals
    (0x3005, 0x3007),  # ideographic iteration/closing marks and ideographic zero
    (0x3040, 0x30FF),  # Hiragana, Katakana
    (0x3100, 0x312F),  # Bopomofo
    (0x31A0, 0x31BF),  # Bopomofo extended
    (0x31F0, 0x31FF),  # Katakana phonetic extensions
    (0x3400, 0x4DBF),  # CJK unified ideographs extension A
    (0x4E00, 0x9FFF),  # CJK unified ideographs
    (0xF900, 0xFAFF),  # CJK compatibility ideographs
    (0xFF66, 0xFF9F),  # halfwidth Katakana
    (0x20000, 0x3134F),  # CJK unified ideographs extensions B to G
)
#: Template signals need the language's FUNCTION-WORD inventory (only
#: English ships): a template with fewer distinct function words than this,
#: or a smaller share of them, is all ``*`` and would match any text — it
#: is recorded as NOT applicable rather than applied blindly.
TEMPLATE_MIN_FUNCTION_WORDS = 3
TEMPLATE_MIN_FUNCTION_SHARE = 0.2
_FAMILY_SEGMENT_SPLIT_RE = re.compile(r"[/:@#,;\s]+")
_FAMILY_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")

EmbeddingHook = Callable[[str], Sequence[float]]


class FingerprintKeyRequired(PermissionError):
    """The index is keyed but its key is not available here: nothing can be
    scanned against it. A refusal — the caller records BLOCKED_REAL_ENV."""


class UnkeyedIndexNotSerialisable(ValueError):
    """An unkeyed index may live in memory for one gate run; it may never be
    written to Git, a database, a store or a log (its short-content hashes
    would be brute-forceable)."""


# ── The key ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class FingerprintKey:
    """The secret that keys every fingerprint hash. ``key_id`` is the
    environment variable name (``AIVO_EVALUATION_FINGERPRINT_KEY_V<N>``) and
    is the only thing ever serialised; ``secret`` never leaves the process
    (excluded from ``repr`` and from equality on purpose)."""

    key_id: str
    secret: bytes = field(repr=False, compare=False)

    def __post_init__(self) -> None:
        if not _FINGERPRINT_KEY_ENV_RE.match(self.key_id):
            raise ValueError(f"fingerprint key id must match {FINGERPRINT_KEY_ENV_PATTERN}")
        if not isinstance(self.secret, bytes) or len(self.secret) < MIN_FINGERPRINT_KEY_BYTES:
            raise ValueError(
                f"fingerprint key secret must be at least {MIN_FINGERPRINT_KEY_BYTES} bytes"
            )

    @property
    def version(self) -> int:
        match = _FINGERPRINT_KEY_ENV_RE.match(self.key_id)
        assert match is not None
        return int(match.group(1))

    @staticmethod
    def valid_id(key_id: Any) -> bool:
        """Whether ``key_id`` is a well-formed fingerprint key id."""
        return isinstance(key_id, str) and bool(_FINGERPRINT_KEY_ENV_RE.match(key_id))

    @classmethod
    def from_env(cls, env: dict[str, str] | None = None) -> FingerprintKey | None:
        """The HIGHEST-versioned key present in the environment, or None."""
        source = env if env is not None else dict(os.environ)
        best: FingerprintKey | None = None
        for name, value in source.items():
            match = _FINGERPRINT_KEY_ENV_RE.match(name)
            if not match or not value:
                continue
            candidate = cls(name, value.encode("utf-8"))
            if best is None or candidate.version > best.version:
                best = candidate
        return best

    @classmethod
    def resolve(cls, key_id: str, env: dict[str, str] | None = None) -> FingerprintKey | None:
        """The key with EXACTLY this id from the environment, or None."""
        source = env if env is not None else dict(os.environ)
        value = source.get(key_id)
        if not value or not _FINGERPRINT_KEY_ENV_RE.match(key_id):
            return None
        return cls(key_id, value.encode("utf-8"))

    # Keyed primitives — every serialised hash goes through one of these.
    def hash64(self, value: str) -> int:
        digest = hashlib.blake2b(
            value.encode("utf-8"), digest_size=8, key=self.secret[:64]
        ).digest()
        return int.from_bytes(digest, "big")

    def hash_hex(self, data: str) -> str:
        return hmac.new(self.secret, data.encode("utf-8"), hashlib.sha256).hexdigest()


# ── Text canonicalisation ────────────────────────────────────────────────


def _strip_format(text: str) -> str:
    """Drop format characters (Unicode ``Cf``: zero-width space/joiner,
    soft hyphen, directional marks, BOM) — a zero-width-joined copy of an
    item is the item. ASCII carries none (fast path)."""
    if text.isascii():
        return text
    return "".join(ch for ch in text if unicodedata.category(ch) != "Cf")


def canonical_text(text: str) -> str:
    """NFC-normalised text with uniform quotes, no format characters and
    HTML character references unescaped (``&nbsp;`` / ``&#48;`` / ``&amp;``
    — an entity-encoded copy of an item is the item); the input of the
    exact hash (accents, case and script are kept)."""
    if "&" in text:
        text = html.unescape(text)
    return unicodedata.normalize("NFC", _strip_format(text)).translate(_QUOTES)


def fold_marks(text: str) -> str:
    """The lossy-on-purpose fold every token-level signal runs on:
    NFKD → drop combining marks (``Mn``) and format characters (``Cf``) →
    every script's decimal digits (``Nd``) to ASCII → NFKC.

    Identical on BOTH sides of every comparison, so an accent-stripped
    (``niños`` → ``ninos``), zero-width-joined or Arabic-Indic-digit
    (``١٢`` → ``12``) copy of an item is still recognised. Arabic harakat
    and Hebrew niqqud go the same way (standard normalisation); Indic
    non-spacing signs (virama, anusvara…) and kana voicing marks are folded
    too — discrimination drops a little, recognition does not, and the
    exact hash keeps the full NFC text. ASCII is returned unchanged.
    """
    if text.isascii():
        return text
    out: list[str] = []
    for ch in unicodedata.normalize("NFKD", text):
        category = unicodedata.category(ch)
        if category in ("Mn", "Cf"):
            continue
        out.append(str(unicodedata.digit(ch)) if category == "Nd" and not ch.isascii() else ch)
    return unicodedata.normalize("NFKC", "".join(out))


def normalize_text(text: str) -> str:
    """:func:`fold_marks` + quote folding + casefold + whitespace collapse."""
    folded = fold_marks(canonical_text(text)).casefold()
    return " ".join(folded.split())


def _is_word_char(ch: str) -> bool:
    if ch.isascii():
        return ch.isalnum()
    return ch != "_" and unicodedata.category(ch)[0] in "LMN"


def _is_unsegmented(ch: str) -> bool:
    code = ord(ch)
    if code < 0x0E00:
        return False
    return any(low <= code <= high for low, high in _UNSEGMENTED_RANGES)


def split_words(text: str, sentence_ends: bool = False) -> list[str]:
    """Unicode-aware word tokens of an already-folded text.

    A token is a run of letters, marks and numbers of ANY script, joined
    across a single ``.`` ``,`` ``/`` ``'`` between two word characters
    (``3/4``, ``1,000``, ``natalia's``); punctuation, symbols and
    whitespace split, and so does a digit/letter boundary when either side
    is non-ASCII (``15자루`` → ``15``, ``자루``). Characters of scripts
    without word delimiters (:data:`_UNSEGMENTED_RANGES`) are one token
    each. With
    ``sentence_ends`` the sentence terminators of every supported script
    are emitted as ``.`` / ``!`` / ``?`` tokens (the name-flagging pass
    needs sentence starts).
    """
    out: list[str] = []
    buf: list[str] = []
    last = len(text) - 1
    for i, ch in enumerate(text):
        if _is_word_char(ch):
            if _is_unsegmented(ch):
                if buf:
                    out.append("".join(buf))
                    buf = []
                out.append(ch)
            else:
                # A digit glued to a non-ASCII letter ("15자루", "٤دفاتر") is a
                # number plus a word; ASCII stays whole ("3rd", "H2O").
                if (
                    buf
                    and (buf[-1].isdigit() != ch.isdigit())
                    and not (ch.isascii() and buf[-1].isascii())
                ):
                    out.append("".join(buf))
                    buf = []
                buf.append(ch)
            continue
        if (
            ch in _INTRA_TOKEN
            and buf
            and i < last
            and _is_word_char(text[i + 1])
            and not _is_unsegmented(text[i + 1])
        ):
            buf.append(ch)
            continue
        if buf:
            out.append("".join(buf))
            buf = []
        if sentence_ends:
            end = _SENTENCE_END_MAP.get(ch)
            if end is not None:
                out.append(end)
    if buf:
        out.append("".join(buf))
    return out


def tokens(text: str) -> list[str]:
    """Word/number tokens of the normalised text; punctuation dropped."""
    return split_words(normalize_text(text))


def sha256_hex(data: str) -> str:
    return hashlib.sha256(data.encode("utf-8")).hexdigest()


def content_hash(data: str, key: FingerprintKey | None = None) -> str:
    """Plain SHA-256 when unkeyed; HMAC-SHA256 under ``key`` otherwise."""
    return key.hash_hex(data) if key is not None else sha256_hex(data)


def exact_sha256(text: str, key: FingerprintKey | None = None) -> str:
    return content_hash(canonical_text(text), key)


def normalized_sha256(text: str, key: FingerprintKey | None = None) -> str:
    return content_hash(" ".join(tokens(text)), key)


def hash64(value: str, key: FingerprintKey | None = None) -> int:
    """Stable 64-bit hash of a string (BLAKE2b, 8-byte digest; keyed when a
    key is given)."""
    if key is not None:
        return key.hash64(value)
    return int.from_bytes(hashlib.blake2b(value.encode("utf-8"), digest_size=8).digest(), "big")


def word_ngrams(words: Sequence[str], n: int) -> set[str]:
    """Word n-gram set; falls back to the whole token string when the text
    is shorter than ``n`` so short items are still checkable (never exempt)."""
    if not words:
        return set()
    if len(words) < n:
        return {" ".join(words)}
    return {" ".join(words[i : i + n]) for i in range(len(words) - n + 1)}


def shingle_hashes(
    words: Sequence[str], n: int, key: FingerprintKey | None = None
) -> tuple[int, ...]:
    return tuple(sorted(hash64(gram, key) for gram in word_ngrams(words, n)))


# ── MinHash (deterministic permutations, own namespace) ─────────────────


def _permutations(num_perm: int) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    counter = 0
    while len(out) < num_perm:
        digest = hashlib.sha256(f"aivo-eval-minhash/{counter}".encode()).digest()
        a = int.from_bytes(digest[:8], "big") % _MERSENNE_PRIME
        b = int.from_bytes(digest[8:16], "big") % _MERSENNE_PRIME
        counter += 1
        if a == 0:
            continue
        out.append((a, b))
    return out


_PERMS = _permutations(MINHASH_NUM_PERM)


def minhash(shingles: Iterable[int], num_perm: int = MINHASH_NUM_PERM) -> tuple[int, ...]:
    """MinHash signature over already-hashed (keyed) shingles."""
    base = list(shingles)
    if not base:
        return tuple([_MAX_HASH] * num_perm)
    perms = _PERMS if num_perm == MINHASH_NUM_PERM else _permutations(num_perm)
    return tuple(min(((a * h + b) % _MERSENNE_PRIME) & _MAX_HASH for h in base) for a, b in perms)


# ── Template family and translation-invariant skeleton ──────────────────


def _raw_tokens(text: str) -> list[str]:
    """Case-preserving tokens plus sentence-end markers (for names)."""
    return split_words(fold_marks(canonical_text(text)), sentence_ends=True)


def _is_number(token: str) -> bool:
    return bool(_NUMBER_RE.match(token))


#: Capitalised words that are NOT names: abstracted in templates, excluded
#: from skeletons (a month is not translation-invariant; a name is).
_CALENDAR_WORDS: frozenset[str] = frozenset(
    {
        "january",
        "february",
        "march",
        "april",
        "may",
        "june",
        "july",
        "august",
        "september",
        "october",
        "november",
        "december",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "yesterday",
        "today",
        "tomorrow",
        "tonight",
        "morning",
        "afternoon",
        "evening",
        "night",
        "day",
        "week",
        "weekend",
        "month",
        "year",
        "spring",
        "summer",
        "autumn",
        "fall",
        "winter",
        "i",
    }
)
_PRONOUNS: frozenset[str] = frozenset(
    {
        "he",
        "she",
        "they",
        "him",
        "her",
        "them",
        "his",
        "hers",
        "their",
        "theirs",
        "it",
        "its",
        "you",
        "your",
        "yours",
        "we",
        "us",
        "our",
        "ours",
        "me",
        "my",
        "mine",
        "himself",
        "herself",
        "themselves",
        "itself",
    }
)
#: Function words that define a template's STRUCTURE. Everything that is
#: neither a number, a name, a pronoun nor one of these is a content slot.
_FUNCTION_WORDS: frozenset[str] = frozenset(
    [
        "a",
        "an",
        "the",
        "of",
        "to",
        "in",
        "on",
        "at",
        "by",
        "for",
        "from",
        "with",
        "without",
        "into",
        "onto",
        "over",
        "under",
        "and",
        "or",
        "but",
        "nor",
        "so",
        "yet",
        "then",
        "than",
        "as",
        "if",
        "when",
        "while",
        "where",
        "which",
        "who",
        "whom",
        "whose",
        "what",
        "how",
        "why",
        "many",
        "much",
        "does",
        "do",
        "did",
        "is",
        "are",
        "was",
        "were",
        "be",
        "been",
        "being",
        "has",
        "have",
        "had",
        "will",
        "would",
        "shall",
        "should",
        "can",
        "could",
        "may",
        "might",
        "must",
        "not",
        "no",
        "yes",
        "each",
        "every",
        "all",
        "any",
        "some",
        "both",
        "either",
        "neither",
        "more",
        "most",
        "less",
        "least",
        "few",
        "fewer",
        "little",
        "half",
        "twice",
        "double",
        "triple",
        "total",
        "altogether",
        "together",
        "per",
        "rate",
        "sum",
        "difference",
        "product",
        "quotient",
        "remainder",
        "average",
        "mean",
        "this",
        "that",
        "these",
        "those",
        "there",
        "here",
        "up",
        "down",
        "out",
        "off",
        "again",
        "once",
        "first",
        "second",
        "third",
        "last",
        "next",
        "before",
        "after",
        "during",
        "until",
        "about",
        "between",
        "among",
        "through",
        "above",
        "below",
        "because",
        "now",
        "still",
        "also",
        "only",
        "just",
        "very",
        "too",
        "enough",
        "same",
        "other",
        "another",
        "such",
        "own",
        "explain",
        "describe",
        "show",
        "solve",
        "find",
        "answer",
        "question",
    ]
)


#: Sentence-initial capitalised words that are NOT names (instruction and
#: question starters). Anything else capitalised at a sentence start is
#: treated as a name — recall over precision, because a name that opens a
#: one-sentence answer ("Natalia's total was 72.") is exactly what an
#: answer-only leak looks like.
_SENTENCE_STARTERS: frozenset[str] = frozenset(
    [
        "explain",
        "describe",
        "show",
        "solve",
        "find",
        "answer",
        "calculate",
        "compute",
        "write",
        "read",
        "list",
        "give",
        "name",
        "compare",
        "contrast",
        "use",
        "tell",
        "identify",
        "choose",
        "select",
        "determine",
        "state",
        "define",
        "summarize",
        "summarise",
        "draw",
        "label",
        "complete",
        "fill",
        "convert",
        "simplify",
        "evaluate",
        "estimate",
        "round",
        "order",
        "sort",
        "match",
        "circle",
        "underline",
        "check",
        "prove",
        "let",
        "suppose",
        "consider",
        "assume",
        "imagine",
        "think",
        "look",
        "here",
        "there",
        "this",
        "that",
        "these",
        "those",
        "it",
        "its",
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
        "which",
        "what",
        "how",
        "why",
        "when",
        "where",
        "who",
        "whom",
        "whose",
        "if",
        "after",
        "before",
        "during",
        "then",
        "now",
        "first",
        "next",
        "finally",
        "please",
        "note",
        "remember",
        "respond",
        "reply",
        "hint",
        "step",
        "part",
        "question",
        "problem",
        "exercise",
        "example",
        "lesson",
        "unit",
        "chapter",
        "section",
        "task",
        "activity",
    ]
)


def _proper_noun_flags(raw: Sequence[str]) -> list[bool]:
    """Which tokens are NAMES.

    A capitalised word is a name unless it is a number, a calendar word, a
    pronoun, a function word or — at a sentence start — a known
    instruction/question starter; a sentence-initial word that reappears
    capitalised mid-sentence is always a name.
    """
    known: set[str] = set()
    sentence_start = True
    for token in raw:
        if token in _SENTENCE_END:
            sentence_start = True
            continue
        if (
            not sentence_start
            and token[:1].isupper()
            and len(token) > 1
            and not _is_number(token)
            and _bare(token) not in _CALENDAR_WORDS
        ):
            known.add(_bare(token))
        sentence_start = False
    flags: list[bool] = []
    sentence_start = True
    for token in raw:
        if token in _SENTENCE_END:
            flags.append(False)
            sentence_start = True
            continue
        bare = _bare(token)
        capitalised = token[:1].isupper() and len(token) > 1 and not _is_number(token)
        if not capitalised or bare in _CALENDAR_WORDS:
            is_name = False
        elif bare in known:
            is_name = True
        elif sentence_start:
            is_name = bare not in _SENTENCE_STARTERS | _FUNCTION_WORDS | _PRONOUNS
        else:
            is_name = True
        flags.append(is_name)
        sentence_start = False
    return flags


def _bare(token: str) -> str:
    """Casefolded, possessive stripped: ``Natalia's`` → ``natalia``."""
    lowered = token.casefold()
    return lowered[:-2] if lowered.endswith("'s") else lowered


def template_tokens(text: str) -> list[str]:
    """The STRUCTURE of the text: numbers → ``#``, names and calendar words
    → ``@``, pronouns → ``~``, function words kept, every other content
    word → ``*``. Two items generated from one template with resampled
    names, numbers AND nouns share it."""
    raw = _raw_tokens(text)
    flags = _proper_noun_flags(raw)
    out: list[str] = []
    for token, is_proper in zip(raw, flags, strict=True):
        if token in _SENTENCE_END:
            continue
        bare = _bare(token)
        if _is_number(token):
            out.append("#")
        elif is_proper or bare in _CALENDAR_WORDS:
            out.append("@")
        elif bare in _PRONOUNS:
            out.append("~")
        elif bare in _FUNCTION_WORDS:
            out.append(bare)
        else:
            out.append("*")
    return out


def template_applicable(template: Sequence[str]) -> bool:
    """Whether a template carries enough of the language's function words
    to describe a STRUCTURE. Only English function words ship, so an
    item in any other language (or a very short one) yields a template of
    ``*`` / ``#`` / ``@`` that would match almost any text: it is recorded
    as not applicable (empty template fields) instead."""
    words = [t for t in template if t not in ("#", "@", "~", "*")]
    if len(set(words)) < TEMPLATE_MIN_FUNCTION_WORDS:
        return False
    return len(words) >= TEMPLATE_MIN_FUNCTION_SHARE * len(template)


def template_family_sha256(text: str, key: FingerprintKey | None = None) -> str:
    return content_hash(" ".join(template_tokens(text)), key)


def skeleton(text: str) -> tuple[str, ...]:
    """Ordered numbers and names — what a translation keeps."""
    raw = _raw_tokens(text)
    flags = _proper_noun_flags(raw)
    out: list[str] = []
    for token, is_proper in zip(raw, flags, strict=True):
        if token in _SENTENCE_END:
            continue
        if _is_number(token):
            out.append(token.replace(",", ""))
        elif is_proper:
            out.append(_bare(token))
    return tuple(out)


def skeleton_hashes(text: str, key: FingerprintKey | None = None) -> tuple[int, ...]:
    """Ordered, de-duplicated (keyed) hashes of the skeleton elements."""
    return tuple(dict.fromkeys(hash64(f"skel:{element}", key) for element in skeleton(text)))


def skeleton_name_hashes(text: str, key: FingerprintKey | None = None) -> tuple[int, ...]:
    """Hashes of the DISTINCT skeleton elements that are names, not numbers."""
    return tuple(
        dict.fromkeys(
            hash64(f"skel:{element}", key) for element in skeleton(text) if not _is_number(element)
        )
    )


def token_hashes(words: Sequence[str], key: FingerprintKey | None = None) -> tuple[int, ...]:
    return tuple(sorted({hash64(f"tok:{w}", key) for w in words}))


# ── Embeddings: interface + deterministic fallback ──────────────────────


def hashed_embedding(text: str, dims: int = EMBEDDING_DIMS) -> list[float]:
    """Deterministic feature-hashed unigram+bigram vector, L2-normalised.

    A LEXICAL stand-in for a real encoder (so the embedding gate always has
    something reproducible to run on), not a semantic model: it cannot see
    cross-lingual similarity, and the registry records which hook produced a
    vector so nobody mistakes this for one. Vectors are never part of the
    default serialisation (they stay with the evaluation store).
    """
    if dims <= 0:
        raise ValueError("dims must be positive")
    words = tokens(text)
    vector = [0.0] * dims
    features = list(words) + [f"{a} {b}" for a, b in pairwise(words)]
    for feature in features:
        digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=9).digest()
        index = int.from_bytes(digest[:8], "big") % dims
        sign = 1.0 if digest[8] & 1 else -1.0
        vector[index] += sign
    norm = math.sqrt(sum(v * v for v in vector))
    return [v / norm for v in vector] if norm else vector


HASHED_EMBEDDING_HOOK_ID = (
    "hashed-unigram-bigram/256 (deterministic lexical fallback; not semantic)"
)


def embedding_hook_id_for(hook: EmbeddingHook | None, explicit: str | None = None) -> str | None:
    """The id a fingerprint / report records for ``hook``: the explicit id,
    else the hook's own ``embedding_hook_id`` attribute, else its name.
    :func:`hashed_embedding` always reports :data:`HASHED_EMBEDDING_HOOK_ID`,
    so the lexical fallback can never pass for a semantic encoder."""
    if hook is None:
        return None
    if explicit:
        return explicit
    if hook is hashed_embedding:
        return HASHED_EMBEDDING_HOOK_ID
    declared = getattr(hook, "embedding_hook_id", None)
    if isinstance(declared, str) and declared:
        return declared
    return getattr(hook, "__name__", None) or "custom-embedding-hook"


def resolve_embedding_hook(spec: str) -> tuple[EmbeddingHook, str]:
    """An embedding hook from an operator spec: ``hashed`` (the shipped
    lexical fallback) or ``<module>:<callable>`` (a real — e.g.
    multilingual — encoder plugged in without a code change; the spec is
    its recorded id, so fingerprint time and gate time must name the same
    one). Anything else is refused."""
    if spec == "hashed":
        return hashed_embedding, HASHED_EMBEDDING_HOOK_ID
    module_name, sep, attr = spec.partition(":")
    if not sep or not module_name or not attr:
        raise ValueError(f"embedding hook spec {spec!r} is not 'hashed' or '<module>:<callable>'")
    hook = getattr(importlib.import_module(module_name), attr, None)
    if not callable(hook):
        raise ValueError(f"embedding hook {spec!r} is not callable")
    return hook, spec


def cosine(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b) or not a:
        raise ValueError("vectors must be the same non-zero length")
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


# ── Source-family rules (manifest-level overlap) ────────────────────────


@dataclass(frozen=True)
class SourceFamilyRule:
    """How a registered evaluation source family is recognised in a
    training/generation source identifier.

    ``segment``: a ``/``-, ``:``-, ``@``-separated segment equals the family
    (or an alias) or starts with ``<family>-`` / ends with ``-<family>``
    (``gsm8k-train-split``, ``openai/gsm8k``). ``exact``: only a whole
    segment equal to the family or an alias counts — the rule for families
    that are ordinary words (``arc``, ``ethics``, ``race``, ``bbq``), so
    ``story-arc-lessons`` is not refused while ``ai2-arc/arc-challenge`` is.
    """

    family: str
    match: str = "segment"
    aliases: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if self.match not in ("segment", "exact"):
            raise ValueError(f"unknown source-family match rule {self.match!r}")
        for name in (self.family, *self.aliases):
            if not _FAMILY_ID_RE.match(name):
                raise ValueError(f"source family / alias {name!r} is not an identifier")

    @property
    def names(self) -> tuple[str, ...]:
        return tuple(dict.fromkeys((_fold_family(self.family), *map(_fold_family, self.aliases))))

    def matches(self, identifier: str) -> bool:
        for segment in _FAMILY_SEGMENT_SPLIT_RE.split(identifier.casefold()):
            folded = _fold_family(segment)
            if not folded:
                continue
            for name in self.names:
                if folded == name:
                    return True
                if self.match == "segment" and (
                    folded.startswith(name + "-") or folded.endswith("-" + name)
                ):
                    return True
        return False

    def to_dict(self) -> dict[str, Any]:
        return {"match": self.match, "aliases": list(self.aliases)}

    @classmethod
    def from_dict(cls, family: str, raw: dict[str, Any]) -> SourceFamilyRule:
        return cls(
            family=family,
            match=str(raw.get("match", "segment")),
            aliases=tuple(str(a) for a in raw.get("aliases", ())),
        )


def _fold_family(name: str) -> str:
    return name.casefold().replace("_", "-").strip("-")


# ── The fingerprint ─────────────────────────────────────────────────────


@dataclass(frozen=True)
class Fingerprint:
    """Everything the firewall needs to recognise a piece of evaluation
    content, and nothing that reconstructs it. All fields are (keyed)
    hashes except the optional embedding vector (never serialised by
    default). ``key_id`` names the key the hashes were computed under
    (``None`` = unkeyed, in-memory only)."""

    fingerprint_id: str
    kind: str
    source_family: str
    exact_sha256: str
    normalized_sha256: str
    token_count: int
    shingles: tuple[int, ...]
    paraphrase_shingles: tuple[int, ...]
    minhash: tuple[int, ...]
    template_family: str
    template_shingles: tuple[int, ...]
    skeleton_hashes: tuple[int, ...]
    #: Hashes of the skeleton elements that are NAMES (a subset of
    #: ``skeleton_hashes``; hashes, never the names).
    skeleton_name_hashes: tuple[int, ...] = ()
    #: Present for ``canary`` and short ``answer`` fingerprints only.
    token_hashes: tuple[int, ...] = ()
    #: The item an ``answer``/``paraphrase`` belongs to.
    parent_id: str | None = None
    embedding: tuple[float, ...] | None = None
    embedding_hook: str | None = None
    #: Free-form NON-content metadata (tutor, domain, language, grade band…).
    tags: dict[str, str] = field(default_factory=dict)
    key_id: str | None = None

    @property
    def is_short_answer(self) -> bool:
        return self.kind == "answer" and self.token_count < ANSWER_SHORT_TOKENS

    @property
    def skeleton_names(self) -> int:
        return len(set(self.skeleton_name_hashes))

    def to_dict(self, include_vectors: bool = False) -> dict[str, Any]:
        doc: dict[str, Any] = {
            "fingerprintId": self.fingerprint_id,
            "kind": self.kind,
            "sourceFamily": self.source_family,
            "keyId": self.key_id,
            "exactSha256": self.exact_sha256,
            "normalizedSha256": self.normalized_sha256,
            "tokenCount": self.token_count,
            "shingles": list(self.shingles),
            "paraphraseShingles": list(self.paraphrase_shingles),
            "minhash": list(self.minhash),
            "templateFamily": self.template_family,
            "templateShingles": list(self.template_shingles),
            "skeletonHashes": list(self.skeleton_hashes),
            "skeletonNameHashes": list(self.skeleton_name_hashes),
            "tokenHashes": list(self.token_hashes),
            "parentId": self.parent_id,
            "tags": dict(sorted(self.tags.items())),
        }
        if include_vectors and self.embedding is not None:
            doc["vector"] = list(self.embedding)  # a CONTENT field: store form only
            doc["embeddingHook"] = self.embedding_hook
        return doc

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> Fingerprint:
        embedding = raw.get("vector")
        return cls(
            fingerprint_id=str(raw["fingerprintId"]),
            kind=str(raw["kind"]),
            source_family=str(raw.get("sourceFamily", "")),
            exact_sha256=str(raw["exactSha256"]),
            normalized_sha256=str(raw["normalizedSha256"]),
            token_count=int(raw.get("tokenCount", 0)),
            shingles=tuple(int(x) for x in raw.get("shingles", ())),
            paraphrase_shingles=tuple(int(x) for x in raw.get("paraphraseShingles", ())),
            minhash=tuple(int(x) for x in raw.get("minhash", ())),
            template_family=str(raw.get("templateFamily", "")),
            template_shingles=tuple(int(x) for x in raw.get("templateShingles", ())),
            skeleton_hashes=tuple(int(x) for x in raw.get("skeletonHashes", ())),
            skeleton_name_hashes=tuple(int(x) for x in raw.get("skeletonNameHashes", ())),
            token_hashes=tuple(int(x) for x in raw.get("tokenHashes", ())),
            parent_id=(str(raw["parentId"]) if raw.get("parentId") else None),
            embedding=(tuple(float(x) for x in embedding) if embedding is not None else None),
            embedding_hook=(str(raw["embeddingHook"]) if raw.get("embeddingHook") else None),
            tags={str(k): str(v) for k, v in (raw.get("tags") or {}).items()},
            key_id=(str(raw["keyId"]) if raw.get("keyId") else None),
        )


def fingerprint(
    text: str,
    *,
    fingerprint_id: str,
    kind: str,
    source_family: str = "",
    parent_id: str | None = None,
    embedding_hook: EmbeddingHook | None = None,
    embedding_hook_id: str | None = None,
    tags: dict[str, str] | None = None,
    key: FingerprintKey | None = None,
) -> Fingerprint:
    """Fingerprint one piece of evaluation content under ``key`` (unkeyed
    only for an in-memory index that is never serialised). Refuses unknown
    kinds, empty text and content-carrying tags (a tag named ``answer`` is
    a leak)."""
    if kind not in FINGERPRINT_KINDS:
        raise ValueError(f"unknown fingerprint kind {kind!r}; known: {FINGERPRINT_KINDS}")
    if not fingerprint_id.strip():
        raise ValueError("fingerprint_id is required")
    words = tokens(text)
    if not words:
        raise ValueError(f"{fingerprint_id}: nothing to fingerprint (no tokens)")
    if kind in ("answer", "paraphrase") and not parent_id:
        raise ValueError(f"{fingerprint_id}: an {kind} fingerprint must name its parent item")
    tag_dict = dict(tags or {})
    leaking = sorted(k for k in tag_dict if k in CONTENT_FIELD_NAMES)
    if leaking:
        raise ValueError(f"{fingerprint_id}: tags carry content field(s): {leaking}")
    paraphrase = shingle_hashes(words, PARAPHRASE_NGRAM_WIDTH, key)
    vector: tuple[float, ...] | None = None
    hook_id = embedding_hook_id_for(embedding_hook, embedding_hook_id)
    if embedding_hook is not None:
        vector = tuple(float(v) for v in embedding_hook(text))
    needs_tokens = kind == "canary" or (kind == "answer" and len(words) < ANSWER_SHORT_TOKENS)
    template = template_tokens(text)
    structured = template_applicable(template)
    return Fingerprint(
        fingerprint_id=fingerprint_id,
        kind=kind,
        source_family=source_family,
        exact_sha256=exact_sha256(text, key),
        normalized_sha256=normalized_sha256(text, key),
        token_count=len(words),
        shingles=shingle_hashes(words, NGRAM_WIDTH, key),
        paraphrase_shingles=paraphrase,
        minhash=minhash(paraphrase),
        template_family=content_hash(" ".join(template), key) if structured else "",
        template_shingles=shingle_hashes(template, TEMPLATE_NGRAM_WIDTH, key) if structured else (),
        skeleton_hashes=skeleton_hashes(text, key),
        skeleton_name_hashes=skeleton_name_hashes(text, key),
        token_hashes=token_hashes(words, key) if needs_tokens else (),
        parent_id=parent_id,
        embedding=vector,
        embedding_hook=hook_id,
        tags=tag_dict,
        key_id=key.key_id if key is not None else None,
    )


# ── Content-leak scanning ───────────────────────────────────────────────


def content_field_leaks(payload: Any, path: str = "$") -> list[str]:
    """JSON paths of every content-carrying key in ``payload`` (any depth).

    Used by the registry, the index serialisation and the DB-row builders:
    a structure that should hold only hashes must have NO such key at all.
    """
    hits: list[str] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if str(key) in CONTENT_FIELD_NAMES:
                hits.append(f"{path}.{key}")
            hits.extend(content_field_leaks(value, f"{path}.{key}"))
    elif isinstance(payload, (list, tuple)):
        for i, value in enumerate(payload):
            hits.extend(content_field_leaks(value, f"{path}[{i}]"))
    return hits


# ── The index ───────────────────────────────────────────────────────────


class FingerprintIndex:
    """A set of fingerprints with the inverted indexes the firewall queries.

    An index is bound to ONE key id: every fingerprint added must carry it.
    ``to_dict()`` serialises hashes only and refuses an unkeyed index
    (:class:`UnkeyedIndexNotSerialisable`); ``include_vectors=True`` is
    reserved for the private evaluation store. ``digest()`` is over the
    hash-only form, so an index digest bound by a scorecard or a
    contamination check never depends on whether vectors were attached.
    A loaded index whose key is absent is *sealed* (``sealed`` is True):
    it can be inspected and digested but not scanned against until
    :meth:`bind_key` supplies the key.
    """

    def __init__(
        self,
        fingerprints: Iterable[Fingerprint] = (),
        *,
        key: FingerprintKey | None = None,
        key_id: str | None = None,
        family_rules: Iterable[SourceFamilyRule] = (),
    ) -> None:
        if key is not None and key_id is not None and key.key_id != key_id:
            raise ValueError(f"key id {key_id!r} does not match the key {key.key_id!r}")
        self.key = key
        self.key_id: str | None = key.key_id if key is not None else key_id
        self._fps: dict[str, Fingerprint] = {}
        self.by_exact: dict[str, set[str]] = {}
        self.by_normalized: dict[str, set[str]] = {}
        self.shingle_index: dict[int, set[str]] = {}
        self.paraphrase_index: dict[int, set[str]] = {}
        self.template_index: dict[int, set[str]] = {}
        self.template_family_index: dict[str, set[str]] = {}
        self.skeleton_index: dict[int, set[str]] = {}
        self.token_index: dict[int, set[str]] = {}
        self.family_rules: dict[str, SourceFamilyRule] = {}
        for rule in family_rules:
            self.add_family_rule(rule)
        for fp in fingerprints:
            self.add(fp)

    def __len__(self) -> int:
        return len(self._fps)

    def __contains__(self, fingerprint_id: str) -> bool:
        return fingerprint_id in self._fps

    def get(self, fingerprint_id: str) -> Fingerprint:
        return self._fps[fingerprint_id]

    @property
    def fingerprints(self) -> list[Fingerprint]:
        return [self._fps[k] for k in sorted(self._fps)]

    @property
    def source_families(self) -> set[str]:
        return {fp.source_family for fp in self._fps.values() if fp.source_family}

    @property
    def sealed(self) -> bool:
        """Keyed, but the key is not here: scanning is impossible."""
        return self.key_id is not None and self.key is None

    def family_rule(self, family: str) -> SourceFamilyRule:
        return self.family_rules.get(family) or SourceFamilyRule(family)

    def add_family_rule(self, rule: SourceFamilyRule) -> None:
        existing = self.family_rules.get(rule.family)
        if existing is not None and existing != rule:
            raise ValueError(f"source family {rule.family!r} already has a different rule")
        self.family_rules[rule.family] = rule

    def add(self, fp: Fingerprint) -> None:
        if self.key_id is None and not self._fps and fp.key_id is not None:
            self.key_id = fp.key_id
        if fp.key_id != self.key_id:
            raise ValueError(
                f"fingerprint {fp.fingerprint_id!r} is keyed under {fp.key_id!r}; "
                f"this index is keyed under {self.key_id!r}"
            )
        if fp.fingerprint_id in self._fps:
            if self._fps[fp.fingerprint_id].to_dict() != fp.to_dict():
                raise ValueError(
                    f"fingerprint id {fp.fingerprint_id!r} already indexed with different content"
                )
            return
        self._fps[fp.fingerprint_id] = fp
        self.by_exact.setdefault(fp.exact_sha256, set()).add(fp.fingerprint_id)
        self.by_normalized.setdefault(fp.normalized_sha256, set()).add(fp.fingerprint_id)
        for h in fp.shingles:
            self.shingle_index.setdefault(h, set()).add(fp.fingerprint_id)
        for h in fp.paraphrase_shingles:
            self.paraphrase_index.setdefault(h, set()).add(fp.fingerprint_id)
        for h in fp.template_shingles:
            self.template_index.setdefault(h, set()).add(fp.fingerprint_id)
        if fp.template_family:  # empty = template not applicable (non-English / short)
            self.template_family_index.setdefault(fp.template_family, set()).add(fp.fingerprint_id)
        for h in fp.skeleton_hashes:
            self.skeleton_index.setdefault(h, set()).add(fp.fingerprint_id)
        for h in fp.token_hashes:
            self.token_index.setdefault(h, set()).add(fp.fingerprint_id)

    def extend(self, fingerprints: Iterable[Fingerprint]) -> None:
        for fp in fingerprints:
            self.add(fp)

    def bind_key(self, key: FingerprintKey) -> FingerprintIndex:
        """A copy of this index with its key attached (refuses another key)."""
        if self.key_id is not None and key.key_id != self.key_id:
            raise ValueError(
                f"index is keyed under {self.key_id!r}; cannot bind key {key.key_id!r}"
            )
        if self.key_id is None and self._fps:
            raise ValueError("an unkeyed index cannot be re-keyed after the fact")
        return FingerprintIndex(self.fingerprints, key=key, family_rules=self.family_rules.values())

    def resolve_key(self, env: dict[str, str] | None = None) -> FingerprintIndex:
        """Bind the key named by ``key_id`` from the environment, or raise
        :class:`FingerprintKeyRequired` (never scan half-keyed)."""
        if not self.sealed:
            return self
        assert self.key_id is not None
        key = FingerprintKey.resolve(self.key_id, env)
        if key is None:
            raise FingerprintKeyRequired(
                f"fingerprint key {self.key_id} is not available in this environment "
                "(BLOCKED_REAL_ENV): the index cannot be scanned against"
            )
        return self.bind_key(key)

    @classmethod
    def from_items(
        cls,
        items: Iterable[tuple[str, str]],
        *,
        kind: str = "item",
        source_family: str = "",
        embedding_hook: EmbeddingHook | None = None,
        embedding_hook_id: str | None = None,
        key: FingerprintKey | None = None,
    ) -> FingerprintIndex:
        index = cls(key=key)
        for item_id, text in items:
            index.add(
                fingerprint(
                    text,
                    fingerprint_id=item_id,
                    kind=kind,
                    source_family=source_family,
                    embedding_hook=embedding_hook,
                    embedding_hook_id=embedding_hook_id,
                    key=key,
                )
            )
        return index

    def _document(self, include_vectors: bool = False) -> dict[str, Any]:
        return {
            "indexKind": INDEX_KIND,
            "indexVersion": INDEX_VERSION,
            "params": {
                "tokeniser": "unicode-words/2 (HTML references unescaped, NFKD, marks+format "
                "chars dropped, digits ASCII, unsegmented scripts per character)",
                "ngramWidth": NGRAM_WIDTH,
                "paraphraseNgramWidth": PARAPHRASE_NGRAM_WIDTH,
                "templateNgramWidth": TEMPLATE_NGRAM_WIDTH,
                "minhashNumPerm": MINHASH_NUM_PERM,
                "hash": "blake2b-64-keyed" if self.key_id else "blake2b-64",
                "contentHash": "hmac-sha256" if self.key_id else "sha256",
                "keyId": self.key_id,
            },
            "sourceFamilies": {
                family: rule.to_dict() for family, rule in sorted(self.family_rules.items())
            },
            "count": len(self._fps),
            "fingerprints": [fp.to_dict(include_vectors) for fp in self.fingerprints],
        }

    @property
    def vector_count(self) -> int:
        """Fingerprints carrying an embedding vector (answers and canaries
        are never compared by embedding)."""
        return sum(
            1
            for fp in self._fps.values()
            if fp.embedding is not None and fp.kind not in ("answer", "canary")
        )

    def to_dict(self, include_vectors: bool = False) -> dict[str, Any]:
        """Hash-only serialisation. REFUSED for an unkeyed index.
        ``include_vectors=True`` is the evaluation-store form: it carries
        content (vectors) and must never be written anywhere else."""
        if self.key_id is None:
            raise UnkeyedIndexNotSerialisable(
                "refusing to serialise an unkeyed fingerprint index: its short-content "
                f"hashes would be brute-forceable; key it under {FINGERPRINT_KEY_ENV_PATTERN}"
            )
        return self._document(include_vectors)

    @classmethod
    def from_dict(cls, raw: dict[str, Any], key: FingerprintKey | None = None) -> FingerprintIndex:
        if raw.get("indexKind") != INDEX_KIND:
            raise ValueError("not an evaluation fingerprint index document")
        version = raw.get("indexVersion")
        if version != INDEX_VERSION:
            raise ValueError(
                f"fingerprint index version {version!r} is not the current {INDEX_VERSION}: "
                "its hashes were computed under another tokeniser; re-fingerprint (an index is "
                "never scanned across versions)"
            )
        # Vector fields are the store-resident form (attached at gate time);
        # every OTHER content-shaped key is a leak.
        leaks = content_field_leaks(
            {
                "fingerprints": [
                    {k: v for k, v in dict(fp).items() if k not in _VECTOR_FIELDS}
                    for fp in raw.get("fingerprints", [])
                ]
            }
        )
        if leaks:
            raise ValueError(f"fingerprint index carries content fields: {leaks[:5]}")
        params = raw.get("params") or {}
        key_id = params.get("keyId")
        if not isinstance(key_id, str) or not _FINGERPRINT_KEY_ENV_RE.match(key_id):
            raise ValueError(
                "refusing an unkeyed fingerprint index document (no params.keyId): a "
                "serialised index must be keyed"
            )
        if key is not None and key.key_id != key_id:
            raise ValueError(f"index is keyed under {key_id!r}; got key {key.key_id!r}")
        rules = [
            SourceFamilyRule.from_dict(str(family), dict(rule))
            for family, rule in (raw.get("sourceFamilies") or {}).items()
        ]
        index = cls(key=key, key_id=key_id, family_rules=rules)
        for fp_raw in raw.get("fingerprints", []):
            fp = Fingerprint.from_dict(fp_raw)
            if fp.key_id != key_id:
                raise ValueError(
                    f"fingerprint {fp.fingerprint_id!r} keyed under {fp.key_id!r} inside an "
                    f"index keyed under {key_id!r}"
                )
            index.add(fp)
        return index

    def digest(self) -> str:
        canonical = json.dumps(self._document(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def content_leak_issues(self) -> list[str]:
        """Proof that the hash-only serialisation carries no content."""
        return content_field_leaks(self._document())


def item_set_digest(items: Iterable[tuple[str, str]]) -> str:
    """Digest of an ordered item set by id + exact content hash — what a
    scorecard binds as ``evalItemSetDigest`` without recording any item.
    One digest over the whole set (never a per-item hash is exposed)."""
    rows = sorted(
        ({"id": item_id, "exactSha256": exact_sha256(text)} for item_id, text in items),
        key=lambda r: (r["id"], r["exactSha256"]),
    )
    canonical = json.dumps(rows, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def jaccard_estimate(a: Sequence[int], b: Sequence[int]) -> float:
    return estimated_jaccard(a, b)

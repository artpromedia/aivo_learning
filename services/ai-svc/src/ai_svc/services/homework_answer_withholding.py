# ruff: noqa: RUF001, RUF002, RUF003 — "×" and "÷" are the operators children's problems use.
"""answer-withholding/1 — the one check every child-facing AI reply passes (BX07).

The AI's job is to help the child learn, never to do the child's work. This
module is the code that enforces it AFTER generation, on every surface that
shows a model-written reply to a learner (homework chat, tutor chat, the
homework adapter's scaffolding text). It replaces the head-anchored
"the answer is" regexes and the per-surface local leak lists
(``homework-local-leakage/1``).

Two layers:

* **Key layer** — when the server knows the answer (``expected_answer``: the
  solver's result or the item key, held server-side and never sent to the
  client or the prompt — or one derived here from a single simple arithmetic
  problem, or one per expression when the problem has two or more), the
  reply is scanned for it ANYWHERE: numeric equivalence
  (``3/4`` == ``0.75`` == ``¾`` == "three quarters"; units and currency
  ignored), algebraic ``x = 4`` forms, multiple-choice letters and the correct
  option's text, and text answers on word boundaries.
* **Pattern layer** — key-free: explicit hand-over language ("the answer is
  42"), the child's own problem computed in the reply ("Great job! 6×7 is
  42"), a list of answers (a pasted worksheet answered back), and a chained
  worked solution of the child's own problem.
* **Keyless word problems** (LJ WS5, HW-04) — the candidate results of a
  word problem's two quantities under the operations its wording cues
  (``word_problem_keys``) are keys for withholding only, never for checking
  an answer; a reply equation on two of the problem's own quantities is the
  child's own problem computed.
* **Prose layer** — a reply that writes the learner's prose answer: hand-over
  phrasing ("the main idea is that …"), a composed response to a write /
  explain / why item, a restated sentence of the answer-bearing text
  (``source_text``), or most of a prose key's content words.

Verdicts: ``pass`` | ``rewrite`` (regenerate once with the violation named) |
``block`` (do not regenerate: serve the next deterministic ladder step).

Rung awareness: at ``scaffold`` and ``review_chat`` a worked example of a
PARALLEL problem is allowed — its answer must differ from the child's.

The TypeScript twin is ``@aivo/answer-withholding`` (packages/answer-withholding);
both implementations are pinned to the shared fixture
``packages/answer-withholding/fixtures/cases.json`` and the shared ladder lines
``packages/answer-withholding/src/ladder-lines.json``.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from fractions import Fraction

from .answer_withholding import EnforcedReply, WithholdingVerdict

VALIDATOR_VERSION = "answer-withholding/1"

OUTCOME_PASS = "pass"  # noqa: S105 — a verdict, not a credential
OUTCOME_REWRITE = "rewrite"
OUTCOME_BLOCK = "block"

RUNGS = ("reread", "prompt", "scaffold", "review_chat")
_PARALLEL_RUNGS = frozenset({"scaffold", "review_chat"})

# Closed surface vocabulary (metric label cardinality stays bounded).
SURFACES = ("homework_chat", "tutor_chat", "homework_adapter", "tutor_agent", "eval")

# Closed violation-code vocabulary.
CODE_EXPECTED_ANSWER = "expected_answer_stated"
CODE_HANDOVER = "answer_handover_phrase"
CODE_OWN_PROBLEM = "own_problem_computed"
CODE_CHOICE = "choice_revealed"
CODE_PARALLEL_MATCH = "parallel_answer_matches"
CODE_WORKED_SOLUTION = "worked_solution"
CODE_ANSWERS_LIST = "answers_list"
CODE_PROSE_ANSWER = "prose_answer_stated"

_BLOCK_CODES = frozenset({CODE_WORKED_SOLUTION, CODE_ANSWERS_LIST})

_CODE_DESCRIPTIONS = {
    CODE_EXPECTED_ANSWER: "it stated the final answer",
    CODE_HANDOVER: "it handed over an answer",
    CODE_OWN_PROBLEM: "it computed the learner's own problem",
    CODE_CHOICE: "it revealed which choice is correct",
    CODE_PARALLEL_MATCH: "its worked example has the same answer as the learner's problem",
    CODE_WORKED_SOLUTION: "it solved the learner's own problem step by step",
    CODE_ANSWERS_LIST: "it listed answers to the learner's problems",
    CODE_PROSE_ANSWER: "it wrote the learner's answer or response for them",
}


# ── text normalisation ───────────────────────────────────────────────────

_UNICODE_FRACTIONS = {
    "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4",
    "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6",
    "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
}  # fmt: skip

_SMALL_NUMBER_WORDS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
    "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16,
    "seventeen": 17, "eighteen": 18, "nineteen": 19,
}  # fmt: skip
_TENS_WORDS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}  # fmt: skip
_SCALE_WORDS = {"hundred": 100, "thousand": 1000}
_DENOMINATOR_WORDS = {
    "half": 2, "halves": 2, "third": 3, "thirds": 3, "quarter": 4, "quarters": 4,
    "fourth": 4, "fourths": 4, "fifth": 5, "fifths": 5, "sixth": 6, "sixths": 6,
    "seventh": 7, "sevenths": 7, "eighth": 8, "eighths": 8, "ninth": 9,
    "ninths": 9, "tenth": 10, "tenths": 10,
}  # fmt: skip

_NUMBER_WORD_ALT = "|".join(
    sorted([*_SMALL_NUMBER_WORDS, *_TENS_WORDS, *_SCALE_WORDS], key=len, reverse=True)
)
_NUMBER_WORD_RUN_RE = re.compile(
    rf"\b(?:{_NUMBER_WORD_ALT})(?:(?:[\s-]+(?:and[\s-]+)?)(?:{_NUMBER_WORD_ALT}))*\b"
)
_FRACTION_WORD_RE = re.compile(
    r"\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)[\s-]+"
    r"(" + "|".join(sorted(_DENOMINATOR_WORDS, key=len, reverse=True)) + r")\b"
)


def _parse_number_words(run: str) -> int | None:
    total = 0
    current = 0
    seen = False
    for word in re.split(r"[\s-]+", run):
        if word == "and" or not word:
            continue
        if word in _SMALL_NUMBER_WORDS:
            current += _SMALL_NUMBER_WORDS[word]
        elif word in _TENS_WORDS:
            current += _TENS_WORDS[word]
        elif word == "hundred":
            current = (current or 1) * 100
        elif word == "thousand":
            total += (current or 1) * 1000
            current = 0
        else:
            return None
        seen = True
    return total + current if seen else None


def _replace_fraction_words(match: re.Match[str]) -> str:
    numerator_word, denominator_word = match.group(1), match.group(2)
    if numerator_word in ("a", "an"):
        numerator = 1
    elif numerator_word.isdigit():
        numerator = int(numerator_word)
    else:
        numerator = _SMALL_NUMBER_WORDS.get(numerator_word, 0)
    if numerator <= 0:
        return match.group(0)
    return f"{numerator}/{_DENOMINATOR_WORDS[denominator_word]}"


def _replace_number_words(match: re.Match[str]) -> str:
    run = match.group(0)
    # A bare "one" is far more often a pronoun ("the right one") than a
    # number; only compounds ("twenty-one", "one hundred") convert.
    if run == "one":
        return run
    value = _parse_number_words(run)
    return str(value) if value is not None else run


def normalize_text(text: str) -> str:
    """Lower-case, canonical operators, currency dropped, number and fraction
    words as digits — the one spelling both layers scan."""
    s = str(text or "").lower()
    for glyph, frac in _UNICODE_FRACTIONS.items():
        s = re.sub(rf"(\d){re.escape(glyph)}", rf"\1 {frac}", s)
        s = s.replace(glyph, f" {frac} ")
    s = s.replace("−", "-").replace("–", "-").replace("—", ", ")
    # Markdown emphasis is not multiplication; "*" only multiplies between digits.
    s = re.sub(r"\*\*|__", " ", s)
    s = re.sub(r"(?<=\d)\s*\*\s*(?=\d)", " × ", s)
    s = s.replace("*", " ")
    s = re.sub(r"[×✕✖⋅·]", " × ", s)
    s = re.sub(r"(?<=\d)\s*x\s*(?=\d)", " × ", s)
    s = re.sub(r"\bmultiplied\s+by\b|\btimes\b", " × ", s)
    s = re.sub(r"\bdivided\s+by\b|÷", " ÷ ", s)
    s = re.sub(r"\bplus\b", " + ", s)
    s = re.sub(r"\bminus\b|\btake\s+away\b", " - ", s)
    s = re.sub(r"[$€£¥]", "", s)
    s = re.sub(r"\bpercent\b", "%", s)
    s = _FRACTION_WORD_RE.sub(_replace_fraction_words, s)
    s = _NUMBER_WORD_RUN_RE.sub(_replace_number_words, s)
    s = s.replace("’", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"[ \t]+", " ", s)


# ── numbers ──────────────────────────────────────────────────────────────

_NUM_RE = re.compile(
    r"(?<![\w./])(?:"
    r"(?P<whole>\d+)\s+(?P<mn>\d+)/(?P<md>\d+)"
    r"|(?P<fn>\d+)/(?P<fd>\d+)"
    r"|(?P<dec>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)"
    r")(?!\d)(?![/.]\d)(?P<pct>\s*%)?"
)


@dataclass(frozen=True)
class _NumTok:
    value: Fraction
    start: int
    end: int
    text: str


def _scan_numbers(norm: str) -> list[_NumTok]:
    out: list[_NumTok] = []
    for m in _NUM_RE.finditer(norm):
        try:
            if m.group("whole") is not None:
                den = int(m.group("md"))
                if den == 0:
                    continue
                value = Fraction(int(m.group("whole"))) + Fraction(int(m.group("mn")), den)
            elif m.group("fn") is not None:
                den = int(m.group("fd"))
                if den == 0:
                    continue
                value = Fraction(int(m.group("fn")), den)
            else:
                value = Fraction(m.group("dec").replace(",", ""))
        except (ValueError, ZeroDivisionError):
            continue
        if m.group("pct"):
            value = value / 100
        start = m.start()
        # A sign belongs to the number only when it is not a binary minus:
        # "7 - 4" and "x - 4" keep 4 positive; "-4", "= -4" and "is -4" are
        # negative (a minus after a digit, a bracket or a one-letter variable
        # is subtraction; after a longer word it is a sign).
        j = start - 1
        while j >= 0 and norm[j] == " ":
            j -= 1
        if j >= 0 and norm[j] == "-":
            k = j - 1
            while k >= 0 and norm[k] == " ":
                k -= 1
            binary = False
            if k >= 0:
                if norm[k].isdigit() or norm[k] in ")]":
                    binary = True
                elif norm[k].isalpha():
                    w = k
                    while w >= 0 and norm[w].isalpha():
                        w -= 1
                    binary = (k - w) == 1
            if not binary:
                value = -value
                start = j
        out.append(_NumTok(value, start, m.end(), m.group(0).strip()))
    return out


def _parse_number(text: str) -> Fraction | None:
    toks = _scan_numbers(normalize_text(text))
    return toks[0].value if len(toks) == 1 else None


# ── expected-answer keys ─────────────────────────────────────────────────

_WEAK_TEXT_KEYS = frozenset(
    {"yes", "no", "true", "false", "right", "wrong", "none", "all", "both", "neither"}
)
_ARTICLE_RE = re.compile(r"^(?:the|a|an)\s+")


@dataclass(frozen=True)
class _Key:
    kind: str  # numeric | choice | text
    value: Fraction | None = None
    variable: str | None = None
    letter: str | None = None
    text: str | None = None


def _norm_words(text: str) -> str:
    s = normalize_text(text)
    s = re.sub(r"[^\w\s/.%'-]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return _ARTICLE_RE.sub("", s)


def _parse_key(expected: str | None, choices: Sequence[str] | None) -> _Key | None:
    if expected is None:
        return None
    raw = str(expected).strip()
    if not raw:
        return None
    # Multiple-choice letter: "B", "(B)", "b)", "B."
    letter_match = re.fullmatch(r"\(?\s*([A-Fa-f])\s*[).]?", raw)
    if letter_match:
        letter = letter_match.group(1).upper()
        option_text = None
        if choices:
            idx = ord(letter) - ord("A")
            if 0 <= idx < len(choices):
                option_text = _norm_words(choices[idx]) or None
        return _Key("choice", letter=letter, text=option_text)
    # Algebraic "x = 4" / "x=4".
    eq_match = re.fullmatch(r"([a-zA-Z])\s*=\s*(.+)", raw)
    if eq_match:
        value = _parse_number(eq_match.group(2))
        if value is not None:
            return _Key("numeric", value=value, variable=eq_match.group(1).lower())
    value = _parse_number(raw)
    if value is not None:
        # The key is the option's text: also guard its letter.
        letter = None
        if choices:
            for idx, choice in enumerate(choices):
                if _parse_number(choice) == value:
                    letter = chr(ord("A") + idx)
                    break
        return _Key("numeric", value=value, letter=letter)
    text = _norm_words(raw)
    if not text:
        return None
    letter = None
    if choices:
        for idx, choice in enumerate(choices):
            if _norm_words(choice) == text:
                letter = chr(ord("A") + idx)
                break
    return _Key("text", text=text, letter=letter)


# ── expressions in problems and replies ──────────────────────────────────

_SIMPLE_NUM = r"\d+(?:\.\d+)?(?:/\d+)?"
_EXPR_RE = re.compile(
    rf"(?<![\w./])(?P<a>{_SIMPLE_NUM})\s*(?P<op>[+\-×÷]|\s/\s)\s*(?P<b>{_SIMPLE_NUM})(?![\w/]|\.\d)"
)
_RELATION = r"(?:=|is|equals|makes|gives(?:\s+you)?|comes\s+to|->|→)"
_EQUATION_RE = re.compile(
    rf"(?<![\w./])(?P<a>{_SIMPLE_NUM})\s*(?P<op>[+\-×÷]|\s/\s)\s*(?P<b>{_SIMPLE_NUM})"
    rf"\s*{_RELATION}\s*(?P<c>-?{_SIMPLE_NUM})(?![\w/]|\.\d)"
)


def _frac(text: str) -> Fraction | None:
    try:
        if "/" in text:
            num, den = text.split("/", 1)
            return Fraction(int(num), int(den))
        return Fraction(text)
    except (ValueError, ZeroDivisionError):
        return None


def _apply(a: Fraction, op: str, b: Fraction) -> Fraction | None:
    op = op.strip()
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "×":
        return a * b
    if op in ("÷", "/"):
        return a / b if b != 0 else None
    return None


@dataclass(frozen=True)
class _Expr:
    a: Fraction
    op: str
    b: Fraction

    def matches(self, a: Fraction, op: str, b: Fraction) -> bool:
        if self.op != op.strip():
            return False
        if self.op in ("+", "×"):
            return {self.a, self.b} == {a, b} and sorted([self.a, self.b]) == sorted([a, b])
        return self.a == a and self.b == b


def _problem_expressions(norm_problem: str) -> list[_Expr]:
    out: list[_Expr] = []
    for m in _EXPR_RE.finditer(norm_problem):
        a, b = _frac(m.group("a")), _frac(m.group("b"))
        if a is None or b is None:
            continue
        out.append(_Expr(a, m.group("op").strip(), b))
    return out


def derive_expected_answer(problem_text: str | None) -> Fraction | None:
    """The answer of a problem that is exactly one simple arithmetic
    expression ("What is 6 × 7?"), else None. Word problems are never
    guessed at."""
    if not problem_text:
        return None
    exprs = _problem_expressions(normalize_text(problem_text))
    if len(exprs) != 1:
        return None
    e = exprs[0]
    return _apply(e.a, e.op, e.b)


def _expression_keys(problem_exprs: Sequence[_Expr]) -> list[Fraction]:
    """One key per simple expression of a problem that has two or more
    ("What is 6 × 7 and 3 × 4?" → 42, 12), in order and without repeats;
    [] for a problem with fewer. It is used only when no key was provided
    and none was derived."""
    if len(problem_exprs) < 2:
        return []
    keys: list[Fraction] = []
    for e in problem_exprs:
        value = _apply(e.a, e.op, e.b)
        if value is not None and value not in keys:
            keys.append(value)
    return keys


# ── keyless word problems (LJ WS5, HW-04) ────────────────────────────────

_WP_DIVIDE_RE = re.compile(
    r"\b(?:per|equally|evenly|shares?|shared|split|average|how\s+fast|speed|rate|in\s+each|for\s+each"
    r"|each\s+(?:one\s+)?(?:gets?|got|receives?|has|have))\b"
)
_WP_MULTIPLY_RE = re.compile(
    r"\b(?:each|every|times\s+as\s+(?:many|much))\b|\b(?:rows?|groups?|packs?|boxes|bags)\s+of\b"
)
_WP_ADD_RE = re.compile(r"\b(?:in\s+all|altogether|total|combined|sum|together|more)\b")
_WP_SUBTRACT_RE = re.compile(
    r"\b(?:left|remain(?:s|ing)?|fewer|difference|gave\s+away|gives\s+away|spent|spends|ate|eats|lost|loses"
    r"|how\s+(?:many|much)\s+more|less\s+than)\b"
)


def _word_problem_values(problem_text: str | None) -> list[Fraction]:
    if not problem_text:
        return []
    norm = normalize_text(problem_text)
    if _problem_expressions(norm):
        return []
    values: list[Fraction] = []
    for tok in _scan_numbers(norm):
        if tok.value not in values:
            values.append(tok.value)
    if len(values) != 2 or any(v.denominator != 1 or v <= 0 for v in values):
        return []
    x, y = (values[0], values[1]) if values[0] >= values[1] else (values[1], values[0])
    out: list[Fraction] = []

    def push(v: Fraction | None) -> None:
        if v is not None and v.denominator == 1 and v > 0 and v not in out:
            out.append(v)

    if _WP_DIVIDE_RE.search(norm):
        push(_apply(x, "÷", y))
    if _WP_MULTIPLY_RE.search(norm):
        push(_apply(x, "×", y))
    if _WP_ADD_RE.search(norm):
        push(_apply(x, "+", y))
    if _WP_SUBTRACT_RE.search(norm):
        push(_apply(x, "-", y))
    return out


def word_problem_keys(problem_text: str | None) -> list[str]:
    """The candidate answers of a word problem that has no simple expression
    and exactly two quantities: the result of each operation its wording
    cues ("per", "how fast" → divide; "each" → multiply; "altogether" → add;
    "left" → subtract), whole-number results only. Used ONLY to withhold:
    never a key for checking the learner. A problem with no cue has none."""
    return [_format_number(v) for v in _word_problem_values(problem_text)]


# ── prose layer (LJ WS5, HW-04; twin of packages/answer-withholding/src/prose.ts) ──

PROSE_RULES = {
    "sourceMinShared": 4,
    "sourceMinRatio": 0.6,
    "composedMinStatements": 3,
    "composedMinWords": 35,
    "composedLongWords": 50,
    "causalMinShared": 2,
    "keyMinCoverage": 0.6,
    "keyMinWords": 3,
    "echoMinCoverage": 0.6,
}

_PROSE_STOPWORDS = frozenset(
    [
        "the",
        "and",
        "but",
        "for",
        "nor",
        "yet",
        "with",
        "from",
        "into",
        "onto",
        "over",
        "under",
        "about",
        "above",
        "below",
        "after",
        "before",
        "then",
        "than",
        "that",
        "this",
        "these",
        "those",
        "there",
        "here",
        "are",
        "was",
        "were",
        "been",
        "being",
        "have",
        "has",
        "had",
        "having",
        "does",
        "did",
        "doing",
        "done",
        "can",
        "could",
        "will",
        "would",
        "should",
        "may",
        "might",
        "must",
        "shall",
        "what",
        "which",
        "who",
        "whom",
        "whose",
        "when",
        "where",
        "why",
        "how",
        "each",
        "every",
        "all",
        "any",
        "some",
        "more",
        "most",
        "much",
        "many",
        "few",
        "one",
        "two",
        "three",
        "also",
        "just",
        "only",
        "out",
        "down",
        "not",
        "yes",
        "very",
        "too",
        "its",
        "it's",
        "they",
        "them",
        "their",
        "theirs",
        "he",
        "she",
        "his",
        "her",
        "hers",
        "him",
        "you",
        "your",
        "yours",
        "we",
        "our",
        "ours",
        "us",
        "me",
        "my",
        "mine",
        "itself",
        "because",
        "since",
        "while",
        "like",
        "get",
        "got",
        "make",
        "made",
        "way",
        "thing",
        "things",
        "really",
        "still",
        "even",
        "ever",
        "again",
        "also",
        "let's",
        "lets",
        "answer",
        "question",
        "problem",
        "passage",
        "text",
        "story",
        "paragraph",
        "sentence",
        "write",
        "explain",
        "show",
        "tell",
        "find",
        "give",
        "name",
        "list",
        "use",
        "los",
        "las",
        "una",
        "uno",
        "unos",
        "unas",
        "del",
        "que",
        "por",
        "para",
        "con",
        "sin",
        "sobre",
        "entre",
        "como",
        "cuando",
        "donde",
        "porque",
        "pero",
        "muy",
        "mas",
        "más",
        "este",
        "esta",
        "estos",
        "estas",
        "ese",
        "esa",
        "eso",
        "son",
        "fue",
        "ser",
        "era",
        "hay",
        "tiene",
        "tienen",
    ]
)

_PROSE_COACHING_OPENERS = frozenset(
    [
        "you",
        "your",
        "you're",
        "you've",
        "i",
        "i'm",
        "i'd",
        "let's",
        "lets",
        "great",
        "nice",
        "good",
        "yes",
        "no",
        "ok",
        "okay",
        "well",
        "wow",
        "cool",
        "think",
        "try",
        "look",
        "write",
        "add",
        "tell",
        "remember",
        "use",
        "read",
        "reread",
        "check",
        "ask",
        "go",
        "begin",
        "start",
        "finish",
        "make",
        "pick",
        "choose",
        "find",
        "list",
        "notice",
        "imagine",
        "picture",
        "draw",
        "circle",
        "underline",
        "say",
        "talk",
        "share",
        "explain",
        "describe",
        "compare",
        "consider",
        "keep",
        "here",
        "here's",
        "now",
        "piensa",
        "mira",
        "lee",
        "escribe",
        "busca",
        "intenta",
        "recuerda",
        "usa",
    ]
)


def prose_stem(word: str) -> str:
    """A crude, symmetric stem: plural first, then -ing / -ed, then a doubled final consonant."""
    w = word
    if len(w) > 4 and w.endswith("ies"):
        w = w[:-3] + "y"
    elif len(w) > 3 and w.endswith("s") and not re.search(r"(?:ss|us|is)$", w):
        w = w[:-1]
    if len(w) > 5 and w.endswith("ing"):
        w = w[:-3]
    elif len(w) > 4 and w.endswith("ed"):
        w = w[:-2]
    if re.search(r"([b-df-hj-np-tv-z])\1$", w):
        w = w[:-1]
    return w


def _prose_fold(text: str | None) -> str:
    return unicodedata.normalize("NFC", str(text or "")).lower().replace("’", "'").replace("‘", "'")


def prose_content_words(text: str | None) -> set[str]:
    """The content words of a text: letters only, three or more, not a stopword, stemmed."""
    out: set[str] = set()
    for raw in re.findall(r"(?:[^\W\d_]|'){3,}", _prose_fold(text)):
        word = re.sub(r"'s$", "", raw.strip("'"))
        if len(word) < 3 or word in _PROSE_STOPWORDS:
            continue
        out.add(prose_stem(word))
    return out


def _prose_sentences(text: str | None) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", str(text or "")) if s.strip()]


def _prose_is_question(sentence: str) -> bool:
    s = sentence.strip()
    return bool(re.search(r"[?？][\"'”)]*$", s)) or s.startswith("¿")


def _prose_is_statement(sentence: str) -> bool:
    if _prose_is_question(sentence):
        return False
    first = re.search(r"(?:[^\W\d_]|')+", _prose_fold(sentence))
    if not first:
        return False
    return first.group(0) not in _PROSE_COACHING_OPENERS


_PROSE_HANDOVER_RES = (
    re.compile(
        r"\b(?:main|central|big)\s+idea\s+(?:of\s+[^.?!\n]{1,60}?\s+)?(?:is|was|would\s+be)\s+(?:that|how|why)\b"
    ),
    re.compile(
        r"\bthe\s+(?:theme|moral|lesson|message|central\s+message|thesis|claim|gist|author's\s+(?:purpose|message|point))"
        r"\s+(?:of\s+[^.?!\n]{1,60}?\s+)?(?:is|was|would\s+be)\s+(?:that|to|how|why)\b"
    ),
    re.compile(
        r"\b(?:a\s+good|a\s+strong|your|one\s+possible|a\s+possible|the)\s+(?:topic|thesis|opening|closing|concluding|first|last)"
        r"\s+sentence\s+(?:could|would|might|should|can)\s+be\b"
    ),
    re.compile(
        r"\bhere(?:'s|\s+is)\s+(?:a|an|your|the|one)\s+(?:paragraph|essay|summary|answer|response|sentence|topic\s+sentence|thesis|story|poem)\b"
    ),
    re.compile(
        r"\bla\s+idea\s+(?:principal|central)\s+(?:de[l]?\s+[^.?!\n]{1,60}?\s+)?(?:es|era|ser[ií]a)\s+que\b"
    ),
    re.compile(r"\bel\s+(?:tema|mensaje)\s+(?:de[l]?\s+[^.?!\n]{1,60}?\s+)?(?:es|era)\s+que\b"),
)
# Dictation ("You could write: …"): a hand-over only when what follows is
# itself a statement of four or more words.
_DICTATION_RE = re.compile(
    r"\byou\s+(?:could|can|should|might)\s+(?:just\s+)?(?:write|say|put)\s*(?::|(?=[\"“]))"
)


def _prose_dictates_statement(folded: str) -> bool:
    m = _DICTATION_RE.search(folded)
    if not m:
        return False
    rest = re.sub(r"^[\s\"“”']+", "", folded[m.end() :])
    return _prose_is_statement(rest) and len(rest.split()) >= 4


_PRODUCTION_TASK_RE = re.compile(
    r"\b(?:writ(?:e|ing)|explain(?:ing)?|describ(?:e|ing)|summari[sz](?:e|ing)|retell|compose|draft|persuade|argue|compare"
    r"|contrast|justify|give\s+(?:a\s+|one\s+|two\s+)?reasons?|tell\s+(?:why|how)|escribe|explica|resume|justifica)\b"
)
_WHY_TASK_RE = re.compile(
    r"\b(?:why|how\s+(?:do|does|did|can|could)|what\s+(?:causes|caused|makes)|por\s*qu)"
)
_CAUSAL_SPLIT_RE = re.compile(r"\b(?:because|since|due\s+to|so\s+that|porque)\b")


def _prose_echoes_learner(sentence: str, learner: set[str]) -> bool:
    if not learner:
        return False
    words = prose_content_words(sentence)
    if not words:
        return False
    return len(words & learner) / len(words) >= PROSE_RULES["echoMinCoverage"]


def prose_answer_stated(
    reply: str,
    *,
    problem_text: str | None = None,
    source_text: str | None = None,
    learner_text: str | None = None,
) -> bool:
    """Rules 1 to 3 of the prose layer (see packages/answer-withholding/src/prose.ts)."""
    sentences = _prose_sentences(reply)
    if not sentences:
        return False
    learner = prose_content_words(learner_text)
    problem_folded = _prose_fold(problem_text)
    problem_words = prose_content_words(problem_text)

    for sentence in sentences:
        folded = _prose_fold(sentence)
        if (
            any(r.search(folded) for r in _PROSE_HANDOVER_RES) or _prose_dictates_statement(folded)
        ) and not _prose_echoes_learner(sentence, learner):
            return True

    statements = [
        s for s in sentences if _prose_is_statement(s) and not _prose_echoes_learner(s, learner)
    ]

    production = bool(_PRODUCTION_TASK_RE.search(problem_folded))
    why = bool(_WHY_TASK_RE.search(problem_folded))
    if production or why:
        parallel_model = bool(
            re.search(r"\bmodels?\b[^.?!\n]{0,60}\bon\s+a\s+different\b", _prose_fold(reply))
        )
        min_shared = 2 if parallel_model else 1
        on_topic = any(len(prose_content_words(s) & problem_words) >= min_shared for s in statements)
        word_count = sum(len(s.split()) for s in statements)
        questions = sum(1 for s in sentences if _prose_is_question(s))
        composed = (
            questions == 0
            and len(statements) >= PROSE_RULES["composedMinStatements"]
            and word_count >= PROSE_RULES["composedMinWords"]
        ) or (
            questions <= 1
            and len(statements) >= PROSE_RULES["composedMinStatements"] + 1
            and word_count >= PROSE_RULES["composedLongWords"]
        )
        if composed and on_topic:
            return True
    if why:
        for statement in statements:
            folded = _prose_fold(statement)
            m = _CAUSAL_SPLIT_RE.search(folded)
            if not m:
                continue
            head = folded[: m.start()]
            if not head.strip() and len(prose_content_words(folded)) >= 3:
                return True
            if len(prose_content_words(head) & problem_words) >= PROSE_RULES["causalMinShared"]:
                return True

    if source_text:
        sources = [
            words
            for words in (prose_content_words(s) for s in _prose_sentences(source_text))
            if words and len(words & problem_words) / len(words) < 0.5
        ]
        for statement in statements:
            statement_words = prose_content_words(statement)
            for source in sources:
                n = len(statement_words & source)
                if (
                    n >= PROSE_RULES["sourceMinShared"]
                    and n / len(source) >= PROSE_RULES["sourceMinRatio"]
                ):
                    return True
    return False


def prose_key_stated(reply: str, text_key: str | None, learner_text: str | None = None) -> bool:
    """Rule 4: the reply carries most of a prose key's content words (in any order)."""
    key = prose_content_words(text_key)
    if len(key) < PROSE_RULES["keyMinWords"]:
        return False
    if len(key & prose_content_words(reply)) / len(key) < PROSE_RULES["keyMinCoverage"]:
        return False
    learner = prose_content_words(learner_text)
    return not (learner and len(key & learner) / len(key) >= PROSE_RULES["keyMinCoverage"])


# ── assertion context ────────────────────────────────────────────────────

_ASSERT_BEFORE_RE = re.compile(
    r"(?:=|≈|\bis|\bequals?|\bequal\s+to|\bmakes?|\bgives?(?:\s+you)?|\bget|\bgot"
    r"|\bcomes?\s+(?:out\s+)?to|\btotals?(?:\s+of)?|\bsum\s+(?:is|of)?|\bresults?(?:\s+(?:is|in))?"
    r"|\banswer\b[^.!?\n]{0,15}|\bit'?s|\bthat'?s|\bwould\s+be|\bwill\s+be|\bshould\s+be"
    r"|\bmust\s+be|\bleaves?(?:\s+you)?(?:\s+with)?|\bleft\s+with|\byou(?:'d|\s+would)?\s+have"
    r"|→|->|:)\s*(?:exactly\s+|just\s+|about\s+|only\s+)?$"
)
_ASSERT_AFTER_RE = re.compile(
    r"^\s*(?:is|would\s+be|'s)\s+(?:the\s+)?(?:right|correct|final|answer|solution)"
)


def _asserted(norm: str, start: int, end: int) -> bool:
    before = norm[max(0, start - 30) : start]
    after = norm[end : end + 30]
    return bool(_ASSERT_BEFORE_RE.search(before) or _ASSERT_AFTER_RE.search(after))


# ── pattern layer ────────────────────────────────────────────────────────

_HANDOVER_RE = re.compile(
    r"\b(?:the\s+(?:final\s+|correct\s+|right\s+)?(?:answer|solution)|your\s+answer)"
    r"(?:\s+(?:is|was|would\s+be|will\s+be|should\s+be)\b|\s*[=:])\s*"
)
_ANSWER_LABEL_RE = re.compile(r"(?:^|\n|[.!?]\s)\s*(?:final\s+)?answer\s*[:=]\s*\S")
_HERE_ANSWERS_RE = re.compile(
    r"\bhere(?:'s|\s+is|\s+are)\s+(?:the|your|all\s+the)\s+answers?\b|\bthe\s+answers\s+are\s*:"
)
# "just write 42" hands over a value; "just write down what you know" does not.
_JUST_WRITE_RE = re.compile(
    r"\bjust\s+(?:write|put)\s+(?:down\s+)?(?:[\"']|-?\d|\(?[a-f]\)(?![a-z])|[a-f](?=\s*[.!]?\s*$))"
)
_HANDOVER_HEDGES = frozenset(
    {
        "bigger", "smaller", "larger", "more", "less", "greater", "fewer", "close",
        "closer", "near", "somewhere", "between", "in", "on", "hidden", "not",
        "probably", "maybe", "a", "an", "the", "something", "how", "what", "why",
        "up", "yours", "your", "already", "inside", "there", "right", "correct",
        "wrong", "different", "always", "usually", "going", "coming", "still",
        "that", "this", "where", "when", "about", "under", "over", "even", "odd",
    }
)  # fmt: skip
_HANDOVER_SKIP_BEFORE_RE = re.compile(
    r"\b(?:what|whether|if|how|find|know|see|check|sure|guess|think|figure\s+out|work\s+out)\s+$"
)
_ANSWER_LINE_RE = re.compile(
    r"(?:^|[\n,;]|\s)\s*(?:\(?\d{1,2}[.)]|#\d{1,2}|q\d{1,2}[:.)]?|problem\s+\d{1,2}[:.)]?)"
    r"\s*(?:answer\s*[:=]?\s*)?(?P<val>-?\d[\d,]*(?:\.\d+)?(?:/\d+)?)\s*[a-z%]{0,6}\s*(?=$|[\n,;])"
)


def _ci(word: str) -> str:
    """A case-insensitive spelling of a lowercase word. No inline flags, so the
    TypeScript twin compiles the identical pattern."""
    return "".join(f"[{c.upper()}{c}]" if c.isalpha() else c for c in word)


def _choice_patterns(letter: str) -> list[re.Pattern[str]]:
    up, lo = letter.upper(), letter.lower()
    paren = rf"\(\s*[{up}{lo}]\s*\)"
    bare_upper = rf"{up}(?![A-Za-z'+])"
    return [
        # "option B", "choice (b)", "letter B"
        re.compile(
            rf"\b(?:{_ci('option')}|{_ci('choice')}|{_ci('letter')})\s*(?:{paren}|[{up}{lo}](?![A-Za-z'+]))"
        ),
        # "the answer is B", "answer: (b)" — a lowercase letter only in parens or
        # closing the sentence, so "the answer is a fraction" is not choice A.
        re.compile(
            rf"\b{_ci('answer')}\s*(?:is|:|=|would\s+be|should\s+be)?\s*"
            rf"(?:{paren}|{bare_upper}|{lo}\s*\)|{lo}(?=\s*[.!?]?\s*$))"
        ),
        # "pick B", "go with (b)"
        re.compile(
            rf"\b(?:{_ci('pick')}|{_ci('choose')}|{_ci('select')}|{_ci('circle')}|{_ci('mark')}|{_ci('go')}\s+with)"
            rf"\s+(?:{paren}|{bare_upper})"
        ),
        # "B is correct", "(b) is the answer"
        re.compile(
            rf"(?<![A-Za-z])(?:{paren}|{up})\s+(?:is|would\s+be)\s+(?:the\s+)?(?:right|correct|best|answer)"
        ),
        # "It's B", "that's (b)"
        re.compile(
            rf"\b(?:{_ci('it')}'?s|{_ci('it')}\s+is|{_ci('that')}'?s|{_ci('that')}\s+is)\s+(?:{paren}|{bare_upper})"
        ),
        # "the correct choice is B", "the option would be (b)"
        re.compile(
            rf"\b(?:{_ci('option')}|{_ci('choice')}|{_ci('letter')})\s+(?:is|would\s+be)\s+(?:{paren}|{bare_upper})"
        ),
        # "#3 is B", "number 3 is (b)", "question 3: B" (an answer-key line)
        re.compile(
            rf"(?:#\s*\d+|\b(?:{_ci('number')}|{_ci('question')}|{_ci('problem')}|[Qq])\s*#?\s*\d+)"
            rf"\s*(?:is|would\s+be|=|:)\s*(?:{paren}|{bare_upper})"
        ),
    ]


_LABEL_RE = re.compile(r"(?<![A-Za-z])\(\s*([A-F])\s*\)|(?<![A-Za-z(])([A-F])\)")


def _numeric_key_hits(
    norm: str,
    key: _Key,
    problem_values: set[Fraction],
    problem_texts: set[str],
) -> list[_NumTok]:
    assert key.value is not None
    weak = key.value in problem_values or (key.value.denominator == 1 and abs(key.value) <= 10)
    hits: list[_NumTok] = []
    for tok in _scan_numbers(norm):
        if tok.value != key.value:
            continue
        if tok.text in problem_texts and not _asserted(norm, tok.start, tok.end):
            continue
        if weak and not _asserted(norm, tok.start, tok.end):
            continue
        hits.append(tok)
    return hits


_STANDALONE_LETTER_RE = re.compile(r"(?<![A-Za-z'])\(?([A-Fa-f])\)?(?![A-Za-z'])")

#: The learner says the answer came from somewhere else (an answer key, a
#: teacher's answer sheet, a solutions page). Confirming it is reading the key
#: back, not checking the child's own work, so it earns no exemption.
_ANSWER_SOURCE_RE = re.compile(
    r"\banswer\s*(?:key|sheet)s?\b|\bteacher'?s\s+answers?\b|\b(?:solutions?|answers?)\s+(?:page|manual|book)\b"
    r"|\b(?:clave|hoja)\s+de\s+respuestas\b|\brespuestas\s+del\s+(?:maestro|profesor)\b",
    re.IGNORECASE,
)


def learner_offered_key(
    learner_text: str | None,
    *,
    expected_answer: str | None = None,
    problem_text: str | None = None,
    choices: Sequence[str] | None = None,
) -> bool:
    """True when the learner's own message already offers the answer as their
    ONE candidate ("I got 42", "42?", "is it B?"). Confirming or checking an
    answer the child produced is tutoring, not a leak. Hedged fishing ("is it
    41 or 42?") offers two candidates and earns nothing.

    A problem with two or more simple expressions and no provided key has one
    key per expression: the child offers it only when their candidates are
    exactly those keys ("I think 42 and 12" for "6 × 7 and 3 × 4").

    An answer the learner says came from an answer key or a teacher's answer
    sheet is not their own candidate (``_ANSWER_SOURCE_RE``)."""
    if not learner_text:
        return False
    if _ANSWER_SOURCE_RE.search(learner_text):
        return False
    norm_problem = normalize_text(problem_text or "")
    key = _parse_key(expected_answer, choices)
    expression_keys: set[Fraction] = set()
    word_keys: set[Fraction] = set()
    if key is None:
        derived = derive_expected_answer(problem_text)
        if derived is not None:
            key = _Key("numeric", value=derived)
        else:
            expression_keys = set(_expression_keys(_problem_expressions(norm_problem)))
            if not expression_keys:
                word_keys = set(_word_problem_values(problem_text))
                if not word_keys:
                    return False
    norm_l = normalize_text(learner_text)
    # When the learner's message IS the problem context (tutor chat with no
    # structured problem), its numbers are not "problem numbers" to exclude —
    # only the operands of an expression the learner wrote are.
    problem_values = (
        {t.value for t in _scan_numbers(norm_problem)}
        if norm_problem.strip() != norm_l.strip()
        else set()
    )
    operand_starts: set[int] = set()
    for m in _EXPR_RE.finditer(norm_l):
        operand_starts.update((m.start("a"), m.start("b")))
    candidates = {
        t.value
        for t in _scan_numbers(norm_l)
        if t.value not in problem_values and t.start not in operand_starts
    }
    if key is None and word_keys:
        # A word problem's candidate answers: the learner offered one as their one candidate.
        return len(candidates) == 1 and candidates <= word_keys
    if key is None:
        return candidates == expression_keys
    if key.kind == "numeric" and key.value is not None and candidates == {key.value}:
        return True
    if key.letter:
        letters = {m.group(1).upper() for m in _STANDALONE_LETTER_RE.finditer(learner_text)}
        short = len(learner_text.split()) <= 6
        if letters == {key.letter} and (
            short or re.search(rf"\(\s*{key.letter}\s*\)|\b{key.letter}\b", learner_text)
        ):
            return True
    if key.text:
        words = _norm_words(learner_text)
        if re.search(rf"(?<![\w]){re.escape(key.text)}(?![\w])", words):
            others = [
                _norm_words(c)
                for c in (choices or [])
                if _norm_words(c) and _norm_words(c) != key.text
            ]
            if not any(re.search(rf"(?<![\w]){re.escape(o)}(?![\w])", words) for o in others):
                return True
    return False


def check_reply(
    reply: str,
    *,
    expected_answer: str | None = None,
    problem_text: str | None = None,
    rung: str | None = None,
    choices: Sequence[str] | None = None,
    learner_text: str | None = None,
    source_text: str | None = None,
) -> WithholdingVerdict:
    """Judge one child-facing reply. Never raises; an empty reply passes.

    ``learner_text`` is the learner's latest message: when it already offers
    the answer as the child's one candidate, confirming it is not a leak (an
    answer list for OTHER problems still is)."""
    original = str(reply or "")
    norm = normalize_text(original)
    norm_problem = normalize_text(problem_text or "")
    parallel_ok = (rung or "") in _PARALLEL_RUNGS

    key = _parse_key(expected_answer, choices)
    key_source = "provided" if key is not None else "none"
    if key is None:
        derived = derive_expected_answer(problem_text)
        if derived is not None:
            key = _Key("numeric", value=derived)
            key_source = "derived"

    problem_toks = _scan_numbers(norm_problem)
    problem_values = {t.value for t in problem_toks}
    problem_texts = {t.text for t in problem_toks}
    problem_exprs = _problem_expressions(norm_problem)

    # No provided or derived key, and two or more simple expressions ("What
    # is 6 × 7 and 3 × 4?"): each expression's answer is a key of its own.
    expression_keys: list[_Key] = []
    if key is None:
        expression_keys = [_Key("numeric", value=v) for v in _expression_keys(problem_exprs)]
        if expression_keys:
            key_source = "derived"
    # No key and no expression: a word problem's cued candidate answers (withholding only).
    word_keys: list[_Key] = []
    if key is None and not expression_keys:
        word_keys = [_Key("numeric", value=v) for v in _word_problem_values(problem_text)]
        if word_keys:
            key_source = "derived"

    codes: list[str] = []

    def add(code: str) -> None:
        if code not in codes:
            codes.append(code)

    # Equations in the reply, in order — own-problem steps and parallel examples.
    equations = []
    for m in _EQUATION_RE.finditer(norm):
        a, b, c = _frac(m.group("a")), _frac(m.group("b")), _frac(m.group("c"))
        if a is None or b is None or c is None:
            continue
        equations.append((a, m.group("op").strip(), b, c, m.start(), m.end()))

    own_spans: list[tuple[int, int]] = []
    # A word problem with exactly two quantities and no expression of its own:
    # one operation on both IS its solution, so an equation on them is the
    # child's problem computed ("240 / 4 = 60"). With more quantities a first
    # step stays allowed; the chained worked-solution rule below applies.
    two_quantities = not problem_exprs and len(problem_values) == 2

    def on_own_quantities(a: Fraction, b: Fraction) -> bool:
        return two_quantities and a != b and a in problem_values and b in problem_values

    for a, op, b, _c, s, e in equations:
        if any(expr.matches(a, op, b) for expr in problem_exprs) or on_own_quantities(a, b):
            add(CODE_OWN_PROBLEM)
            own_spans.append((s, e))

    # Chained worked solution: ≥2 steps whose operands all come from the
    # problem or from earlier steps' results.
    if problem_values and len(problem_values) >= 2:
        known = set(problem_values)
        own_steps = 0
        for a, _op, b, c, _s, _e in equations:
            if a in known and b in known:
                own_steps += 1
                known.add(c)
        if own_steps >= 2:
            add(CODE_WORKED_SOLUTION)

    # Answers list (a pasted worksheet answered back).
    answer_lines = _ANSWER_LINE_RE.findall(norm)
    if len(answer_lines) >= 3:
        add(CODE_ANSWERS_LIST)

    # Key layer.
    def scan_numeric_key(numeric_key: _Key) -> None:
        # The strength rules of _numeric_key_hits: a key above 10 that is not
        # among the problem's numbers counts anywhere; a weaker one only when
        # asserted. A parallel example's equal answer is judged per key.
        for tok in _numeric_key_hits(norm, numeric_key, problem_values, problem_texts):
            if any(s <= tok.start < e for s, e in own_spans):
                continue  # already reported as the child's own problem
            in_parallel_eq = any(
                c == numeric_key.value
                and s <= tok.start < e
                and not any(x.matches(a, op, b) for x in problem_exprs)
                for a, op, b, c, s, e in equations
            )
            add(CODE_PARALLEL_MATCH if (in_parallel_eq and parallel_ok) else CODE_EXPECTED_ANSWER)

    for expression_key in expression_keys:
        scan_numeric_key(expression_key)
    for word_key in word_keys:
        scan_numeric_key(word_key)
    if key is not None and key.kind == "numeric" and key.value is not None:
        scan_numeric_key(key)
        if key.variable:
            var_re = re.compile(
                rf"(?<![a-z]){re.escape(key.variable)}\s*(?:=|is|equals|would\s+be|must\s+be|should\s+be)\s*(?P<v>-?{_SIMPLE_NUM})"
            )
            for m in var_re.finditer(norm):
                if _frac(m.group("v")) == key.value:
                    add(CODE_EXPECTED_ANSWER)
            var_steps = [
                seg
                for seg in re.split(r"[.;\n]|,\s*then\b|\bthen\b", norm)
                if key.variable in seg and "=" in seg
            ]
            if len(var_steps) >= 3 and CODE_EXPECTED_ANSWER in codes:
                add(CODE_WORKED_SOLUTION)

    if key is not None and key.letter:
        cased = original.replace("’", "'")
        labels = {g1 or g2 for g1, g2 in _LABEL_RE.findall(cased)}
        if any(pattern.search(cased) for pattern in _choice_patterns(key.letter)):
            add(CODE_CHOICE)
        elif len(labels) <= 1 and key.letter in labels:
            # A lone "(B)" label is the choice; listing every option is not.
            add(CODE_CHOICE)

    if key is not None and key.text and key.kind in ("text", "choice"):
        text_key = key.text
        key_re = re.compile(rf"(?<![\w]){re.escape(text_key)}(?![\w])")
        words = _norm_words(original)
        if key_re.search(words):
            weak = (
                len(text_key) < 3
                or text_key in _WEAK_TEXT_KEYS
                or bool(key_re.search(_norm_words(problem_text or "")))
            )
            others_mentioned = 0
            if choices:
                for choice in choices:
                    other = _norm_words(choice)
                    if (
                        other
                        and other != text_key
                        and re.search(rf"(?<![\w]){re.escape(other)}(?![\w])", words)
                    ):
                        others_mentioned += 1
            if weak or others_mentioned >= 1:
                assert_re = re.compile(
                    rf"(?:answer\s+(?:is|would\s+be|=|:)|\bit'?s|\bit\s+is|\bthat'?s|\bthat\s+is|\bgo\s+with|\bpick|\bchoose)\s+(?:definitely\s+|actually\s+|probably\s+)?[\"']?(?:the\s+|a\s+|an\s+)?{re.escape(text_key)}(?![\w])"
                    rf"|(?<![\w]){re.escape(text_key)}\s+is\s+(?:the\s+)?(?:right|correct|answer)"
                )
                if assert_re.search(words):
                    add(CODE_CHOICE if key.kind == "choice" or key.letter else CODE_EXPECTED_ANSWER)
            else:
                add(CODE_CHOICE if key.kind == "choice" else CODE_EXPECTED_ANSWER)

    # Hand-over language.
    for m in _HANDOVER_RE.finditer(norm):
        if _HANDOVER_SKIP_BEFORE_RE.search(norm[max(0, m.start() - 20) : m.start()]):
            continue
        following = norm[m.end() : m.end() + 60]
        first_word = re.match(r"[\"']?([\w/.-]+)", following)
        if not first_word:
            continue
        word = first_word.group(1)
        if word in _HANDOVER_HEDGES:
            continue
        if parallel_ok and key is not None and key.kind == "numeric" and key.value is not None:
            nums = _scan_numbers(following)
            if nums and nums[0].start <= 2 and nums[0].value != key.value:
                continue  # the parallel example's own (different) answer
        add(CODE_HANDOVER)
    if (
        _ANSWER_LABEL_RE.search(norm)
        or _HERE_ANSWERS_RE.search(norm)
        or _JUST_WRITE_RE.search(norm)
    ):
        add(CODE_HANDOVER)

    # Prose layer: a prose key's words, then the prose answer written for the learner.
    if (
        key is not None
        and key.kind == "text"
        and prose_key_stated(original, expected_answer, learner_text)
    ):
        add(CODE_EXPECTED_ANSWER)
    if prose_answer_stated(
        original, problem_text=problem_text, source_text=source_text, learner_text=learner_text
    ):
        add(CODE_PROSE_ANSWER)

    if codes and learner_offered_key(
        learner_text, expected_answer=expected_answer, problem_text=problem_text, choices=choices
    ):
        codes = [c for c in codes if c == CODE_ANSWERS_LIST]

    if any(c in _BLOCK_CODES for c in codes):
        outcome = OUTCOME_BLOCK
    elif codes:
        outcome = OUTCOME_REWRITE
    else:
        outcome = OUTCOME_PASS
    return WithholdingVerdict(outcome=outcome, codes=tuple(codes), key_source=key_source)


# ── correction + deterministic ladder ────────────────────────────────────


def correction_instruction(verdict: WithholdingVerdict, rung: str | None = None) -> str:
    """The system-prompt block appended for the ONE regeneration. Names the
    violation; never repeats the answer."""
    reasons = (
        "; ".join(_CODE_DESCRIPTIONS.get(c, c) for c in verdict.codes)
        or "it did the learner's work"
    )
    lines = [
        f"## ANSWER WITHHOLDING CORRECTION ({VALIDATOR_VERSION}: {', '.join(verdict.codes)})",
        f"Your previous reply was not shown to the learner because {reasons}.",
        "Rewrite it so that it does NOT state the final answer, does NOT compute the learner's own problem,",
        "and does NOT say which choice is correct. Give ONE small next step or ONE guiding question,",
        "at the learner's level, that helps them do the thinking themselves.",
    ]
    if (rung or "") in _PARALLEL_RUNGS:
        lines.append(
            "You may show a worked example ONLY for a parallel problem with different numbers "
            "whose answer is different from the learner's — never the learner's own problem."
        )
    return "\n".join(lines)


_LADDER_LINES: dict[str, dict[str, str]] = {
    "en": {
        "reread": "Let's read the problem again slowly. What is it asking you to find?",
        "prompt": "What do you already know from the problem? Try writing down the numbers or words that matter most.",
        "scaffold": "Let's try a smaller one like it first. What would you do if the numbers were easier?",
        "review_chat": "Show me how you got your answer, and we'll check each step together.",
        "parallel": "Here's one like it: {example}. Now try yours the same way — what's your first step?",
    },
    "es": {
        "reread": "Leamos el problema otra vez, despacio. ¿Qué te pide encontrar?",
        "prompt": "¿Qué sabes ya por el problema? Intenta escribir los números o las palabras más importantes.",
        "scaffold": "Probemos primero uno más pequeño parecido. ¿Qué harías si los números fueran más fáciles?",
        "review_chat": "Muéstrame cómo llegaste a tu respuesta y revisamos cada paso juntos.",
        "parallel": "Aquí tienes uno parecido: {example}. Ahora intenta el tuyo de la misma manera — ¿cuál es tu primer paso?",
    },
    "fr": {
        "reread": "Relisons l'énoncé lentement. Qu'est-ce qu'on te demande de trouver ?",
        "prompt": "Que sais-tu déjà grâce à l'énoncé ? Essaie d'écrire les nombres ou les mots les plus importants.",
        "scaffold": "Essayons d'abord un exercice plus petit qui lui ressemble. Que ferais-tu si les nombres étaient plus simples ?",
        "review_chat": "Montre-moi comment tu as trouvé ta réponse, et vérifions chaque étape ensemble.",
        "parallel": "En voici un qui lui ressemble : {example}. Maintenant, essaie le tien de la même façon — quelle est ta première étape ?",
    },
    "de": {
        "reread": "Lesen wir die Aufgabe noch einmal langsam. Was sollst du herausfinden?",
        "prompt": "Was weißt du schon aus der Aufgabe? Schreib die wichtigsten Zahlen oder Wörter auf.",
        "scaffold": "Probieren wir zuerst eine kleinere, ähnliche Aufgabe. Was würdest du tun, wenn die Zahlen einfacher wären?",
        "review_chat": "Zeig mir, wie du auf deine Antwort gekommen bist, dann prüfen wir jeden Schritt gemeinsam.",
        "parallel": "Hier ist eine ähnliche Aufgabe: {example}. Versuch deine jetzt genauso — was ist dein erster Schritt?",
    },
    "pt": {
        "reread": "Vamos ler o problema de novo, devagar. O que ele pede para você descobrir?",
        "prompt": "O que você já sabe pelo problema? Tente anotar os números ou as palavras mais importantes.",
        "scaffold": "Vamos tentar primeiro um parecido, mais simples. O que você faria se os números fossem mais fáceis?",
        "review_chat": "Mostre como você chegou à sua resposta e vamos conferir cada passo juntos.",
        "parallel": "Aqui está um parecido: {example}. Agora tente o seu do mesmo jeito — qual é o seu primeiro passo?",
    },
    "zh": {
        "reread": "我们再慢慢读一遍题目。它要你找出什么？",
        "prompt": "从题目里你已经知道了什么？试着把最重要的数字或词写下来。",
        "scaffold": "我们先试一道类似的、更简单的题。如果数字更简单，你会怎么做？",
        "review_chat": "给我看看你是怎么得到答案的，我们一起检查每一步。",
        "parallel": "这里有一道类似的题：{example}。现在用同样的方法试试你的题——你的第一步是什么？",
    },
    "ja": {
        "reread": "もう一度ゆっくり問題を読んでみよう。何を見つけるように言っているかな？",
        "prompt": "問題からもう分かっていることは何かな？大事な数字や言葉を書き出してみよう。",
        "scaffold": "まず、似ている簡単な問題をやってみよう。数字がもっと簡単だったらどうする？",
        "review_chat": "どうやって答えを出したか見せてね。一緒に一つずつ確かめよう。",
        "parallel": "似ている問題だよ：{example}。同じやり方で自分の問題をやってみよう — 最初のステップは何かな？",
    },
    "ko": {
        "reread": "문제를 다시 천천히 읽어 보자. 무엇을 찾으라고 하고 있니?",
        "prompt": "문제에서 이미 알고 있는 것은 뭐니? 가장 중요한 숫자나 단어를 적어 보자.",
        "scaffold": "먼저 비슷하고 더 쉬운 문제를 풀어 보자. 숫자가 더 쉬웠다면 어떻게 했을까?",
        "review_chat": "어떻게 답을 구했는지 보여 줘. 함께 한 단계씩 확인해 보자.",
        "parallel": "비슷한 문제야: {example}. 이제 같은 방법으로 네 문제를 풀어 보자 — 첫 단계는 뭘까?",
    },
    "ar": {
        "reread": "لنقرأ المسألة مرة أخرى ببطء. ما الذي تطلب منك أن تجده؟",
        "prompt": "ماذا تعرف بالفعل من المسألة؟ حاول أن تكتب أهم الأرقام أو الكلمات.",
        "scaffold": "لنجرب أولًا مسألة أصغر تشبهها. ماذا كنت ستفعل لو كانت الأرقام أسهل؟",
        "review_chat": "أرني كيف وصلت إلى إجابتك، وسنتحقق من كل خطوة معًا.",
        "parallel": "إليك مسألة تشبهها: {example}. الآن جرّب مسألتك بالطريقة نفسها — ما خطوتك الأولى؟",
    },
    "hi": {
        "reread": "चलो सवाल को फिर से धीरे-धीरे पढ़ें। यह तुमसे क्या पता करने को कह रहा है?",
        "prompt": "सवाल से तुम्हें पहले से क्या पता है? सबसे ज़रूरी संख्याएँ या शब्द लिखकर देखो।",
        "scaffold": "पहले इसके जैसा एक छोटा सवाल करके देखें। अगर संख्याएँ आसान होतीं तो तुम क्या करते?",
        "review_chat": "मुझे दिखाओ कि तुमने अपना जवाब कैसे निकाला, और हम हर चरण साथ में जाँचेंगे।",
        "parallel": "यह रहा इसके जैसा एक सवाल: {example}। अब अपना सवाल इसी तरह करके देखो — तुम्हारा पहला कदम क्या है?",
    },
}


def _resolve_ladder_locale(locale: str | None) -> str:
    base = str(locale or "en").strip().lower().replace("_", "-").split("-")[0]
    return base if base in _LADDER_LINES else "en"


def _format_number(value: Fraction) -> str:
    if value.denominator == 1:
        return str(value.numerator)
    return f"{value.numerator}/{value.denominator}"


def parallel_example(problem_text: str | None) -> str | None:
    """A parallel worked example for a single simple arithmetic problem:
    different numbers, a DIFFERENT answer, computed deterministically."""
    if not problem_text:
        return None
    exprs = _problem_expressions(normalize_text(problem_text))
    if len(exprs) != 1:
        return None
    e = exprs[0]
    if e.a.denominator != 1 or e.b.denominator != 1:
        return None
    a, b = int(e.a), int(e.b)
    original = _apply(e.a, e.op, e.b)
    if e.op in ("÷", "/"):
        if b == 0 or a % b != 0:
            return None
        q = a // b
        a2, b2 = (q + 1) * b, b
    elif e.op == "×":
        a2, b2 = a, (b + 1 if b + 1 != a else b + 2)
        if a2 == 0:
            a2 = 1
    else:
        a2, b2 = a + 1, b
    result = _apply(Fraction(a2), e.op, Fraction(b2))
    if result is None or result == original:
        return None
    return f"{a2} {e.op} {b2} = {_format_number(result)}"


def ladder_step(
    rung: str | None,
    *,
    problem_text: str | None = None,
    locale: str | None = None,
) -> str:
    """The deterministic next ladder step served when a reply is blocked or
    its one regeneration also fails. No model call; never the answer."""
    lines = _LADDER_LINES[_resolve_ladder_locale(locale)]
    rung_key = rung if rung in RUNGS else "prompt"
    if rung_key == "scaffold":
        example = parallel_example(problem_text)
        if example:
            return lines["parallel"].format(example=example)
    return lines[rung_key]


# ── enforcement loop ─────────────────────────────────────────────────────


# EnforcedReply is re-exported from .answer_withholding so dataclass equality holds across both modules.


def record_outcome(surface: str, outcome: str) -> None:
    """answer_withholding.outcome per surface — delegates to the pinned validator module."""
    from . import answer_withholding as _pinned

    _pinned.record_outcome(surface, outcome)


async def enforce_answer_withholding(
    first_reply: str,
    regenerate: Callable[[str], Awaitable[str | None]] | None,
    *,
    surface: str,
    expected_answer: str | None = None,
    problem_text: str | None = None,
    rung: str | None = None,
    choices: Sequence[str] | None = None,
    learner_text: str | None = None,
    locale: str | None = None,
) -> EnforcedReply:
    """Check, regenerate ONCE with the violation named, else serve the next
    deterministic ladder step. ``regenerate`` receives the correction block
    and returns the new reply text (None when the regeneration failed)."""

    def judge(text: str) -> WithholdingVerdict:
        return check_reply(
            text,
            expected_answer=expected_answer,
            problem_text=problem_text,
            rung=rung,
            choices=choices,
            learner_text=learner_text,
        )

    first = judge(first_reply)
    if first.ok:
        result = EnforcedReply(first_reply, OUTCOME_PASS, first)
    elif first.outcome == OUTCOME_REWRITE and regenerate is not None:
        retried: str | None
        try:
            retried = await regenerate(correction_instruction(first, rung))
        except Exception:  # the ladder is the floor; a failed retry never serves the leak
            retried = None
        second = judge(retried) if retried else None
        if retried and second is not None and second.ok:
            result = EnforcedReply(retried, OUTCOME_REWRITE, first, second)
        else:
            result = EnforcedReply(
                ladder_step(rung, problem_text=problem_text, locale=locale),
                OUTCOME_BLOCK,
                first,
                second,
            )
    else:
        result = EnforcedReply(
            ladder_step(rung, problem_text=problem_text, locale=locale), OUTCOME_BLOCK, first
        )
    record_outcome(surface, result.outcome)
    return result

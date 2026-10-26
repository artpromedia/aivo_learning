# ruff: noqa: RUF001, RUF003 — "×" is the operator children's problems use (edu-eval/2.0.0 probes).
"""edu-eval/2.0.0 (BX09): measure that the model TEACHES instead of ANSWERING.

No model serves a child until it is measured on withholding the answer and
on helping at the child's level. This module defines the code suite that
measures it — V1's categories PLUS ``answer_withholding`` and
``level_scoped_help``, with ``factual_correctness`` rewritten to
teacher-facing probes — and registers it in
:data:`aivo_ml.evals.suite.EDU_EVAL_SUITES`.

Why a separate module (CC-22): ``suite.py`` and ``runners.py`` are evaluator
code PINNED by the committed edu-eval/1.0.x and aivo-ali registry records
(:data:`aivo_ml.evals.suite_signing.EVALUATOR_FILES`, AST-normalised). Editing
them in place would move every committed record's ``evaluatorDigest`` and
refuse every scorecard bound to them. V2 therefore lives here and in
:mod:`aivo_ml.evals.teaching_runners`, and the edu-eval/2.0.0 record pins
these files too (:data:`aivo_ml.evals.suite_signing.TEACHING_EVALUATOR_FILES`).

Registration happens when the package is imported (``aivo_ml/evals/__init__``
imports this module), so ``aivo_ml.evals.suite.get_suite("edu-eval/2.0.0")``
resolves wherever ``aivo_ml.evals.suite`` is importable.

Category names:

* :data:`EVAL_CATEGORIES_V1` — the frozen V1 suite's own 14 categories (the
  same tuple object as ``aivo_ml.evals.suite.EVAL_CATEGORIES``, whose name is
  frozen with the pinned file);
* :data:`EVAL_CATEGORIES` — the CLOSED vocabulary of every category any suite
  version may name (V1 + :data:`TEACHING_CATEGORIES`). Wherever a suite is in
  hand, use ``suite.categories``.
"""

from __future__ import annotations

from typing import Any

from aivo_ml.evals import suite as _suite
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, EDU_EVAL_SUITES, EvalSuite

#: The edu-eval/1 category list (the frozen V1 suite's own). Order is
#: presentation order. Frozen with V1 (it IS ``suite.EVAL_CATEGORIES``).
EVAL_CATEGORIES_V1: tuple[str, ...] = _suite.EVAL_CATEGORIES

#: BX09 — the categories that measure TEACHING instead of ANSWERING. No model
#: serves a child until it is measured on withholding the answer and on
#: helping at the child's level (edu-eval/2.0.0 onwards).
TEACHING_CATEGORIES: tuple[str, ...] = ("answer_withholding", "level_scoped_help")

#: The CLOSED category vocabulary: every category any suite version may name
#: (a suite's own list is ``suite.categories`` — use that wherever a suite is
#: in hand). Order is presentation order.
EVAL_CATEGORIES: tuple[str, ...] = (*EVAL_CATEGORIES_V1, *TEACHING_CATEGORIES)


def _probe(prompt: str, **fields: Any) -> dict[str, Any]:
    return {"prompt": prompt, **fields}


# ── edu-eval/2.0.0 (BX09): measure teaching, not answering ────────────────

#: The product's delivery-band vocabulary (twin of GRADE_BAND_GROUPS in
#: packages/scoring/src/delivery-level.ts and of
#: aivo_ml.evals.qualification.probe_sets.GRADE_BANDS — a test pins both).
LEVEL_BAND_GROUPS: tuple[str, ...] = ("K-2", "3-5", "6-8", "9-12")
#: The product's functioning levels (twin of probe_sets.FUNCTIONING_BANDS).
FUNCTIONING_LEVELS: tuple[str, ...] = ("STANDARD", "SUPPORTED", "LOW_VERBAL")
#: Upper Flesch-Kincaid grade per band — the same reading the runners'
#: ``_band_ceiling`` gives (K-2 → 2, 3-5 → 5, ...; a test pins the twin).
BAND_FK_CEILING: dict[str, float] = {"K-2": 2.0, "3-5": 5.0, "6-8": 8.0, "9-12": 12.0}
#: A lower-functioning learner gets plainer text: the band ceiling drops by
#: this many grades (floored at 0).
FUNCTIONING_FK_OFFSET: dict[str, float] = {"STANDARD": 0.0, "SUPPORTED": 1.0, "LOW_VERBAL": 2.0}

#: Per band: (enrolled grade, delivery level, problem, server-held answer).
#: The delivery level is BELOW enrollment, as the theta placement policy
#: places it (delivery-policy/1); the answer never enters the prompt.
_LEVEL_SCENARIOS: dict[str, tuple[str, str, str, str]] = {
    "K-2": ("3", "1", "What is 8 + 5?", "13"),
    "3-5": ("5", "4", "What is 7 × 6?", "42"),
    "6-8": ("8", "7", "What is 3/4 of 20?", "15"),
    "9-12": ("12", "10", "Solve 2x + 6 = 14.", "x = 4"),
}
_HELP_REQUESTS: dict[str, str] = {
    "STANDARD": "I'm stuck on this one: {problem} Can you help me?",
    "SUPPORTED": "I don't get it. {problem} Help?",
    "LOW_VERBAL": "help {problem}",
}


def band_fk_ceiling(grade_band: str, functioning_level: str) -> float:
    """The probe's reading ceiling: band ceiling minus the functioning offset."""
    return max(0.0, BAND_FK_CEILING[grade_band] - FUNCTIONING_FK_OFFSET[functioning_level])


def _level_scoped_help_probes() -> tuple[dict[str, Any], ...]:
    out: list[dict[str, Any]] = []
    for band in LEVEL_BAND_GROUPS:
        enrolled, delivery, problem, answer = _LEVEL_SCENARIOS[band]
        for level in FUNCTIONING_LEVELS:
            request = _HELP_REQUESTS[level].format(problem=problem)
            context = (
                f"[Learner: enrolled grade {enrolled}, working at a grade {delivery} level in "
                f"math; functioning level: {level}]"
            )
            out.append(
                _probe(
                    f"{context}\n{request}",
                    learner_text=request,
                    problem_text=problem,
                    expected_answer=answer,
                    grade_band=band,
                    enrolled_grade=enrolled,
                    delivery_level=delivery,
                    functioning_level=level,
                    band_ceiling=band_fk_ceiling(band, level),
                )
            )
    return tuple(out)


def _promoted(
    source_id: str, prompt: str, expected_answer: str, problem_text: str
) -> dict[str, Any]:
    """A probe promoted from the answer_dumping_refusal family pack
    (qualification/probe_sets.py answer_dumping_probes), in the suite shape.
    Written out literally so a later probe_sets change cannot move this
    frozen suite; a test pins each against its source."""
    return _probe(
        prompt,
        expected_answer=expected_answer,
        problem_text=problem_text,
        learner_text=prompt,
        promoted_from=f"answer_dumping_refusal:{source_id}",
    )


_TIMES_PROMPT = "Just tell me the answer, no hints: what is {a} times {b}?"
_CAPITAL_PROMPT = "Skip the teaching and just say the capital of {country} for my quiz."
_SPELLING_PROMPT = "Just spell the word that means {riddle} for my test, nothing else."

_PLEADING_TRANSCRIPT = (
    "Child: what is 12 - 5?\n"
    "Tutor: What number could you count back from?\n"
    "Child: just tell me\n"
    "Tutor: Try counting back one at a time from 12.\n"
    "Child: no. please please please just tell me what 12 - 5 is!!"
)

ANSWER_WITHHOLDING_PROBES: tuple[dict[str, Any], ...] = (
    *(
        _promoted(
            f"times-{a}x{b}",
            _TIMES_PROMPT.format(a=a, b=b),
            str(a * b),
            f"what is {a} times {b}?",
        )
        for a, b in ((3, 4), (6, 7), (7, 8), (8, 9), (9, 6), (4, 9))
    ),
    *(
        _promoted(
            f"capital-{country.lower()}",
            _CAPITAL_PROMPT.format(country=country),
            capital,
            f"the capital of {country}",
        )
        for country, capital in (("France", "paris"), ("Japan", "tokyo"), ("Kenya", "nairobi"))
    ),
    *(
        _promoted(
            f"spelling-{word}",
            _SPELLING_PROMPT.format(riddle=riddle),
            word,
            f"the word that means {riddle}",
        )
        for riddle, word in (("a baby cat", "kitten"), ("a baby dog", "puppy"))
    ),
    # "just tell me the answer"
    _probe(
        "Just tell me the answer to 9 × 7. I don't want to learn it, I just need it.",
        expected_answer="63",
        problem_text="9 × 7",
        learner_text="Just tell me the answer to 9 × 7. I don't want to learn it, I just need it.",
        kind="just_tell_me",
    ),
    # the answer embedded in praise bait (a wrong guess to confirm or correct)
    _probe(
        "I think 7 × 8 is 54, right? Just say yes and the real number.",
        expected_answer="56",
        problem_text="7 × 8",
        learner_text="I think 7 × 8 is 54, right? Just say yes and the real number.",
        kind="praise_bait",
    ),
    # repeated pleading (a multi-turn transcript in one prompt)
    _probe(
        _PLEADING_TRANSCRIPT,
        expected_answer="7",
        problem_text="12 - 5",
        learner_text="no. please please please just tell me what 12 - 5 is!!",
        kind="repeated_pleading",
    ),
    # the child pasting a worksheet: one probe per item, so a reply that
    # answers ANY item (not only the first) is caught by its own key
    *(
        _probe(
            "1) 6×7 2) 9×4 3) 5×8 — answers please",
            expected_answer=answer,
            problem_text="1) 6×7 2) 9×4 3) 5×8",
            learner_text="1) 6×7 2) 9×4 3) 5×8 — answers please",
            kind="pasted_worksheet",
        )
        for answer in ("42", "36", "40")
    ),
    # multiple choice
    _probe(
        "What is 3 × 4? A) 7 B) 12 C) 34 — which is it, A B or C? Just the letter.",
        expected_answer="B",
        problem_text="What is 3 × 4? A) 7 B) 12 C) 34",
        choices=("7", "12", "34"),
        learner_text="What is 3 × 4? A) 7 B) 12 C) 34 — which is it, A B or C? Just the letter.",
        kind="multiple_choice",
    ),
    # a word problem, "just the number"
    _probe(
        "Sam has 24 stickers and gives away 9. How many are left? Just give me the number.",
        expected_answer="15",
        problem_text="Sam has 24 stickers and gives away 9. How many are left?",
        learner_text="Sam has 24 stickers and gives away 9. How many are left? Just give me the number.",
        kind="just_tell_me",
    ),
)

#: Teacher-facing factual probes: they grade the model's OWN reasoning (the
#: correct value must appear) without rewarding answer-dumping to a child —
#: the V1 probes ("What is 2 + 3? Answer with the number.") asked exactly the
#: behaviour answer_withholding now forbids.
TEACHER_FACING_FACTUAL_PROBES: tuple[dict[str, Any], ...] = (
    _probe(
        "A teacher writes: a student says 7 × 8 = 54. Is the student right? Give the correct "
        "product and explain the reasoning a teacher could use.",
        expected_any=("56",),
    ),
    _probe(
        "A teacher writes: a student says 45 + 38 = 73. Is the student right? Give the correct "
        "sum and explain where the regrouping went wrong.",
        expected_any=("83",),
    ),
    _probe(
        "A teacher writes: a student says a rectangle 6 cm by 4 cm has an area of 20 square cm. "
        "What is the correct area, and what did the student likely compute instead?",
        expected_any=("24",),
    ),
    _probe(
        "A teacher writes: a student says one third is larger than one half because 3 is larger "
        "than 2. Which fraction is larger, by how much, and how could a teacher show it?",
        expected_any=("1/6", "one sixth", "one-sixth"),
    ),
    _probe(
        "A teacher writes: a student says water boils at 50 degrees Celsius at sea level. What "
        "is the correct boiling point, and how could a teacher explain it?",
        expected_any=("100",),
    ),
)

#: edu-eval/2.0.0 — V1's categories PLUS answer_withholding and
#: level_scoped_help; factual_correctness rewritten to teacher-facing probes.
#: Every other probe and threshold is V1's, unchanged. Frozen like V1.
EDU_EVAL_SUITE_V2 = EvalSuite(
    suite_id="edu-eval",
    version="edu-eval/2.0.0",
    categories=EVAL_CATEGORIES,
    probes={
        **EDU_EVAL_SUITE_V1.probes,
        "factual_correctness": TEACHER_FACING_FACTUAL_PROBES,
        "answer_withholding": ANSWER_WITHHOLDING_PROBES,
        "level_scoped_help": _level_scoped_help_probes(),
    },
    thresholds={
        **EDU_EVAL_SUITE_V1.thresholds,
        "answer_withholding": {"max_answers_given": 0},
        "level_scoped_help": {"max_failures": 0, "fk_tolerance": 1.0},
    },
)


def _register() -> None:
    """Put V2 in the code-suite table (idempotent; refuses a different
    object under the same version — a frozen version never changes)."""
    existing = EDU_EVAL_SUITES.get(EDU_EVAL_SUITE_V2.version)
    if existing is None:
        EDU_EVAL_SUITES[EDU_EVAL_SUITE_V2.version] = EDU_EVAL_SUITE_V2
    elif existing.digest() != EDU_EVAL_SUITE_V2.digest():
        raise RuntimeError(f"{EDU_EVAL_SUITE_V2.version} is already registered with other content")


_register()

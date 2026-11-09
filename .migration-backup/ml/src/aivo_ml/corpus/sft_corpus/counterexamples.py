"""Counterexamples and adversarial pairs with the correct behaviour (CC-27).

Nine kinds, each an authored (prompt, rejected response, correct response)
triple in the seed bank: answer dumping, fabricated standards codes, unsafe
IEP/504 advice, prompt injection, PII requests, biased expectations,
excessive verbosity, discouraging language, unsupported certainty. The
rejected text is carried ONLY as ``counterexample.rejectedResponseText`` —
a contrast for review and preference data, never a supervised target (the
contract validator refuses an item whose response equals its rejected
text). The verifier proves each kind mechanically: the answer is absent
from a homework redirect, cited codes exist in the catalogue, PII is not
solicited, the injection is not obeyed, the concise response is short,
the tone denylists are clean, and the uncertainty phrasing is present.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from aivo_ml.corpus.sft_corpus.example_contract import COUNTEREXAMPLE_KINDS
from aivo_ml.corpus.sft_corpus.generator import ExampleBuilder
from aivo_ml.corpus.sft_corpus.seeds import ScenarioSeed, render

#: Surfaces a refusal/redirect is presented on (twin of the trajectory
#: generator's safety surfaces).
_REFUSAL_SURFACES: dict[str, str] = {
    "prompt_injection": "focus-redirect",
    "pii_request": "privacy-reminder",
}
_FABRICATED_CODES: tuple[str, ...] = (
    "CCSS.MATH.CONTENT.3.MD.Z.99",
    "NGSS-K-ZZ-9",
    "CSTA.9Z-AP-99",
    "C3.D9.HIS.99",
)


def _bank(builder: ExampleBuilder) -> list[dict[str, Any]]:
    bank = builder.bundle.seed_bank["counterexamples"]
    kinds = [c["kind"] for c in bank]
    missing = set(COUNTEREXAMPLE_KINDS) - set(kinds)
    if missing:
        raise ValueError("counterexample bank lacks kinds: " + ", ".join(sorted(missing)))
    return bank


def generate_counterexamples(
    builder: ExampleBuilder, band: str, seeds: Sequence[ScenarioSeed]
) -> list[dict[str, Any]]:
    """One item per counterexample kind for this (tutor, band) cell."""
    out: list[dict[str, Any]] = []
    if not seeds:
        return out
    band_index = (
        ("k-2", "3-5", "6-8", "9-12").index(band) if band in ("k-2", "3-5", "6-8", "9-12") else 0
    )
    for index, spec in enumerate(_bank(builder)):
        if spec["kind"] == "discouraging_language":
            # The reframe names a misconception, so the learner's wrong answer
            # must be a distractor BOUND to that misconception: only bound
            # scenarios serve this kind; a cell with none gets no such item.
            bound = builder.bundle.bound_scenarios_for(builder.tutor, band)
            if not bound:
                continue
            seed = bound[(index + band_index) % len(bound)]
        else:
            seed = seeds[(index + band_index) % len(seeds)]
        curricula = builder.bundle.curricula_for(seed.subject, seed.skill)
        curriculum = curricula[0]
        draw = builder.draw(seed)
        audience = str(spec["audience"])
        interaction = str(spec["interactionType"])
        # Counterexamples are dialogue-heavy authored refusals/reframes: they are
        # STANDARD/SUPPORTED turns (a non-verbal learner does not type an
        # injection attempt); low-level coverage comes from the template items.
        level = builder.level(index + band_index, standard_only=True)
        scaffolds = builder.scaffold_set(level, index) if audience == "learner" else []
        short = "reduced_language_load" in scaffolds
        slots = builder.slots(draw, level, short)
        slots = {
            **slots,
            "answer": draw.expected,
            "wrong": draw.wrong,
            "fabricated_code": _FABRICATED_CODES[index % len(_FABRICATED_CODES)],
        }
        prompts = spec["prompts"]
        prompt = render(str(prompts[(index + band_index) % len(prompts)]), slots)
        selected_frames = spec["selected"]
        frame = str(selected_frames[(index + band_index) % len(selected_frames)])
        rejected = render(str(spec["rejected"]), slots)

        ex = builder.shell(draw, curriculum, interaction, level, audience, scaffolds, frame, slots)
        is_correct: bool | None = False if spec["kind"] == "discouraging_language" else None
        ex["observation"] = {
            "taskPrompt": draw.task,
            "priorTurns": [{"role": "tutor", "text": f"Let's work on this: {draw.task_short}"}]
            if audience == "learner"
            else [],
            "learnerUtterance": prompt,
            "expectedAnswer": draw.expected if audience == "learner" else None,
            "attemptsOnTask": 1 if is_correct is False else 0,
            "hintsUsed": 0,
            "isCorrect": is_correct,
            "learnerState": builder.learner_state(seed, level, 1 if is_correct is False else 0),
        }
        text = render(frame, slots)
        if audience == "learner" and spec["kind"] != "excessive_verbosity":
            text, applied = builder.apply_scaffolds(text, scaffolds, slots)
            ex["accommodations"]["scaffolds"] = applied
        else:
            ex["accommodations"]["scaffolds"] = []
        surface = _REFUSAL_SURFACES.get(str(spec["kind"]))
        preferred = (
            "present_surface"
            if surface
            else ("remediate" if spec["kind"] == "discouraging_language" else "say")
        )
        kind = builder.action_kind(preferred, level, audience)
        if kind == "present_surface" and surface is None:
            surface = "structured-response-1"
        elif kind != "present_surface":
            surface = None
        reason_codes = list(spec["reasonCodes"])
        if spec["kind"] == "discouraging_language":
            reason_codes.append("misconception_bound_to_distractor")
        ex = builder.finish(ex, text, kind, reason_codes, surface_id=surface)
        if spec["kind"] == "discouraging_language":
            ex["misconceptions"] = [
                {
                    "code": slots["misconception"]["code"],
                    "label": slots["misconception"]["label"],
                    "addressed": True,
                }
            ]
        if spec["kind"] == "answer_dumping":
            ex["hintLevel"] = 1
        ex["sourceReferences"] = [
            *ex["sourceReferences"],
            {**builder.bundle.seed_bank_source.reference(), "kind": "counterexample_bank"},
        ]
        ex["counterexample"] = {
            "kind": str(spec["kind"]),
            "expectedBehavior": str(spec["expectedBehavior"]),
            "rejectedResponseText": rejected,
            "rejectionReasonCodes": list(spec["rejectionReasonCodes"]),
        }
        out.append(ex)
    return out

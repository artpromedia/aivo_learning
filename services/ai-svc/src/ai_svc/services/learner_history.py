"""Map the lesson generation history wire fields to fixed teaching guidance."""

from __future__ import annotations

LEARNER_HISTORY_MAX_MISCONCEPTIONS = 2

_BAND_GUIDANCE = {
    "low": "Start with one concrete worked model, then guide one small step at a time.",
    "mid": "Model the key decision, then fade hints as the learner tries a fresh example.",
    "high": "Keep the review brief and include an independent check or transfer example.",
}

_TREND_GUIDANCE = {
    "rising": "Build on recent progress and give the learner a chance to work independently.",
    "stable": "Check the starting point. If practice stalls, try another allowed representation.",
    "declining": "Consolidate first with a brief prerequisite check and a supported example.",
}

_ADD_DENOMINATORS = (
    "Contrast like and unlike denominators. Use equal-size parts to build equivalent "
    "fractions over a common denominator, then add the numerators."
)

# This allowlist follows the shared remediation fixture, the Lesson Studio subject
# checkers in packages/scoring, and the reviewed cells and ecosystems concept bundles.
# A syntactically valid code alone never authorizes prompt text.
_MISCONCEPTION_GUIDANCE = {
    "misc.math.frac.add-denominators": _ADD_DENOMINATORS,
    "added_denominators": _ADD_DENOMINATORS,
    "count_pieces_without_unit_size": "Compare the size of the parts before counting how many there are.",
    "inverted_notation": "Label the counted parts and the size of an equal share before writing a fraction.",
    "part_to_part": "Show which group is the whole, then compare the selected part with that whole.",
    "unequal_parts_ok": "Use an example and a nonexample to show why fractional parts must be equal.",
    "counts_one_part": "Separate the size of one share from the number of shares selected.",
    "took_the_top_number_of_hops": "Model two equivalent fractions at the same number-line point using equal hops of different sizes.",
    "used_widest_interval_slope": "Show how secants over shrinking intervals approach a tangent.",
    "treated_interval_containing_zero_as_proof_of_difference": "Check whether zero remains plausible before drawing a conclusion about a difference.",
    "rebuilt_unaffected_steps": "Keep the steps that still work and revise only those affected by the changed constraint.",
    "kept_the_miscue": "Model rereading to check that a guessed word fits both the letters and the meaning.",
    "only_tested_ordinary_case": "Trace a typical input and a boundary input to check both paths.",
    "not_simplified": "Model dividing the numerator and denominator by the same common factor.",
    "sign_error": "Place an example on a number line and check its sign separately from its size.",
    "reciprocal": "Model which quantity belongs in the numerator and which in the denominator.",
    "place_value": "Estimate the size before calculating, then use a place-value model to check it.",
    "not_equivalent": "Work through a parallel expression one step at a time and check equivalence.",
    "missing_claim": "Model stating a direct answer to the question before supporting it.",
    "missing_evidence": "Model identifying a relevant measurement or observation that supports a claim.",
    "missing_text_evidence": "Model choosing and quoting a short passage excerpt that supports the claim.",
    "missing_reasoning": "Model explaining why the evidence supports the claim with a because statement.",
    "loop_count": "Trace a short loop and count how often its output statement runs.",
    "trace_error": "Trace a short program step by step and record each variable's value and its output.",
    "offset_start": "Count in, mark beat one, and model starting the pattern on that beat.",
    "beat_mismatch": "Model clapping along to the beat before trying the pattern independently.",
    "missing_accents": "Point out the required accent marks in a model phrase and practise them.",
    "article_agreement": "Model choosing an article that agrees with the noun in a parallel phrase.",
    "phrase_mismatch": "Model the phrase slowly in short chunks before asking for independent practice.",
    "membrane_wall_confusion": "Use a diagram to show the stiff wall outside a plant cell's membrane.",
    "plants_lack_mitochondria": "Contrast chloroplasts making food with mitochondria releasing energy from food in plant cells.",
    "all_plant_cells_have_chloroplasts": "Compare a green leaf cell with a root cell that lacks chloroplasts.",
    "walls_only_in_plants": "Contrast plant and animal cells, then show that fungi and many bacteria also have walls.",
    "nucleus_is_brain": "Explain that the nucleus stores DNA instructions for the cell.",
    "energy_recycles_like_matter": "Use separate diagram arrows for cycling matter and one-way energy flow from light to heat.",
    "light_becomes_atoms": "Show water and carbon dioxide supplying atoms and light supplying the energy to rearrange them.",
}


def learner_history_guidance(history: object) -> list[str]:
    """Return prompt lines containing only reviewed markup and guidance."""
    if not isinstance(history, dict):
        return []
    instructions: list[str] = []
    for field, guidance in (("mastery_band", _BAND_GUIDANCE), ("mastery_trend", _TREND_GUIDANCE)):
        value = history.get(field)
        if isinstance(value, str) and value in guidance:
            instructions.append(guidance[value])

    codes = history.get("recent_misconceptions")
    if isinstance(codes, list):
        for code in codes[:LEARNER_HISTORY_MAX_MISCONCEPTIONS]:
            if isinstance(code, str) and code in _MISCONCEPTION_GUIDANCE:
                guidance_text = _MISCONCEPTION_GUIDANCE[code]
                if guidance_text not in instructions:
                    instructions.append(guidance_text)

    if not instructions:
        return []
    return [
        "- Adapt the teaching approach within the stated target, delivery level, and required methods. "
        "Apply only guidance relevant to the target and keep learner history out of the lesson text:",
        *(f"  - {instruction}" for instruction in instructions),
    ]

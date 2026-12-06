"""Render closed-vocabulary learner exclusions from the governed support context."""

# The key set is pinned to the learner-support parity fixture by the tests.
_CONTENT_TOPIC_LABELS = {
    "food_and_eating": "food and eating",
    "body_and_weight": "body and weight",
    "death_and_grief": "death and grief",
    "suicide_and_self_harm": "suicide and self-harm",
    "abuse_and_personal_safety": "abuse and personal safety",
    "family_structure": "family structure",
    "romance": "romance",
    "violence": "violence",
}


def content_exclusion_codes(support_context: object) -> tuple[str, ...]:
    """Read only the closed topic codes, in canonical policy order."""
    if not isinstance(support_context, dict):
        return ()
    exclusions = support_context.get("content_exclusions")
    if not isinstance(exclusions, list):
        return ()
    codes = {code for code in exclusions if isinstance(code, str)}
    return tuple(code for code in _CONTENT_TOPIC_LABELS if code in codes)


def content_exclusion_instruction(support_context: object) -> str:
    """A fixed instruction suitable for a Studio ``context.supports`` entry."""
    labels = [_CONTENT_TOPIC_LABELS[code] for code in content_exclusion_codes(support_context)]
    if not labels:
        return ""
    return (
        f"Exclude all references to: {', '.join(labels)}. "
        "Use another topic for the same skill and demand, or decline without naming it."
    )


def build_content_exclusions_block(support_context: object) -> str:
    """Render the policy in the trusted prompt, without caller-supplied text."""
    instruction = content_exclusion_instruction(support_context)
    if not instruction:
        return ""
    return f"## Learner content exclusions\n{instruction}"

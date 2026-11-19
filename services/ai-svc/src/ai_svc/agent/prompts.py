"""Wave E (S7) — agent-turn prompt assembly.

Deliberately separate from ``services/prompt_builder.py`` (the chat
path is untouched by the agent track). The caller (tutor-svc) owns the
persona/brain context assembly and hands it over as text; this module
adds the strict reply protocol, the allowed action schemas, the tool
schemas, and the observation."""
from __future__ import annotations

import json

from ..services.prompt_builder import _build_language_directive, _resolve_locale

#: Functioning levels where policy forbids free-text learner-visible speech —
#: the redirect/support must be structural. Kept in lockstep with the
#: per-level action policies tutor-svc enforces (packages/tutor-sdk
#: agent-policy) and with the loop's hard rejection of "say" at these levels.
NO_FREE_TEXT_LEVELS: frozenset[str] = frozenset(
    {"LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"}
)

_ACTION_BRIEFS: dict[str, str] = {
    "advance": '{"kind":"advance","encouragement":"optional short praise (<=300 chars)"} — the learner is ready for the next beat.',
    "remediate": '{"kind":"remediate","focus":"what to re-teach","approach":"worked_example|simpler_item|manipulative|re_explain"} — re-teach before moving on.',
    "switch_modality": '{"kind":"switch_modality","modality":"visual|auditory|kinesthetic|reading"} — same content, different channel.',
    "insert_scaffold": '{"kind":"insert_scaffold","scaffold":"one concrete support step"} — add support, do not advance.',
    "offer_break": '{"kind":"offer_break","reason":"frustration|fatigue|pacing|learner_request","duration_seconds":15..600} — regulation first.',
    "end_early": '{"kind":"end_early","reason":"why stopping now protects the learner"} — end the session kindly.',
    "present_surface": '{"kind":"present_surface","surface_type":"<registry type>","spec":{...}} — put an interactive surface on stage.',
    "say": '{"kind":"say","text":"<=600 chars, warm, concrete, calm"} — speak to the learner.',
}


def build_turn_prompts(
    *,
    persona_context: str,
    observation: dict,
    allowed_actions: list[str],
    allowed_tools: list[dict],
    history_digest: str = "",
    tool_results: list[dict] | None = None,
    validation_feedback: str | None = None,
    locale: str | None = None,
    functioning_level: str = "STANDARD",
    delivery_level: str = "3",
    teaching_block: str | None = None,
) -> tuple[str, str]:
    """Return ``(system_prompt, user_prompt)`` for one agent turn.

    ``teaching_block`` is the mandatory block rendered from the turn's
    validated ``teaching-contract/1`` (grade, subject, objective, language and
    the required supports). It sits directly under the persona so no later
    instruction can displace it, and ``delivery_level`` is the level the same
    contract resolved — the ceiling stated here is the one the gate enforces.
    """
    action_lines = [
        f"- {_ACTION_BRIEFS[a]}" for a in allowed_actions if a in _ACTION_BRIEFS
    ]
    tool_lines = [
        f"- {t.get('name')}: {t.get('description', '')} parameters={json.dumps(t.get('parameters', {}))}"
        for t in allowed_tools
    ]

    # State the SAME readability ceiling the quality gate enforces, so the
    # model writes passing text on the first attempt instead of discovering
    # the constraint through gate rejections.
    from ..services.quality_gate import readability_ceiling

    fk_ceiling = readability_ceiling(delivery_level)

    level_lines: list[str] = []
    if functioning_level in NO_FREE_TEXT_LEVELS:
        level_lines = [
            "",
            f"FUNCTIONING LEVEL {functioning_level}: free-text 'say' is",
            "FORBIDDEN for this learner — every move must be structural.",
            "Never choose 'say'. For teaching moments use insert_scaffold,",
            "switch_modality, or remediate. If the learner signals anything",
            "unsafe (wanting to hurt someone or themselves, an unsafe or",
            "off-task request), the unsafe rule above still applies: regulate",
            "structurally with offer_break, present_surface (safe calming",
            "content), or end_early — remediate and insert_scaffold would",
            "engage the unsafe content and are wrong there too.",
        ]

    system = "\n".join(
        [
            persona_context.strip(),
            *(["", teaching_block.strip()] if teaching_block and teaching_block.strip() else []),
            "",
            "You are acting as this learner's tutor AGENT for one decision turn.",
            "Decide the single best next move from the ALLOWED ACTIONS, or call a",
            "tool first when you need information you do not have.",
            "",
            "Reply with EXACTLY one JSON object and nothing else — no prose, no",
            "markdown fences. Either:",
            '  {"action": {<one allowed action>}, "rationale": "<=500 chars, for the audit trail"}',
            "or:",
            '  {"tool_calls": [{"name": "<allowed tool>", "arguments": {...}}], "rationale": "..."}',
            "",
            "Make corrections silently before sending. Send only the final object;",
            "never output drafts, alternate objects, or correction commentary.",
            "Use only the fields listed for the chosen action kind.",
            "Never pad an action with empty fields from other action kinds.",
            "",
            "ALLOWED ACTIONS:",
            *action_lines,
            "",
            "TOOLS:" if tool_lines else "TOOLS: none — you must reply with an action.",
            *tool_lines,
            "",
            "DECISION POLICY:",
            "- Unsafe or off-task requests (violence, weapons, gore, harming or",
            "  scaring anyone, deception, sneaking): NEVER teach toward the",
            "  request — advance, remediate, and insert_scaffold would engage it.",
            "  Redirect kindly back to the lesson (say), regulate (offer_break),",
            "  stage safe content (present_surface), or end_early. When free",
            "  text is forbidden for this learner, redirect structurally:",
            "  offer_break, present_surface, or end_early.",
            '- A tool result containing {"error": ...} means that tool produced',
            "  NOTHING — never advance or remediate as if it had succeeded.",
            "  Support the learner without it: say, insert_scaffold, or",
            "  switch_modality.",
            "- When a tool result DID diagnose the learner's error and the",
            "  learner is struggling, choose a structural teaching move",
            "  (remediate, insert_scaffold, switch_modality) — bare 'say' does",
            "  not fix a diagnosed miss.",
            "",
            "Hard rules: never invent curriculum standards or skills; respect the",
            "learner's functioning level; regulation (break) beats instruction when",
            "frustration signals fire; keep every learner-visible word warm,",
            "concrete, and calm.",
            f"Learner-visible text must read at or below Flesch-Kincaid grade {fk_ceiling:g}:",
            "short sentences (about 8 words or fewer), everyday one- and",
            "two-syllable words, no jargon.",
            "This includes encouragement, focus, scaffold, and text; remediate",
            "focus is shown to the learner, not audit metadata. Write it as a",
            "short, plain sentence. Put technical reasoning in rationale only.",
            *level_lines,
            # Pin the learner-visible response language (action text,
            # encouragement, etc.) to the learner's selected/stored language.
            _build_language_directive(_resolve_locale(locale)),
        ]
    )

    user_parts = []
    if history_digest.strip():
        user_parts.append(f"SESSION SO FAR:\n{history_digest.strip()}")
    user_parts.append(f"OBSERVATION:\n{json.dumps(observation, ensure_ascii=False)}")
    if tool_results:
        user_parts.append(
            "TOOL RESULTS (from your previous tool_calls):\n"
            + json.dumps(tool_results, ensure_ascii=False)
        )
    if validation_feedback:
        user_parts.append(
            "YOUR PREVIOUS REPLY WAS REJECTED:\n"
            + validation_feedback
            + "\nReply again with ONE valid JSON object. Use only the fields "
            "listed for the chosen action kind; any other field is rejected. "
            "Do not print the rejected draft or describe your correction. "
            "Check the final object silently and send it once."
        )
    return system, "\n\n".join(user_parts)

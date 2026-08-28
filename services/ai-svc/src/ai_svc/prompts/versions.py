"""Prompt-template version registry.

Every prompt family carries an explicit version so a generation, chat turn, or
agent decision can be traced back to the exact prompt text that produced it
(model name alone is not enough — prompt drift is invisible in logs without
this). Bump the family's version whenever its prompt TEXT changes; the values
flow into `emit_ai_audit` details, the tutor-agent decision trace, and the
`/health/llm` readiness payload.

Format: "<family>/<date>.<n>" — date of last change plus a same-day counter.
"""

PROMPT_VERSIONS: dict[str, str] = {
    # services/prompt_builder.py — content generation + tutor chat system prompts
    "content_generation": "content-generation/2026-07-04.1",
    "tutor_chat": "tutor-chat/2026-07-05.1",
    # prompts/tutor_personas.py — the 14 persona blocks + functioning-level adaptations
    "tutor_personas": "tutor-personas/2026-07-04.1",
    # agent/prompts.py — strict agent-turn reply protocol + decision policy
    # (unsafe-request handling, tool-error discipline, functioning-level
    # free-text ban, delivery-level readability target).
    "agent_turn": "agent-turn/2026-08-13.2",
    # planning/prompts.py — adult planning-assistant turn
    # (POST /api/ai/planning-assistant/turn). Fourteen containment rules,
    # workflow-scoped action briefs, untrusted-source discipline.
    "planning_turn": "planning-turn/2026-08-28.1",
    # services/baseline_generator.py — baseline assessment generation
    "baseline": "baseline/2026-07-04.1",
    # services/prompt_builder.py — blueprint-constrained baseline item
    # PRESENTATION rewrite (ADR 0014 Decision 5). Uses the semver format
    # "baseline-present/<major.minor.patch>" because assessment-svc pins it
    # into baseline_generated_items provenance. Keep in lockstep with
    # BASELINE_PRESENTATION_PROMPT_VERSION in services/prompt_builder.py
    # (pinned by tests/test_baseline_presentation.py).
    "baseline_presentation": "baseline-present/1.0.0",
    # services/iep_drafter.py — decision-support IEP draft
    "iep_draft": "iep-draft/2026-07-04.1",
    # prompts/iep_agent_turn.py — stateless IEP Agent model turn
    # (POST /api/ai/iep-agent/turn). Citation discipline, refusal
    # vocabulary, and audience rules for @aivo/iep-contracts ModelTurnResult.
    "iep_agent_turn": "iep-agent-turn/2026-08-13.1",
}


def prompt_version(family: str) -> str:
    """Version tag for a prompt family; "unversioned" flags a family that was
    never registered — a loud value that shows up in traces, not a silent ""."""
    return PROMPT_VERSIONS.get(family, "unversioned")

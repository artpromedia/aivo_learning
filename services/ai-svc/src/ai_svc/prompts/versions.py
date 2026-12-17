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
    # (2026-10-26: the curriculum-grounding block names its source only as the
    # resolver's sourceStatus states it — "published curriculum" for a
    # published version, "standards catalogue" for a catalogue-backed target).
    # (2026-11-24: the LESSON_SHELL contract is built from the request's
    # generated-activity plan — one validated example per planned template —
    # and a learner-profile block; see services/lesson_shell_activities.py.)
    # (2026-11-28: a subject activity block after the LESSON_SHELL template
    # rules, from services/subject_activity_catalog.py; the example is
    # unchanged.)
    # (2026-12-05: three LESSON_SHELL contract rules: the scored steps and
    # the fresh check cover every action the objective names, a choice
    # label is only the answer term, a worked example is finished.)
    # (2026-12-13: the sort-into-groups and build-the-model rules state
    # learning-svc's label caps: labels at most 40 characters, model roles at
    # most 80.)
    # (2026-12-13, second change that day: DV1-3 removed the legacy
    # functioning-level line from the LESSON_SHELL learner profile block;
    # the support context carries the access facts.)
    # (2026-12-13, third change that day: DV1-6b added one LESSON_SHELL
    # hard rule: a false equation only as the label of a wrong choice in a
    # keyed list, never in the correct choice, a prediction, a hint or
    # teaching text.)
    # (".4" is taken: release PR #601 carried that rule to main under it,
    # for a prompt without DV1-3. The next change here takes ".5".)
    # (2026-12-15: D23 4.MD.B.4 — require self-contained text data sets for
    # line plots/charts/tables/diagrams and unambiguous zero-based ordering in
    # put-in-order@1.)
    # (2026-12-16: B6.9 4.MD.B.4 — two-action fractional measurement line-plot
    # rule covering tick-mark plotting and fraction addition/subtraction;
    # paired with lesson-shell/2.7.0.)
    "content_generation": "content-generation/2026-12-16.1",
    # D7-B7: Learner Experience V2 lesson-shell prompt version key (V1 stays untouched).
    "lesson_shell_v2": "lesson-shell-v2/2026-12-17.1",
    # services/lesson_studio.py — the aivo.lesson.v1 studio format
    # (content type LESSON_STUDIO_V1). The prompt is NOT written here: it is
    # the authoring kit's system prompt, verbatim, with the kit schema
    # appended the way the kit's message builder appends it, vendored under
    # ai_svc/resources/aivo_lesson_v1 and pinned by SHA-256 in
    # services/lesson_studio_protocol.py:
    #   system prompt   34db2ca94e1d0a8256de4c235950de691a46282d6bd6ef3138f8e8a8b820d6f4
    #   schema          29ff7c14c20a1a6f52af1489a23a3200fa5c2ebd05cd654cbcb5043a43d3fab8
    #   system message  3eae94f702207f0aadb46e09f179db2be2f40eb22cedc6fb1a5bf6c26ca8f637
    # Bump this version in the same change that replaces the vendored kit
    # files and those digests (tests/test_lesson_studio_protocol.py pins all
    # four together).
    "lesson_studio_v1": "lesson-studio/aivo.lesson.v1/2026-11-24.1",
    "tutor_chat": "tutor-chat/2026-12-06.1",
    # prompts/tutor_personas.py — the 14 persona blocks + functioning-level adaptations
    "tutor_personas": "tutor-personas/2026-12-05.1",
    # agent/prompts.py — strict agent-turn reply protocol + decision policy
    # (unsafe-request handling, tool-error discipline, functioning-level
    # free-text ban, delivery-level readability target).
    # (2026-11-08: final-only JSON, disjoint action fields, and child-facing
    # remediation focus; corrections must not appear in the response.)
    "agent_turn": "agent-turn/2026-11-08.1",
    # planning/prompts.py — adult planning-assistant turn
    # (POST /api/ai/planning-assistant/turn). Fourteen containment rules,
    # workflow-scoped action briefs, untrusted-source discipline.
    "planning_turn": "planning-turn/2026-08-28.1",
    # services/baseline_generator.py — baseline assessment generation
    # (2026-10-26: BX10 — the curriculum-anchor block follows each subject's
    # standards provenance; a Common Core stand-in is never "district-approved").
    "baseline": "baseline/2026-12-05.1",
    # services/prompt_builder.py — blueprint-constrained baseline item
    # PRESENTATION rewrite (ADR 0014 Decision 5). Uses the semver format
    # "baseline-present/<major.minor.patch>" because assessment-svc pins it
    # into baseline_generated_items provenance. Keep in lockstep with
    # BASELINE_PRESENTATION_PROMPT_VERSION in services/prompt_builder.py
    # (pinned by tests/test_baseline_presentation.py).
    "baseline_presentation": "baseline-present/1.0.0",
    # services/homework_coaching.py — the homework chat coaching contract block
    # (the fixed system instruction, the trusted turn context and the
    # homework-coaching-action/1 response schema). Bump when that block's
    # wording changes; the schema and the adapter carry their own versions.
    # (2026-11-24: one more trusted-context line, on a turn the caller marks
    # transfer_eligible — a transfer is allowed and must be a new problem.)
    "homework_coaching": "homework-coaching/2026-12-06.1",
    # services/homework_solution.py — the worked solution of an authorized
    # solution reveal (CR-F): the solution instruction, the trusted context
    # and the homework-solution/1 response schema, plus the method-explanation
    # and independent-check blocks. A separate family from homework_coaching:
    # the Socratic coaching contract is unchanged. Bump when any of those
    # blocks' wording changes.
    "homework_solution": "homework-solution/2026-12-06.1",
    # services/iep_drafter.py — decision-support IEP draft
    "iep_draft": "iep-draft/2026-12-05.1",
    # prompts/iep_agent_turn.py — stateless IEP Agent model turn
    # (POST /api/ai/iep-agent/turn). Citation discipline, refusal
    # vocabulary, and audience rules for @aivo/iep-contracts ModelTurnResult.
    "iep_agent_turn": "iep-agent-turn/2026-08-13.1",
    # routing/templates.py — ADR 0024 dual-model prompt families. Each family
    # is a versioned response CONTRACT (the same pydantic model is the
    # runtime's structured-output schema and the schema validation stage);
    # bump a family whenever its instructions or its model change.
    "dual_model.tutor_conversation": "dual-model/tutor-conversation/2026-09-08.1",
    "dual_model.lesson_delivery": "dual-model/lesson-delivery/2026-09-08.1",
    "dual_model.hint": "dual-model/hint/2026-09-08.1",
    "dual_model.misconception_diagnosis": "dual-model/misconception-diagnosis/2026-09-08.1",
    "dual_model.practice_generation": "dual-model/practice-generation/2026-09-08.1",
    "dual_model.assessment_item_generation": "dual-model/assessment-item-generation/2026-09-08.1",
    "dual_model.assessment_review": "dual-model/assessment-review/2026-09-08.1",
    "dual_model.visual_homework": "dual-model/visual-homework/2026-09-08.1",
    "dual_model.document_understanding": "dual-model/document-understanding/2026-09-08.1",
    "dual_model.learning_path_proposal": "dual-model/learning-path-proposal/2026-09-08.1",
}


def prompt_version(family: str) -> str:
    """Version tag for a prompt family; "unversioned" flags a family that was
    never registered — a loud value that shows up in traces, not a silent ""."""
    return PROMPT_VERSIONS.get(family, "unversioned")

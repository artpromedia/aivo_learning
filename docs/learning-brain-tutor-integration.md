---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Learning Brain → Tutor Integration

How the learner's learning brain, baseline, and support plan shape every tutor session — canonical reference. The adaptation-model deep-dive lives in [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md); planner consumption in [lesson-planning-model](./lesson-planning-model.md).

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Sources: `services/brain-svc/src/brain_svc/{routes/adaptation.py, services/adaptation_profile.py}` · `packages/lesson-shell/src/adaptation.ts` · `services/learning-svc/src/routes/lesson-shell.ts`

## What loads before a lesson prepares

| Input | Source | Gate on absence |
|---|---|---|
| Learner profile (grade, active status) | `learners` row (tenant-scoped) | `learner_inactive` |
| Learning brain (versioned, parent-approved) | latest `brain_states` | `missing_brain` (unapproved → `pending_parent_approval`) |
| Baseline results (subject thetas, modality fit, frustration tolerance) | `learner_profiles` / `learner_baselines` | `baseline_required` (lesson mode) |
| Adult assessment evidence | folded into the brain state + baseline profile | — (degrades gracefully) |
| Curriculum assignment + grade targets | `curriculum_alignment` | `empty_curriculum` |
| IEP/support accommodations + functioning level | `active_accommodations`, `functioning_level_profile` on the brain row | drives adaptation, never blocks |
| Prior sessions / mastery by skill | completed sessions + BKT evidence | drives selection |
| Entitlement/usage | plan assignment + weekly ledger | `subscription_needed` / `weekly_limit_reached` |

## The adaptation profile (≡ the prompt-spec's `TutorAdaptationProfile`)

Primary path: brain-svc `GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}` (`adaptation-profile-v1`, 3s timeout). Fallback: the deterministic in-engine derivation (`adaptation.ts`) — same output shape, provenance recorded, and the only personalization path in the self-contained topology. The profile carries mastery/confidence by skill, strengths/needs, accommodations, preferred scaffolds, pacing, reading/voice support, chunking, reduced choices, visuals-first, simplified copy, break reminders, and the difficulty band (`below_grade` / `approaching_grade` / `on_grade` / `above_grade` — thetas win over coarse mastery; functioning-level floors apply).

**Learner-safe by construction**: the client receives only the `RenderProfile` — boolean flags + support-chip names. No diagnoses, IEP language, internal levels, or percentiles can appear in any derived string; leak audits in `packages/lesson-shell/tests/engine.test.ts` and `brain-svc/tests/test_adaptation_profile.py` enforce this on every derivable output.

## Where the brain shapes the session

- **Planner**: skill walk excludes mastered/recent; access plan caps reading demand, choice counts, chunking; scaffold rung sets starting support ([lesson-planning-model](./lesson-planning-model.md)).
- **Composer**: band shaping + scaffold morphing + `anotherWay`/`simplePrompt` guarantees.
- **Shell**: render flags drive read-aloud, simplified copy, reduced choices, break nudges, visuals-first ordering.
- **Agent turns**: the access plan renders into every tutor prompt as a required presentation contract ("NEVER treat the response mode as a signal of comprehension"); the chat observation derives from real session state.

## Closing the loop (session → brain)

On completion: per-skill correctness folds into `brain_states.masteryLevels` (`brain_updated`), BKT observations treat supported answers as not-yet-known, honest mastery evidence closes the plan (independent vs supported vs barrier), and the scaffold ladder fades/restores with parent-facing explainability events. Episodic tutor memory (`remember` tool) adds parent-visible notes under consent gates. Upward progression (above-grade stretch) flows through the parent-approval loop — the brain is updated by evidence, never by model assertion.

## Tests

brain-svc `test_adaptation_profile.py` (derivation + leak audit) · engine adaptation suite (flags, floors, leak audit) · learning-svc integration (gates, brain fold, scaffold fold) · e2e `tutor-learning-brain-adaptation.e2e.spec.ts` · `observation-bridge.test.ts` (chat telemetry).

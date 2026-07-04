# Tutor Agent Contract

Every one of the 14 tutors teaches from the SAME deterministic inputs. The
LLM is a renderer inside a resolved plan — it never chooses the target, the
level, the scaffold, or whether a learner "seems" capable.

Prompt layer: `services/ai-svc/src/ai_svc/services/prompt_builder.py`.
Gate layer: `services/ai-svc/src/ai_svc/services/quality_gate.py`.
Upstream resolution: the adaptive lesson planner (`adaptive-lesson-planner.md`).

## What every tutor receives (brain context)

| Input | Source | Resolved by |
|---|---|---|
| Curriculum target (grade, standard, objective) | `adaptive_lesson_plans.target_standard` | `resolveCurriculumTarget` (server) |
| Delivery level (per subject, ≤ enrolled) | `curriculum_alignment.delivery_levels` | θ → band policy (server) |
| Access plan (13 fields) | `adaptive_lesson_plans.access_plan` | `resolveAccessLevel` (server) |
| Scaffold rung (0–3) | `brain_states.scaffold_levels` | fade engine (server) |
| Skill code (forced verbatim) | skill sequencer | prerequisite-DAG walk (server) |
| Mastery signals | evidence + BKT | measured, never asserted |
| Learner profile (modality, frustration tolerance, interests) | baseline + brain state | assessment (server) |

## The prompt contract

`_build_access_plan_block` renders "## Access Plan (required presentation
contract)" into BOTH the content-generation prompt and the tutor system
prompt. It is phrased as a contract, not a suggestion: language complexity,
reading demand, visual/audio support, chunking, choice counts, hint policy.
For assisted response modes (`aac`, `switch`, `eye_gaze`,
`partner_assisted`) the block includes:

> NEVER treat the response mode as a signal of comprehension.

The two-axis leveling instruction ("teach the grade-{target} objective,
write it at a grade-{delivery} reading level") is a structural requirement
checked by the no-bypass gate.

## The gates (deterministic, after the LLM)

1. **Readability** — real Flesch-Kincaid scoring of generated text against
   the delivery band, with corrective regeneration on failure
   (`_gate_readability`, `routes/generate.py`).
2. **Accommodation compliance** — `_gate_compliance` enforces the
   text-checkable accommodations: reduced-text/short-instruction caps,
   simple-language average word length, `choiceCount` on LESSON_SHELL JSON.
   What a text gate cannot verify is recorded as honestly unenforceable —
   never silently claimed.
3. **Skill-code fidelity** — the selected skill code must appear verbatim;
   generation cannot wander off the planned skill.
4. **Responsible-AI evaluation** — content safety evals on the generation
   path (warn-mode at some seams; see gap matrix R18).

## Coverage: 14 tutors × Pre-K→12

Skill graphs exist for every tutor domain (`@aivo/skill-graphs`), with
canonical domain aliases (e.g. "pe health" → `physical-education`,
"stem engineering" → `engineering`) in
`packages/scoring/src/delivery-level.ts`, and a coverage test asserting
every tutor domain has at least one graph and every band is walkable
(nearest-band fallback for sparse seeds).

## What the LLM can and cannot do

| | |
|---|---|
| CAN | word the explanation, choose examples/theme, respond to chat, vary tone per persona |
| CANNOT | change target grade or standard, raise/lower delivery level, add/remove scaffolds, mark mastery, reinterpret response mode as ability, exceed choice counts |

Everything in the CANNOT column is either structurally absent from its
inputs (it never sees a lever) or checked by a gate after generation.

## Known limits

- `/tutor/chat` responses pass the prompt contract but not yet a
  post-generation quality gate.
- Hint/break policy and session length are prompt-contract-only (no
  deterministic enforcement yet).
- No automated validator that generated prose stays on the target STANDARD
  (only the forced skill code); this is the top R18 remainder.

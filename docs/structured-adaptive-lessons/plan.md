# AIVO Learning — Structured Adaptive Lessons, Powered by Agentic AI

> Implementation plan • decision gates, target architecture, and highest-impact engineering milestones.
> Source: `AIVO_Adaptive_Lesson_Implementation_Plan.docx` (imported 2026-07-10). This is the verbatim
> plan content, reformatted to markdown. For how this plan maps to what already exists in this
> repository, read [00-plan-reconciliation.md](./00-plan-reconciliation.md) first.

## Executive decision

Do not scale a redesigned chat surface across all 14 tutors. First prove one instrumented lesson
runtime that preserves the learner's grade-level objective while adapting access level, modality,
pacing, scaffolds, and response mode from evidence. The UI should render that runtime, not invent
lesson behavior.

## Five gates to close before coding

| Gate | Required decision / artifact | Exit criterion |
|---|---|---|
| 1 • Learning contract | Define the non-negotiable lesson promise, state machine, supported adaptations, and what may never be changed by an agent. | Signed lesson contract; one example from objective → evidence → adaptation → mastery. |
| 2 • Canonical data model | Specify LearnerProfile, SkillState, LessonDefinition, LessonRun, Step, EvidenceRecord, AdaptationDecision, and SafetyEvent. | Versioned JSON schemas, ownership, retention rules, and migration plan approved. |
| 3 • Agent boundaries | Choose bounded agents and tools; keep navigation, persistence, policy, authorization, and safety deterministic. | ADRs show inputs/outputs, allowed tools, timeouts, fallback, and human override. |
| 4 • Evaluation system | Define offline lesson-quality rubrics, simulated learner cases, safety tests, and online product telemetry before prompt work. | Golden evaluation set and release thresholds run automatically in CI. |
| 5 • Vertical slice | Select one standards-aligned lesson that exposes the core promise end to end before scaling tutor shells. | Demo produces auditable adaptation decisions with zero mock or placeholder lesson content. |

### North-star behavior

A learner working toward a Grade 4 objective may enter through Grade 2-accessible language, audio,
visuals, worked examples, or smaller chunks. AIVO keeps the Grade 4 concept intact, measures
understanding after every meaningful step, and systematically fades support until the learner can
demonstrate the objective at the intended level.

## Target technical operating model

Architecture principle: deterministic lesson control plane, bounded AI generation, evidence-driven
adaptation, and full replayability.

| Layer | Responsibility |
|---|---|
| 1 • Lesson shell | Shared web/mobile learning stage: tutor presence, agenda, multimodal content, scratchpad, response controls, accessibility, progress, pause/resume. |
| 2 • Lesson runtime | Server-owned state machine: ORIENT → ACTIVATE → MODEL → GUIDED PRACTICE → CHECK → ADAPT/RETEACH → INDEPENDENT PRACTICE → REFLECT/EXIT. |
| 3 • Agent services | Planner proposes a lesson graph; Instruction generates bounded explanations/examples; Assessment returns structured scoring and misconceptions; Coach selects policy-approved support. |
| 4 • Policy + tools | Standards graph, adaptation rules, retrieval, calculator/diagram/speech/scratchpad tools, safety filters, authorization, rate limits, deterministic fallbacks. |
| 5 • Learning data | Stable accommodations + dynamic skill mastery + session context. Event store captures every presented step, response, score, hint, adaptation, tool call, and safety action. |
| 6 • Quality plane | Trace viewer, prompt/model registry, offline evals, cost/latency dashboards, content provenance, experiment flags, educator/admin review and override. |

### The adaptive loop

| Stage | Required runtime behavior |
|---|---|
| Observe | Answer, latency, confidence, hint use, scratch work, modality choice, repeated error, completion. |
| Interpret | Score against the objective; classify misconception; update mastery with confidence and provenance. |
| Decide | Apply explicit policy: continue, probe, change representation, reduce language load, add scaffold, reteach prerequisite, or escalate. |
| Act | Generate/retrieve the next bounded step; render it through the lesson shell; never silently alter the target objective. |
| Verify | Check transfer with a new item; fade supports; close only when evidence meets the configured mastery rule. |

### Contracts that prevent a "smart chat" regression

- Every AI response must bind to `lesson_run_id`, `objective_id`, `step_id`, `adaptation_reason`,
  `evidence_ids`, `policy_version`, model/prompt version, and provenance.
- Agents return typed objects, never UI markup or direct database writes. The runtime validates,
  authorizes, persists, and renders their proposals.
- If generation, retrieval, or scoring fails, resume from an approved deterministic lesson path;
  surface the incident without abandoning the learner in a blank chat.

## Milestone roadmap and release gates

Sequence assumes two-week sprints; team size may change duration, but not dependency order. Safety,
evaluation, and observability begin in Milestone 0 and continue throughout.

| Milestone | Outcome | Engineering scope | Release gate |
|---|---|---|---|
| M0 • Sprint 0 | Discovery + contracts | Inventory all 14 tutors, lesson/content sources, mock paths, APIs, events, mobile parity, assessment and profile data. Produce ADRs, schemas, threat model, evaluation rubric, and vertical-slice spec. | Pre-code gates 1–5 approved. |
| M1 • Sprints 1–2 | Lesson runtime foundation | Implement lesson graph/state machine, typed contracts, run persistence, resume/idempotency, event stream, deterministic fallback, feature flags, and trace viewer. | Scripted lesson completes, resumes, replays, and fails safely without an LLM. |
| M2 • Sprints 2–3 | Learner + adaptation engine | Unify accommodations, access level, skill mastery, misconceptions, evidence confidence, and policy rules. Separate grade-level objective from access supports. | Same objective produces explainable paths for representative learner profiles. |
| M3 • Sprints 3–4 | Bounded agent orchestration | Add planner/instruction/assessment/coach services, structured outputs, retrieval grounding, tool permissions, caching, budgets, timeouts, model routing, and fallback. | All agent actions validate, trace, reproduce, and pass golden evals. |
| M4 • Sprints 4–5 | Shared lesson shell | Build a reusable web/mobile shell with agenda, tutor narration, content canvas, checks, multimodal responses, scratchpad, accessibility, progress, pause/resume, and recovery states. | Shell renders runtime states; no tutor-specific chat-only implementation. |
| M5 • Sprints 5–6 | Production vertical slice | Deliver one Grade 4 ELA informational-text lesson accessible initially near Grade 2, then scaffold toward Grade 4 independent evidence. Add educator replay and override. | No stubs; learner completes end to end; decisions are evidence-linked. |
| M6 • Sprints 6–8 | Scale by capability family | Templatize tutor personas separately from pedagogy. Roll out ELA, math, science, SEL/homework variants; add subject tools and content-authoring workflow. | Parity matrix passes for each tutor and both platforms. |
| M7 • Sprints 8+ | Controlled production rollout | Shadow runs, internal dogfood, small cohorts, educator review, A/B flags, SLOs, incident playbooks, cost controls, drift monitoring, and staged expansion. | Quality, safety, reliability, latency, and learning-evidence thresholds hold. |

### Definition of done for the first vertical slice

Production-quality proof: one learner can launch from the tutor card, receive a contextual lesson
opening, move through explicit phases, answer by supported modalities, use scratch work, receive
evidence-based scaffolds, recover from service failure, pause/resume across devices, complete an
exit check, and generate a replayable educator summary. Every click works; every state has real
data; no MOCK, TODO, placeholder, or "coming soon" path is reachable.

### Immediate 10-day engineering agenda

- **Days 1–3:** map current tutor journeys, mock/stub content, assessment/profile data, APIs, and telemetry.
- **Days 4–6:** run the learning-contract and schema workshop; write ADRs and threat model.
- **Days 7–8:** build the golden evaluation set and simulator cases.
- **Days 9–10:** finalize the vertical-slice backlog, dependency map, ownership, release gates, and demo script.

Coding begins only after the five pre-code gates are signed.

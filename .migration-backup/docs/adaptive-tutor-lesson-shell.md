# Adaptive Tutor Lesson Shell — Architecture Overview

Architecture of the structured-lesson runtime that replaced the chat-only tutor stage: one shared engine, two backends, fourteen tutor shells, homework as a mode.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Doc set: [tutor-registry](./tutor-registry.md) · [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md) · [lesson-selection-composition](./lesson-selection-composition.md) · [tutor-session-state-machine](./tutor-session-state-machine.md) · [homework-tutor-flow](./homework-tutor-flow.md) · [tutor-entitlement-usage](./tutor-entitlement-usage.md) · [adaptive-lesson-api](./adaptive-lesson-api.md) · [lesson-script-schema](./lesson-script-schema.md) · [tutor-qa-checklist](./tutor-qa-checklist.md)
> Design source of truth: design handoff `design_handoff_lesson_shell/specs/00–05`.

## Why this exists (the chat-only root cause)

Tapping a tutor at `/learner/stage/[tutorId]` used to produce a generic chat screen because of a **pipeline shape problem, not a missing pipeline**: the stage client started sessions with no topic, `POST /api/learning/sessions` did no lesson selection (topic fell back to `Introduction to ${subject}`), the stageplan builder wrapped AI prose in generic beats with hardcoded prompts ("Say or tap what stood out to you"), and the renderer supported only chat-ish inputs. Everything around that hole — entitlement gates, weekly usage ledger, brain context fetch, mastery/gradebook/BKT/engagement rollups, parent co-view — was real and battle-tested. The fix replaces the *content shape* (generic beats → structured adaptive lesson scripts) and the *renderer* (chat screen → lesson shell) while reusing the surrounding pipeline. Full analysis: [adaptive-tutor-lesson-shell-gap-audit.md](./adaptive-tutor-lesson-shell-gap-audit.md); Python-scope decision: [python-learning-runtime-gap-audit.md](./python-learning-runtime-gap-audit.md).

## The engine package: `@aivo/lesson-shell`

`packages/lesson-shell` is a pure-TypeScript engine (deps: `zod` + `@aivo/billing-entitlements` only). It contains **all pedagogy logic** so both backends behave identically:

| Module | Responsibility | Doc |
|---|---|---|
| `src/types.ts` | `Lesson`/`Step` Zod schema, `RenderProfile`, `LessonShellState`, API contracts (`PrepareLessonResponse`, `AnswerResponse`, event types, `SessionSummary`) | [lesson-script-schema](./lesson-script-schema.md), [adaptive-lesson-api](./adaptive-lesson-api.md) |
| `src/registry.ts` | 14-tutor shell registry + homework mode + deterministic homework subject detection | [tutor-registry](./tutor-registry.md) |
| `src/adaptation.ts` | Deterministic `TutorAdaptationProfile` derivation (the brain-svc model's fallback) | [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md) |
| `src/select.ts` / `src/compose.ts` | Selector v1 (band matching, no-immediate-repeat) and composer v1 (band shaping, schema re-validation) | [lesson-selection-composition](./lesson-selection-composition.md) |
| `src/score.ts` | Server-side scoring ladder, gentle/unscored tutor modes, "I'm stuck" support ladder | [tutor-session-state-machine](./tutor-session-state-machine.md) |
| `src/machine.ts` | Durable shell state machine: idempotent answers, pause-aware clock, 7-day resume | [tutor-session-state-machine](./tutor-session-state-machine.md) |
| `src/summary.ts` | `buildSessionSummary` — one payload, five adult audiences (specs/05 §1) | [adaptive-lesson-api](./adaptive-lesson-api.md) |
| `src/templates/` | Versioned lesson-template store: ≥1 full six-stage script per tutor + the homework template | [lesson-script-schema](./lesson-script-schema.md) |

Design rule (specs/03 §1): **the shell is a renderer for lesson scripts; the client never invents pedagogy.** Every payload is learner-safe by construction — no diagnoses, IEP labels, or internal levels; accommodation state travels only as boolean render flags.

## The six-stage lesson model

Every lesson script follows the fixed roadmap order (`LESSON_STAGES` in `types.ts`):

| # | Stage | Roadmap label | Typical step kinds |
|---|---|---|---|
| A | `ready` | Get ready | `welcome` (`intake` in homework mode), `checkin`, warm-up `mcq` |
| B | `learn` | Learn | `teach` (chunked mini-lesson, vocab, visual first) |
| C | `guided` | Try together | `guided` (tutor models, learner completes) |
| D | `practice` | Practice | `mcq`, `speak`, `order` — adaptive items |
| E | `show` | Show what you know | `mcq`/`speak` with `isCheck: true` (and `noHintPenalty`) |
| F | `reflect` | Reflect | `reflect`, `exit` (exit ticket + confidence) |

Schema invariants enforce that a lesson is never a bare chat: it must open with `welcome`/`intake`, include a `reflect`-stage step, and carry at least one scored activity ([lesson-script-schema](./lesson-script-schema.md) §Validation). The template audit additionally requires all six stages, in monotonic order, for every template.

## Runtime topology

```
apps/web /learner/stage/[tutorId]  (LessonShellClient → useLessonSession hook)
apps/web /learner/homework         (HomeworkIntakeClient)
        │
        │  apps/web/src/lib/api/lesson-shell.ts — dual transport (F-10 "real local fallback")
        │
        ├──[1] POST /api/bff/learning/api/learning/lesson-shell/*  ──►  services/learning-svc
        │       (production topology)                                   src/routes/lesson-shell.ts
        │                                                                │  gates: requireLearnerAccess,
        │                                                                │  resolveSessionAccess, usage ledger,
        │                                                                │  brain_states, learner_profiles
        │                                                                ├──► brain-svc (Python)
        │                                                                │    GET /api/brain/{id}/tutor-adaptation/{slug}
        │                                                                │    (3s timeout → deterministic fallback)
        │                                                                └──► @aivo/lesson-shell ENGINE
        │
        └──[2] /api/lesson-shell/*  (in-process Next.js route handlers)
                apps/web/src/server/services/lesson-shell/store.ts
                same gate chain against web-local PGlite stores
                └──► the SAME @aivo/lesson-shell ENGINE (never a fixture)
```

The client tries the learning-svc path first and falls back to the in-process routes only on setup-degrade codes (`SERVICE_UNCONFIGURED`, `SERVICE_UNREACHABLE`, `SVC_502/503`) — see `apps/web/src/lib/api/lesson-shell.ts`. The in-process mirror exists so the default service-less topology, local dev, and the black-box e2e suite exercise the full loop with real scoring and real persistence. Route-by-route contract: [adaptive-lesson-api](./adaptive-lesson-api.md).

Persistence (service path): the lesson script + durable shell state live in `lesson_sessions.session_data.lessonShell` (no schema change to session rows); migration `packages/db/drizzle/0148_lesson_shell.sql` adds `lesson_shell_events` (append-only event log, retry-safe by `(lesson_session_id, client_event_id)`) and `lesson_session_summaries` (exactly one summary per completed session). The web-local mirror uses `web_lesson_shell_sessions` (migration `apps/web/src/server/db/migrations/0036_lesson_shell.sql`).

## How the 14 tutors + homework mode map to shells

Tutor **identity** is owned by `@aivo/billing-entitlements` (`TUTOR_CATALOG`, `TutorKey`); the shell registry (`packages/lesson-shell/src/registry.ts`) is keyed by the same keys and adds pedagogy/presentation metadata: shell archetype (Nova = "Math workspace", Echo = "Voice room", …), allowed activity kinds, scoring mode (`graded` / `gentle` / `unscored_reflective`), meter label, and a docs-facing "brain use" line. **Homework is a mode, not a 15th tutor**: `/learner/homework` intake detects the subject (chip → keyword → Compass fallback, deterministic) and opens the *subject tutor's* shell in homework mode with guardrails on. Full table and rules: [tutor-registry](./tutor-registry.md) and [homework-tutor-flow](./homework-tutor-flow.md).

## Adding a new tutor

1. **Identity first**: add the tutor to `TUTOR_CATALOG` in `packages/billing-entitlements/src/tutors.ts` (key, SKU, display name, domain) and map its subject(s) in `subjects.ts`. This is the single identity list — do not create another.
2. **Shell entry**: add a `TutorShellDefinition` to `TUTOR_SHELLS` in `packages/lesson-shell/src/registry.ts` (colors mirror `packages/brand` tutor tokens; choose archetype + scoring mode).
3. **Template(s)**: author at least one full six-stage script in `packages/lesson-shell/src/templates/<slug>.ts` and register it in `templates/index.ts`.
4. **Python mirror**: add the slug → subject entry to `TUTOR_SUBJECTS` in `services/brain-svc/src/brain_svc/services/adaptation_profile.py`.
5. **Let the alignment tests fail you forward**: `packages/lesson-shell/tests/engine.test.ts` asserts registry ↔ `TUTOR_CATALOG` alignment (exactly the canonical keys, matching display names); `tests/templates.test.ts` asserts every tutor has ≥1 schema-valid, six-stage, leak-audited template. The learning-svc integration test asserts the registry endpoint returns all 14.

## Not in this pass

- **Mobile (Expo) shell port** — mobile keeps the legacy beat runner against the still-supported legacy endpoints.
- **LLM-generated lesson scripts** — composition v1 is deterministic from authored templates; the composer contract is versioned so a model-backed composer can slot in later ([lesson-selection-composition](./lesson-selection-composition.md) §LLM composer).
- **Photo/OCR homework intake in the new flow** — homework detection v1 is chips/keywords; upload+OCR stays on the legacy assignment path ([homework-tutor-flow](./homework-tutor-flow.md)).

## Testing locally / on staging

```bash
# 1. Engine unit tests (pure, no DB): schema, registry alignment, adaptation
#    leak audit, selection/composition, scoring ladder, state machine, templates.
pnpm --filter @aivo/lesson-shell test

# 2. learning-svc runtime integration tests (DB-backed; SKIPPED unless
#    DATABASE_URL is set — CI runs them in the DB-backed job). Covers the full
#    gate chain, explicit prepare states, ladder, resume, weekly-limit,
#    homework intake, registry endpoint.
cd services/learning-svc
DATABASE_URL=postgres://… pnpm test          # runs tsx --test tests/*.test.ts
#   (the shell suite is tests/lesson-shell.test.ts)

# 3. brain-svc adaptation model (pure derivation + leak audit)
cd services/brain-svc && pytest tests/test_adaptation_profile.py

# 4. Black-box e2e (HTTP against apps/web, in-process topology — boots
#    `next dev`, auto-migrates + seeds; exercises the /api/lesson-shell/*
#    mirrors through the same engine):
cd e2e && npm install && npx playwright test
```

Manual QA walkthrough mapped to the design handoff's acceptance criteria: [tutor-qa-checklist](./tutor-qa-checklist.md).

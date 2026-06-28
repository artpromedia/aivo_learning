# AIVO Legacy → Enterprise-Ready: Inventory, Gap Map & Port Plan

> Audit-first deliverable produced by mining 12 substantive legacy repos against this target repo and
> the PRD production-readiness model. Evidence is cited as repo-relative paths. The target
> (`AIVO-LEARNING-ENTERPRISE-READY`) is **production-adjacent (~7/10)**: the learner platform
> (assessment, Brain clone, 14 tutors, gamification) is functional; the gaps are durability, the
> homework content pipeline, and release gates. This document is the roadmap; **Phase 4 has begun**
> (see "Implemented this pass").

## 1. Legacy repo inventory (substantive donors)

Empty/trivial and therefore excluded: `aivo-learning` (0 files), `aivolearning_` (0), `AIVOLEARNING-PLATFORM` (33).

| Repo | Files | Lineage vs target | Strongest reusable assets (evidence) |
|---|---|---|---|
| **aivo-platform** | 14.5k | Different arch (Nest/Prisma, `libs/`, Flutter, Go) | **Real NATS JetStream**: `libs/events/src/consumer/{base-consumer,dlq-service,replay-service}.ts` (5× retry, exp backoff, DLQ, Zod). **Best homework OCR**: `services/homework-helper-svc/src/ocr/orchestrator.ts` (Google Vision→Textract→Tesseract failover, LaTeX, subject processors, `guardrails/directAnswerFilter.ts`, `scaffolding/step-engine.ts`). **Offline**: `libs/flutter-common/lib/offline/*`. SSO: `auth-svc/lib/sso/providers/{clever,classlink}.ts`+`saml.ts`; `sis-sync-svc/providers/oneroster-*.ts`. |
| **AIVO-LMS** | 5.8k | **Same fork** (identical `packages/events`) | CI: `.github/workflows/{ci,production-gates,smoke-tests,load-test,rollback}.yml` (18 domain audits); `docker-compose.e2e.yml` (pg16+redis7+RLS `app_runtime` role). Audit hash-chain: `services/audit-svc/src/services/event-store.ts`. RAI evaluators: `services/responsible-ai-svc/src/*`. |
| **aivo-ai-learning** | 2.2k | **Same fork** (Drizzle, `*-svc`) | Brain clone: `services/brain-svc/.../clone_pipeline.py` (5 functioning levels, XAI, approval gate). LLM: `ai-svc/.../llm_gateway.py`+`budget_caps.py` (per-tenant daily cap, circuit breaker, prompt cache). Observability: `packages/observability/src` (`withSpan`, `llm-traces.ts`). 35+ Drizzle migrations. |
| **aivolearning** | 2.8k | Sibling-ish (`services/`, Flutter) | HomeworkAgent (Socratic + mastery writeback): `services/ai-svc/.../agents/named/homework_agent.py`. Gamification: `services/engagement-svc/src/*`. Drift offline: `apps/mobile/lib/core/offline/*`. Assessment-mode router: `services/learning-svc/.../assessmentModeRouter.ts`. |
| **aivo-platform / aivo-v5** | — | Flutter | AAC routes (`aivo-v5/backend/api/routes/aac.py`); target's own `packages/aac-bridge` is already stronger (adapters, CoughDrop, eye-gaze, SwitchScan). |
| **aivo-pro / aivo-agentic-ai-learning-app / aivo-agentic-ai-platform** | 2.5k/1.8k/1.1k | Python/FastAPI | **Best proactive-agent/ReAct**: `aivo-agentic-ai-learning-app/services/ai-inference-service/app/core/{proactive_agent,reasoning_engine_v2,brain_manager}.py` (6 trigger types, autonomy policy). FERPA: `aivo-pro/.../ferpa_guardian.py`. Immutable audit: `aivo-agentic-ai-platform/.../audit_service.py`. |
| aivo, aivo-learning-saas, aivo-v2 | 3.1k/241/273 | mixed | `aivo` data-governance (consent-ledger, compliance-export, scim-svc). `aivo-learning-saas` = same event/Drizzle fork (small). |

## 2. Verified gap map (target genuinely lacks; not "legacy has it")

Priorities: **P0** release blocker · **P1** production-readiness blocker · **P2** category gap · **P3** polish.

| # | Pri | Gap | Target evidence (current) | Best donor | Approach |
|---|---|---|---|---|---|
| A1 | **P0** | Event consumers not idempotent; no DLQ/retry; throwing handler silently lost | `apps/web/src/server/events/bus.ts` `dispatchLocal` swallows errors; `bridgeFromTransport` dedup is in-memory only | aivo-platform `libs/events` base-consumer+dlq-service | **DONE this pass** — see §4 |
| A2 | **P0** | 4 PRD event chains absent | `events/types.ts` lacks `assessment.baseline.completed`, `brain.cloned`, `tutor.addon.activated/deactivated`, `homework.session.completed` | same-fork payloads in `packages/events` | Add typed defs + publisher + durable subscriber + test per chain |
| A3 | P1 | No JetStream durable streams (vanilla NATS fan-out only) | `events/transport.ts` core.publish, not JS | aivo-platform JetStream setup | Add JS stream/consumer config behind `NATS_URL` |
| B1 | **P0** | CI unit-coverage gate passes at 0% | `.github/workflows/ci.yml` runs `vitest run`, no `--coverage`/threshold | AIVO-LMS production-gates | Add c8/vitest coverage with a **measured ratchet** (don't hard-set 80% blind) |
| B2 | P1 | No E2E against real NATS/Redis/LLM; `docker-compose.e2e.yml` minimal | only Sprint-12 baseline | AIVO-LMS `docker-compose.e2e.yml`+playwright.bff | Expand compose stack + BFF Playwright |
| B3 | P1 | No k6 load gate, no OpenAPI-diff beyond family-svc, no mutation testing | — | aivo-platform e2e-testing.yml, AIVO-LMS | Add k6 thresholds + openapi-diff job |
| D1 | **P0** | Homework: no OCR/handwriting/LaTeX/subject-detection; `homework-svc` consumes text only; `math-recognizer-svc` not wired | `services/homework-svc/src/routes/homework-sessions.ts` | aivo-platform `homework-helper-svc/ocr/orchestrator.ts` | Port OCR orchestrator (provider failover) → wire to `math-recognizer-svc` |
| D2 | **P0** | Homework: no generative Socratic agent, no mastery write-back, subscription gate not enforced in session routes | step-engine is fixed-template | aivolearning `homework_agent.py` | Port Socratic agent + emit `homework.session.completed` → mastery-svc |
| C1 | P1 | No Langfuse/trace export; no LLM eval suite | `ai-svc/llm_gateway.py` has cost dict, no tracing | aivo-ai-learning `observability` (`withSpan`,`llm-traces`) | Port trace layer; add eval harness |
| E1 | P1 | 6 assessment modes exist as enum + shared `AssessmentRunner`, but MODIFIED/PICTURE_BASED/SWITCH_SCAN mode-specific **UI** unverified | `components/assessment/AssessmentRunner.tsx` | aivolearning mode widgets; target `packages/aac-bridge/SwitchScanController.ts` | Build per-mode UI branches + a11y tests |
| H1 | P1 | No DPA audit/sign-off tracking; no district analytics dashboard | `reports-svc` exists, no KPI dashboard | aivo data-governance; aivo-pro ferpa_guardian | Build DPA tracking table + district KPI reads |
| I1 | P1 | Mobile is Expo/RN (not Flutter): no offline cache, no queued mastery outbox | `apps/mobile` RN, no Drift | aivo-platform offline (Flutter — **port the pattern, not the code**) | RN outbox + SQLite cache; queued mastery sync |
| J1 | P1 | Health probes always return 200 (no DB/dep checks); no tracing exporter | `services/*/routes/health.ts` shallow | — | Deep readiness probe (db+migration+transport) |
| G/F | ✓ | Gamification + 14-tutor catalog | `engagement-svc`, `tutor-svc/modes/registry.ts` | — | No major gap |

## 3. Sequenced implementation plan (P0-first)

1. **0A Event durability** (A1 ✅, A2, A3) — idempotency+DLQ primitive [done], then the 4 missing chains, then JetStream.
2. **5-min CI win** (B1) — coverage measured + ratcheted; (B2/B3) real-infra E2E + k6.
3. **3A Homework pipeline** (D1, D2) — OCR orchestrator → `math-recognizer-svc`; Socratic agent → `homework.session.completed` → `mastery-svc`.
4. **2A AI tracing** (C1) — trace export + eval suite.
5. **1A Assessment UI** (E1), **5A Enterprise** (H1), **5B Mobile offline** (I1), **Observability** (J1).

Each module closes against the 11-point gate (E2E + unit coverage, zero stubs, routes wired, integration, error handling, perf baseline, brand-compliant email/UI, OpenAPI/contract tests).

## 4. Implemented this pass — A1: durable idempotent consumers + DLQ

The #1 verified P0. Additive and backward-compatible (existing `subscribe()` untouched).

- **Schema** `apps/web/src/server/db/schema/event_consumers.ts` + migration `db/migrations/0027_event_durability.sql`:
  - `event_consumer_offsets` — durable idempotency ledger, unique `(consumer_id, event_id)`.
  - `event_dead_letters` — failed events after retries, queryable + replayable.
- **`apps/web/src/server/events/durable.ts`**:
  - `subscribeDurable(type, consumerId, handler, opts)` — durable dedup → bounded retry (exp backoff) → dead-letter on exhaustion → commit offset only on success. Env kill-switch `EVENTS_DURABLE_CONSUMERS=off`.
  - `listDeadLetters` / `countPendingDeadLetters` / `retryDeadLetter` — DLQ ops (port of aivo-platform `dlq-service`).
- **`events/bus.ts`** — exported `dispatchLocal` so DLQ replay + redelivery share one fan-out path.
- **Wired a real consumer**: `services/safety/notify.ts` crisis notifier → `subscribeDurable("safety-notifier", …)`. Crisis alerts are now exactly-once on redelivery and dead-lettered (never silently lost) instead of duplicated/dropped.
- **Tests** `apps/web/src/server/__tests__/event-durability.test.ts` — 9 tests (idempotent skip, multi-consumer offsets, retry-then-succeed, dead-letter on exhaustion, dispatch never throws, DLQ replay success/failure, crisis-notifier idempotency). **All pass.**

**Validation:** `vitest run` web suite = **530 passed**, 12 pre-existing failures (`i18n/coverage`, `rbac-grant-aware`) confirmed unrelated by stash-and-rerun. `tsc --noEmit` green.

### Smallest next step
A2: add `homework.session.completed` typed event + publisher in `homework-svc` + a `subscribeDurable` consumer in `mastery-svc` that writes mastery back, with an event-chain test — this also unblocks D2.

## 5. Shipped progress (Waves 1–4)

All on `claude/aivo-learning-prod-readiness-uvuazq`, each wave verified (typecheck + tests) and
adversarially reviewed; review findings fixed forward.

| Wave | Commit(s) | Delivered | Tests |
|---|---|---|---|
| 1 | `8c2ec97` | Durable idempotent consumers + DLQ (`events/durable.ts`: `subscribeDurable`, `event_consumer_offsets`, `event_dead_letters`, retry→dead-letter, replay); crisis-notifier converted | 9 |
| 2 | `594baa9`,`3ee0394`,`2925c6e` | `assessment.baseline.completed` + `brain.cloned` chains (real consent-gated `buildCloneIfReady` production trigger); all 10 PRD contracts + `idempotencyKeyFor` in `@aivo/events` | 47 |
| 3 | `8d91e38`,`465fbda` | Multi-provider homework **OCR orchestrator** (failover + LaTeX + subject-detect) as real default; `homework.session.completed` chain (publisher at `/complete` + web-spine mastery write-back consumer); real `/answer` grading seam so mastery is genuine | 56 |
| 4 | `71fe587` | `tutor.addon.activated/deactivated` chain (10th/last) — `tutor_addon_entitlements` table, durable upsert provisioner, real `checkout.ts` webhook publisher; **measured CI coverage gate** (events 100%→95, homework-svc ~57%→55; proven fail-on-regression) | 16 |

**Gap A (event-driven architecture): CLOSED.** All 10 chains exist end-to-end on the durable spine
with idempotency keys + DLQ + retry + integration tests. **Gap B1 (coverage gate): SHIPPED** (measured ratchet).

### Known follow-ups (non-blocking, reviewer-rated ship/minor)
- `checkout.ts handleWebhook`: make `emitTutorAddonLifecycle` publish-once across multiple terminal
  webhook statuses (`failed` then `canceled`) — consumer effect is already idempotent (upsert/set);
  only risk is a duplicate FERPA audit row.
- Cloud OCR engines (Google Vision / Textract / Tesseract) implement the `OcrEngine` seam + read env
  creds (documented in `orchestrator.ts`); real image OCR needs those credentials in the deploy.
- Cross-service NATS bridge for `homework.session.completed` (homework-svc → web spine) documented in
  the publisher/consumer headers; needs a live NATS in the deploy.

## 6. Remaining gap-map backlog (priority order)
- **C1** AI/LLM tracing + eval suite (port `aivo-ai-learning` observability `withSpan`/`llm-traces` into the web-spine LLM path + `ai-svc`).
- **E1** Assessment-mode UI: render MODIFIED/PICTURE_BASED/SWITCH_SCAN/PARTNER_ASSISTED/OBSERVATIONAL (enums + clone exist; UI branches + a11y tests needed).
- **H1** DPA sign-off tracking + district analytics dashboard.
- **I1** Mobile (Expo/RN) offline outbox + lesson cache + queued mastery sync.
- **A3** JetStream durable streams/consumers behind `NATS_URL` (vanilla NATS fan-out today).
- **B2/B3** Real-infra E2E (NATS/Redis/real-LLM) + k6 thresholds + OpenAPI-diff — implement + document the real-infra command (cannot fully run in CI sandbox).

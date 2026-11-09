# AIVO Production-Readiness Report — Legacy Port Program (Phase 6)

Branch: `claude/aivo-learning-prod-readiness-uvuazq` · 13 feature/fix commits (+1 docs) · 65 files,
+7,213/−66 · 3 migrations (0027–0029) · ~190 new/changed tests, all green.

This closes out the gap-map in `legacy-port-gap-map.md`. Work was done in verified waves: each wave
implemented against the durable event spine, was typechecked + tested on in-memory PGlite, adversarially
reviewed, and every review finding was fixed-forward before the next wave.

## 1. Executive verdict

**Ready behind flags for the backend platform core; frontend/mobile/real-infra items remain.**

The PRD's centerpiece — gap A (event-driven architecture) — is **fully closed**: idempotency, retry,
and dead-lettering are in place, and all 10 canonical event chains exist as typed contracts, with the
4 previously-missing chains implemented end-to-end (publisher at a real seam → durable consumer with a
real side-effect → test proving exactly-once on redelivery). Gaps B1 (CI coverage gate), C (AI/LLM
observability + quality), D (homework OCR→mastery), and H1 (enterprise DPA + district analytics) are
implemented and tested. The remaining items (E1 assessment-mode UI, I1 mobile offline, A3 JetStream,
B2/B3 real-infra E2E/k6) require a browser/Flutter/live-infra environment to build and verify honestly
and are scoped in §4 with their next step.

## 2. Implemented changes

| Wave | Commit | Area | Migrations | Events | Tests |
|---|---|---|---|---|---|
| 1 | `8c2ec97` | Durable idempotent consumers + DLQ (`events/durable.ts`); crisis-notifier converted | `0027` | — | 9 |
| 2 | `594baa9`,`3ee0394`,`2925c6e` | `assessment.baseline.completed` + `brain.cloned` chains; full 10-chain `@aivo/events` contracts + `idempotencyKeyFor`; consent-gated clone-build trigger | — | +5 chains | 40+ |
| 3 | `8d91e38`,`465fbda` | Multi-provider homework OCR orchestrator (LaTeX + subject-detect, failover) wired as default; `homework.session.completed` chain + real `/answer` grading seam → mastery write-back | — | `homework.session.completed` | 75 |
| 4 | `71fe587` | `tutor.addon.activated/deactivated` chain (entitlement provisioning); measured CI unit-coverage gate | `0028` | `tutor.addon.*` | + |
| 5 | `9f36876`,`5a18dfa` | LLM tracing (OTel JSON, no PII) + real token/cost capture + per-tenant daily budget cap; deterministic content-quality eval; adapter billed at $0 | — | — | 21+15 |
| 6 | `a15ff90`,`622b3a6`,`887c1b9` | DPA sign-off tracking (state-guarded) + district analytics aggregation; content-quality gate wired into tutor generation + `content.quality.failed` | `0029` | `content.quality.failed` | 26 |

**New event subjects on the spine:** `assessment.baseline.completed`, `brain.cloned`,
`homework.session.completed`, `tutor.addon.activated`, `tutor.addon.deactivated`, `content.quality.failed`.

**Durability primitive (every new consumer uses it):** `event_consumer_offsets` (idempotency ledger,
unique `(consumer_id,event_id)`) + `event_dead_letters` (replayable DLQ) + `subscribeDurable()` with
bounded exponential-backoff retry. Kill-switch `EVENTS_DURABLE_CONSUMERS=off`.

## 3. Legacy features ported (source → target)

| Donor (legacy) | Ported into target | Adaptation |
|---|---|---|
| `aivo-platform/libs/events` base-consumer + dlq-service | `apps/web/src/server/events/durable.ts` + 2 tables | Re-expressed in Drizzle/PGlite; app-level idempotency/DLQ (transport-agnostic) |
| `aivo-platform/homework-helper-svc/ocr/orchestrator.ts` | `services/homework-svc/src/services/ocr/{orchestrator,latex,subject-detect}.ts` | Adapted to existing `HomeworkOcrProvider` seam; provider failover by capability; cloud engines via env |
| `aivolearning` HomeworkAgent mastery write-back | `homework.session.completed` consumer in web spine | Per-skill `MASTERY_UPDATED` → existing `progressSync` |
| `aivo-ai-learning` `llm_gateway.py` + `budget_caps.py` | `brain/llmTrace.ts` + `brain/llmBudget.ts` | Per-tenant daily cap, real Anthropic usage capture, cost table |
| `aivo-ai-learning` `quality_gate.py` + `responsible-ai-svc` evaluators | `brain/contentQuality.ts` + `contentQualityGate.ts` | Deterministic TS scorer + eval harness + generation gate |
| `aivo-ai-learning` brain `clone_pipeline.py` (intent) | `services/brain/cloneEvents.ts` `createBrainClone` | Consent-gated instantiation → `brain.cloned` |
| `aivo`/`aivo-pro` data-governance + ferpa_guardian | `services/compliance/dpa.ts` + `services/analytics/district.ts` | DPA sign-off evidence trail; tenant-scoped district KPIs |

## 4. Remaining gaps (priority · estimate · next step)

| # | Pri | Gap | Why not done here | Smallest next step |
|---|---|---|---|---|
| E1 | P1 | Assessment-mode UI for MODIFIED/PICTURE_BASED/SWITCH_SCAN/PARTNER_ASSISTED/OBSERVATIONAL (enums + `AssessmentRunner` exist; per-mode rendering unverified) | React/jsdom + axe component-test harness not exercised in this sandbox | Add per-mode branch in `AssessmentRunner.tsx` driving the existing `packages/aac-bridge/SwitchScanController`; RTL + axe test per mode. ~3–4d |
| I1 | P1 | Mobile offline outbox (Expo/RN, not Flutter): no lesson cache / queued mastery sync | RN runtime + device test harness needed to verify | RN SQLite (op-sqlite) outbox table + a sync queue that replays `MASTERY_UPDATED`/session events on reconnect; jest-expo test. ~4–5d |
| A3 | P2 | JetStream durable streams (vanilla NATS fan-out today) | Needs a live NATS server to verify; **largely covered** by Wave-1 app-level idempotency+DLQ | Add JS stream/durable-consumer config in `events/transport.ts` behind `NATS_URL`; verify against a NATS container in CI. ~2d |
| B2/B3 | P1 | E2E against real NATS/Redis/LLM; k6 load thresholds; OpenAPI-diff beyond family-svc | Requires docker-compose stack + cloud LLM creds, unavailable here | Expand `docker-compose.e2e.yml` (NATS+Redis+pg), Playwright BFF flow per chain, k6 smoke with p95 thresholds, run in CI. ~3–4d |
| D1+ | P2 | Real cloud OCR engines (Vision/Textract/Tesseract) behind the orchestrator seam | Needs cloud credentials | Implement `OcrEngine` adapters reading `GOOGLE_VISION_API_KEY` / `AWS_*` / `TESSDATA_PREFIX`, register on the orchestrator. Seam + env contract already in `orchestrator.ts`. ~2d |
| J1 | P3 | Deep readiness probes on the `services/*` microservices (web `/api/health` already checks DB) | Lower value; per-service harness | Add DB/dep checks to `services/*/routes/health.ts`. ~1d |

## 5. Module-gate status (11-point)

| Gate | Status | Notes |
|---|---|---|
| 95% E2E module coverage (real services) | ⚠️ partial | App-level integration tests on PGlite green; real-infra E2E = B2/B3 (documented) |
| 80% unit coverage (c8/Vitest, pytest-cov) | ⚠️ in progress | Measured ratchet gate added (Wave 4); raise floors as coverage grows |
| Zero stubs | ✅ | Every consumer performs a real, idempotent DB effect; reviews enforced this (3 fix-forwards) |
| All routes wired | ✅ | Publishers fire at real seams (baseline route, clone-create, `/complete`, billing webhook); reviews caught + fixed 2 orphan/realness gaps |
| Cross-module integration | ✅ | baseline→clone, homework→mastery→progressSync, tutor-addon→entitlement |
| Error handling complete | ✅ | Best-effort publish/trace, bounded retry → DLQ, budget `BudgetExceeded` propagation |
| Performance baseline | ❌ | k6 = B3 (documented) |
| Email templates brand-compliant | n/a this scope | Crisis notifier delivery seam unchanged |
| UI/UX brand-compliant | ⚠️ | E1 (assessment UI) outstanding |
| OpenAPI/contract tests | ⚠️ | family-svc OpenAPI ratchet exists; broaden = B3 |
| Observability | ✅ | OTel-style LLM traces, per-model/cost metrics on `/api/health`, FERPA audit on every child-record action |

## 6. Commands run (all green)

```
pnpm install --filter @aivo/web...                    # deps (web + workspace)
cd apps/web && node_modules/.bin/tsc --noEmit          # typecheck — clean
cd apps/web && node_modules/.bin/vitest run            # web suite (530+ passing; 12 PRE-EXISTING
                                                       #   i18n/rbac failures, proven unrelated by stash)
cd services/homework-svc && node_modules/.bin/vitest run   # 7 files / 56 tests
cd packages/events && vitest run                       # event contracts
# migrations 0027–0029 apply via createTestDb on every web test run
```

## 7. Risks & rollback

- **Additive + flagged.** The durable layer is opt-in (`subscribeDurable`); existing `subscribe()`
  consumers are untouched. New chains publish best-effort and never block their request path. Kill
  switch `EVENTS_DURABLE_CONSUMERS=off` degrades to plain handlers.
- **Migrations 0027–0029** are additive (new tables only) — expand-only, safe to roll forward; rollback
  = drop the three tables (no column drops/renames on existing tables).
- **Budget cap** defaults to $50/tenant/day; mis-set caps are validated and fall back to the default
  rather than blocking generation. The deterministic fallback always runs at $0 even over cap.
- **Cost table** (`COST_PER_1K`) values are deploy-tunable; verify against current Anthropic pricing
  before relying on the ledger for billing.
- **Per-instance state**: the budget ledger and in-memory dedup are per-replica; multi-replica
  deployments should back them with Redis (documented seam) — until then the durable DB offset is the
  cross-replica idempotency guarantee, which is the important one.

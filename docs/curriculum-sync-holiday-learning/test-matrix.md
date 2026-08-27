# Curriculum Sync + Holiday Learning — test matrix

Every row is an executable suite in this repository; commands are exactly
what CI (or a laptop with `DATABASE_URL` pointing at a migrated Postgres)
runs. Real-database suites skip without `DATABASE_URL` — they are NOT
mocked.

## Resolver + planner (WS1/2)

| What | Suite | Run |
|---|---|---|
| Tenant isolation, scope membership, source eligibility (revoked/disputed/unverified), teacher relationship, effective windows, timezone boundary, store failure → typed state, grade applicability, homeschool isolation | `services/brain-svc/tests/test_curriculum_resolver_hardening.py` (28) | `cd services/brain-svc && . .venv/bin/activate && python -m pytest tests -q` |
| Never-lower + canonical-target preservation | `packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts` + curriculum-target tests | `pnpm --filter @aivo/pedagogy test` |

## Publication (WS5) — scenarios E, F, G, H

| What | Suite |
|---|---|
| Concurrency race (two live publishes, one winner), idempotent replay, scheduled cutover boundary (no overlap day), outbox+audit atomicity, multi-learner fan-out, cross-authority precedence, SoD, cross-tenant isolation | `services/family-svc/test/curriculum-publication-atomic.test.ts` (8, real Postgres) |

## Lesson Shell + one plane (WS3/4) — scenarios A, I, K, M

| What | Suite |
|---|---|
| Canonical target drives the shell; ten provenance columns persisted; WhyLesson descriptor (goal preserved / degraded honest); resolver-down → typed degraded provenance; holiday item launch pins the item objective and completes durably; paused plan refuses launch (409) | `services/learning-svc/tests/lesson-shell-curriculum.test.ts` (5, real Postgres) |
| Descriptor assembly rules (learner-safe filter, forbidden patterns, degraded hides goal) | `services/learning-svc/tests/why-lesson-descriptor.test.ts` (12) |
| Tutor/homework overlay parity + legacy gating | `services/tutor-svc` curriculum-context tests (6) |

## Classroom Sync convergence + readiness (WS6/14) — scenarios C, D, L

| What | Suite |
|---|---|
| Provider snapshot → NEEDS_REVIEW version, diff vs draft/published, immutability, supersede, supplemental stays overlay, readiness rollup rows, retry-failed scoping, feature-disabled envelope | `services/integration-svc/__tests__/classroom-sync-convergence.test.ts` + `classroom-sync-readiness-routes.test.ts` (suite: 442 passed / 5 pre-existing gated live tests skipped) |

## Calendars + pacing orchestration (WS8/9)

| What | Suite |
|---|---|
| Worker: publish pins+flags scope members only, replay no-op, superseded/ended pin guards, tenant fan-out guards, calendar hierarchy + learner shielding; ICS import commit publishes+flags through the shared plane; explicit rebase preserves elapsed weeks byte-identical, re-lays future onto the corrected calendar, re-pins, idempotent when in_sync | `services/brain-svc/tests/test_pacing_curriculum_sync_realdb.py` (real Postgres, 6) |
| Event validation/dead-letter contract, precedence pick, ingest auth (service-only, store untouched on reject) | `services/brain-svc/tests/test_curriculum_event_worker.py` |
| ICS parser (folded lines, exclusive all-day DTEND, DATE-TIME, classification, skipped-with-reason), CSV parser (aliases, auto term numbering, per-row errors), auto-detect + size cap, import route auth fails closed + preview never touches the store + publish-plane validation surfaced | `services/brain-svc/tests/test_calendar_import.py` (17) |
| Legacy-upload sunset: terminal 410 by default (headers kept), reconciliation-window =on restores stamped functional routes, reads unstamped; resolver-down suppression without the legacy tier | `services/tutor-svc/tests/curriculum-legacy-deprecation.test.ts` (6) + `curriculum-context-resolver.test.ts` (7) |
| Migration 0241 reversibility + destructive-rollback auto-export (JSONL per at-risk selection before any step) | `node scripts/verify-reversibility.mjs --steps 3` (exercises `src/migrate-down.ts` incl. the export stage) |

## Holiday domain (WS10/11) — scenarios I, J, N

| What | Suite |
|---|---|
| Server-computed eligibility (hierarchy calendars), preview preserves prefs through recommendation outage (typed 503), draft validation (rest days empty, age caps, break window), approval lifecycle, replan preserves completed items byte-identical + refuses overload, idempotent marks (complete immutable), caregiver read-only, cross-parent isolation | `services/family-svc/test/holiday-plans.test.ts` (8, real Postgres) |
| Deterministic planner policy (age caps, rest days, prerequisite-first, summer-bridge opt-in refusal, no invented next-grade) | `services/brain-svc/tests/test_holiday_planner.py` (25) |
| Summer bridge opt-out | `services/brain-svc/tests/test_summer_bridge.py` |

## UI truth kit + surfaces (WS12/13) — scenarios B, K, L

| What | Suite |
|---|---|
| State-code ↔ label bijection, freshness policy (unknown → omitted), degraded seam rules, holiday context | `apps/web/src/components/curriculum-truth/curriculum-truth.test.tsx` (8) |
| Web component suites (shell, hubs, states) | `apps/web` vitest `src/components` (809) + `src/lib` (963) + `src/i18n` (91) |
| Mobile drift-locked mirrors + screens | `apps/mobile` jest (219) — includes the web↔mobile WhyLesson logic drift lock |
| Web/mobile behavioural parity (structural) | `pnpm check:mobile-web-parity` + `pnpm mobile:parity:strict` (0 findings) |

## Gates (WS16)

`pnpm curriculum-target:no-bypass` (new), `pnpm adaptive:no-bypass`,
`pnpm main-brain:invariants`, `pnpm curriculum:state-claims`,
`pnpm lessonrun:audit`, `pnpm feature-flag:audit`, `pnpm i18n` audit —
all green; the full sweep is `pnpm release:gate` (zero tolerance: any
P0–P3 finding fails).

## Scenario coverage map (WS17)

A→lesson-shell-curriculum; B→shared useLessonSession + parity gates +
mobile drift-lock jest; C/D→classroom-sync convergence suite; E/F→resolver
hardening + publication-atomic; G/H→publication-atomic; I/N→holiday-plans
+ lesson-shell holiday tests; J→holiday planner + summer-bridge suites;
K/M→lesson-shell degraded tests + resolver store-failure tests;
L→feature-gate tests (409 envelopes) + flag-audit.

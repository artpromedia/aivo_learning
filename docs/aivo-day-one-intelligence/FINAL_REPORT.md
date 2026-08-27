# Final Report — Day-One Adaptive Intelligence, implementation branch `claude/handoff-implementation-a6d7oi`

- **Date:** 2026-08-27
- **Starting SHA (origin/main):** `195371d9e8e6baf42db1f0d94833ba5e7b6f5dc5`
- **Prompt packet:** AIVO Day-One Adaptive Intelligence Prompt Packet v3
  (design-to-code v3 + Claude Code v2 + acceptance matrix v2 + red-team v2)
- **Design handoff:** `design_handoff_aivo_day_one_intelligence/` (committed
  in this branch; `IMPLEMENTATION-STATUS.md` there is the slice-status
  authority)

No blanket "production-ready" claim is made anywhere in this report. Every
capability is named with its exact scope, evidence, and verdict.

## 1. What this branch delivers

| Deliverable | Verdict |
|---|---|
| Workstream-0 current-state audit + gap ledger (`CURRENT_STATE_AUDIT.md`, `GAP_LEDGER.md`) | DONE — 8 parallel subsystem audits, file:line evidence |
| Design handoff v3 committed with honest status + adaptation record | DONE |
| `@aivo/adaptive-states` (00-FOUNDATIONS): state vocabulary + plan/review VMs | VERIFIED — 7/7 unit tests, `tsc --noEmit` clean |
| Web-local Today Plan backend (backend dep 1, self-contained topology): `web_adaptive_daily_plans`/`web_adaptive_plan_events`, deterministic composer, `/api/learn/plan/today` + start/choose with receipts | VERIFIED AGAINST PRODUCTION-SHAPED SERVICES (web-local plane): DB-backed tests over the real migration chain |
| Web-local retention checks (backend dep 2, self-contained topology): `web_retention_checks`/`web_retention_events`, deterministic scheduler over real completed-lesson check steps, server-side scoring | VERIFIED (same basis) |
| Learner Today surface + why-this drawer + Keep-It-Fresh review (LEARNER-TODAY-01 / WHYTHIS-02 / RETENTION-03) | CODED + component-tested; browser journeys VERIFIED AGAINST MOCK (route-mocked plan payloads over the real booted app) |
| Production-rendered captures at 1440/768/390 | DONE — `design_handoff_aivo_day_one_intelligence/production-captures/` (fixture provenance stated in the capture spec) |

**Not delivered / OPEN** (deliberately, stated plainly): the platform
services for rows 1–12 of the gap ledger — mastery-svc retention engine
(`pRetention`, `LearnerSkillMemoryState`), `LearnerInteractionEventV2`
platform contract, misconception hypothesis lifecycle, production
speech/math providers, curriculum grounding proof, open-weight worker
qualification, multilingual instruction, support efficacy, teacher
intervention queue, platform capability registry, and all parent/teacher/
care-team/admin/mobile design slices (DESIGNED ONLY in the handoff). See
`GAP_LEDGER.md` §"Closed in this branch" for the precise seam-vs-platform
scope statement.

## 2. Commits

1. `docs(aivo-day-one): current-state audit + gap ledger (workstream 0)`
2. `docs(design): Day-One adaptive intelligence design handoff v3 + implementation status`
3. `feat(adaptive-states): Day-One state vocabulary + plan/review view models (00-FOUNDATIONS)`
4. `feat(web): web-local Today Plan + retention-check backend (Day-One deps 1-2)`
5. `feat(web): learner Today plan, why-this drawer, Keep-It-Fresh review (LEARNER-TODAY-01/WHYTHIS-02/RETENTION-03)`
6. `test(e2e): learner Today/review journeys + deterministic production captures`
7. this report + remaining capture

## 3. Migrations

- `apps/web/src/server/db/migrations/0053_adaptive_plan.sql` — four tables
  (`web_adaptive_daily_plans`, `web_adaptive_plan_events`,
  `web_retention_checks`, `web_retention_events`), tenant-scoped indexes,
  client-op idempotency unique indexes.
- Reviewed down migration `down/0053_adaptive_plan.down.sql`.
- **Rollback verification (executed):** full up-chain on fresh PGlite, then
  the down file applied statement-by-statement →
  `DOWN OK — 0053 tables removed cleanly after full up-chain`.
- Up-chain verification: every DB-backed test boots `createTestDb()` which
  runs the complete journaled migration chain including 0053.

## 4. Exact commands and results

| Command | Result |
|---|---|
| `pnpm --filter @aivo/adaptive-states test` | 1 file, **7 passed, 0 failed** |
| `pnpm --filter @aivo/adaptive-states typecheck` | clean |
| `pnpm --filter @aivo/web typecheck` (`tsc --noEmit`, strict) | clean |
| `pnpm --filter @aivo/web exec vitest run src/server/services/adaptive-plan src/components/learner/today` | 2 files, **19 passed, 0 failed** |
| `pnpm --filter @aivo/web test` (full web suite, mid-branch run with all new files present) | 354 files: 353 passed, 1 failed — the single failure was this branch's own new test asserting the wrong unscored tutor (harmony vs muse); fixed, targeted rerun of both new files 19/19. A post-fix full-suite rerun is recorded below when it completes |
| `pnpm --filter @aivo/web lint` (next lint + admin-no-mock + api-no-fabricated-success) | PASS — anti-mock 45 files ✓; 129 write sites, 0 new fabricated-success; pre-existing react-hooks warnings only |
| `node scripts/check-home-no-zero-default.mjs` (apps/web) | **16 files clean** — this gate was RED on origin/main (`LearnerHomeV2.tsx:69` `?? 0`); fixed in this branch |
| `pnpm run i18n:check` (apps/web) | 0 issues across 9 locales |
| `playwright test learner-today-review --project ui-chromium` (booted app, PGlite, seeded tenant) | **3 passed, 0 failed** |
| `playwright test learner-today-captures --project ui-chromium` | **5 passed**; 8 PNGs written |

## 5. Honest-capability invariants proven by tests

- Same event cannot update state twice: client-op unique indexes; replayed
  respond returns the original receipt + recorded outcome (route logic) and
  the scheduler is upsert-idempotent (test: "creates one cycle-1 check per
  eligible completed lesson — idempotently").
- Answer leakage impossible on the wire: `toReviewCheckVM` never emits
  correctness; test asserts `JSON.stringify(vm)` contains no `correct`.
- Immediate success ≠ durable retention: every outcome schedules the next
  delayed review; "remembered" spacing is capped, never permanent.
- Support ≠ failure: incorrect → `restored` (support restored), supported
  retry can lift to `almost`; outcomes are monotone, never pass/fail, never
  red.
- Unknown ≠ zero: plan unavailable renders the real W1 home; failed submits
  render the explicit queued state with no outcome claim (e2e tests 2–3).
- Cross-tenant isolation: composer/scheduler are tenant-scoped end to end
  (test: cross-tenant evidence never composes into another tenant's plan).
- Access-profile honesty: the Today surface only replaces the home when a
  real plan exists; support-levels 3–5 presentation (pre-symbolic, AAC)
  keeps the existing W1 composition unchanged.

## 6. Known pre-existing issues surfaced by the audit (NOT fixed here)

- apps/web SLP flow serves in-process mock speech scores on a production
  route (audit §speech) — pre-dates this branch; ledger row 4.
- subject-brain/homework service-token auth 401s even when flag-enabled
  (audit cross-cutting defects) — ledger rows 3/5.
- speech-eval-svc defaults to mock when `SPEECH_EVAL_MODE` unset — ledger
  rows 4/12.
- Migration meta snapshots are kept sparsely (last committed snapshot is
  0046); 0053 follows the established hand-authored SQL + journal pattern.

## 7. Flags / rollout / rollback

- No feature flag was added: the Today surface is gated by DATA, not a flag —
  it renders only when `/api/learn/plan/today` serves a live plan with
  items; otherwise the pre-existing home renders unchanged. The rollback
  boundary is the slice group itself: revert commits 4–6 (and migration 0053
  via its verified down file) restores the exact prior learner experience.
- The web-local plan/retention seam is additive; no existing table, route,
  or contract was mutated destructively.

## 8. Shortest honest path to lift the remaining HOLDs

Per the acceptance matrix, every platform capability stays HOLD until its
named evidence exists. The next increments, in packet order: Workstream 1
(`LearnerInteractionEventV2` in `@aivo/aivo-intelligence-contracts` +
`@aivo/events`, additive V1.x), Workstream 2/3 (mastery-svc retention state +
calibrated scheduler with temporal holdout), then the platform Today Plan in
`recommendation-svc`/`learning-svc` behind the same VM contract this branch
ships — the web UI already consumes `SourceEnvelope<TodayPlanVM>` and needs
no rework when the platform plane replaces the web-local seam.

# Production readiness report — deep-sweep implementation pass

**Branch:** `claude/fixes-4om3qk` (base: `main` @ `9afee236580164436af222b84f69bae2bec9a1a0`, continuing `claude/prompt-implementation-kw09an` @ `c322ebc`)
**Date:** 2026-07-12 (July-12 strict re-sweep remediation pass)
**Companion documents:** [`gap-ledger.md`](./gap-ledger.md) (finding-by-finding evidence),
ADRs [0004](../adr/0004-canonical-lesson-runtime-on-mobile.md)–[0008](../adr/0008-deterministic-check-adapt-reteach.md).

## Decision

**NO-GO for production cutover — GO for staging promotion of this branch.**

This pass closes the deep sweep's two decisive blocker classes at the code
level — runtime truthfulness (fabricated success, hardcoded personas, dead
affordances, silent auth death) and lesson-runtime fragmentation (mobile now
runs the canonical Adaptive Lesson Shell, which itself gained the
deterministic CHECK → ADAPT/RETEACH branch). The remaining NO-GO items are
either external requirements (store entitlements, physical-device matrix,
production secrets, branch protection) or explicitly enumerated open P1
clusters listed below. Nothing in this report claims a capability that is not
covered by an executable check named here.

## What changed (implementation summary)

**Canonical adaptive lessons (web + mobile)**
- `packages/lesson-shell/src/reteach.ts`: deterministic CHECK→ADAPT/RETEACH —
  diagnose (concept_gap / hint_dependent / modality_mismatch from the
  outcomes ledger), reteach with authored content through another modality,
  re-check the SAME objective, fade after one branch per skill, durable
  `reteach` ledger + educator summary evidence. Wired into BOTH runtimes
  (learning-svc + web in-process); duplicated `continueLesson` copies
  consolidated into the package.
- Mobile `TutorStage` rewritten over the shared `useLessonSession` client
  machine + new RN renderer set (all 10 step kinds, roadmap, mastery, hints,
  another-way, break, 7-day resume, entitlement/quota system states with real
  gate reasons, server-confirmed completion with honest retry). Legacy beat
  runner retired from the route; hardcoded learner fallback removed
  (fail-closed).
- Fixed a live client/server desync: the shared hook dropped the first
  `replacementSteps` entry (`.slice(1)`), which would 409 every answer after
  any adaptive continuation.

**Mobile truthfulness & auth**
- Tokenless `login()` / `loginLearner()` deleted; dead `InviteSheet`
  (`invite-demo`) and `InviteBanner` deleted; invite accept/decline are real,
  audited, and scoped server-side to the single-use token or exact
  (role, learner) — never "all pending".
- Native token refresh end-to-end (identity-svc body variant + native-header
  token return + single-flight, fail-closed mobile client + AppState
  re-checks); `restoreSession` never rehydrates a dead session.
- 260 ms artificial read delay removed; dev scenario simulation compile-gated
  out of release builds; fixture fallback hard-gated off in production
  (`NODE_ENV` short-circuit).
- Push taps (foreground/background/cold-start) route through one typed
  deep-link router built on the parity table; https host-leak bug fixed
  (reset-password links via https never worked); wrong-role links dropped;
  pre-auth links held and applied after sign-in.
- `StandardPage` (static catalog page with fake "✓ done." banner and
  hardcoded maya/liam) deleted; therapist calendar is a real
  `listTherapySessions` agenda; caregiver sessions/reports routed; unknown
  screens land on the role's real home.
- Billing: free→paid via consent-gated Stripe Checkout with server-confirmed
  activation and AppState re-read; Stripe portal for paid tenants; iOS
  gated with honest copy pending the External Purchase Link entitlement
  (ADR 0006).
- Therapist RBAC: family-svc observations shadow-authorizer replaced with the
  canonical `verifyLearnerAccess`; therapist session-note writes with
  server-confirmed optimistic UI; TeacherIep honest about web-only authoring;
  TherapistGoals client switcher (no `caseload[0]` pin).
- Signed-out learner picker no longer queries as parent "sarah": parent
  sign-in remembers the family on-device; PIN remains server-verified.

**Gates & CI**
- family-svc + assessment-svc suites added to the Postgres CI job (they
  previously ran in NO CI job); mobile unit/contract tests added to the
  OTA-gating `mobile.yml`; mobile test glob made recursive.
- New executable checks: 78-case runtime route-parity suite; contract pins
  for canonical runtime, checkout ordering/consent, native refresh,
  fail-closed sign-in; 12 reteach tests; replacement-splice parity test;
  6 DB-backed refresh tests; 3 DB-backed therapist-observation RBAC tests.
- Pre-existing `main` i18n regression (3 en-only keys) fixed by translating
  into all 9 locales — the ratchet baseline was NOT moved.

## Verification (commands actually run on this branch, this environment)

| Command | Result |
|---|---|
| `node scripts/run-all-audits.mjs` (release gate — now **30 gates**, incl. the July-12 additions: caregiver:scope-runtime, mobile:identity-fail-closed, no-fabricated-read-fallbacks, no-placeholder-exports, reports:production-source-wiring, and the new no-not-wired-exports) | **30/30 PASS, 0 P0/P1.** The July-12 re-sweep found this red (reports:production-source-wiring held 2 intentional P0s while ServiceDataSource was an always-throwing wiring spec); it is green now because the reporting sources were IMPLEMENTED (internal /api/internal/reports/* endpoints on 8 owning services + the real fan-out/join client), not because any gate was weakened. |
| `pnpm turbo typecheck lint test` (workspace) | see final log `scratchpad` note in PR; packages touched by this pass verified green individually below |
| `pnpm --filter @aivo/lesson-shell test` | 75/75 (12 new) |
| `cd apps/mobile && npm test` | 150/150 |
| `cd apps/mobile && npm run typecheck` | clean |
| `pnpm --filter @aivo/identity-svc test` (local Postgres) | 282/282 (6 new refresh tests) |
| `pnpm --filter @aivo/family-svc test` (local Postgres) | 116 pass / 2 pre-existing OCR skips (3 new RBAC tests) |
| `apps/web` targeted vitest (honest-write-fallbacks, replacementSteps, identity-login) | 38/38, 2/2, 33/33 |
| DB-backed learning/tutor/billing/comms/assessment suites | run against local Postgres — results appended to the PR description |

## Residual risks / open items (the NO-GO list)

1. **iOS purchase rail** — external checkout is entitlement-gated; product
   must obtain the StoreKit External Purchase Link entitlement or fund an IAP
   rail (ADR 0006). Android is complete.
2. **Localization backlog (ratcheted, not silent)** — 46 of 56 mobile screens
   still render hardcoded English. A release gate
   (`mobile:i18n-consumption`) makes this an enforced shrink-only
   backlog: any NEW screen without `useTranslations()` — or a localized screen
   regressing — fails the release gate as P1, and the backlog is visible as
   P2 findings on every run. First tranche localized (caregiver surfaces,
   keys in all 10 locales). Closed on this branch: accessibility-contract
   sync + contract-driven switch-scan timing (A11-01/02 code portion),
   notification completeness (push chokepoint for billing events, legacy
   link-dialect normalization, mark-read controls), parent multi-learner
   selection, caregiver access-grant parity (CGV-01/03), offline
   outbox/lesson-cache wiring, learner claims on refresh, and the
   fail-closed identity sweep + error boundary. Native switch HARDWARE
   input (external switch devices) still needs a native module + physical
   devices — external.
3. **Agentic mode** stays dark by design until the real-model evaluation gate
   required by ADR 0003 exists; deterministic runtime (including reteach) is
   load-bearing.
4. **External/ops requirements** (unchanged from
   `docs/devops/production-cutover-checklist.md`): production GitHub
   environment + required reviewers, secret preflight PASS, staging deploy of
   release digests with smoke/rollback/backup rehearsal, physical-device
   Expo/EAS matrix (push, deep links, offline, VoiceOver/TalkBack, switch
   access, RTL), branch protection requiring the aggregate gates, live Stripe
   configuration.

## Rollback plan

All changes are additive or behind existing contracts: revert the branch (or
`git revert` the merge) restores the prior runtime; no database migration was
required (the `reteach` state field is optional and ignored by old code;
family-svc/identity-svc changes are request-shape-compatible). OTA rollback:
republish the previous Expo export; server rollback: previous images remain
valid because all wire contracts are backward compatible.

# Production-readiness gap ledger — deep-sweep implementation pass

> **Historical document.** This sweep record references branches/SHAs that
> predate the July-2026 residual remediation. Current status, gate counts
> and evidence live in
> [production-readiness-report.md](./production-readiness-report.md) —
> regenerate with `pnpm release:gate && node scripts/ci/generate-readiness-report.mjs`.


**Branch:** `claude/prompt-implementation-kw09an` (started from `main` @ `9afee236580164436af222b84f69bae2bec9a1a0`)
**Date:** 2026-07-12
**Method:** Every blocker from the July 11 deep-sweep audit was reproduced against the
starting HEAD by direct code inspection (file:line evidence recorded below) before any
fix. Statuses: `HOLDS` (reproduced, now fixed unless noted), `PARTIAL`, `FIXED-HERE`
(fixed on this branch), `DEFERRED` (open, with reason and owner-decision needed),
`EXTERNAL` (requires credentials/devices/human approval — code prepared where possible).

## A. Confirmed blocking evidence from the audit table

| # | Area | Reproduction on 9afee236 | Status | Resolution on this branch |
|---|------|--------------------------|--------|---------------------------|
| 1 | Mobile lesson runtime | `apps/mobile/src/screens/TutorStage.tsx:12` imported `useBeatRunner`; no lesson-shell usage | **FIXED-HERE** | TutorStage rewritten over the canonical `useLessonSession` + new RN renderer set (`apps/mobile/src/components/lessonShell.tsx`); beat runner retired from the route; contract test pins it (ADR 0004) |
| 2 | Adaptive agent dark | `services/tutor-svc/src/agent/orchestrator.ts` unconsumed by any lesson surface | **DEFERRED (by design)** | Per ADR 0003 the orchestrator must enter server-side behind lesson-shell routes after the real-model eval gate passes; wiring it from a client is architecturally wrong. Deterministic runtime is load-bearing; agentic mode stays off until the eval gate exists |
| 3 | No ADAPT/RETEACH | `packages/lesson-shell/src/machine.ts` had no reteach state/branch; `continueLesson` only trimmed challenge steps | **FIXED-HERE** | Deterministic CHECK→ADAPT/RETEACH branch: `packages/lesson-shell/src/reteach.ts` (diagnose → authored-content reteach → same-objective re-check → fade + durable ledger + educator summary evidence), wired into BOTH runtimes; 12 new tests (ADR 0008) |
| 4 | Production adaptive flags | Generated lessons off by default; mastery not sequencing source of truth | **DEFERRED (external sign-off)** | Flag flips are a product/ops decision gated on the unsigned structured-lessons gates (00-plan-reconciliation.md records none of the 5 gates signed). Code path exists; flipping defaults without the eval gate would violate the contract |
| 5 | Push tap routing | `apps/mobile/src/push.ts` had no notification-response listener | **FIXED-HERE** | `attachNotificationTapHandler` (foreground/background/cold-start + foreground presentation), payload `link` routed through the same parser as URL events |
| 6 | General deep links dropped | `App.tsx` handled only invite/reset; `parseDeepLink` also leaked the hostname into `segments[0]` for https links (reset-password links could never match) | **FIXED-HERE** | Host-leak fixed; typed router `resolveDeepRoute` over `WEB_TO_MOBILE_ROUTE_PARITY` with wrong-role links dropped, pre-auth links held and applied after sign-in; 78-case runtime parity test makes every declared route an executable claim |
| 7 | Mobile invite flow | `InviteSheet.tsx:26` fetched hardcoded `invite-demo` (dead code, zero mounts); Login "Accept it" called tokenless `login(r)`; authenticated accept claimed ALL pending invites; Decline was local-only | **FIXED-HERE** | InviteSheet deleted; `login()`/`loginLearner()` removed from AppContext (no tokenless session paths remain); accept/decline now scoped server-side to the single-use token or the exact (role, learner) (family-svc + shared client + AcceptInvite UI); Decline is a real audited mutation with busy/error states |
| 8 | 260 ms data delay | `apps/mobile/src/useData.ts:27` unconditional `setTimeout(…, 260)` | **FIXED-HERE** | Delay + scenario simulation now dev-only (`__DEV__`); production reads run the real fetcher immediately; a mis-set scenario can no longer fabricate errors in release builds |
| 9 | Fabricated mobile page | Therapist calendar fell through to `StandardPage` (static i18n catalog with hardcoded Liam/Maya agenda, `maya`/`liam` roster routing, fake "✓ done." success banner) | **FIXED-HERE** | Real `TherapistCalendar` (live `listTherapySessions` data); caregiver sessions/reports routed to real components; unknown screens land on the role's real home; `StandardPage.tsx` deleted; parity-gate allowlists emptied |
| 10 | Mobile billing | Only pro⇄premium `changePlan`; free tenants dead-ended with a misleading error; no checkout/portal/policy handling | **FIXED-HERE / EXTERNAL** | Free→paid via consent-gated Stripe Checkout with server-confirmed activation, AppState re-read, real consent checkbox, roster-sourced learner, Stripe portal for paid tenants; iOS externally gated pending the External Purchase Link entitlement (ADR 0006) — that entitlement/policy decision is an external release blocker |
| 11 | Mobile auth durability | No refresh path; 15m adult / 2h learner tokens; `restoreSession` rehydrated dead tokens; refresh token cookie-only server-side | **FIXED-HERE** (see ADR 0005) | identity-svc refresh accepts a native body variant; token-issuing flows return the refresh token to `x-aivo-client: native` callers; mobile persists + single-flight refreshes, fail-closed on terminal expiry, AppState-driven re-check |
| 12 | Mobile IEP/therapist model | family-svc observations route shadow-authorized parent/caregiver only (403s for legitimate therapists); TherapistGoals pinned `caseload[0]`; TherapistSessions read-only; TeacherIep advertised an unreachable "Import IEP" | **FIXED-HERE** (see ADR 0007) | Canonical `verifyLearnerAccess` resolver in observations routes; client switcher on goals; real session-note writes with server-confirmed optimistic UI; TeacherIep honest about web-only authoring |
| 13 | Caregiver authorization | Caregiver screens used parent-roster assumptions | **FIXED-HERE** | Caregiver surfaces resolve learners from ACCEPTED access grants (web's CaregiverScope model), gate sections on the same `caregiver.*` permission keys web's PermissionGuarded checks, re-fetch authority at read time, and the Access screens carry pending-invitation lists with id-scoped audited accept/decline |
| 14 | Test-gate blind spots | family-svc and assessment-svc suites never executed in ANY CI job; mobile unit tests absent from the OTA-gating workflow; mobile test glob non-recursive; route parity static-only | **FIXED-HERE** | CI `billing-integration` job now runs family-svc + assessment-svc (same Postgres service); `mobile.yml` validate runs `npm test`; recursive glob; runtime route-parity suite added |
| 15 | Current-head verification | No combined status for 9afee236 | **EXTERNAL** | CI runs on push of this branch; branch-protection/required-check configuration is a repo-admin action (see readiness report checklist) |

## B. Fabricated-success / hardcoded-identity sweep (hard rules 3–6)

| Item | Evidence | Status |
|------|----------|--------|
| Fake "✓ done." banner (no mutation) | `StandardPage.tsx` onAction | **FIXED-HERE** (component deleted) |
| Hardcoded `maya`/`liam` roster routing | `StandardPage.tsx:55` | **FIXED-HERE** (deleted) |
| Login learner picker always fetched parent `"sarah"` while signed out | `Login.tsx:68` `currentUser?.userId ?? "sarah"` (currentUser is always null on Login) | **FIXED-HERE** — device-family memory (`familyDevice.ts`): parent sign-in remembers the family on-device; picker renders from it; PIN still server-verified; honest ask-a-grown-up empty state |
| TutorStage `?? "liam"` fallback identity | `TutorStage.tsx:18` | **FIXED-HERE** — fail-closed sign-in-required state |
| Remaining `?? "liam"` / `?? "sarah"` fallbacks across ~18 screens (LearnerHome, Tutors, ParentHome, CaregiverHome, …) | grep evidence in Phase 0 log | **FIXED-HERE** — all 24 sites swept to the fail-closed `useSessionUserId()` (throws outside an authenticated session, surfaced by the new app-level ErrorBoundary) or an explicit selection with an honest pick-a-learner guard; a contract test pins zero persona fallbacks across every screen |
| Fixture fallback reachable in production via public env var | `apps/web/src/lib/api/wire/transport.ts` `EXPO_PUBLIC_ALLOW_FIXTURE_FALLBACK` | **FIXED-HERE** — `NODE_ENV === "production"` short-circuit compiled into release bundles; a mis-set public flag can no longer activate fixtures |
| Client/server desync on adaptive continuation | `useLessonSession.ts:293` dropped `replacementSteps[0]` (`.slice(1)`) — every post-adaptation answer would 409 | **FIXED-HERE** + regression test |
| Offline outbox / lesson cache built but zero consumers; `queueSessionComplete` payload drifted from the live endpoint | `apps/web/src/lib/offline/*` (Phase 0 verified) | **FIXED-HERE** — drifted builder replaced with `queueLessonShellCompletion` (idempotent by sessionId against the lesson-shell complete route); mobile composition module wires both primitives over SecureStore; failed completions queue durably and auto-flush on foreground; prepared lessons get a durable on-device copy; outbox tests 18/18 |

## C. July 4 parity-audit register (136 findings)

The 14 open P0s cluster as: billing (BIL-02/03/04/07 → **fixed here**, iOS rail
external), caregiver RBAC (CGV-01/03 → **partial**, see A-13), IEP backbone
(→ **fixed here** for the shadow-authorization and write paths; Living-IEP
mobile authoring remains web-only by explicit, now-honest design), invitation
lifecycle (→ **fixed here**), auth durability (→ **fixed here**), lesson
runtime (TUT-01 → **fixed here**). The 47 P1s were traced in the Phase 0
workflow reports (accessibility-contract integration, localization sweeps,
notification-event completeness and multi-learner selection remain the largest
open clusters — none is deceptive-UI class; all are listed as NO-GO items in
the readiness report until closed or explicitly accepted by a named owner).

## D. Verification evidence (this branch)

- `packages/lesson-shell`: 75/75 vitest (12 new reteach tests)
- `apps/mobile`: 150/150 node tests (incl. 78-case runtime route parity, new
  contract pins for canonical runtime, checkout, refresh, deep links,
  fail-closed identity, caregiver grants, offline wiring, multi-learner
  selection, a11y-contract sync)
- `pnpm turbo typecheck` (lesson-shell, learning-svc, family-svc, identity-svc + deps): 21/21 clean
- `apps/web` targeted vitest: honest-write-fallbacks 38/38, replacementSteps 2/2
- Full command matrix + residual risks: see `production-readiness-report.md`

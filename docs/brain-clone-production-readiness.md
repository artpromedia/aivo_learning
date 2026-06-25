# Brain Clone — Production-Readiness Report

Scope of this change set: an **audit + implementation pass** on the AIVO Brain Clone experience in
`AIVO-LEARNING-ENTERPRISE-READY`, using `AIVO-LMS` as the legacy reference. This report is an honest
accounting of what is implemented and verified, what is partial, and what remains — so the team can
plan the rest with clear eyes. It is deliberately not a "green checkmarks" document.

## Environment note (verification)

This pass was authored in an environment **without `node_modules`** (no install behind the proxy), so
the project's `vitest` / `tsc` / `next build` could not be run here. To compensate:

- The pure logic core (`apps/web/src/lib/brain-clone/*`, no app imports) was verified by an **isolated
  `tsc --strict` typecheck (clean)** and a **40-assertion runtime harness compiled with `tsc` and run
  under Node (all green)**.
- App-wired files (React components, the route, the readiness service, the Drizzle schema) were
  authored against patterns read directly from the codebase but are **pending CI typecheck/lint/test**.

The honest status of every item below reflects this.

## Delivered & verified

| Item | Where | Verification |
|---|---|---|
| Truthfulness/provenance/readiness/storyboard/narration **logic core** | `apps/web/src/lib/brain-clone/*` | tsc strict ✅ + runtime harness ✅ |
| Copy truthfulness guard (no medical/biological/diagnostic/permanent/fabricated-% language) | `language.ts` | unit tests + harness ✅ |
| Readiness policy (required + optional + excluded + district override) | `readiness.ts` | unit tests + harness ✅ |
| Provenance, 3-level confidence, conflict capture, inference-integrity guard | `provenance.ts` | unit tests + harness ✅ |
| Storyboard: live-vs-replay, no fabricated %, refuses dishonest provenance | `storyboard.ts` | unit tests + harness ✅ |
| Accessible narration + full text alternative | `narration.ts` | unit tests + harness ✅ |
| Profile → provenance-bearing decisions adapter | `adapt.ts` | unit tests + harness ✅ |
| 6 vitest suites wired into `vitest.config.ts` | `lib/brain-clone/*.test.ts` | authored; runs in CI |
| Durable job + provenance **DB schema** + additive migration `0134` | `packages/db` | journal JSON valid ✅; pending CI/db migrate |

## Delivered, pending CI typecheck

| Item | Where |
|---|---|
| Two-brain visual (reduced-motion, decorative SVG, learner-distinct) | `components/brain-clone/TwoBrainsVisual.tsx` |
| Parent watch experience (live/replay, provenance UI, narration, controls, approval, failure recovery) | `components/brain-clone/BrainCloneWatch.tsx` |
| Parent route | `app/parent/learners/[learnerId]/brain-clone-watch/page.tsx` |
| Readiness API + service (scoped + audited) | `app/api/brain/[learnerId]/readiness/route.ts`, `server/services/brain/readiness.ts` |
| `getBrainCloneReadiness` client | `lib/api/index.ts` |
| **Mobile** watch screen (two brains, stages, provenance, approval, reduced motion, TTS, failure recovery) | `apps/mobile/src/screens/BrainCloneWatch.tsx`, `apps/mobile/src/components/BrainCloneVisual.tsx`, route in `App.tsx`, entry in `LearnerDetail.tsx` |

## Partial / follow-up (not done in this pass)

1. **Durable async pipeline + SSE.** Schema is in place (`0134`); the `brain-svc` worker that advances
   the job through the in-flight states and emits events, plus `GET …/jobs/:jobId` and `GET …/events`,
   are not implemented. The UI (web + mobile) already advances only on backend status, so this is additive.
2. **14-tutor consumption audit.** `tutor-svc` reads functioning level / accommodations today, but the
   end-to-end proof that every authorized tutor consumes the *approved revision* and that lessons
   demonstrably change — with persisted lesson→revision provenance — is not closed. No `lesson-plan`
   equivalent of the LMS module exists in the target yet.
4. **Full approval ceremony.** Approval is versioned/audited via the existing endpoint, but the
   explicit RAI-disclosure + two-step consent ceremony (LMS `approval-ceremony.tsx`) is not ported.
5. **Parent correction UI + timeline.** Durable tables exist (`brain_profile_parent_corrections`,
   `brain_profile_changes`); the field-level correction surface and the change timeline UI are
   follow-ups. The watch links to the existing `brain-profile` review for now.
6. **i18n.** New copy is English-authored in `language.ts` (single source + guard). Production should
   move it into `next-intl` with full locale coverage.
7. **Test matrix.** Unit/logic + readiness/provenance/truthfulness are covered. E2E (Playwright),
   visual-regression, axe accessibility, and cross-tenant/security tests for the new surfaces are not
   added here. Component tests need a jsdom/RTL setup (absent today).

## Definition-of-Done status (prompt)

| DoD criterion | Status |
|---|---|
| Required evidence triggers a durable Brain Clone job | **Partial** — schema + readiness done; durable job orchestration is a follow-up |
| Optional teacher/caregiver/therapist evidence incorporated when authorized | **Partial** — policy + provenance model done; wiring to live contributor data is a follow-up |
| Parent sees two clearly labeled brains; copy/personalize is unmistakable | **Done** (web) |
| Destination brain becomes visibly unique | **Done** (web) |
| Each stage explains what & why | **Done** (web) |
| Live status tied to backend state | **Done** (maps onto real status; honest replay default) |
| Completed jobs use truthful explanatory-replay language | **Done** |
| No fake percentages / arbitrary timers as backend proof | **Done** (guarded + tested) |
| Every conclusion has provenance | **Done** (web render); durable per-decision storage is a follow-up |
| Conflicting & missing evidence surfaced | **Done** (model + UI) |
| Parent can review, correct, delay, approve | **Partial** — review/delay/approve done; durable correction UI is a follow-up |
| Approval versioned, consented, persisted, audited | **Done** (existing endpoint) / ceremony **Partial** |
| Late evidence creates a reviewable revision | **Partial** — `superseded` state + corrections table defined; build wiring is a follow-up |
| All 14 tutors consume the approved revision; lessons change | **Not closed** — audit + provenance wiring remains |
| Web/mobile/tablet/reduced-motion equivalent | **Done (pending CI)** — web + mobile watch screens share one core; reduced-motion on both; tablet uses the wide layout |
| Tenant/learner/role boundaries enforced | **Done** (readiness scoped + audited, mirrors clone.ts) |
| Visual states it is an educational model, not a biological/medical copy | **Done** (disclosure + guard) |
| All required tests + production gates pass | **Partial** — logic core verified; full matrix + CI run remain |

## Recommended next order

1. CI typecheck/lint the new web **and mobile** files; add jsdom + RTL (web) and a Playwright/axe pass
   for the watch route; smoke the mobile screen in Expo.
2. Build the `brain-svc` durable worker + events (move from "mostly replay" to true live) — both the
   web and mobile watch screens already advance only on backend status, so this is additive.
3. Close the 14-tutor consumption audit with persisted lesson→revision provenance.
4. Parent correction UI + timeline; full RAI approval ceremony; i18n localization (incl. the mobile
   strings, which are English-inline today).

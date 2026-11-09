# ADR 0004 — One canonical lesson runtime: mobile adopts the Adaptive Lesson Shell

**Status:** Accepted — implemented on `claude/prompt-implementation-kw09an`
**Context tags:** lesson runtime, mobile parity, TutorStage, lesson-shell, beat runner retirement
**Relates to:** [ADR 0003](./0003-bounded-agents-for-structured-adaptive-lessons.md) (agent boundaries),
`docs/structured-adaptive-lessons/00-plan-reconciliation.md` (runtime unification backlog item #14),
`docs/mobile-web-super-app-parity-audit.md` (TUT-01).

## Question

The platform carried three mutually unaware lesson runtimes: the web Adaptive
Lesson Shell (`packages/lesson-shell` + `useLessonSession`), the legacy mobile
beat runner (`apps/web/src/lib/tutor-stage/useBeatRunner.ts`, consumed only by
mobile `TutorStage`), and the dark tutor-svc agent orchestrator. Which runtime
is canonical for the learner lesson experience, and how does mobile adopt it?

## Answer

**The Adaptive Lesson Shell is the single canonical lesson runtime.** It is the
only runtime that satisfies the learning contract: server-owned pedagogy,
durable `lesson_sessions` evidence, idempotent answers, 7-day resume,
entitlement/quota gates, per-audience SessionSummary, and (as of this branch)
the deterministic CHECK → ADAPT/RETEACH branch (ADR 0008 territory — see
`packages/lesson-shell/src/reteach.ts`).

Mobile adoption is by **reuse, not port**:

- `packages/lesson-shell` is platform-neutral (zod + billing-entitlements only;
  verified no react/react-dom imports), and the client machine
  `apps/web/src/lib/lesson-shell/useLessonSession.ts` is DOM-free React that
  rides the shared wire base mobile already authenticates through
  (`setAuthHeaderProvider` Bearer injection).
- `apps/mobile/src/screens/TutorStage.tsx` now consumes `useLessonSession`
  directly; the only mobile-specific code is the React Native renderer set
  (`apps/mobile/src/components/lessonShell.tsx`) — welcome/teach/choice/order/
  speak/intake activities, roadmap, mastery meter, feedback, break, resume,
  system states and the server-confirmed completion card. No scoring,
  sequencing, adaptation, entitlement, evidence, or resume logic exists on
  mobile.
- All 14 tutor skins keep their identity through the same
  `TutorShellIdentity` registry the web shell uses; persona is presentation,
  pedagogy is shared.

**The beat runner is retired from the mobile route.** `useBeatRunner` has no
remaining mobile consumer; the web lesson player that still builds on
`@aivo/stage-runtime` is unaffected and its migration is tracked by the
structured-adaptive-lessons backlog. The mobile contract test
(`apps/mobile/src/__tests__/contract.test.ts`, "mobile tutor stage runs the
CANONICAL adaptive lesson-shell runtime") now fails the build if `TutorStage`
reacquires a beat-runner import or a hardcoded learner identity.

The agent orchestrator stays server-side behind the lesson-shell routes per
ADR 0003 — it is never wired from a client.

## Consequences

- Web and mobile produce byte-identical durable evidence for the same learner
  actions, and resume works across devices (same `lesson_sessions` rows).
- A client/server desync bug in the shared hook's adaptive-continuation splice
  (`replacementSteps.slice(1)`) was found and fixed during adoption; the
  corrected semantics are pinned by
  `apps/web/src/lib/lesson-shell/__tests__/replacementSteps.test.ts`.
- Speech capture is not natively wired: speak steps use the contract's
  documented type-instead fallback and log `voice_fallback_used` so the
  modality substitution is visible to educators. Native capture is additive
  future work and does not change the runtime contract.

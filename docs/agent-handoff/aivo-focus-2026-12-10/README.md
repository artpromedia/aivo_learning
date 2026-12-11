# Aivo Focus: why it fails in journey evidence, and what is left to build (2026-12-10)

Scope: the Focus journeys in the `journey-evidence` job of `Deploy — Staging`, and how complete Aivo Focus is on each surface. Claude Code led the investigation at `05f14d466326d62e0383aab9560ea9437d6628f5` (main) and is the lead for the fix. Antigravity (`handoff-antigravity.md`) and Devin (`handoff-devin.md`) implement in parallel. Both follow `SHARED-BRIEF.md`. The lead's plan is `LEAD-INTEGRATION.md`.

## Verdict

1. **The lock is not what fails.** In every failed run since 2026-12-04 the Focus spec stopped in its setup hook, before any lock assertion, because the lesson for the fixture learner would not open. The five Focus journeys last ran to the end on runs 1268 and 1272, and all five passed.
2. **The Focus evidence depends on a live generated lesson.** `e2e/tests/staging/focus-browser-strict-lock.spec.ts` opens a fresh lesson for `learner.alpha` with tutor `nova` (lines 22-23, 383-457). Staging serves generated lessons only, with no authored fallback (`infra/helm/aivo-service/values-staging-learning-svc.yaml:31-42`). One refused lesson loses all five journeys, because the block is serial.
3. **Focus is partly built.** The browser lock is built and passes when a lesson opens, but "strict" stops only the lesson's own Exit button. The native iOS and Android locks exist as source that no CI job compiles, are excluded from the first store release, and have no physical evidence.

## Failure history of the Focus spec

| Run | Date | Commit | Focus result | Cause reported by the spec |
|---|---|---|---|---|
| 1268 | 12-03 | `195069a3` | passed | |
| 1269 | 12-04 | `3b5558ef` | failed in setup | 503 `lesson_generation_unavailable` |
| 1270 | 12-04 | `c2bec09b` | failed in setup | 500, then 503 `prepare_failed` |
| 1271 | 12-04 | `479a4bc4` | strict journeys passed on retry; ordinary-mode journey failed | 503 `lesson_generation_unavailable` |
| 1272 | 12-04 | `02923b55` | passed | |
| 1275 | 12-06 | `5d671eff` | failed in setup | 503 `lesson_generation_unavailable` |
| 1282 | 12-08 | `748307f1` | failed in setup | `fresh_deadline_exceeded`, then `lesson_gate_failed` (`redteam-review`) |
| 1284 | 12-09 | `968c6514` | failed in setup | 503 `lesson_gate_failed failedGates=objective_drift verdict=passed(fresh_review)` after 26 and 29 `preparing` answers |
| 1285 | 12-10 | `56e1bd38` | failed in setup | the same, after 34 and 35 `preparing` answers |
| 1286 | 12-10 | `05f14d46` | failed in setup | the same, now with `driftFamilies=contract:decimals/lesson:fractions`, after 39 and 21 `preparing` answers |

Source: the job logs of each run, read through the GitHub API. The cause moved four times in a week (generation deadline, prepare error, red-team review, objective drift). Each fix removed one refusal and exposed the next, because the next refusal can only be seen after a merge and a full deploy.

## F-1: the current refusal, `objective_drift`

**Observed.** Runs 1284 and 1285: the red-team review passed, and the served-lesson gate then refused the lesson because its stated objective names a different concept family from the contract objective. Run 1285 already contained PR #572 ("align Nova generation with the validated objective") and failed identically.

**Evidence in code** (`services/learning-svc/src`).

- The rule is lexical: `objectiveDriftOf` (`services/objective-alignment-gate.ts:178-182`) is true when both texts name a recognised family and they share none. Families come from regular expressions over the free text, across math, ELA and science, with no subject scoping (lines 160-169).
- The lesson side is the model's own free-text `objective` field. The contract side is the validated target's text, or a bridge's graph title (`services/served-lesson-gate.ts:857-891`, compared at 909-910).
- PR #572 made generation quote the contract objective only when `usesContractTopic(cell)` is true (`services/lesson-generation-topic.ts:9-19`). That predicate matches on `cell.skillCode` alone and exits for bridge and practice roles. The gate binds its objective through a wider match. The two can therefore pick different texts for the same lesson. This is the lead's reading of the code, not yet confirmed on staging.
- A correct lesson whose objective is reworded with a word from another family (for example "place value" in a fractions objective) is refused.
- After a refusal one more candidate is generated from the same cell with no feedback about the refusal (`routes/lesson-shell.ts:3061-3089`, `MAX_GENERATED_GATE_ATTEMPTS = 2`). Reserve filling runs the same gate, so a drifting objective also keeps the reserve empty.

**Run 1286 (added by the lead, see `lead-status.md`).** Both attempts read `contract:decimals / lesson:fractions`. The fixture teacher's syllabus is grade 3 fractions, so the lesson's objective line named the class objective while the gate judged the lesson against a decimals skill. That is the shape of a bridge or practice lesson, where the prompt quotes the class objective next to the skill to teach.

**Not verified.** The lesson role on staging. The refusal now carries it (`role=` in the spec's error line), so the next failing run says.

**Class.** Product defect. A real learner on a generated-only tenant gets the same 503.

## F-2: nothing converges "this learner can open a lesson"

- The fixture lane reported `readiness: READY — 10/10` on run 1285 and the Focus spec failed two minutes later. No alias covers the one prerequisite the spec needs.
- `session.completed_alpha` prepares a lesson only when the newest listed session is not already completed (`scripts/ops/staging-fixture-controller-core.mts:4298-4322`). On run 1285 it was `reused`, so the controller proved nothing about a fresh prepare.
- The spec hardcodes `nova`. The controller has an alias that proves a tutor has qualified content for the learner's level (`lesson_tutor.content_qualified`), and the web lane does not select it.
- Follow-up L12 from run 1282 (an alias for reviewed reserve depth) was never built.

**Class.** Fixture gap.

## F-3: the lock can only be tested after a deploy

- The only browser journey of the strict lock is the staging spec. It runs after a merge to `main` is built and deployed.
- Before merge there are jsdom tests with a mocked API (`apps/web/src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx`) and pure-function tests of the hook (`apps/web/src/lib/focus/useBrowserFocusSession.test.ts`). Nothing drives a real browser through start, guard, release request, parent release and reconcile.
- The "Focus lockstep" test added in `4d5cc13f` checks flag configuration only (`scripts/ci/__tests__/staging-focus-flag-lockstep.test.mjs`).

**Class.** Test gap. It is why a lock regression would be found late, and why the lock has had no evidence at all for six days.

## F-4: what the browser lock enforces

| Capability | State | Where |
|---|---|---|
| Server session with absolute deadline and lazy expiry | Built | `apps/web/src/server/services/focus/browserSessions.ts:85-92, 233-244` |
| Strict mode: the server refuses a learner release (`STRICT_LOCKED`) | Built | `browserSessions.ts:359-370` |
| Guard card on the lesson's Exit button, with "ask a grown-up" only in strict mode | Built | `apps/web/src/components/learner/focus/GuardInterceptCard.tsx` |
| Parent release, release request with throttle, parent Focus Center | Built | `browserSessions.ts:486, 499` |
| Stopping tab close, back, the address bar, a new tab | Not built, by design | `apps/web/src/lib/focus/useBrowserFocusSession.ts:22-25` |
| Telling the parent that the child left the lesson | Not built | the only notification is the release request |
| Showing the parent when the tab was last seen | Not built | `lastSeenAt` is on the wire (`apps/web/src/lib/api/wire/focus.ts:214`) and not rendered |
| Strict copy matches enforcement | Overclaims | `apps/web/messages/en.json:9592`: "This lesson stays open in this tab until you finish it or a grown-up unlocks it." |
| A new start in the same tab settles an open strict session as `released` with no adult | Gap | `browserSessions.ts:212-229` |
| Proof on real browsers | None | all 17 lanes `pending` in `docs/release/focus-browser-matrix.json` |

A child in strict mode can close the tab or type another address, and the parent is told nothing. The session row stays `active` until its deadline. This is the main product gap on the web.

## F-5: native Focus

- **Flags.** `AIVO_FEATURE_FOCUS_SESSIONS` is on in staging only (`infra/k8s/web/overlays/staging/kustomization.yaml:139`). The three device-tier flags are off everywhere. Production is off.
- **Release scope.** Focus is excluded from the first store release (`apps/mobile/src/lib/releaseScope.ts:37-47`). The iOS module config is committed as `expo-module.config.future.json` and is linked only when `AIVO_FOCUS_IOS=1` (`apps/mobile/plugins/withAivoFocus.js`).
- **Not compiled.** No workflow builds the Swift or Kotlin Focus code. `apps/mobile/modules/lesson-lock/android/src/main/java/com/aivo/lessonlock/FocusSessionStore.kt:212` contains a raw NUL byte inside a string literal, and the value it writes (`priorLockTaskPackages`) is never read back.
- **Android without device owner** is screen pinning, which the child can leave by gesture.
- **iOS** needs Apple's Family Controls distribution entitlement, recorded as not granted in `docs/release/focus-external-requirements.json`.
- **Evidence.** All five targets in `docs/release/focus-certification-evidence.json` have no run.

## What makes it run well

In order of effect on the failing job:

1. Fix F-1 so a validated objective cannot be refused for drift when the lesson teaches it (lead).
2. Add the missing prerequisite as a fixture alias and stop hardcoding the tutor (lead, with Devin on the spec).
3. Give the lock its own pre-merge browser evidence that does not need a generated lesson (Devin). The staging spec stays as the end-to-end proof.
4. Close the product gaps in F-4: tell the parent when the child leaves, show last-seen, make the copy true, and stop a silent supersede of a strict session (Antigravity).
5. Compile the native code in CI and fix the Kotlin source (Devin for the source, lead for the workflow). Physical certification and the Apple entitlement stay with the owner.

## Decisions for the owner

| ID | Question | Lead's recommendation |
|---|---|---|
| D1 | In strict browser mode, should the product try to hold the child (fullscreen, a leave warning), or stay a tab-level guard that reports leaving to the parent? | Report leaving and make the copy true. A browser cannot hold a child, and a fullscreen prompt can be dismissed with one key. Antigravity builds this; fullscreen is not built unless you ask. |
| D2 | When a strict session is replaced by a new lesson in the same tab, should it carry over or end? | Carry the lock over: the new session inherits strict mode (it already does through the policy) and the parent's history shows the old one as `superseded`, never `released`. This changes one assertion in the staging spec, which Devin updates in the same change. |
| D3 | May the fixture controller ask learning-svc to stock one reviewed lesson for the fixture learner before the Focus spec runs? It passes every gate a learner's lesson passes; nothing is bypassed. | Yes. It is follow-up L12 from run 1282. |
| D4 | Only the lead pushes. Antigravity and Devin deliver patch files that you pass to the lead. Is that the handoff you want, or may they push to one integration branch as on run 1282? | Patch files as you asked. An integration branch is faster if you allow it. |

Until D1 and D2 are answered, Antigravity builds the recommended option and keeps each in its own commit so it can be dropped.

## Method and limits

Read the `journey-evidence` logs of runs 1268 to 1285 through the GitHub API, and the code at `05f14d46`. Two read-only audits traced the drift gate and the per-surface state of Focus; the lead re-read the lines cited for the drift rule, the topic predicate, the recovery path, the supersede code, the hook's header, the strict copy and the NUL byte. Nothing was run against staging. Staging service logs and the Playwright traces were not available. The family names behind the drift refusal are unknown until run 1286 finishes.

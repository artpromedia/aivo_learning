# Testing

## Suites

| Command | Harness | Count | Blocking in CI |
| --- | --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit` | — | yes |
| `npm test` | `node:test` + native type stripping, no extra deps | 229 | yes |
| `npm run test:components` | jest-expo + Testing Library | 24 | yes |
| `npm run audit:copy` | localization scanner | — | yes |
| `npm run audit:design` | typeface rule blocking; raw colours reported | — | yes (typeface only) |
| Maestro | device/emulator | 18 flows | requires a runner |

## Unit / contract (`npm test`)

Pure logic and structural contracts: navigation state, route parity, nav
registry parity, deep-link resolution, JWT handling, MFA recovery, lesson lock
and enrollment, IAP adapter, read-parity, therapist/teacher fixes, and the E2E
coverage floor.

`nav-state.test.ts` (16 tests) covers the reducer directly — push/pop, per-
destination stacks, trail unwinding, context travelling with its entry,
re-rooting on an explicit deep-link learner, reset on session transitions,
`pruneForRole` dropping unauthorized destinations and entries, and persistence
round-trip with refusal of anything malformed.

`e2e-coverage.test.ts` is the floor that keeps the Maestro suite honest: it
fails if any of the five roles has only login-depth flows, if the caregiver
boundary flow loses its absence assertions or gains a skip condition, or if any
flow hardcodes a credential. Verified non-vacuous — the five `login-*.yaml`
flows are correctly classified as login-depth, which is what three roles had
before this pass.

## Component (`npm run test:components`)

Renders real persona surfaces against mocked API responses.

`two-learner-isolation.test.tsx` is the regression suite for the active-learner
defect. Its fixtures give each learner **different cardinalities**, so a leaked
read shows up as a wrong number rather than hiding behind identical shapes —
and one test asserts exactly that, so the suite cannot become vacuous. It
covers: reads before any choice, every per-learner read re-issued on switch,
caption and counts moving together, switching back, and a selection that is no
longer on the roster falling back instead of persisting.

## Maestro (18 flows)

| Role | Flows |
| --- | --- |
| learner | `login-learner`, `learner-lesson-complete`, `learner-lesson-lock` |
| parent | `login-parent`, `parent-pro-subject-selection`, `parent-learner-switch`, `android-back-navigation` |
| teacher | `login-teacher`, `teacher-journey` |
| therapist | `login-therapist`, `therapist-journey` |
| caregiver | `login-caregiver`, `caregiver-journey`, `caregiver-restricted-section` |
| cross-role | `cross-tenant-denial`, `rbac-learner-denied-parent-billing`, `push-deeplink-open`, `offline-resume` |

Assertions target copy the screen renders from a **real** read or a
server-confirmed write. The therapist note asserts "Note saved.", which appears
only from the create call's success envelope; the billing flow asserts
"Subjects saved — your choices are active.", gated the same way.

Credentials come from `MAESTRO_*` environment placeholders; the coverage test
fails the build on a literal.

## Not run in this environment

Native iOS/Android builds and the Maestro suite were **not executed** — no
simulator, device, or EAS credentials are available here. See
`IMPLEMENTATION-REPORT.md` for exactly what was run and what its output was.

## Gaps

No visual-regression/screenshot coverage yet. Adding it needs a deterministic
animation-freeze hook and a screenshot runner in CI.

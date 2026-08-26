# Activation v2 — unit & component test specification

Runner: `node --experimental-strip-types --test` for pure modules (repo
convention); React Native Testing Library for component specs (repo's
`__tests__/components/*` convention). Files marked ✅ ship implemented in this
package; the rest are specified here and stubbed in CI as `todo`.

## Pure (implemented ✅)
| File | Covers |
| --- | --- |
| `__tests__/activation-machine.test.ts` ✅ | consent-before-write invariant · decline exits clean · plan strictly after preview · delayed/failed preview still reaches plan · handoff order + honest skip · consent-drift freeze/reaffirm (G1) · duplicate adoption (G2) |
| `__tests__/activation-progress.test.ts` ✅ | key sanitization · malformed-cursor fail-safe · fail-closed revalidation (never forward past server truth) · Free-is-explicit plan gate · handoff/home terminal mapping |

## Pure (specified)
- `pollStarterPreview`: returns `delayed` at 45 s with a still-generating server; `failed` passthrough; abort → `delayed`; never fabricates `ready`.
- `analytics/events`: payload type rejects unknown keys at compile time (tsd-style assertion); ring caps at 100.

## Component (specified — RNTL)
- **CoppaConsentScreen**: CTA disabled until checkbox; decline fires `activation_consent_declined{stage:"coppa"}` and calls `onDeclined`; grant passes `policyVersion` from `getCurrentPolicyVersions`; API failure renders inline error + live-region announce, no navigation.
- **AiDisclosureScreen**: toggle defaults OFF; save-with-off routes through `AiDeclinedScreen` before committing; all five disclosure rows render (who/what/why/kept/undo).
- **LearnerBasicsScreen**: CTA disabled until nickname+band+schooling; `createLearner` receives `consentReceiptId`; duplicate response routes to `DuplicateLearnerScreen`, no second create call.
- **SnapshotScreen**: answer taps set radio state; Next disabled without a choice; offline banner is a live region; submit failure still advances (outbox contract) and never drops the answer.
- **PreviewScreen**: honest stepper (stage advances on timer, never claims done); delayed state offers warm-up CTA; failed state offers retry + defaults; ready state renders provisional chip + strengths + supports + first-activity card.
- **PlanScreen**: Free card renders with `plans === null` (no store dependency); one tap calls `onContinueFree` then `onResolved` only after it resolves; no preselected paid tier; store rail hides catalog price; unavailable state keeps Free actionable; failed shows store reason, cancelled shows the quiet note.
- **AdultGateScreen**: `onPassed` fires only after 3000 ms continuous hold (fake timers); release at 2900 ms does not fire; challenge path emits `activation_gate_result{method:"challenge"}`.
- **RecapScreen**: skipped result renders the honest empty recap (no invented numbers); result renders unaided/hints and the server `insight` only when present.
- **SetupChecklist**: blocked `review` item disabled with "after baseline" chip until baseline done; done items collapse; progressbar exposes `accessibilityValue`.

## Telemetry PII audit (specified)
- Grep-style test over `features/activation-v2/**`: no `emitActivationEvent` call site passes learner names, answer values, diagnoses, IEP fields, or free text (enforced structurally by `ActivationEventData`, asserted for future keys).

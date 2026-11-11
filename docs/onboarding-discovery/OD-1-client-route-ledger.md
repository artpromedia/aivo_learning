# OD-1 — Onboarding → Discovery client route ledger (web + native)

Source: `01_Devin_Onboarding_Discovery_React_Web_and_Mobile` design pack.
Base: `origin/main` @ `347925ee848cea1ec4c08cb00bfc01d7e74eded9`.
Owner split: React / React Native clients (this ledger); backend services and
contracts are handled separately and requested in
[`OD-2-backend-contract-request.md`](./OD-2-backend-contract-request.md).

Status legend: **verified** = covered by an automated test in this repo at the
base above; **changed** = changed in this branch and covered by a test;
**pending** = needs a synthetic-account run against a deployed build or a
backend contract (see OD-2).

## Parent — family setup home

| Platform | Entrypoint | Target resolution | States | Status |
|---|---|---|---|---|
| Web | `/onboarding/setup` (no `learnerId`) | Parent roster (`listLearnersForParent`). Parent always chooses — a single child is offered, never auto-picked. | loading · unavailable (retry) · empty (add learner) · choose | changed; locally verified in the browser (`setup-roster.test.ts`, `SetupHomeStation.test.tsx`) |
| Web | `/onboarding/setup?learnerId=…` | Must be on the parent's roster; otherwise a refusal alert with the roster to choose from — no sibling substitution. Siblings shown in a labelled switcher. A confirmed-empty roster also refuses the target (not-on-roster, add-learner action). | projection loading · unavailable · station · not-on-roster | changed; locally verified in the browser |
| Web BFF | `GET /api/parent/learners` | Unions the local copy with the canonical family-svc roster by learner id, so family-only children are never missing. An unreachable, failing, unparseable or unauthenticated family-svc returns 503 `ROSTER_UNAVAILABLE` (also with a nonempty local copy); only a confirmed-empty family-svc roster returns `[]`. The client `listLearnersForParent` returns that 503 as-is. | — | changed (`route.test.ts`); locally verified with family-svc stopped |
| Web | `/onboarding/pin-gate` (no `learnerId`) | Sole child resolves; multi-child roster renders a picker | — | verified (existing) |
| Native | Activation-v2 resume (`ActivationEntry.readActivationServerTruth`) | Pointer learner if still on the roster; a sole learner when there is no pointer; a stale pointer or multi-child roster without a pointer is unresolved (no first-child fallback) | — | changed (`activation-resume-learner.test.ts`) |
| Native | Legacy `Onboarding` (invite / `initialLearnerId`) | Exact learner threaded from the invitation | — | verified (existing) |

## Learner discovery runner (native `Baseline`)

The runner's single `onComplete()` is replaced by a typed
`onOutcome(BaselineOutcome)` (`apps/mobile/src/lib/baselineOutcome.ts`).
Only `finalized` — carrying the learner, session and committed
`profileVersion` — may open profile review, and only for the same learner
(`opensProfileReview`). The runner is keyed by `learnerId`, so a learner
switch drops the previous run's local phase without touching server drafts.

| Outcome | Legacy onboarding host | Activation-v2 host | Learner host (`LearnerBaseline`) | Status |
|---|---|---|---|---|
| `finalized` (same learner) | → profile review | activity marked done → gate | → tutor shelf | changed (`baseline-finalize-gate`) |
| `savedForLater` (`server_paused` / `pause_failed` / `not_started`) | Save & exit; cursor stays on Discovery | parent home; cursor stays on handoff | learner home | changed (`baseline-discovery-sections`) |
| `consentDeclined` | Save & exit | parent home | learner home | changed (`baseline-consent-order`) |
| `unsupported` (typed code) | Save & exit (no review without a revision) | advance; activity NOT done in recap | learner home | changed |
| `unavailable` | Save & exit | advance; activity NOT done in recap | learner home | changed |

Previously every row above opened profile review / the tutor shelf.

## Pending (needs synthetic accounts on a deployed build, or OD-2)

- Fresh public signup, federated sign-in, invited co-parent, school-linked guardian, multi-role account — end-to-end sign-in return to the exact learner.
- Teacher / caregiver invite → Start / Resume / View submission for the exact assessment task (needs OD-2 §2).
- Canonical sync state (accepted / submitted locally / sync pending / canonically accepted / counted) on the adult assessment receipt (needs OD-2 §3).
- Learner discovery canonical state projection (waiting · start · resume · paused · ready-to-finalize · blocked · finalized revision · reviewed · superseded) (needs OD-2 §4).
- Profile review bound to the exact finalized session (needs OD-2 §5).
- Shared-device learner memory refresh after PIN creation and invite sign-in.

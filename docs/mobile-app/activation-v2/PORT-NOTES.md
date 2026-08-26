# Activation v2 — port notes (handoff → repository)

The approved activation-v2 handoff was implemented against the REAL contracts
of this repository. Where the handoff's idealized interface and the shipping
platform disagreed, the port adapted — each deviation is deliberate, documented
at the code site, and listed here so the docs in this folder are read with the
right corrections.

## Deviations from the handoff (with rationale)

1. **Consent order** (`api/activationApi.ts` §1, `api/bindRealApi.ts`).
   The handoff assumed a server-side PRE-learner consent grant. This
   platform's consent contract is learner-keyed everywhere (`consents.learner_id`
   NOT NULL; `hasActiveConsent(learnerId)` is the orchestrator's gate), so the
   B2 screen captures a versioned LOCAL affirmation (nothing transmitted — no
   learner exists), and `createConsentedLearner` materializes learner + server
   grant as one retry-idempotent operation. The B5 receipt is honestly labeled
   as the affirmation record and states when the server row binds.

2. **No session wrappers** (`ActivationFlow` E3). The first activity is the
   EXISTING server-authoritative adaptive warm-up runner (`screens/Baseline.tsx`,
   already parent-context capable) — not a synthesized session id pair.
   The E5 recap renders honest completed/skipped states; the runner keeps
   per-item stats server-side, so no numbers are invented.

3. **`schooling` field dropped** (C1). No production contract stores it;
   persisting a field nowhere is worse than one question fewer.

4. **Plan purchase hand-off** (F1). Paid choices route to the EXISTING Billing
   screen (store rails + server verification live there) through the parity
   resolver with `?learnerId&plan` preselection; the flow resumes at handoff
   once the entitlement confirms. Free resolves inline via the
   server-confirmed `activateFreePlan`. No billing machinery is duplicated.

5. **Rollout flag** (`flag.ts`). The app has no runtime remote config; the
   flag is `EXPO_PUBLIC_ACTIVATION_V2` (build-time, EAS-profile-set, OTA-flippable)
   — the same mechanism as every existing rollout flag, fail-closed OFF.

6. **Store assets (A3) deferred to the flag-ON release.** The listing must
   depict what the SUBMITTED binary shows its users. With the flag OFF for the
   first release, replacing the panels with activation-v2 surfaces would be a
   guideline 2.3 accurate-metadata risk — the exact class this app was already
   rejected for (2.3.6, 2026-08-12). The A3 panels ship together with the flag.

7. **Third-party AI revocation** (WS6). Implemented as a consent SCOPE token
   (`third_party_ai`, `speech_capture` precedent): granted with the learner
   creation iff the adult opted in at B3; revocable in Privacy via
   `setThirdPartyAiConsent`, which supersedes every active row and re-grants
   without the token — base COPPA consent never lapses.
   Enforcement at the AI routing layer remains gated on the product/legal
   determination tracked by `pnpm audit:ai-permission` (`parentalPermission`
   is deliberately `undetermined` in the subprocessor register).

## Snapshot instrument mapping

The six C4 questions write CANONICAL `${section}.${field}` answers of the
shared assessment instrument (`@/lib/assessment/instrument`):
`comfort.reading_comfort`, `comfort.math_comfort`, `energy.focus`,
`sensory.change`, `frustration.triggers`, `pace.preferred`. C2 priorities →
`goals.goals` (canonical option ids); C3 access prefs →
`accommodations.known`. The full parent assessment therefore shows activation
answers as already completed — nothing is discarded, nothing parallel.

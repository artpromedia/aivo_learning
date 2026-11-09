# Activation v2 — migration & rollback

## Flag
`activation_v2` (existing remote-config mechanism; default OFF). Evaluated once
at cold start; mid-session flips never remount the flow.

## Rollout
1. **Internal** — flag ON for team accounts. Exit: happy-path + resume Maestro
   green on iPhone SE/15/15 Pro Max, Pixel 4a/8 Pro, iPad 12.9 (both
   orientations), Android 10" tablet.
2. **5% new sign-ups** (new accounts only — no mixed-flow families). Watch the
   ring funnels: time-to-preview p50 < 4 min, time-to-first-activity p50 < 5 min,
   `activation_blocked` rate, consent-decline rate, Free-vs-paid mix vs legacy.
3. **50% → 100% new sign-ups.**
4. **Returning families** with unfinished legacy onboarding keep the LEGACY
   flow until completion — the two cursors never mix (`aivo.onboarding.*` vs
   `aivo.activation.*` keys).

## Compatibility invariants
- Backend contracts unchanged: `grantConsent` (now always versioned),
  `createLearner` (minimal payload is a subset), assessment instrument ids,
  plan/purchase rails, session APIs.
- A learner activated via v2 is indistinguishable server-side from a legacy
  one that skipped optional stations (readiness model already permits it).
- Store listing (A3) ships with the same binary regardless of flag state —
  every screenshot surface exists in both flows.

## Rollback
Flip `activation_v2` OFF:
- Signed-out users → legacy Login/Onboarding (still registered, untouched).
- Mid-v2 users: on next launch the legacy flow adopts server truth (consent
  row, learner, snapshot answers map to the shared instruments); the v2 cursor
  is ignored (never deleted) so re-enabling resumes cleanly.
- No data migration needed in either direction — that is the design constraint
  that keeps rollback a pure flag flip.

## Legacy deletion criteria (separate PR, later)
100% for 2 full release cycles · rollback unused for 30 days · support tickets
tagged onboarding at/below baseline · Maestro legacy flows formally retired.

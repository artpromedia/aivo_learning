# Activation v2 — definition of done

## Acceptance criteria (brief)
- [ ] Parent sees personalized value (starter profile) before any plan selection — machine-enforced, Maestro `plan-free-one-tap` asserts placement
- [ ] Free remains visible and selectable in ONE action; no preselected paid tier
- [ ] Required permission (versioned COPPA grant) occurs before ANY learner data is collected or transmitted — machine invariant + `createLearner(consentReceiptId)` contract
- [ ] Separate third-party AI disclosure with processor/category/purpose/retention/revocation; affirmative unchecked control; decline path keeps the full first-party experience
- [ ] Provisional preview reachable < 4 min; first adapted activity < 5 min (ring funnel assertions)
- [ ] Full Brain Clone setup is progressive (7-item checklist), never blocking first value
- [ ] Browser auth (CAPTCHA/OAuth) returns to the exact pending step via the cursor
- [ ] Every screen ships loading / empty / offline / validation / failure states (A2 board 1:1)
- [ ] App-kill at ANY step resumes fail-closed against server truth
- [ ] Consent version change re-consents before further learner writes
- [ ] Duplicate learner, invite-already-accepted, returning multi-learner families handled
- [ ] Store prices only from StoreKit/Play on store rails; catalog values never hard-coded in screens
- [ ] Store assets match the first-release binary; no AIVO Focus anywhere

## Engineering gates
- [ ] Compiles against existing app architecture (no new nav framework, no new deps)
- [ ] All new strings via i18n keys (10 catalogs); no literals in JSX
- [ ] Every interactive element: testID + role/label/hint/state + disabled/loading + press feedback
- [ ] a11y CHECKLIST.md green on every screen (incl. Dynamic Type 200%, reduced motion, RTL-safe)
- [ ] Telemetry carries no child names, answers, diagnoses, IEP data, or free text (structural + audit test)
- [ ] Unit tests green (`node --experimental-strip-types --test`); component specs implemented per TEST-SPEC.md
- [ ] 4 Maestro flows green on the device matrix (phones + tablets, both orientations)
- [ ] Legacy onboarding untouched & reachable with flag OFF; rollback = flag flip only
- [ ] TRACEABILITY.md rows all resolve to shipped files; MANIFEST.md matches the diff exactly

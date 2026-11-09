# Activation v2 — design-to-code traceability

Every A2 board frame → implementing file → key testIDs. (Store panels map in
A3; exporter sources listed in MANIFEST.md.)

| Design (A2) | File | Root testID |
| --- | --- | --- |
| A1 Welcome | screens/WelcomeScreen.tsx · WelcomeScreen | act-welcome-screen |
| A2–A9 auth surfaces | EXISTING screens/ClerkAuth.tsx (reused verbatim; copy update per F4 only) | auth-clerk-* |
| A10 learner empty | screens/WelcomeScreen.tsx · LearnerEmptyScreen | act-learner-empty-screen |
| B1 authority | screens/ConsentScreens.tsx · AuthorityScreen | act-authority-screen |
| B2 COPPA | screens/ConsentScreens.tsx · CoppaConsentScreen | act-coppa-screen |
| B3 AI disclosure | screens/ConsentScreens.tsx · AiDisclosureScreen | act-ai-screen |
| B4 declined path | screens/ConsentScreens.tsx · AiDeclinedScreen | act-ai-declined-screen |
| B5 receipt | screens/ConsentScreens.tsx · ConsentReceiptScreen | act-receipt-screen |
| C1 basics | screens/QuickStartScreens.tsx · LearnerBasicsScreen | act-basics-screen |
| C2 priorities | screens/QuickStartScreens.tsx · PrioritiesScreen | act-priorities-screen |
| C3 sensory | screens/QuickStartScreens.tsx · SensoryScreen | act-sensory-screen |
| C4 snapshot | screens/QuickStartScreens.tsx · SnapshotScreen | act-snapshot-screen |
| C5 resume | screens/QuickStartScreens.tsx · SnapshotResumeScreen | act-resume-screen |
| C6 offline banner | SnapshotScreen offline block | act-snapshot-offline |
| D1 generating | screens/PreviewScreen.tsx (generating phase) | act-preview-generating |
| D2 starter profile | screens/PreviewScreen.tsx (ready phase) | act-preview-ready |
| D3 delayed | screens/PreviewScreen.tsx (delayed) | act-preview-delayed |
| D4 failed | screens/PreviewScreen.tsx (failed) | act-preview-failed |
| F1 plans + F1a–e states | screens/PlanScreen.tsx (+ EXISTING PlanStoreCard, iap.ios, googlePlayBilling, Billing pending/restore rails) | act-plan-screen, plan-free-continue |
| E1 handoff start | screens/HandoffScreens.tsx · HandoffStartScreen | act-handoff-screen |
| E2 learner intro | screens/HandoffScreens.tsx · LearnerIntroScreen | act-learner-intro |
| E3 activity | EXISTING TutorSurfaceRenderer via ActivationFlow.renderActivity | (lesson shell ids) |
| E4 adult gate | screens/HandoffScreens.tsx · AdultGateScreen | act-gate-screen |
| E5 recap | screens/HandoffScreens.tsx · RecapScreen | act-recap-screen |
| F2 home checklist + F2a PIN item | components/home/SetupChecklist.tsx (rendered by ParentHome) | act-home-checklist, act-check-pin |
| F2b multi-learner | EXISTING LearnerPicker + per-learner cursors (activationProgress) | — |
| G1 consent changed | ConsentScreens.CoppaConsentScreen re-entered w/ diff copy (interrupted.* keys) + machine CONSENT_VERSION_CHANGED | act-coppa-screen |
| G2 duplicate | screens/QuickStartScreens.tsx · DuplicateLearnerScreen | act-duplicate-screen |
| G3 auth expired | EXISTING re-auth + cursor restore (interrupted.authExpired* copy) | auth-clerk-* |
| G4 backend down | EXISTING StateKit `unavailable` surface + interrupted.backend* copy | (StateKit ids) |
| R0–R5 tablet | accessibility/a11y.ts · useWindowClass/useFlowColumnWidth consumed by ActivationScaffold, SetupChecklist grid, lesson shell panes | — |
| State machine (A1 §3) | state/activationMachine.ts · activationReducer | — |
| Resume/revalidation (A1 §3 ⭯) | state/activationProgress.ts · revalidateCursor | — |

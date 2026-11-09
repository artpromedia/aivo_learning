# Core component specs (see live behavior in the prototype)

For each: anatomy is visible in the DC; all copy in 17-COPY-DECK; fields in 20-DATA-CONTRACT-MAP.

- **TodayPlanCard** — tutor chip, kind eyebrow, learner-safe goal, meta (duration · modes), status chip (Required/Review/Flexible/Resume/Done/Preparing), why-this button, primary/ghost CTA. States: default, completed, unavailable(dashed), stale/queued (dataState). A11y: whole-card group, buttons ≥34px + labels, why button aria-label "Why this next?".
- **WhyThisDrawer** — sections (working toward / why now / how AIVO helps / what stays the same), evidence chips (older learners only), bounded choices, footer guarantee + CTA. role=dialog, scrim click + ✕ close, focus trap required in production.
- **CurriculumTargetChip / ReadingDemandChip / IndependentSupportedRetainedState** — always rendered together (parent overview, profile, teacher map) so target ≠ access ≠ mastery stays visible.
- **EvidenceFreshnessBadge** — fresh / getting stale / N days old; never hides count ("41 pieces · fresh").
- **UncertaintyState** — "checking a pattern", "early signal", "not enough evidence" chips + body copy; blocks conclusions in UI.
- **ReviewDueCard / IdeaCheckCard** — flows L03/L04; outcomes: remembered / almost / support-restored; idea: compare → tiny lesson → re-check; "one answer is never enough".
- **RecognitionConfirmation** — math "3/4 or 3/9", reading "tap what you meant"; alternatives: retake, type, AAC; never silent scoring.
- **SpeechConfidenceToken** — teacher-facing (ASR: unsure, N low-confidence spans); learner sees only the friendly check.
- **SupportAppliedChip / SupportEfficacyCard** — required vs optional vs learner-pick; verdicts: appears helpful / still checking / mixed / not enough evidence; fade proposals always staged + auto-restore; required supports never in removal experiments.
- **AccessBarrierNotice** — excluded-from-evidence framing (Sam T. case): barrier ≠ ability, always says what was excluded and why.
- **CapabilityStateBadge / FallbackNotice** — admin matrix states + the learner copy actually shown during fallback.
- **OperationReceipt** — toast + receipt id on every mutation (approve, certify, erase, export, kill/rollback/HOLD with step-up).
- **ProfileRevisionDiff** — three levels per subject, Updated/New/Kept/Checking rows with sources, conflict note, approve / request-correction.
- **InterventionQueueRow** — learner, type, urgency, summary, evidence chips, constraint line, propose/approve/modify/dismiss(+reason), expiry.
- **CareTeamEvidenceCard** — structured contribution (setting/observation/support/outcome/confidence), attribution + consent scope; informs supports, never academic mastery.
- **LocaleCapabilityCard** — per-capability certification; "never a silent switch" copy contract.

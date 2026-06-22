# AIVO — New Design Surfaces Handoff

The latest design surfaces in the AIVO Learning Design System, ready to build into the app. All are
`.dc.html` design references (open any in a browser). Build against them as the source of truth —
match layout/tokens, wire to real services, render all states, key strings to next-intl.

## Contents (`designs/`)
**Enterprise & engine**
- `AivoBrain.dc.html` — master Brain · clone fleet · improvement pipeline (approve/amend/deny loop)
- `IEPLifecycle.dc.html` — living IEP (team agreement, PLAAFP, goal bank, services, e-sign, PWN)
- `IepIngestion.dc.html` — **NEW** import an existing IEP PDF → OCR → per-item accept/edit/reject → draft
- `StandardsProgress.dc.html` — CBM progress monitoring · standards alignment · decision trace
- `Integrations.dc.html` / `IntegrationsAnalytics.dc.html` — roster/SSO/LMS write-back · analytics & exports
- `TrustSafety.dc.html` — AI guardrails · accessibility engine · audit log · compliance
- `ContentStudio.dc.html` — curriculum CMS / lesson authoring
- `DeviceBilling.dc.html` — **NEW** device/MDM fleet (OTA rings, remote lock/wipe, Jamf/AirWatch) + country-aware checkout (Stripe/Razorpay/M-Pesa)

**Learner-facing**
- `SpecialNeeds.dc.html` — **NEW** dyslexia (VAKT + Elkonin), SLP practice, EF planner, SEL emotion-labeling
- `LearnerSurfaces.dc.html` — **NEW** ink / geometry / number-line+math / scratchpad with input-parity
- `LearnerApp.dc.html`, `HomeworkHelper.dc.html`, `BaselineAssessment.dc.html`

**Core apps & flow**
- `ParentApp.dc.html` (recommendations inbox: Accept / Add context / Amend / Deny), `CaregiverApp`,
  `TeacherApp`, `TherapistApp`, role admin consoles, `MobileApp` / `MobileAppTablet`,
  onboarding (`AddLearner` → `ParentAssessment` → `BrainReview` → `CreatePin` → `PinGate`),
  `Auth`, `AcceptInvite`, marketing (`MarketingSite`, `MarketingPages`, `FooterPages`),
  `EmailTemplates`, `StateKit`
- `support.js` — DC runtime (reference only; do not ship)

## House rules (apply to every surface)
- **Design system**: Fredoka (display) + Nunito (body), AIVO purple `#7C3AED`, slate neutrals,
  tutor colors. Tokens in the design system's `colors_and_type.css`. Rounded cards, purple-tinted CTA shadow.
- **Convert, don't copy**: markup between `<x-dc>…</x-dc>` is the JSX to reproduce in the app's stack
  (inline styles → Tailwind/tokens); `<sc-if>` = route/conditional; `<sc-for>` = `.map()`; `{{ x }}` =
  bound data; the `renderVals()` block is **mock data to replace with real service calls**;
  `onClick="{{ act }}"`/`{{ ack }}`/toast handlers mark where a **real mutation/navigation** belongs.
- **States**: every data surface needs loading / empty / error / permission — see `StateKit.dc.html`
  + `STATE-COVERAGE.md`.
- **Accessibility (non-negotiable)**: WCAG 2.2 AA; the 5 functioning levels morph density/scaffolding;
  reduced-motion honored (`@media prefers-reduced-motion`); switch/eye-gaze/keyboard/AAC parity on
  learner surfaces; dignity-first copy, no punitive states, no dark patterns.
- **i18n**: lift visible strings to next-intl keys (`iep.*`, `learner.*`, `device.*`, `billing.*`, …).
- **Zero dead-ends**: every interactive element does something real (the designs already hold this line).

## Definition of done (per surface)
- [ ] Visually matches the `.dc.html` (tokens/spacing/type/copy)
- [ ] Real service data (no mocks) · all states handled
- [ ] Role-gated + tenant-scoped + audit-logged where it touches a child record
- [ ] Strings keyed to next-intl · reduce-motion + keyboard/AT verified
- [ ] No inert controls

See `INTEGRATION-PROMPT.md` for the prompt to hand to Claude Code, and the other `*-PROMPTS.md` /
`*-MAP.md` files for the per-domain backend wiring and phase sequencing.

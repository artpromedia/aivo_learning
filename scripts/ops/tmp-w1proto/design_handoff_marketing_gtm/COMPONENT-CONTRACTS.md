# COMPONENT-CONTRACTS

Build these as React components under `apps/web/src/components/marketing/`. Each row names the design file to copy geometry from, the props, and the behavior that must hold. Anatomy and literal values are in `PIXEL-SPEC.md` §5.

Convention: every gated component takes its approval flag as a prop and renders the conservative branch when the flag is absent. No component reads a hardcoded price, trial term, or seat count.

---

## Shell

| Component | Props | Behavior | Source |
|---|---|---|---|
| `SiteHeader` | `audiencePath: 'unselected'\|'family'\|'institution'\|'partner'`, `activeRoute` | Primary CTA and its secondary swap by path (see CTA matrix). Never three equally dominant CTAs. Sticky, `rgba(255,255,255,.92)` + backdrop blur. Collapses to `MobileNavDrawer` at ≤768px. | MW1 |
| `MegaMenu` | `group: 'platform'\|'families'\|'institutions'\|'trust'\|'partners'`, `open`, `onClose` | Centered panel, 620px max. Items carry optional note chips ("Readiness-gated", "Device"). Esc closes; focus returns to the trigger button. | MW1 |
| `MobileNavDrawer` | `open`, `onClose`, `activeRoute`, `locale` | Focus trap, Esc, focus restore, body scroll lock, 44px rows, full nav hierarchy + Login + Start free + Book a discovery call + contextual partner action + language selection. Slide honors reduced motion. RTL mirrors. | MW1 |
| `SkipLink` | — | First tab stop; jumps to `main#main`. Reuse the existing app-shell component. | repo |
| `SiteFooter` | `columns` | Five nav groups + More. 12px bottom bar at `#6B6383`. Assurance line links to the Trust Center rather than listing bare acronyms. | MW1 |
| `ConsentBanner` | `onEssential`, `onAnalytics`, `onSettings` | Two equal-weight buttons, no pre-ticked boxes, analytics events suppressed until opt-in. Reopenable from the footer "Cookie preferences" link. | MW1 |
| `LanguageSwitcher` | `locale`, `available` | `locale.ar.published` gates Arabic. Switching to `ar` sets `dir="rtl"`. | MW1 |

## Content primitives

| Component | Props | Behavior | Source |
|---|---|---|---|
| `PageHero` | `variant: 'dark'\|'gradient'`, `tint`, `eyebrow`, `title`, `body`, `primaryCta`, `secondaryCta`, `tertiaryLink`, `media` | Dark variant renders the two-blob field; gradient variant renders `linear-gradient(180deg, tint-50, #fff)` + bottom hairline. Exactly one `h1`. | MW1, MW2–MW5 |
| `SectionHead` | `eyebrow`, `title`, `body`, `align` | Eyebrow → H2 → one-sentence lead. Body capped at 60–72ch. | all |
| `AudienceRouteCard` | `icon`, `title`, `job`, `cta`, `selected`, `onSelect` | Job-to-be-done copy, not an org type. Selection re-weights the header CTA and the final CTA band. Fires `audience_selected`. | MW1 |
| `JourneyStepCard` | `n`, `title`, `body`, `preview`, `synthetic` | Numbered violet dot, optional preview block, mandatory `SyntheticDataBadge` when `synthetic`. | MW1 |
| `CategoryComparisonTable` | `rows`, `columns` | Aivo column tinted violet. Category descriptions only — no competitor names, no superiority claims. Scrolls at `min-width:760px`. | MW1 |
| `PlatformPieceCard` | `variant: 'wedge'\|'expansion'\|'gated'`, `title`, `body`, `badge` | Wedge is visually dominant (larger, amber "Start here" badge). Gated variant uses dashed border + status chip. Never equal hierarchy. | MW1, MW4 |
| `TutorChip` / `TutorGrid` | `tutor`, `subject`, `color`, `avatar` | 14 tutors; subject label in the tutor's identity color. Grid notes plan availability from catalog data, never a literal count typed in markup. | MW4 |
| `StatusChip` | `status` (7-value enum) | The only component allowed to render an assurance status. Values and colors in PIXEL-SPEC §5. | MW5 |
| `TrustStatusRow` | `program`, `status`, `meaning` | Status + a plain-language "what that means today". A future milestone never renders as complete. | MW5 |
| `EvidenceLevelRow` | `title`, `body`, `level` (5-value enum), `pendingSubstance` | When the level is aspirational, `pendingSubstance` renders the framework / sample report / methodology block instead of a "coming soon" band. | MW5 |
| `SyntheticDataBadge` | `compact` | Absolute top-end amber chip. Required on every fabricated example. | all |
| `ApprovalGateSlot` | `flag`, `approvedChildren`, `pendingCopy` | Renders `pendingCopy` when the flag is off or unreadable. Used for sibling offer, scholarship, Focus availability, Pad bundles, partner names. | MW2, MW5 |
| `PricingPlanCard` | `plan` (from catalog), `featured`, `trial` | Price, trial, inclusions, and seat limits all from `GET /api/billing/plans`. Featured card: `2px #7C3AED` + `shadow-xl` + "Most families choose" badge. | MW2 |
| `PlanComparisonTable` | `plans` | Pro column tinted. Rows: price, trial, subjects, tutors, weekly time, care-team seats — all catalog-derived. | MW2 |
| `OfferStateCard` | `kind`, `state`, `copy` | Sibling / partner / scholarship / founding-family / Focus. Never computes or prints a percentage that isn't approved. | MW2 |
| `ProductTourPlayer` | `steps[7]`, `autoplay` | Play/pause, ← → keys, space to pause, step dots, transcript toggle, static alternative. `prefers-reduced-motion` disables autoplay and shows "(autoplay off)". Accessible page, not a modal. Fires `product_tour_opened`, `tour_step_viewed`. | MW4 |
| `PadReadinessMeter` | `state` (5-value enum) | Five segments; drives hero copy, CTA presence, and bundle visibility. No dates, no counts, no pre-GA purchase CTA. | MW5 |
| `RoleSelector` | `roles`, `selected`, `onSelect` | Provider/partner roles; selection swaps the panel copy and CTA label. | MW3 |
| `CohortPanel` | `cohort: 'A'..'F'`, `learner`, `sponsor`, `reservation`, `extensionEligible` | Exactly one primary action per cohort. B, E, F suppress all offers. F's extension banner renders only on backend-confirmed eligibility. | MW2 |
| `SystemStatePanel` | `state: '404'\|'500'\|'outage'\|'offline'\|'validation'\|'rate'` | Tone-mapped surface (neutral / warn / error), a real primary action, and a secondary route out. No dead ends, no blame language, no offers during an incident. | MW5 |

## Forms

| Component | Props | Behavior | Source |
|---|---|---|---|
| `ProgressiveForm` | `steps`, `current`, `onStep` | Step dots (done / current / upcoming). Never one overwhelming form. Fires `form_step_completed`. | MW3 |
| `FormField` | `label`, `required`, `hint`, `error`, `type` | Programmatic label, `aria-describedby` hint, `aria-invalid` + message on error. 1.5px border, 14px radius, violet focus ring. | MW3, MW4 |
| `ChipMultiSelect` | `options`, `selected`, `onChange` | Pill toggles for population and integrations. 44px effective target. | MW3 |
| `ErrorSummary` | `errors` | `role="alert"`, listed above the form, each entry links to its field, focus moves to the first invalid field, typed values preserved. | MW3, MW4 |
| `PrivacyAcknowledgement` | `checked`, `onChange` | Required checkbox with a link to the privacy notice. Blocks submit with a summary message, never a silent disabled button. | MW3 |
| `SchedulingPicker` | `slots`, `onPick`, `unavailableFallback` | Optional. When scheduling is unavailable, renders the stated one-business-day fallback. Fires `discovery_scheduled`. | MW3 |
| `SubmitConfirmation` | `kind: 'institutional'\|'partner'` | Explains the next stage. Institutional copy must not imply qualification or pilot approval; partner copy must not imply partnership, endorsement, or program approval. | MW3, MW4 |

---

## Page assembly

**Homepage (MW1)** — 8 sections in order: GTM hero · audience selection · first unmistakable outcome (5 steps) · why Aivo is different (comparison) · wedge → platform · evidence & trust · choose a path (3 columns) · audience-aware final CTA.

**Family pages (MW2)** — IEP: hero + profile card · how Aivo begins (4) · Teams + IEP goal visibility · privacy & oversight + pricing summary + after-signup timeline. Homeschool: hero · weekly multi-learner planner · four capability cards · per-learner pricing note.

**Institutional (MW3)** — Districts: dark hero · buying committee strip · 8-step adoption · verified proof grid · procurement band. SPED/MTSS: hero · five functioning levels · three capability cards. Providers: hero + 6-role selector · role panel · six capability cards. Pilots: dark hero · two pilot products · qualification band.

**Platform (MW4)** — Overview: hero · four-job loop · three secondary pieces · tour band. Product pages: shared hero + per-product synthetic capture + four capability cards + CTA band (Tutors adds the 14-avatar grid).

**Trust & evidence (MW5)** — Trust: dark hero · label legend · 5 tabs. Evidence: gradient hero · 5 area tabs · level legend · item rows · three substance cards. Pad: readiness switcher · state-driven hero + meter · six posture cards. Contact: four routes · system-state switcher.

---

## Analytics wiring

Attach events at the component boundary, not in page bodies, so an event cannot be missed when a component is reused. Full event list in `spec/marketing-gtm-aligned-v2.md` §12. Rules: no PII in any property, nothing fires before consent opt-in, learner-level identifiers never leave the app host, campaign and partner attribution travel through the signup handoff as opaque IDs.

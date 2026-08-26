# ACCEPTANCE — the gate before each PR

Two parts per PR: a **pixel gate** (does it match the design) and a **behavior gate** (does it hold the rules). Both must pass before review.

## How to run the pixel gate

1. Open the design file at the target width using the toolbar (1440 → 320).
2. Screenshot the same section of your route at the same width.
3. Compare against the measured values in `PIXEL-SPEC.md`. **Tolerance: 2px** on any dimension, exact match on color, radius, weight, and font family.
4. Repeat at 1440 / 1280 / 1024 / 768 / 390 / 320, then RTL desktop and RTL mobile, then 200% and 400% zoom.
5. Run the axe scan on the route. Zero violations.

Measured values worth checking every time: container max-width and side padding · section vertical padding · header height · H1/H2 clamp endpoints · card radius and border color · CTA padding, radius, and `shadow-purple` · chip padding and its exact color triple · grid `minmax` floor and gap · input border width and focus ring.

---

## PR 1 — terminology and routes

- [ ] `rg -i "virtual brain|brain clone|cloud coach"` returns no hits outside internal research directories
- [ ] `/virtual-brain` 301s to `/platform/learner-profile`
- [ ] `trust.md` §your-controls matches `spec/trust-md-copy-change.md` exactly; anchor `#your-controls` intact; version bumped to v3.1 with a new "Last updated"; legal sign-off recorded
- [ ] i18n keys renamed (`brainClone` → `learnerProfile`, `aiTutors` → `aivoTutors`) with no orphaned keys
- [ ] Casing pass: no `AIVO ` in prose strings; plan display names read "Aivo Free / Pro / Premium / Enterprise"
- [ ] Footer Platform column reordered; Trust promoted to a top-level nav group
- [ ] Institutional routes consolidated under `/institutions/*` with redirects from the three old routes
- [ ] Plan-catalog drift tests and the help-center registry drift test green

## PR 2 — global chrome

- [ ] Header height 68px, `rgba(255,255,255,.92)` + backdrop blur, 1px `#F1F5F9` bottom border
- [ ] CTA state changes with the audience path; never three equally dominant CTAs
- [ ] Mega menu: 620px max, centered, `shadow-2xl`, Esc closes, focus returns to the trigger
- [ ] Drawer: focus trapped, Esc closes, focus restored, body scroll locked, every row ≥44px, full hierarchy + Login + Start free + discovery call + partner action + language
- [ ] Drawer slide suppressed under `prefers-reduced-motion`
- [ ] RTL: drawer opens from the inline-start edge, arrows flip, no `left`/`right` in ported CSS
- [ ] Footer bottom bar text is `#6B6383` on `#FBFAFE` and passes 4.5:1
- [ ] Consent banner: two equal-weight buttons, nothing pre-ticked, no analytics event fires before opt-in (verify in the network tab)
- [ ] Skip link is the first tab stop and reaches `main#main`

## PR 3 — homepage and platform

- [ ] Eight homepage sections, in design order, wedge visually dominant
- [ ] Hero copy verbatim; H1 clamp endpoints 30px/58px; tracking `-0.02em`; line-height 1.08
- [ ] Hero blob field matches: 480×480 violet at `.4` and 460×460 cyan at `.28`, both `blur(70px)`, positioned with `inset-inline-*`
- [ ] No Aivo Pad and no tutor count in the hero
- [ ] Audience cards carry job-to-be-done copy and fire `audience_selected`
- [ ] Every synthetic example carries its badge
- [ ] Comparison table names no competitor and claims no unsupported superiority; scrolls at ≤760px rather than squashing
- [ ] Deep purple section is `#2E1065`; glass cards `rgba(255,255,255,.1)` / `.22` border / `blur(6px)`
- [ ] Focus and Pad render as gated/secondary, never equal to the wedge
- [ ] Final CTA band copy and both CTAs change with the selected path
- [ ] Product tour: captions, transcript, pause, ← → and space keys, static alternative; autoplay off under reduced motion; it is a page, not a modal
- [ ] Six product pages match their per-product capture and four capability cards

## PR 4 — family funnel

- [ ] Every price, trial term, seat count, weekly-minutes figure, and tutor inclusion comes from the catalog API at runtime (grep the diff for literals)
- [ ] Annual tab renders disabled with its gate note while `pricing.annual.enabled` is false
- [ ] Sibling, partner, scholarship, founding-family, and Focus cards render their pending copy from flags; no percentage computed in copy
- [ ] Signup handoff links to `appHostUrl('/signup')` absolutely; attribution passes through as an opaque ID
- [ ] Cohorts A–F each render exactly one primary action
- [ ] Cohort B shows no upgrade offer; cohort E shows no billing CTA; cohort D suppresses the Premium suggestion by default
- [ ] Cohort F suppresses every offer until recovery succeeds; the trial-extension banner appears only on backend-confirmed eligibility
- [ ] Recovery flow covers issue → link sent → recovered, plus the failed-recovery escalation
- [ ] Copy contains no distress exploitation, parent shaming, diagnosis or treatment implication, promised gains, or infantilizing language

## PR 5 — institutional and partner funnels

- [ ] Target-profile honesty is stated up front on the districts page
- [ ] SIS/LMS integrations shown as "only where supported", never as a flat capability
- [ ] Pilot price lines respect `pricing.pilot.state` (public / gated / hidden), default gated
- [ ] Pilot CTAs prefill the discovery form's preferred-pilot field
- [ ] Discovery form is two steps; step 1 validates name and email; submit blocks on the privacy acknowledgement
- [ ] `ErrorSummary` uses `role="alert"`, links each message to its field, moves focus to the first invalid field, preserves typed values
- [ ] Confirmation offers scheduling with a one-business-day fallback and does not imply qualification or pilot approval
- [ ] Partner routes use a discussion CTA only; no self-service signup anywhere on the path
- [ ] Partner page carries the "what we won't imply" guardrail; no named relationship renders while `partners.namedRelationships.enabled` is false
- [ ] Provider role selector swaps panel copy and CTA label for all six roles
- [ ] Five functioning levels use growth framing; no deficit labels

## PR 6 — trust, evidence, Pad, system states

- [ ] Every assurance row renders through `StatusChip`; the seven color triples match exactly
- [ ] SOC 2 reads in progress with the expected quarter; penetration test and ACR read planned; no completion badge anywhere
- [ ] Subprocessor table matches `trust.md` row for row, including the AI-training column
- [ ] AI-governance copy states: no proprietary foundation model, training contractually barred, no emotion inference, no diagnosis, solo and helped work never blended
- [ ] Evidence items each carry a level; pending areas render framework / sample reports / methodology, never an empty "coming soon"
- [ ] Pad renders correctly in all five readiness states; no delivery dates, no reservation counts, no purchase CTA before GA
- [ ] Pad bundle card respects `pad.bundles.approved`; institutional device CTA respects `pad.institutional.contractBacked`
- [ ] All six system states render with a real primary action and a route out; no blame language; no offers during an incident
- [ ] Validation state preserves typed input; rate-limit state states the wait and an alternate verification path

---

## Cross-cutting final check (before shipping the set)

- [ ] All six breakpoints, RTL desktop, RTL mobile, 200% zoom, 400% zoom verified on every new route
- [ ] axe clean on every new route
- [ ] Keyboard-only pass: reach and operate every CTA, menu, drawer, tab set, form, and tour control
- [ ] Screen-reader pass on the homepage, family pricing, discovery form, and Trust Center
- [ ] No console errors or warnings on any route
- [ ] Lighthouse: no layout shift from the sticky header, hero image, or font load
- [ ] Every event in `spec/marketing-gtm-aligned-v2.md` §12 fires once, with no PII, and only after consent
- [ ] Flag defaults asserted by tests: flipping the config off restores the conservative branch on every gated surface
- [ ] Copy diffed against the design files: verbatim, no paraphrase

# Marketing frontend — GTM-aligned redesign v2

**Status:** design complete, ready for implementation
**Design source:** `MKT W1–W5 *.dc.html` (this project)
**Repo:** `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` · branch `main`
**Sources of truth honored:** `packages/billing-entitlements/src/plans.ts` (`PLAN_CATALOG`, `PLAN_CATALOG_VERSION` 2026-08-15.1) · `apps/web/src/content/legal/trust.md` v3.0 · `docs/subscription-package-catalog.md` · `apps/web/src/app/(marketing)/layout.tsx`

The public sequence this frontend operationalizes: **win families → prove outcomes → convert institutions → scale through partners.**

Public category: **a neurodiverse-first adaptive learning and learner-support platform.**
Positioning line: **Every learner understood. Every lesson adapted. Every adult aligned.**
Market wedge: **personalized daily support for learners who struggle with conventional instruction.**

Nothing in this document publishes confidential operating targets, forecasts, pipeline counts, unapproved pricing, future security milestones, customer names, pilot counts, or reservation counts. Every commercially sensitive value renders from an approval-gated source (see §11).

---

## 1. GTM-to-website alignment matrix

| GTM element | Site expression | Where | Guardrail |
|---|---|---|---|
| Public category | Hero eyebrow + category comparison table | Homepage §1, §4 | "AI tutor" only as a functional descriptor, never the corporate category |
| Positioning line | H1, verbatim | Homepage §1 | Single H1 per page |
| Wedge | Hero support copy + "first unmistakable outcome" | Homepage §1, §3 | Never lead with tutor count, hardware, or product inventory |
| Family growth engine | Families IA branch, 2 audience pages, pricing, handoff, 6 return cohorts, recovery | MW2 | Free-first; no upgrade offer before first value |
| Institutional evidence engine | Districts, SPED/MTSS, Providers, Paid Pilots, 2-step discovery form | MW3 | Success criteria before implementation; no qualification implied at submit |
| Partner engine | Providers page (6 roles) + strategic partner route + enquiry form | MW3, MW4 | Discussion CTA, never self-service signup |
| Product architecture (8 pieces) | Wedge-first hierarchy, then Teams/Insights/IEP/Focus/Pad | Homepage §5, MW4 product pages | Not equal hierarchy; Focus readiness-gated; Pad never in hero |
| Evidence strategy | 5 evidence areas × 5 levels, labeled | MW5 Evidence | Causal claims absent until independent evaluation exists |
| Trust strategy | Trust Center, 7 statuses | MW5 Trust | A future milestone never renders as complete |
| Pricing direction | Family plans from catalog; institutional pilots approval-gated | MW2 pricing, MW3 pilots | Annual hidden until annual checkout ships end to end |
| Hardware posture | Aivo Pad, 5 readiness states | MW5 Pad | No broad "Buy now" before GA; no speculative dates |
| Geography | US-first acquisition; GCC partner-led, `noindex` routes | MW1 chrome, MW4 partners | No implied government relationships or approved contracts |
| Launch gates | Approval-state props on every gated surface | all | Gate default is the most conservative state |

---

## 2. Current-state terminology audit

Findings against `main` at the time of design:

| # | Current | Location | Action |
|---|---|---|---|
| 1 | `/virtual-brain` route + footer link key `brainClone` | `apps/web/src/app/(marketing)/layout.tsx`, `(marketing)/virtual-brain/page.tsx` | Retire route; 301 → `/platform/learner-profile` |
| 2 | "The Virtual Brain is a governed learner profile…" | `apps/web/src/content/legal/trust.md` §your-controls | Rewrite to "The Learner Profile is a governed record…" |
| 3 | "AIVO Pad" leads the Platform footer column | `layout.tsx` FOOTER.platform | Reorder: How Aivo Works, Learner Profile, Tutors, Teams, Insights, IEP Support, Focus, Pad |
| 4 | Mixed casing: `AIVO Learning`, `AIVO Pad`, `AIVO Free/Pro/Premium` | logo alt text, `plans.ts` `displayName`, i18n `en.json` | Prose casing is **Aivo**; logo asset controls its own casing; plan display names become "Aivo Free/Pro/Premium" |
| 5 | Nav label "AI Tutors" | `layout.tsx` nav + footer | "Aivo Tutors" |
| 6 | `/features` generic route | `(marketing)/features/page.tsx` | Replace with `/platform` overview |
| 7 | `/functioning-levels` as a standalone marketing page | `(marketing)/functioning-levels/page.tsx` | Fold into Special Education & MTSS + Tutors pages |
| 8 | "Brain Clone technology", "Cloud Coach" mascot asset | design-system guide, `apps/web/public/assets/cloud-coach.png` | Internal research materials only; not public marketing names |
| 9 | Trust page reachable only via footer | `layout.tsx` | Promote to top-level **Trust** nav group |
| 10 | Three top-level solution routes for institutions (`/for-schools`, `/for-districts`, `/for-special-education`) | `layout.tsx` FOOTER.solutions | Consolidate into `/institutions/*` (see §5) |

---

## 3. Retired-terms inventory

Never public marketing names: **Brain Clone** (internal research only), **Virtual Brain**, **Cloud Coach**, **AIVO Coach** as a platform-level name, **generic AI tutor** as the company category, **IEP generator**, **automatic compliant IEP**, **diagnostic platform**, **clinical diagnosis**, **guaranteed outcomes**, **replacement for teachers / therapists / special educators / licensed professionals**.

**Calm Space** remains a verified learner-experience capability; it is not one of the eight commercial components and must not appear in navigation or the commercial architecture.

---

## 4. Approved public terminology glossary

| Term | Use | Notes |
|---|---|---|
| Aivo | Company and platform in prose | Not AIVO, Aivo AI, or Aivo Learning Platform in body copy |
| Aivo Learning | Master platform / corporate product | Full legal entity name only in legal or corporate contexts |
| Aivo Adaptive Learner Profile | First reference | **Learner Profile** on subsequent references; "Aivo Learner Profile" is shorthand, not a separate product |
| Aivo Tutors | The fourteen specialists | Tutor names always capitalized (Nova, Sage, Echo…) |
| Aivo Teams | Adult collaboration | Parents, teachers, caregivers, therapists, authorized adults |
| Aivo Insights | Reporting | Progress, engagement, intervention, implementation, outcome |
| Aivo IEP Support | Goal support & documentation | Always paired with human decision authority |
| Aivo Focus | Optional add-on | Always "optional" and readiness-gated |
| Aivo Pad | Learning device | "Purpose-built, distraction-reduced learning device with Aivo integrated from first use" |
| AI tutor | Functional descriptor only | Never the corporate category |
| Functioning levels | Levels 1–5 by name | Growth framing; never "low-functioning" |
| Learner | Default noun for the child | "Your child" when addressing a parent directly |

Casing: sentence case for headings **and** buttons; title case only for product names.

---

## 5. Revised sitemap

```
/                                   Homepage (8 sections)
/platform                           Platform overview — How Aivo Works
  /platform/learner-profile         Aivo Adaptive Learner Profile   ← 301 from /virtual-brain
  /platform/tutors                  Aivo Tutors                     (+ /platform/tutors/[slug])
  /platform/teams                   Aivo Teams
  /platform/insights                Aivo Insights
  /platform/iep-support             Aivo IEP Support
  /platform/focus                   Aivo Focus (readiness-gated)
  /platform/tour                    Product tour (page, not modal)
/families
  /families/iep-neurodiverse        IEP & neurodiverse families
  /families/homeschool              Homeschool families
  /families/pricing                 Family pricing
  /families/get-started             Signup handoff → app host
  /families/welcome-back            Returning-family activation (cohorts A–F, authenticated)
  /families/recover                 Service recovery
/institutions
  /institutions/schools-districts   Schools & districts
  /institutions/special-education   Special education & MTSS
  /institutions/providers           Providers & advocacy organizations
  /institutions/pilots              Paid pilots
  /institutions/implementation      Implementation
  /institutions/discovery           Discovery form (2 steps) + success/scheduling
/trust                              Trust Center
  /trust/privacy-child-data         Privacy & child data
  /trust/security                    Security
  /trust/accessibility               Accessibility
  /trust/ai-governance               AI governance
  /trust/evidence                    Evidence & outcomes
/partners
  /partners/foundations             Foundations & sponsors
  /partners/referral                Referral & advocacy partners
  /partners/research                Research partners
  /partners/government              Government & strategic partnerships
  /partners/enquiry                 Partner enquiry form
/pricing                            Pricing hub (families + institutions + partners)
/why-aivo                           Why Aivo / founder story
/aivo-pad                           Aivo Pad (5 readiness states)
/contact                            General contact
/legal/*                            privacy, terms, cookie, coppa, ferpa, delete-account
/p/[partner]                        Partner landing template (attributed; noindex until approved)
/ar/*                               Arabic routes — unpublished / noindex until partner launch approval
```

Auth lives only on the app host (`appHostUrl()`), per design contract 02/D3: `Log in` → `/signin`, `Start free` → `/signup`.

---

## 6. Funnel maps

**Family funnel.** Landing → audience selected (family) → family page (IEP or homeschool) → pricing (optional) → signup handoff → *app host*: account created → verified → learner added → baseline completed → first recommendation viewed → session 1 → session 3 → first parent summary → (approved annual offer) → referral shared.

**Institutional funnel.** Landing → audience selected (institution) → districts / SPED-MTSS / providers → paid pilots (pilot type selected) → discovery form step 1 → step 2 → submitted → discovery scheduled (or 1-business-day fallback) → trust documents requested → readiness pilot → outcomes pilot → annual agreement → expansion.

**Partner funnel.** Landing or partner referral → partners page → role identified (customer / sponsor / referral / pilot host / research / sponsored access) → partner enquiry → introductory call → program design → sponsored access, hosted pilot, or research collaboration.

**Returning-family / recovery funnel.** Authenticated return → cohort resolution → one primary action per cohort (A resume · B guided first-value sequence · C resume setup + barrier question · D reservation verification · E sponsored activation · F service recovery) → for F: recovery started → recovered → *then* normal plan CTAs; trial extension only on backend eligibility.

---

## 7. Component inventory

Shell: `SiteHeader` (audience-aware CTA), `MegaMenu`, `MobileNavDrawer` (focus trap, Esc, focus restore, scroll lock), `SkipLink`, `SiteFooter`, `ConsentBanner`, `LanguageSwitcher`.

Content: `PageHero`, `SectionHead`, `EyebrowHeadingSub`, `AudienceRouteCard`, `JourneyStepCard`, `CategoryComparisonTable`, `PlatformPieceCard` (wedge / expansion / gated variants), `TutorChip`, `TutorGrid`, `EvidenceLevelRow`, `TrustStatusRow`, `StatusChip` (7 statuses), `SyntheticDataBadge`, `ApprovalGateSlot`, `PricingPlanCard`, `PlanComparisonTable`, `OfferStateCard`, `ProductTourPlayer` (captions, transcript, pause, keyboard, reduced-motion), `PadReadinessMeter`, `RoleSelector`, `CohortPanel`, `SystemStatePanel`.

Forms: `ProgressiveForm` (step dots), `FormField`, `ChipMultiSelect`, `ErrorSummary` (`role="alert"`), `PrivacyAcknowledgement`, `SchedulingPicker` + fallback, `SubmitConfirmation`.

Every gated surface accepts an approval-state prop rather than hardcoding availability.

---

## 8. Copy deck

Canonical strings live in `apps/web/messages/en.json` under `marketing.*`. The designs carry the approved copy verbatim; the notable fixed strings:

- Hero eyebrow: "Neurodiverse-first adaptive learning and learner support"
- Hero H1: "Every learner understood. Every lesson adapted. Every adult aligned."
- Hero support: "Aivo gives learners who struggle with conventional instruction personalized daily support, keeps families and educators aligned, and turns learning activity into progress evidence adults can act on."
- CTAs: "Start free for my learner" · "Book a discovery call" · "See the first Aivo learning journey" · "Explore a partnership"
- Family job: "Help your child learn in a way that works for them — and see meaningful progress." (rendered without em dash in production copy)
- Homeschool job: "A personalized system that helps you teach, stay flexible, and know what comes next."
- Honesty strings: "Not yet measured" · "Solo work and helped work are never blended into one score." · "No completed SOC 2 report exists today, and we do not claim one."

Prohibited in copy: homework-distress exploitation, parent shaming, diagnosis or treatment implication, promised learning gains, infantilizing older learners, computed discount percentages, invented sibling percentages, speculative delivery dates.

---

## 9. CTA matrix by route and audience

| Route / state | Primary | Secondary | Tertiary |
|---|---|---|---|
| Homepage, no path selected | Start free | Book a discovery call | — |
| Homepage, family path | Start free for my learner | See family pricing | — |
| Homepage, institution path | Book a discovery call | Start free | — |
| Homepage, partner path | Explore a partnership | Book a discovery call | — |
| Family pages | Start free for my learner | See family pricing | — |
| Family pricing | Try Pro free for 14 days | Start on Free | Try Premium |
| Signup handoff | Continue to signup (app host) | Log in | — |
| Cohort A | See today's recommendation | Resume learning | approved annual offer (gated) |
| Cohort B | Start session 1 of 3 | — | *no upgrade offers* |
| Cohort C | Resume setup | barrier question | — |
| Cohort D | Continue with Aivo on your current device | Verify reservation details | — |
| Cohort E | Activate sponsored access | — | *no billing CTAs* |
| Cohort F | Recover my access | Check system status | *no offers until recovered* |
| Institutional pages | Book a discovery call | See paid pilots | Request trust documents |
| Paid pilots | Scope a readiness pilot | Scope an outcomes pilot | — |
| Discovery success | Pick a time | Request trust & procurement documents | — |
| Partner pages | Explore a partnership | — | *never self-service signup* |
| Trust / Evidence | Request trust documents | Book a discovery call | — |
| Aivo Pad | per readiness state (§11) | Continue on your current device | — |

Never three equally dominant CTAs in one header state.

---

## 10. Form and validation specification

**Institutional discovery — step 1:** full name*, work email*, role, organization, organization type, approximate learner count.
**Step 2:** target learner population (multi), primary challenge, use case, executive sponsor status, budget path, procurement timeline, preferred pilot (prefilled from pilot CTA), target start date, required integrations (multi), country & region, optional message, privacy acknowledgement*.

**Partner enquiry:** organization*, organization type, contact name, work email*, region, intended role, optional success description.

Validation: inline on blur plus an `role="alert"` error summary above the form; each message programmatically associated (`aria-describedby`) and focus moved to the first invalid field; typed values never cleared; submit disabled only while in flight, never as the sole error signal.

Submission: confirm receipt, explain the discovery stage, offer scheduling, provide a 1-business-day fallback when scheduling is unavailable. Confirmation copy must not imply the account is qualified or a pilot approved. Partner confirmations must not imply partnership, endorsement, or program approval.

---

## 11. Approval-state specifications
**Pricing.** Family amounts, trial length, card policy, inclusions, and seat limits render from `GET /api/billing/plans` (backed by `PLAN_CATALOG`); no plan value is typed into markup. Annual prices stay hidden until annual checkout works end to end. Discounts are never computed in static copy. Sibling offer: slot with `pending | approved`, percentage only from the promotion source. Institutional pilot pricing: `public | gated | hidden`, default `gated`. Aivo Focus: readiness-gated; availability and price absent until criteria are met.

**Claims and evidence.** Every claim carries one of: capability evidence · customer observation · pilot finding · independent evaluation · causal result. Only approved items render. Pending items render substance (measurement framework, sample reports, implementation methodology), never an empty "coming soon".

**Trust status.** Every item carries one of: independently verified · internally tested · contractual · self-assessed · in progress · planned · not publicly disclosed. Current values mirror `trust.md` v3.0: SOC 2 Type II *in progress* (report expected Q4 2026), independent penetration test *planned*, WCAG 2.2 AA *internally tested*, ACR *planned*, COPPA and FERPA *contractual + self-assessed*.

**Aivo Pad readiness.** `verify → field → fulfill → bundles → general`. Deposit holders always have a dedicated path. No broad "Buy now" before general availability. No speculative delivery dates, reservation counts, or waitlist theatre when a limited quantity ends. Institutional device programs require contract-backed status. Bundles including Premium or Focus appear only when both are approved and operational.

---

## 11a. Approval-flag registry

Every commercially or legally sensitive surface reads one flag. Flags are resolved server-side, default to their most conservative value, and are never inverted by a client query param. A missing or unreadable flag resolves to the conservative default (fail closed).

| Flag | Surface | Type | Conservative default | Decision owner | Unblock criteria |
|---|---|---|---|---|---|
| `pricing.annual.enabled` | Family pricing annual tab; Cohort A annual offer | boolean | `false` | Billing eng + Finance | Annual Stripe prices live, annual checkout passes end-to-end e2e, proration verified |
| `pricing.sibling.state` | Family pricing sibling card | `pending \| approved` | `pending` | Pricing & promotion owner (Finance) | Promotion approved in the promotion source of truth with an expiry date and a stated percentage |
| `pricing.scholarship.enabled` | Family pricing scholarship card | boolean | `false` | Partnerships + Finance | Funded pool exists, application flow live, decision SLA published |
| `pricing.pilot.state` | Paid pilots price lines | `public \| gated \| hidden` | `gated` | Sales leadership | Approved public ranges per learner band; legal review of published commercial terms |
| `focus.readiness` | Aivo Focus product page, pricing add-on card | boolean | `false` | Product + Trust | Supervision controls shipped, billing add-on operational, safety review signed |
| `pad.readiness` | Aivo Pad page, Cohort D | `verify \| field \| fulfill \| bundles \| general` | `field` | Hardware program lead | Stage gate signed; fulfillment data verifiable; no date published without a confirmed one |
| `pad.bundles.approved` | Pad bundle card | boolean | `false` | Hardware + Finance | Premium and Focus both approved and operational; inventory counted |
| `pad.institutional.contractBacked` | Institutional device program CTA | boolean | `false` | Sales + Legal | Executed agreement on file for the requesting organization |
| `trust.soc2.status` | Trust Center assurance row | 7-status enum | `in_progress` | Security + Compliance | Auditor report issued; only then `independently_verified` |
| `trust.pentest.status` | Trust Center assurance row | 7-status enum | `planned` | Security | Test complete and NDA summary available |
| `trust.acr.status` | Trust Center + Accessibility page | 7-status enum | `planned` | Accessibility lead | External audit complete; ACR published |
| `evidence.<item>.level` | Evidence & outcomes rows | 5-level enum | lowest supportable level | Research lead | Evidence exists at the claimed level, including null results |
| `partners.namedRelationships.enabled` | Partner logos or named relationships | boolean | `false` | Legal + Partnerships | Formal agreement plus written naming permission |
| `locale.ar.published` | Arabic routes, RTL entry points | boolean | `false` | Regional partnerships | Partner launch approved; translation and legal review complete |

**Enforcement.** A CI check fails the build when a gated string is present in markup instead of behind its flag: prices, trial lengths, seat limits, pilot ranges, delivery dates, assurance-complete language, and named partner relationships. Flag defaults are asserted by a test so a config regression cannot silently open a gate.

**Escalation.** Flipping a flag requires the named owner plus, for `trust.*` and `partners.namedRelationships`, legal sign-off recorded in the change. Flag flips are logged with actor and timestamp; the Trust Center's "Last updated" date follows any `trust.*` change.

---

## 11b. trust.md copy change

The terminology audit requires one edit to a published legal document. The exact before/after, companion changes, and acceptance criteria live in `docs/design/trust-md-copy-change.md`. Substance is unchanged; only the retired product name is replaced, and the revision needs legal sign-off with a version bump to v3.1.

---

## 12. Analytics annotation map

Acquisition: `landing_page_viewed`, `audience_selected`, `campaign_source`, `partner_referral_source`, `product_tour_opened`, `tour_step_viewed`, `pricing_viewed`, `plan_selected`, `institutional_pilot_viewed`, `partner_page_viewed`.

Family conversion: `family_signup_started`, `signup_handoff_completed`, `account_verified`, `learner_setup_started`, `baseline_completed`, `first_recommendation_viewed`, `first_tutor_session_completed`, `third_tutor_session_completed`, `first_parent_progress_summary_viewed`, `annual_plan_selected`, `referral_shared`, `referral_converted`.

Institutional conversion: `institutional_form_started`, `form_step_completed`, `form_submitted`, `discovery_scheduled`, `pilot_type_selected`, `trust_document_requested`.

Service recovery: `recovery_page_viewed`, `access_recovery_started`, `access_recovered`, `recovery_failed`, `trial_extension_confirmed`.

Rules: no PII in any property; analytics fire only after consent opt-in; learner-level identifiers never leave the app host; campaign and partner attribution travel through the signup handoff as opaque IDs.

---

## 13. Accessibility annotations

Landmarks: one `header[role=banner]`, `nav[aria-label]` per menu, `main#main`, `footer[role=contentinfo]`; skip link is the first tab stop.
Headings: exactly one `h1` per page, no level skips.
Drawer and dialogs: focus trapped, Esc closes, focus restored to the trigger, body scroll locked, `aria-modal` set.
Forms: programmatic labels, `aria-describedby` hints, error summary with `role="alert"`, focus to first error.
Targets: 44×44 CSS px minimum on all interactive elements, including mobile nav rows and language toggles.
Contrast: body text ≥ 4.5:1; 12px footer text uses `#6B6383` on `#FBFAFE` (asserted by the marketing axe scan).
Motion: `prefers-reduced-motion` disables tour autoplay and transitions; per-level motion budget honored (Standard 8 concurrent, Pre-Symbolic 0).
Reflow: 320px single column with no horizontal scroll; 200% and 400% zoom verified; wide tables scroll inside a labeled region.
RTL: full mirroring using logical properties (`inset-inline-*`, `margin-inline-*`); Arabic routes `noindex` until approved.
Media: tour has captions, transcript, pause, keyboard control, and a static alternative.
Cognitive load: one primary action per screen; plain language; synthetic data always labeled.

---

## 14. Engineering handoff

**PR 1 — terminology and routes.** Apply §2 and §3: retire `/virtual-brain` (301 to `/platform/learner-profile`), rewrite the `trust.md` "Your controls" paragraph, rename i18n keys (`brainClone` → `learnerProfile`, `aiTutors` → `aivoTutors`), fix casing across `en.json` and `plans.ts` display names, reorder the footer Platform column. Drift tests must stay green.

**PR 2 — global chrome.** Header with audience-aware CTA state, five-group mega menu, accessible mobile drawer, Trust promoted to top-level, consent banner with equal-weight choices and analytics off until opt-in.

**PR 3 — homepage and platform pages.** Eight homepage sections, `/platform` overview, six product pages, product tour page.

**PR 4 — family funnel.** Two audience pages, pricing from the live catalog, signup handoff, authenticated cohort router (A–F), recovery flow.

**PR 5 — institutional and partner funnels.** Four institutional pages, two-step discovery form + scheduling and fallback, partner routes, partner enquiry, partner landing template with attribution.

**PR 6 — trust, evidence, Pad, system states.** Trust Center with the 7-status component, Evidence page with the 5-level model, Pad readiness state machine, all error/outage/offline/validation/rate-limit states.

**Hard failures.** Any hardcoded price, trial length, or seat limit; any annual price before annual checkout ships; any completed-status badge for SOC 2, penetration testing, or an ACR; "Brain Clone", "Virtual Brain", or "Cloud Coach" in public copy; a `0%` where a measure does not exist; an upgrade offer on a cohort-F or sponsored-access surface; a Pad purchase CTA before general availability; PII in an analytics property; a synthetic screenshot without its label.

---

## 15. Design acceptance checklist

- [ ] Hero copy matches §8 verbatim; no Pad and no tutor count in the hero
- [ ] Header never shows three equally dominant CTAs; CTA adapts per path
- [ ] Mobile drawer: focus trap, Esc, focus restore, scroll lock, 44px rows, language toggle
- [ ] Eight homepage sections present, in order, with the wedge visually dominant
- [ ] All synthetic examples labeled; no fabricated product screens
- [ ] Category comparison names no competitor and claims no unsupported superiority
- [ ] Prices, trial terms, and seat limits come from the catalog API at runtime
- [ ] Annual pricing hidden; sibling, scholarship, partner, founding-family, and Focus states render from approval flags
- [ ] Every trust item shows one of the seven statuses; nothing future reads as done
- [ ] Every evidence item shows its level; pending areas show framework, samples, or methodology
- [ ] Institutional form is two steps with an accessible error summary; confirmation implies no qualification or approval
- [ ] Partner routes use a discussion CTA only; no implied endorsement, exclusivity, or procurement
- [ ] Pad renders correctly in all five readiness states; no dates, no pre-GA purchase CTA
- [ ] Cohorts A–F each show exactly one primary action; F suppresses all offers until recovery succeeds
- [ ] Analytics events named per §12; none carry PII; none fire before consent
- [ ] 1440 / 1280 / 1024 / 768 / 390 / 320 verified; RTL desktop and mobile verified; 200% and 400% zoom verified
- [ ] axe scan clean on every new route; contrast verified on 12px footer text

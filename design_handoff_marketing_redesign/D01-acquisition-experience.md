# D01 — Marketing acquisition experience (no brand replacement)

> **Implementation status (2026-09-21):** shipped on `claude/tender-newton-6mf5c3` — homepage seven-band recomposition `2b5f2871`; plan-card inclusion rows from the catalog view model `6cbb6dce`; `/start` campaign landing `6d08fa41`; six-step get-started `10b8ce6e`; durable discovery/partner intake (§6's M05 gap) `cf3ad452`; figure-honesty polish `1298270b`. §5's usability sessions and the served-page comparison after publication are operator steps and were not performed here.

Audit: 2026-09-21 additional review (M01–M05). Scope: homepage, family pricing,
getting-started, institutional discovery, partner enquiry — as ONE consistent
acquisition journey. **Preserve** the brand, tokens, responsive primitives,
localization, routing, the real Free $0 signup architecture and the existing
components. This is a message/composition/conversion redesign, not a reskin.

Public language is **Aivo Adaptive Learning Engine**. No model/provider
internals, no clinical/diagnosis/$500 equivalence, no invented efficacy or
testimonials, no private child examples.

This spec is the design contract for the M03/M06 slices deferred from C11 and
the M05 intake slice deferred from C12. The commercial-truth defects (M02 false
Free seats, M07 free-course markup) and the M04 collector + M05 self-loop CTA
are already fixed in source (see the 2026-09-21 remediation ledger).

## 1. Information hierarchy

Every acquisition surface answers a new parent's four questions in order:
**what do I get free · what will my child do · what will the result tell me ·
how does tomorrow's learning change.** Schools/partners get obvious separate
routes without competing equally in the hero.

### Homepage (`app/(marketing)/page.tsx`) — consolidate the 13-band composition
Target composition (retire/merge duplicates; do not append more bands):
1. **Hero** — one parent benefit + the primary action `Start my child's free assessment`; one honesty line: "Create your parent account, add your child and choose Aivo Free. No payment required." Secondary, visually subordinate: `For schools` / `For partners`.
2. **The free assessment, explained** — what the parent does, what the child does, the initial profile they receive (near the hero).
3. **One labeled example** — reuse `ProfileToLessonExample` (synthetic, labeled): profile → reason for the next lesson → adapted activity.
4. **Ongoing value** — adaptation + authorized adult insight; breaks/resume are normal.
5. **School / home continuity** — connect a supported school LMS *where available*, or use syllabus / weekly-plan uploads in supported school/home/out-of-school contexts. State actual availability; never imply an LMS/district account is mandatory or that teachers approve routine coursework.
6. **Plans** — Free vs paid, precise per-learner value (from the VM, see §2).
7. **FAQ / trust** entry points.

De-duplicate the three audience/path bands into one "who is this for" band that links out; fold `FirstOutcomeSection` into the labeled example (strip any first-week/"by Friday" framing).

Copy (headline/body/actions) per the audit's "Recommended public message" — publish only when the assessment/result journey passes its release checks.

### Family pricing (`FamilyPlanCards` + `FamilyPricingExperience`)
- Free vs paid trials unmistakable; **no mandatory card for Free**; selected-plan intent preserved through the existing signup handoff.
- Per-learner subjects / weekly time / **care-team seats** derived from the typed `FamilyPlanVM` (`family-pricing-types.ts`), NOT static bullets. Free = one parent account, **zero** additional care-team seats (already enforced in source + a drift-gate assertion).
- No internal catalog/version/checkout-disagreement disclaimers in customer copy.

### Getting started (`app/(marketing)/families/get-started/page.tsx`)
Journey, exactly: **account → add child → choose a plan (Free is valid, $0, no card) → assessment (with breaks/resume) → review profile → adapted learning.** Remove "four steps / one sitting" framing; state boundaries and actual eligibility plainly.

### Institutional discovery & partner enquiry
Short intake at the decision point (see D03 §Enquiries below); destination-page CTAs focus it (M05 — already wired to `#intake`). States: sending, received, retry, validation, rate-limited, unavailable, email fallback. **No false "booked" state** — distinguish "request received" from "meeting booked".

## 2. Component contracts (real state mapping)

- **Pricing rows:** add a pure `planFeatureRows(plan: FamilyPlanVM): FeatureRow[]` deriving `{ subjects, weeklyMinutes|unlimited, careTeamSeats }` from the VM; render with ICU label templates (labels only, quantities from the VM). Add `familyPricing.featureRows.*` keys to all 10 locales (source `en.json`, then `pnpm i18n:mt`). The drift gate requires `plans.<id>.points` stay length-4 — either keep the 4 qualitative points and add a VM-derived seats row, or migrate points→rows and update the gate's ARRAYS contract in the same change.
- **Getting-started steps:** data-driven from `gtm.getStarted.steps`; add the plan-choice step; keep steps as an array the gate can length-check.
- **Attribution + analytics:** already wired — `MarketingAnalyticsProvider` installs the consent-aware collector on every marketing route; instrument hero/header/pricing CTAs with the existing closed `MarketingEvent` names (no new event names outside the union).

## 3. States (every surface)
Loading · empty · denied · expired · offline · error · pending · success. For pricing: `degraded` (copy + safe CTA only, no figures) per the VM.

## 4. Responsive / accessibility
Desktop / tablet / 320px reflow; long translations + RTL; keyboard order + visible focus; screen-reader landmarks (`header[banner] → main#main → footer[contentinfo]`, skip link first); reduced motion. The consent banner is a complementary region after `main`, never a modal.

## 5. Acceptance criteria
- Render all plan variants: visible text and JSON-LD agree; Free promises no extra care-team seats (enforced).
- Header/hero/pricing actions preserve plan intent and the existing signup.
- Five-second / message-test and task-based usability checks with parents AND school staff; record findings (never fabricate scores). Users must identify: what is free, what they receive, how to start, and whether Aivo fits their school/home context.
- Compare actual served pages after authorized publication using the C10 artifact-identity check; do NOT mark old live strings fixed because a snapshot test passed.

## 6. Named backend gaps / contracts this depends on
- `FamilyPricingViewModel` (served) — the only source of pricing figures.
- Durable lead intake (M05 deferred slice): a `LeadForm` over `comms-svc` demo-request/lead with dedupe/idempotency + a returned reference id; distinguish request-received from booking.
- The consent-aware collector (`/api/marketing/collect`) — shipped.

# One product: sign-in, family and care team, assessments, IEP and the public site (D15)

Review of 2026-12-14, on the integration branch at `6749aab79`. Five reviews read the code without building or running it: authentication and onboarding, the family surfaces (parent, caregiver, family), the educator surfaces (teacher, therapist, school staff, facilitator), assessments and the IEP, and the public site with a theme comparison across every interface. The detailed reviews, with `path:line` evidence for every finding, are in `one-product/`. The lead checked every P0 against the code and spot-checked the leading P1s; the claims checked are marked "verified" below.

| Review | File | Findings | P0 | P1 | P2 |
| --- | --- | --- | --- | --- | --- |
| Sign-in, account entry, onboarding (web, mobile, platform admin) | `one-product/auth.md` | AU-1 to AU-30 | 0 | 14 | 16 |
| Parent, caregiver and family (web, mobile) | `one-product/family.md` | FA-1 to FA-25 | 2 | 13 | 10 |
| Teacher, therapist, school staff, facilitator | `one-product/educators.md` | ED-1 to ED-25 | 2 | 13 | 10 |
| Assessments and the IEP (every role) | `one-product/iep-assessment.md` | IA-1 to IA-30 | 5 | 19 | 6 |
| Public site and the theme matrix | `one-product/marketing-theme.md` | MT-1 to MT-21 | 0 | 14 | 7 |
| **Total** | | **131** | **9** | **73** | **49** |

The colour counts in the theme matrix can be reproduced from the repository root with `one-product/count-colours.mjs` and `one-product/surfaces.json` (command in `marketing-theme.md` section 2.3).

## The picture in short

1. **The colours are mostly right already.** `packages/design-tokens` resolves every theme, the default "warm" one included, to the D1 values. The signed-in parent, caregiver, teacher, therapist, staff and IEP shells show ink actions on the cool page with the official logo, and auth web has no raw colour at all. Recolouring is not the main job.
2. **What breaks "one product" is structure.**
   - **Parents:** a parent can meet at least five home designs inside four kinds of chrome (FA-1).
   - **Educators:** a teacher can meet up to seven homes in three styles (ED-3).
   - **IEP:** five web IEP interfaces sit on two data planes (IA-14 to IA-16).
   - **Sign-in:** three generations of sign-in still ship on web and three on mobile (AU-4).
   - **Without a shell:** `/family/**`, `/assessment`, `/profile-review` and onboarding have no shell, logo or language switch (FA-2, IA-19).
   - **Navigation:** parents have 14 primary destinations and teachers 13, against V2's limit of five (FA-13, ED-22).
3. **Some people cannot get in at all.** Counselors, paraprofessionals and case managers are sent to a page that refuses them, and its only button sends them back to it (ED-1, verified). Interveners and school nurses can be provisioned but cannot sign in (ED-2, verified).
4. **Some screens tell adults things that are not true.**
   - **Overstated support:** the parent home's "With support" bar adds independent mastery into the percentage, so it overstates how much help a child needed (FA-4, verified).
   - **Failed reads shown as empty:** failed reads show as "add a learner", 0 lessons or "no goals" (FA-5, ED-19, verified).
   - **Updates that do not happen:** the legacy IEP, which production tenants see, says it updates itself "in real time" (IA-1, verified). The staff IEP authoring screens (W4) show "Applied in lessons" when nothing applies it (IA-3).
5. **Plans and consent are not safe enough.**
   - **Accommodations:** one tap on a 24 by 42 px switch turns off an accommodation in the plan in force, with no confirmation (IA-2, verified).
   - **Parent consent card:** it shows only the first six changes, never says a proposal came from AI, and gives Decline less weight than Approve (IA-5).
   - **Language:** the legacy parent IEP, consent and signature are English only (IA-4).
6. **Language and documents lag behind.**
   - **Catalogues:** they are complete in all ten locales, but many screens bypass them: the IEP planes, the adult workspace, the facilitator workspace, PDFs and emails (IA-6, ED-13, FA-12, AU-14).
   - **Family report:** built in the browser in English, it cannot print non-Latin text (FA-6).
   - **IEP copy:** families cannot get a readable copy of the IEP (IA-7).
   - **Emails:** they use another visual system and say "AIVO Learning" (MT-13, AU-14).
7. **The visual exceptions are a short, known list.** Some screens keep their own look:
   - **Public site:** for English visitors it shows the retired warm look of cream, forest ink, violet pill buttons, Manrope and DM Sans (MT-6, verified). Other locales get a different header.
   - **Own palettes:** the adult workspace still uses forest green (FA-3, ED-6). The assessment invitation uses its own palette and types "AIVO Learning" (MT-12). The canonical IEP code has a second palette (MT-17).
   - **Focus:** 696 violet focus utilities override the approved blue focus ring (MT-9).
   - **Violet adult actions:** adult actions are violet on sign-in, the assessment runner, `/family/[learnerId]/*` and the mobile adult screens (AU-1, MT-10, verified for web sign-in).
   - **Mobile type:** mobile never loads Inter (AU-11, MT-11).
8. **D12 has not reached adults or the public site.** The home page, families pages, platform pages and a live tutor directory still sell "14 tutors" and named tutors (MT-1, verified), and parents still see tutor characters (FA-7). The approved marketing samples predate D11 and D12, so the marketing rebuild has no valid sample to build from (MT-2).
9. **The checks that hold the product steady skip these areas.** The claims gate, the raw-colour check, the i18n audit and the logo gate all skip `components/gate3`, which renders most English public pages. The raw-colour check covers only 48 adopted files. No check covers the IEP, family or onboarding folders (MT-7, FA-14, IA-20).

## Every P0

| ID | Finding | Status |
| --- | --- | --- |
| ED-1 | Counselors, paraprofessionals and case managers land on a refusal whose button loops back (`lib/auth/roles.ts:25-31`, `app/teacher/layout.tsx:8`, `components/shell/RoleDenied.tsx:20`) | Verified |
| ED-2 | Interveners and school nurses can be provisioned (`services/identity-svc/src/routes/district.ts:1314-1315`) but are missing from the web role map (`lib/auth/identity.ts:12-28`) | Verified |
| FA-4 | "With support" is `(independent + withSupport) / assessed`, shown beside "On their own" (`components/parent/ParentHomeV2.tsx:763,797-809`) | Verified |
| FA-5 | Failed reads render as empty or zero (`app/parent/progress/page.tsx:24-35`, `app/parent/learners/[learnerId]/page.tsx:53-58`, `lib/api/index.ts:957-967`) | Verified |
| IA-1 | Legacy IEP "Live" pill and "updates in real time" (`components/iep/LivingIEP.tsx:236-248`); only team actions update it | Verified (pill); data path from the review |
| IA-2 | One-tap accommodation switch-off, no confirmation (`components/iep/LivingIEP.tsx:712-745`) | Verified |
| IA-3 | "Applied in lessons" on confirm (`StaffIepDraftSections.tsx:212-219`); DV2-2 is open | From the review |
| IA-4 | Legacy parent IEP, consent and signature English only (`ParentIepReview.tsx`) | From the review; legal question |
| IA-5 | Consent card shows six changes (`slice(0, 6)`), no AI origin, weaker Decline | From the review |

Two P1 findings become P0 under a condition: MT-4 (pilot outcome figures published with no claims-registry record while efficacy claims are withdrawn) if a release relies on them, and MT-8 (31 of 68 marketing pages are dead behind redirects, and the dead code holds six unregistered parent quotes) if a redirect is removed.

Checked on 2026-12-14, after the owner answered the claims choices (DECISIONS D15):

- **The six quotes are composites in the data.** The six quotes in the dead `FamilyExperiences.jsx` are the same texts as records PT-01 to PT-06 in `packages/case-study-kit/data/public_case_study_payload.json`. All six have `verification_status: "COMPOSITE_PILOT_FEEDBACK_PREVIEW"` and placeholder hashes (`preview-sha256-...`). `packages/case-study-kit/src/parent-accounts.ts:103-113` publishes only `VERIFIED_GUARDIAN_CONSENT` or `DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE` records with a real consent hash, noting that "a composite is not a parent's account".
- **The source of the pilot averages is not named.** `components/gate3/pilotData.ts` calls them "reported averages", and `pilotMessages.json` says "Measured in the pilot". The case-study payload's disclosure reads "Privacy-Preserving Digital Twin Telemetry (N=47) calibrated to multi-site pilot aggregates", and its generator is `packages/analytics-case-study/scripts/generate_calibrated_case_study.py`. The registry record has to say which source the public averages come from.

## What must stay

- **Tokens and shells.** The token layer, `RoleAppShell` and `ParentShell` with ink actions, `AivoLogo` with translated alt text, one navigation registry (`@aivo/nav-registry`) for web and mobile, and the shared home contract mirrored on mobile.
- **Honest states.**
  - Degraded metrics shown as unavailable.
  - "Not measured" instead of an invented value.
  - `NotEnabledState`.
  - "Nothing happens until you say so" on AI proposals.
  - The approval copy that says approving does not prove the change took effect.
- **Access entry.** The V2 access entry's autocomplete, focus handling, enumeration-safe copy and capability-gated methods. The learner PIN gate with its calm wrong, locked and unavailable states and 64 px keys. The guardian PIN reset.
- **IEP review and evidence work.**
  - The canonical consent control, with equal grant and decline.
  - The typed recommendation review with a required review chain and stale-version handling.
  - The provider-minutes rules.
  - Document import, where every item is accepted or rejected one at a time.
  - The assessment runner's "Not yet observed" option and its autosave.
  - The honest provisional and deferred baseline states.
- **Public site patterns.** `ParentAccounts` publishes only verified, consented parent accounts. `/trust/security` renders through `GovernedClaim`, the pattern every claim should follow.
- **Catalogue parity.** Every adult namespace has parity across the ten locales.

## Where each area is assigned

The target, rules, lanes, phases and open choices are in `../one-product/BRIEF.md`. Each agent's prompt in that folder names the findings it owns.

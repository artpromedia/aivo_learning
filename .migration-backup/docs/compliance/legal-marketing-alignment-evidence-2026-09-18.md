# Legal + free-assessment marketing alignment — implementation evidence

Date: 2026-09-18 · Branch: `claude/modest-ritchie-cr6mu4` · Base: `origin/main`
(audit baseline `6de8de57`).

This report records what was implemented for the two 2026-09-18 review packs
(legal-document alignment C1–C6; free-assessment marketing C1–C4) and the
design handoff `D3 Legal Privacy Experience` / `D1/D2`. It distinguishes tests
executed from work deferred, and names the evidence that remains external.

**This is not a whole-platform production clearance.** It is a readiness
statement for the legal/privacy and free-assessment-marketing scope only.
No deploy or publish was performed; synthetic fixtures only.

## Commits (this branch, on top of the merged CI-green base)

| SHA | Scope |
|---|---|
| `51626146` | iOS E2E Maestro scroll budget (post-deploy flake; not an app bug) |
| `ff3df3ad` | Legal C3 — cbmProbes learner scoping + truthful deletion states |
| `555efe0d` | Marketing M-C1/M-C2 — consent before child-data; evidence-derived results; real report timestamps |
| `4e3b5866` | Legal L-C1 — finalized public legal copy; one confidentiality rule; publication metadata; guard extension; engine rename |
| `8334f770` | Legal L-C4 — cookie policy matches the real banner; email register reconciled; DPA approved form |
| `b256cf08` | Legal L-C5 — Terms aligned to the plan catalog |
| `cd561265` | Marketing M-C3 — evidence-badge correction; jargon removal; Free kept honest |
| (this commit) | Marketing M-C4 payload safety + L-C2 purpose policy + this report |

## Claim → evidence map

| Requirement | Where | Verified by |
|---|---|---|
| One learner-confidentiality rule across Privacy/Terms/COPPA/FERPA/Trust; no shared training or cross-learner reuse of private records or derivatives; de-identification is no exemption; legacy consent cannot override | `content/legal/*.md` | `legal-publication-guard.test.ts`, `check-public-claims.mjs`; policy encoded machine-side in `packages/aivo-intelligence-contracts/src/privacy.ts` |
| `model_training` consent grant authorizes NOTHING for private learner data | `privacy.ts` `authorizedLearnerDataPurposes` | `privacy.test.ts` (L-C2 block) |
| cbmProbes scoped through the learner's series; unverified purge never reports `erased:true`; export A excludes B; erase A preserves B | `services/compliance/dataRights.ts` | `data-rights-isolation.test.ts` (5) |
| Guardian consent verified BEFORE child-data processing (web route 409, BFF gate, runner beat); honest `in_app_attestation` method + evidenceRef; fail-closed on missing session/tenant | web baseline route, `bff/[svc]/[...path]/route.ts`, `AdaptiveBaselineRunner.tsx` | `consent-ordering.test.ts` (3) |
| Evidence-derived results (M04): sensory/pacing/guide from this learner's evidence; two learners differ | `derive-profile.ts`, `brain-review/page.tsx` | `brain-profile.test.ts` (10) |
| Real report timestamps (M05); no constructed relative dates | `services/family-svc/src/routes/reports-recs.ts` | `reports-live-timestamps.test.ts` |
| Cookie policy matches the rendered banner; `aivo.marketing.consent` + first-party analytics inventoried; not called anonymous; decline discards queued; withdraw stops sending | `content/legal/cookie.md`, `lib/marketing/analytics.ts` | `consent-behavior.test.ts` (10) |
| Unmeasured academic outcomes carry no evidence badge (M07) | `primitives/StatusChip.tsx`, `trust/evidence` copy | `evidence-honesty.test.ts` (21) |
| Terms match the catalog: Free $0/no-card/not-a-trial, per-learner, 14-day paid trial, household discount, add-ons, purchase-origin billing | `content/legal/terms.md` | `billing-entitlements/tests/terms-alignment.test.ts` (4) |
| No child data / query strings in marketing payloads; collector-absent does not break the journey | `lib/marketing/analytics.ts` `toWirePayload` → `lib/marketing/event-schema.ts` `validateMarketingEvent` (shared closed runtime schema; `setAttribution` strips query/fragment and keeps only catalogued ids) | `consent-behavior.test.ts` M-C4 block; `collector-consent-network.test.ts`; `event-schema.test.ts` |
| Publication metadata bound to document content (version/date/sha) | `content/legal/publication.ts` | `legal-publication-metadata.test.ts` (20) |
| Public engine term = "Aivo Adaptive Learning Engine"; old name deprecated + gate-prohibited | `public-terminology`, `public-claims-registry` | `public-terminology` tests; `check-public-claims.mjs` |

## Gates run (this candidate, local)

- `check-public-claims.mjs` — PASS (0 findings)
- `i18n-audit.mjs` — PASS (0 missing / 0 empty / 0 EN-identical across 10 locales)
- `check-ux-parity.mjs` — PASS
- `check-i18n-call-sites.mjs` — 0 defects
- `check-curriculum-state-claims.mjs` — no hardcoded connection claims
- Targeted vitest (legal, consent, evidence, data-rights, brain-profile) — 104 passed
- `billing-entitlements` node:test — 102 passed; `aivo-intelligence-contracts` privacy — 10 passed; mobile contract node:test — 28 passed
- `apps/web` and `aivo-intelligence-contracts` `tsc --noEmit` — clean

## Design handoff (D3) implemented

Privacy confidentiality-lead hero + summary card + question cards linking into
binding sections; version/effective chips + change summaries from
`publication.ts`; print header; sticky RTL-safe section nav; neutral
document-unavailable state replacing the "withheld for revision" message (guard
unchanged). `legalX.*` UI strings shipped in all 10 locales. Binding documents
stay English-canonical per pack C1.

## Deferred / external evidence (named, not invented)

1. **Email provider contract** — comms-svc integrates Postmark (default) and
   SendGrid (fallback); neither vendor's executed DPA nor the production
   provider configuration is available to code. The register row stays
   `active:false`/`pending` and the Trust Center shows the reconciling state.
   (external-blockers row 6.)
2. **Trademark clearance** of the renamed engine term — operator action
   (external-blockers row 8).
3. **Backup purge window** — `delete-account.md` publishes the conservative
   90-day figure; the design mock's 35-day figure was not adopted until the
   backup rotation is verified against configuration.
4. **Marketing C3 net-new slices / C4 call-site instrumentation** — NOW BUILT
   (later commits `22c73a8b`, and the acquisition-instrumentation commit). The
   D1 slices (FreeAssessmentIncludes, AssessmentSteps, ProfileToLessonExample
   with the mandatory SyntheticBadge, FamilyContextCards, AssessmentFAQ) are
   implemented and composed onto the homepage; the hero names the free-assessment
   offer and its non-diagnostic scope (M01); all copy ships in 10 locales. The
   acquisition funnel is instrumented (MarketingPageView → `landing_page_viewed`;
   AssessmentCta → `family_signup_started`), consent-gated and payload-safe.
   Building and committing the components is implementation, not publication —
   deploying the stronger offer stays a manual, gated decision per the pack's
   release rule, so the accurate copy is what ships until that decision is made.
   The deeper in-app onboarding signals (assessment start/complete, results
   viewed) are deliberately kept OUT of the marketing collector: the pack
   requires child-assessment surfaces to stay out of marketing/ad payloads, so
   those belong to a separate product-analytics path, not this one.
   *2026-09-21 update:* the homepage was recomposed into the seven D01 bands
   (`2b5f2871`): `FreeAssessmentIncludes`, `AssessmentSteps` and
   `FamilyContextCards` were folded into `FreeAssessmentExplained` and the one
   labeled example band; `FirstOutcomeSection` and `WedgeSection` were deleted.
   The mandatory `SyntheticBadge`, the non-diagnostic scope line, the 10-locale
   copy and the two funnel events are unchanged; the `/start` campaign page
   (`6d08fa41`) reuses the same provider and events with only `utm_campaign`
   as attribution.
5. **Live deployment reconciliation (M10)** — source pricing renders Free's
   seats (one primary parent) from the catalog; any live copy advertising Free
   team invitations is a deployment/configuration mismatch to reconcile against
   this source, not a source defect.
6. **Full device/a11y/RTL qualification and deployed-candidate verification**
   were not performed in this environment (local checks only).

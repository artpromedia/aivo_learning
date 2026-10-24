# [F04] Narrow four marketing claims so the production certificate can issue GO

## Gaps closed
- G-011 Production certificate HOLDs on four advertised claims resting on unqualified slices (P0)

## Prerequisites
Human decision D-03 (marketing owner chooses replacement wording or removal for each claim). No backend change. If D-03 is not made by Monday 12:00, use the "fallback" wording below, which the claims gate accepts because it makes no advertised capability claim.

## App and routes
`apps/web` marketing route group `(marketing)`: home, features, pricing, audience pages. Locate every usage with the registry ids below.

## Context
`node scripts/check-public-claims.mjs` reports four advertised claims that rest on unqualified serving slices: `functioning-levels` (slice `functioning-levels-math-k-2-en-web`), `curriculum-you-lead` (`adult-supplied-plans-no-lms-web`), `assistive-technology-tested-combos` (`assistive-technology-web-mobile`), `audience-neurodivergent` (`neurodivergent-profiles-web`). A release run with `--release` fails on them and `production-certificate.yml` HOLDs. Claims are registered in `packages/public-claims-registry/src/records.json`; marketing copy references them through the public-claims contract (`packages/public-claims-contract`). Readers: parents and district buyers, mostly on phones.

## Files to read first
1. `scripts/check-public-claims.mjs` (what makes a claim "advertised" and what narrowing satisfies it)
2. `packages/public-claims-registry/src/records.json` (the four records)
3. `packages/public-claims-contract/src`
4. `docs/compliance/public-claims-report.md`
5. Marketing components rendering these claims (`grep -rn "functioning-levels\|curriculum-you-lead\|assistive-technology-tested-combos\|audience-neurodivergent" apps/web/src`)
6. `apps/web/messages/*.json` for the copy strings

## Required changes
For each claim, apply D-03's wording. If D-03 is absent, apply the fallback:
1. `functioning-levels`: fallback copy "Lessons adapt to how each child communicates and learns. We are expanding support across grades and subjects." Scope the claim in the registry to the qualified slice only (math K-2 English, web) if the gate supports scoped claims; otherwise withdraw the advertised flag.
2. `curriculum-you-lead`: fallback "Bring your own lesson plans. More curriculum sources are coming." Withdraw the advertised capability flag.
3. `assistive-technology-tested-combos`: fallback "Built with accessibility in mind. Tell us which assistive technology your child uses." Remove any list of "tested" device or AT combinations.
4. `audience-neurodivergent`: fallback "Designed with neurodivergent learners and their families." Remove any statement that profiles are validated or supported for specific diagnoses.
5. Update all 10 locale message files; non-English entries can carry English with the repo's translation-pending marker.
6. Update the registry records to match (status and wording) so the gate passes for the right reason.

## Design constraints
- Use existing design tokens and marketing components. Do not change layout beyond what shorter copy needs.
- Accessibility: headings keep their levels; no text in images.
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not touch API clients or request shapes.
- Do not add dependencies.
- Do not edit `scripts/check-public-claims.mjs` to make it pass.

## Tests to write
- Existing marketing snapshot or copy tests updated (`e2e/copy-selector-baseline.json` if it covers these strings).
- `node scripts/check-public-claims.mjs --release` passes.

## Verification
```
node scripts/check-public-claims.mjs --release
pnpm audit:public-claims
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web test
cd e2e && npx playwright test tests/ui --grep marketing --project=ui-chromium
```
Manual: open home, features, pricing at three widths; confirm no removed claim remains.

## Definition of done
- `check-public-claims.mjs --release` reports zero unqualified advertised claims.
- Screenshots of each changed section at 360, 768, 1280 attached to the PR.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.

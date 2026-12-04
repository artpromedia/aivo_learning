# Learner and staff navigation hand-off

Branch `codex/learner-dead-links`, based on `3b5558ef92c0f6bcec7d3e60207d0722005aeb43` from `main`.

## Changes

- Start and Continue Discovery share the Today launcher's `/learner/baseline` mapping. The baseline page uses the signed-in learner's identity. Its learner runner opens the saved item after the learner confirms the warm-up access steps and `/start` returns the unfinished run. The school-proctor-only mount-time start is a separate flow. `apps/web/src/server/services/adaptive-plan/composer.ts:1037`
- The 404 action uses `roleHome` for a signed-in user and `/` for an anonymous visitor. `apps/web/src/app/not-found.tsx:15`
- Enrichment opens in a learner page that accepts current offer IDs and existing content-ID links. The lesson stage prepares scored lessons and expects lesson and task-occurrence data. The new page uses the existing completed-day and entitlement checks, authored content, and the enrichment progress and completion endpoints. Skill practice uses the authored teaching and guided steps and sends only learner-facing material and choice labels to the page. `apps/web/src/app/learner/(app)/enrichment/[id]/page.tsx:28`, `apps/web/src/server/services/adaptive-plan/enrichmentResolver.ts:268`
- Teacher queue and report links open the adaptive view for the selected learner within the teacher workspace. The old `/learners/[learnerId]/progress` route already exists in the `(staff)` route group at the base commit, so the two teacher tests assert the intended destination directly. `apps/web/src/components/teacher-adaptive/QueueRow.tsx:170`, `apps/web/src/components/teacher-adaptive/TeacherReportScreen.tsx:73`
- District breadcrumbs use `/admin/district/overview`. A small `/admin/district` redirect also repairs district breadcrumbs outside these files and preserves links already sent. School permission-denied states return to the role-aware `/admin` dashboard. `apps/web/src/app/admin/district/page.tsx:4`, `apps/web/src/components/admin/DistrictProvisioningBatch.tsx:92`, `apps/web/src/app/admin/district/learners/[id]/page.tsx:55`, `apps/web/src/components/admin/SupportCaseQueue.tsx:135`, `apps/web/src/components/admin/SchoolLearnerDirectory.tsx:285`
- Baseline policy coverage opens the existing policy dialog in read-only mode, with the coverage read that already feeds the publish preview. Coverage is available for drafts and active policies. `apps/web/src/app/admin/district/baseline-policies/[templateId]/page.tsx:271`
- The Vitest guard indexes App Router files and Next redirects and rewrites. Its TypeScript scan checks static navigation values, including interpolated and concatenated paths. Three documented exceptions resolve runtime query, locale, and tab expressions to routes the guard still validates. `apps/web/scripts/internal-navigation.test.ts`

## Baseline evidence

- The composer and 404 tests ran against the base implementation. Start and Continue Discovery both returned `/discovery`, and the three signed-in 404 cases returned `/`. Anonymous recovery and held Discovery passed on the base.
- The identical guard failed against an isolated archive of `3b5558ef` with 15 diagnostics. It reported `/discovery`, one enrichment link, ten `/admin/district` links, two `/admin/school` backlinks, and the baseline-policy `/coverage` link. A static route table verifies path existence. The signed-in 404 behavior and the preferred teacher route are covered by behavior tests.

## Verification on this branch

- 60 focused navigation, learner runner, composer, enrichment, and staff tests passed across 12 files. The resume test runs the learner baseline client against a mocked assessment response and checks that the saved item and answered count appear.
- `internal-navigation.test.ts` passed on this branch. In the isolated base archive, additional temporary probes checked router push and replace, redirects, partial concatenation, Next rewrite and redirect aliases, and catch-all routing.
- `NODE_OPTIONS=--max-old-space-size=8192 corepack pnpm --filter @aivo/web typecheck` passed. The compiler needed a larger Node heap in Cloud.
- `corepack pnpm --filter @aivo/web lint` exited successfully. It reported 67 warnings in unchanged files and both web lint guardrails passed.
- `corepack pnpm --filter @aivo/web i18n:check` and the 10 account-access catalog tests passed.

## Integration notes

- The current V1 Today UI has its optional offer presentation product-gated. The existing offer launch contract and the resolved page are covered in the enrichment tests.
- The existing enrichments API falls back to reading metadata when Done is the first write for a non-catalog activity. It still completes the correct activity for the learner. A previous position save supplies the skill-practice metadata.
- The new reader text lives in `learnerEnrichment` in the English catalog and uses the web catalog's locale fallback.

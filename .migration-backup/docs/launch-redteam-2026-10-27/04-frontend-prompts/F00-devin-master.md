# [F00] Devin master prompt: AIVO launch frontend package

You are Devin, handling all frontend and portal UI work for the AIVO launch. Work in the monorepo on a branch cut from `claude/modest-fermat-ao0gzj`. Backend work is handled by Claude Code; do not modify services/, packages/db, or API request shapes anywhere.

## Read first
1. `docs/launch-redteam-2026-10-27/README.md` (context), `02-gap-register.md` (the gaps you close), `12-handoff-2026-10-25.md` (what is merged vs pending)
2. The individual prompts in this folder: F01 to F08. Each carries its own routes, copy, design constraints, tests and verification. This file sequences them and overrides them where backend contracts changed after they were written — the **Corrections** section below lists every known stale statement in F01-F08.
3. `docs/launch-redteam-2026-10-27/changes/` — B01 to B23 plus the two lead fixes: the merged backend contracts, copy-paste exact. B23 (honest grade serving) merged after this file was first written; its frontend surface is already BUILT (see Wave 1 item 8).

## Repo conventions that apply to everything
- Design tokens from `packages/design-tokens`; shared state components `apps/web/src/components/states/{Loading,ErrorState,EmptyState}.tsx`; dialogs via `packages/overlay-kit`. No new colors, spacing values, or one-off components.
- Every user-visible string goes through i18n: keys in all 10 `apps/web/messages/*.json` files (English with the repo's translation-pending marker where translations are missing) and the mobile i18n source. `node scripts/i18n-audit.mjs` must not regress.
- Accessibility: focus moves to new state headings; `role="alert"`/`role="status"` as each prompt specifies; 44px touch targets on learner surfaces; `prefers-reduced-motion` respected; AA contrast via tokens.
- Responsive at 360, 768, 1280. Screenshots of each changed state at all three widths attached to every PR.
- Learner copy: calm, short, never blaming, no vendor names, no error codes.
- Verification baseline for every PR: `pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web lint && pnpm --filter @aivo/web test`, plus each prompt's own commands. Mobile changes: `cd apps/mobile && npm test`.
- The BFF now enforces a route allowlist (`apps/web/src/lib/services/bff-allowlist.ts`). If you add a NEW `viaService`/`viaServiceWrite` call, add its entry and run `node apps/web/scripts/extract-bff-calls.mjs --check` (CI blocks on it). Prefer existing API functions in `apps/web/src/lib/api/index.ts`.

## Wave 1 — no backend dependency, start immediately
1. **F01** error boundaries (platform-admin, help-center) + `loading.tsx` skeletons. As written.
2. **F02** API-client timeouts and retry affordance. As written.
3. **F06** platform-admin fixture guard, skip links, help-center tokens, `/design-system` gate. As written.
4. **F04** marketing claims narrowing. Use decision D-03's wording if recorded; else the fallback copy inside F04. Gate: `node scripts/check-public-claims.mjs --release` must pass.
5. **F08** billing i18n + locale dates. As written.
6. **NEW: admin support-reason prompt (B03 contract, MERGED).** learning-svc now requires header `x-support-reason` for district/sponsor/platform-admin access to child-level data, and returns `404 {"error":"not_found"}` instead of 403 on all learner-access denials. Known broken touchpoint: `apps/web/src/lib/api/adaptive-learning.ts:384-401` (district-managed objective pin/unpin) sends no reason and now gets 404.
   - Add a small shared "support access reason" affordance for admin surfaces: before an admin action or view that reaches child-level data, collect a one-line reason (dialog with a required text field, 10 to 200 chars; copy: title "Reason for accessing this student's data", body "This is recorded for the school's audit log.", button "Continue"). Cache per learner per session; send as `x-support-reason` on the relevant calls (the API layer should accept an optional `supportReason` option and set the header — add it to `call()`/`viaService` options in `apps/web/src/lib/api/`, do not change request bodies).
   - Existing precedent to follow: `apps/web/src/app/profile-review/[learnerId]/ProfileReviewClient.tsx` already collects a reason and sends `x-support-reason` (raw fetch; its tests are in `__tests__/ProfileReviewClient.test.tsx`). Lift that pattern into the shared API layer rather than duplicating it.
   - Apply to the objective-pin flow now; structure it so other admin child-data views can adopt it.
   - Tests: pin flow with reason succeeds (mock 200), without reason shows the dialog; header present on the request.
7. **NEW: denial-code remap sweep (B03 contract, MERGED — uncovered by F01-F08).** learning-svc learner-access denials are now `404 {"error":"not_found"}` (previously 403 with typed codes); mastery user-token reads return 403; homework/problem-session nonexistent-learner returns 403 where the UI previously keyed off `learner_not_found` 404s. Audit every view that branches on these codes and keep its specific honest state rendering instead of falling through to a generic error. Known call sites to start from:
   - `apps/web/src/components/curriculum-truth/states.ts:137-150` (`learner_not_found` is in `KNOWN_DEGRADATION_REASONS`; `degradationReasonKey` keys copy off it)
   - `apps/web/src/components/learning-experience/AdultSupportRequests.tsx:34` (`["relationship_required", "learner_not_found"].includes(...)`)
   - `apps/web/src/lib/auth/learner-pin-remote.ts`
   - apps/mobile consumes the same API layer via the babel aliases — re-run its tests and sweep the same codes there.
   - Tests: each remapped view renders its specific state under the NEW status/shape; none regress to the generic ErrorState.
8. **NEW: accept-invite deep link (B05 contract, MERGED).** Nudge emails now link to `/accept-invite?invite=<inviteId>` (no `?email=`). `apps/web/src/app/accept-invite/page.tsx` ignores `?invite=` and lands on an error state. Make the page resolve the pending invitation by id for the signed-in user (use the existing invitation-listing API; grep `accept-invite` and `invitations` in `apps/web/src/lib/api/index.ts`), falling back to the current token flow. Honest state when the invite is not for this account: "This invitation was sent to a different account."
9. **QA, not build: practice goal card + grade-honest serving (B23, MERGED on `claude/modest-fermat-ao0gzj` — backend, web AND mobile already done by Claude Code; contract in `changes/B23.md`).** Verify on review; raise defects, don't re-implement:
   - The prepare payload carries `lessonGoal.kind?: "objective" | "practice"` (absent = legacy = objective). An unbound serve shows the SERVED lesson's own goal as "Practice: {title}" (key `learner.lesson.goal.practice`) plus the note `learner.lesson.goal.practiceNote`; test ids `lesson-goal-practice` and `lesson-goal-practice-note` (web `GoalCard.tsx`, mobile `lessonShell.tsx`). A bound serve renders the goal verbatim with NO practice label.
   - New empty state: `empty_curriculum` with `stateContext.reason === "no_lesson_for_grade"` renders `learner.lesson.states.noLessonForGrade{Title,Sub,Cta}` (web `LessonStateScreen.tsx`, mobile `SystemStateCard`). Verify it at 360px.
   - EXPECTED behavior change, not a bug: each tutor's first lesson now differs by grade (K-2 learners get the Stage-handoff/entry lessons, 6-8/9-12 Nova learners get the band lessons), and tutor×grade cells with no in-group authored content (e.g. Sage at 9-12, Echo at 3+) show the honest "doesn't have a lesson for your grade yet" state until Tier-1 authoring lands. Do not file these empty states as defects.
   - All five new i18n keys are fully translated in all 10 locales already; `node scripts/i18n-audit.mjs` reports 0 findings on this head — do not re-add them.
10. **FLAG, coordinate before building: help-center public contact form abuse (B04-adjacent, uncovered).** `apps/help-center/src/app/(site)/contact/page.tsx` + `api/support/requests/route.ts` let anyone trigger AIVO-branded mail to any address (protection today: content escaping, a honeypot field, and a 5-per-10-minutes IP rate limit at `route.ts:29`). The fix needs a CAPTCHA or email-confirmation step and a paired backend verification decision — raise it with the backend owner before building; do not solo a client-only "fix".
11. **Optional (P3, mobile): honest SceneFallbackCard copy.** Nova's band-interface scenes render on mobile through `SceneFallbackCard` (`apps/mobile/src/components/lessonShell.tsx:520`). The count/range scene kinds (fractions number line, right angles) accept a typed numeric answer and can earn credit; the values/placement/goal kinds (balance equations, coordinate plane, linear functions) submit an empty response only (`:624`, `:653`) and cannot earn unassisted credit. Minimum launch fix: on the empty-submission kinds only, replace the generic copy with an honest line that this activity is best on the web for now (learner-safe wording, all locales). A native port is out of scope.

## Wave 2 — wait for the named backend merge, then apply the prompt as written
As of HEAD `9bbbe8e5`, none of B08 / B11 / B15 is merged (no `changes/B08.md`, `changes/B11.md` or `changes/B15.md` exists — each lives on an UNFINISHED `worktree-agent-*` snapshot branch; see `12-handoff-2026-10-25.md`). The existence of that changes/ doc is your merge signal.

| Prompt | Waits for | Contract source of truth at build time |
|---|---|---|
| **F03** AI permission/availability states | B08 merged (and B10 for the rate-limit shape — F03's own text names both) | `docs/launch-redteam-2026-10-27/changes/B08.md`. Planned shapes (verify before building): `403 {code:"ai.guardian_permission_required", learnerId, purpose:"ai_personalization"}`, `503 {code:"ai.processor_unavailable", feature}`, `503 {code:"ai.temporarily_unavailable"}`, `429 {code:"ai.learner_rate_limited", retryAfterSeconds}` (+ `422 {code:"ai.refused"|"ai.unsupported_scope"}` added by the self-hosted revision). If AI launches OFF (decision D-23), `ai.temporarily_unavailable` is the default state everywhere — it must look intentional, and learner home must not lead with an AI entry point |
| **F05** sign-in lockout + reset throttle UX | B11 merged | `changes/B11.md`; planned `429 {code:"auth.locked", retryAfterSeconds}` |
| **F07** support subscription revoke console | B15 merged | `changes/B15.md`; planned admin search + revoke shapes are in F07, confirm against the merged doc |

## Corrections to F01-F08 (repo truth as of HEAD `9bbbe8e5` — these override the prompt text)
- **F04 (claims registry):** the four claims are NOT in `packages/public-claims-registry/src/records.json` (its 27 records are soc2-status, coppa-practices, wcag-target, …). They are `advertisedClaims` entries in `docs/release/launch-coverage-matrix.json`, which is what `scripts/check-public-claims.mjs` actually reads — flip the claim state to withdrawn/scoped THERE.
- **F04 (claim count):** `node scripts/check-public-claims.mjs --release` currently fails with SIX unqualified advertised claims: the four named in F04 PLUS `audience-k12` and `subject-count-16`. Fixing only four leaves `--release` red. Treat all six as F04's scope — the two extras are the same kind of copy-narrowing — and say so in the PR; if the owner wants `audience-k12`/`subject-count-16` handled differently, that is a decision to surface, not a reason to leave the gate red.
- **F04/F08 (translation-pending marker):** no translation-pending marker convention exists in `apps/web/messages/*.json`, and `scripts/i18n-audit.mjs` counts English-identical values in non-English catalogs as regressions beyond the committed baseline. Ship real translations for new keys (B23 did exactly this for its five keys across all 10 locales — use it as the model); do not copy English into the other nine files.
- **F08 (component path):** `CouponRedemptionCard.tsx` lives at `apps/web/src/components/parent/CouponRedemptionCard.tsx`, not under `parent/billing/`. Edit it in place; do not create a duplicate under `billing/`.
- **F03 (consent symbol):** `hasActiveConsent` exists only server-side (`apps/web/src/server/services/compliance/consent.ts`); grepping for it in `apps/web/src/components/parent` finds nothing. The parent components to anchor the permission notice on are the consent-related views (`PrivacyView.tsx`, `SettingsView.tsx`, `LearnerPlanManager.tsx`).

## Order and PRs
One PR per numbered item (or per F-prompt), branch names `devin/f01-...` etc. Wave 1 items are independent; land in any order. Definition of done for each is in its prompt file, plus the shared baseline above.

## Report back per PR
What changed; what you did not change and why; screenshots at 360/768/1280 per changed state; test counts; any backend contract mismatch you hit (report it, do not work around it by changing request shapes).

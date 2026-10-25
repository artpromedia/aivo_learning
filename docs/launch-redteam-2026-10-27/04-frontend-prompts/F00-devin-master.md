# [F00] Devin master prompt: AIVO launch frontend package

You are Devin, handling all frontend and portal UI work for the AIVO launch. Work in the monorepo on a branch cut from `claude/modest-fermat-ao0gzj`. Backend work is handled by Claude Code; do not modify services/, packages/db, or API request shapes anywhere.

## Read first
1. `docs/launch-redteam-2026-10-27/README.md` (context), `02-gap-register.md` (the gaps you close), `12-handoff-2026-10-25.md` (what is merged vs pending)
2. The individual prompts in this folder: F01 to F08. Each carries its own routes, copy, design constraints, tests and verification. This file sequences them and overrides them where backend contracts changed after they were written.
3. `docs/launch-redteam-2026-10-27/changes/` — B01 to B21: the merged backend contracts, copy-paste exact.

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
6. **NEW: admin support-reason prompt (B03 contract, MERGED).** learning-svc now requires header `x-support-reason` for district/sponsor/platform-admin access to child-level data, and returns `404 {"error":"not_found"}` instead of 403 on all learner-access denials. Known broken touchpoint: `apps/web/src/lib/api/adaptive-learning.ts:386-397` (district-managed objective pin) sends no reason and now gets 404.
   - Add a small shared "support access reason" affordance for admin surfaces: before an admin action or view that reaches child-level data, collect a one-line reason (dialog with a required text field, 10 to 200 chars; copy: title "Reason for accessing this student's data", body "This is recorded for the school's audit log.", button "Continue"). Cache per learner per session; send as `x-support-reason` on the relevant calls (the API layer should accept an optional `supportReason` option and set the header — add it to `call()`/`viaService` options in `apps/web/src/lib/api/`, do not change request bodies).
   - Apply to the objective-pin flow now; structure it so other admin child-data views can adopt it.
   - Tests: pin flow with reason succeeds (mock 200), without reason shows the dialog; header present on the request.
7. **NEW: accept-invite deep link (B05 contract, MERGED).** Nudge emails now link to `/accept-invite?invite=<inviteId>` (no `?email=`). `apps/web/src/app/accept-invite/page.tsx` ignores `?invite=` and lands on an error state. Make the page resolve the pending invitation by id for the signed-in user (use the existing invitation-listing API; grep `accept-invite` and `invitations` in `apps/web/src/lib/api/index.ts`), falling back to the current token flow. Honest state when the invite is not for this account: "This invitation was sent to a different account."
8. **QA, not build: practice goal card (B23, backend+web done by Claude Code when its branch merges).** After B23 merges, verify on review: unbound lessons show the lesson's own goal with a "Practice" label (`lessonGoal.kind: "practice"`), and the "not ready for your grade yet" empty state renders at 360px. Raise defects, don't re-implement.

## Wave 2 — wait for the named backend merge, then apply the prompt as written
| Prompt | Waits for | Contract source of truth at build time |
|---|---|---|
| **F03** AI permission/availability states | B08 merged | `docs/launch-redteam-2026-10-27/changes/B08.md`. Planned shapes (verify before building): `403 {code:"ai.guardian_permission_required", learnerId, purpose:"ai_personalization"}`, `503 {code:"ai.processor_unavailable", feature}`, `503 {code:"ai.temporarily_unavailable"}`, `429 {code:"ai.learner_rate_limited", retryAfterSeconds}` (+ `422 {code:"ai.refused"|"ai.unsupported_scope"}` added by the self-hosted revision). If AI launches OFF (decision D-23), `ai.temporarily_unavailable` is the default state everywhere — it must look intentional, and learner home must not lead with an AI entry point |
| **F05** sign-in lockout + reset throttle UX | B11 merged | `changes/B11.md`; planned `429 {code:"auth.locked", retryAfterSeconds}` |
| **F07** support subscription revoke console | B15 merged | `changes/B15.md`; planned admin search + revoke shapes are in F07, confirm against the merged doc |

## Order and PRs
One PR per numbered item (or per F-prompt), branch names `devin/f01-...` etc. Wave 1 items are independent; land in any order. Definition of done for each is in its prompt file, plus the shared baseline above.

## Report back per PR
What changed; what you did not change and why; screenshots at 360/768/1280 per changed state; test counts; any backend contract mismatch you hit (report it, do not work around it by changing request shapes).

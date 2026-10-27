# [B02] engagement-svc and assessment-svc: relationship-based learner access

## Gaps closed
- G-001 engagement-svc cross-tenant SEL, XP, shop and siblings access (P0)
- G-002 assessment-svc legacy routes have no ownership check (P0)
- G-064 (partial) SEL check-in reads unaudited

## Prerequisites
None (B01 is complementary, not required).

## Context
engagement-svc owns gamification and social-emotional data: `selCheckins`, `xpEvents`, streaks, badges, virtual currency, shop, sibling links. Its guard `requireSelfOrRole` (`services/engagement-svc/src/auth.ts:72-79`) returns true when the caller is the learner or merely holds one of the listed roles, with no tenant or relationship check. The SEL read at `src/routes/sel.ts:258-283` then selects by `learnerId` alone. A correct resolver already exists in the same service, `src/lib/learner-access.ts:44+`, used by quests, challenges and lesson plans.
assessment-svc `src/routes/assessments.ts` defines `checkAccess` (line 28) but calls it only in `GET /api/assessments/learner/:learnerId` (line 223). `POST /api/assessments` (line 42), `POST /api/assessments/:id/responses` (line 102) and `POST /api/assessments/:id/complete` (line 163) act on any learner or attempt and return the row.
Required: every learnerId- or attemptId-keyed route in these two modules authorizes the caller against the specific learner via relationship (self, guardian of record, accepted teacher/therapist/caregiver grant, scoped admin, platform admin), and returns a uniform 404 on denial (no existence oracle).

## Files to read first
1. `services/engagement-svc/src/auth.ts`
2. `services/engagement-svc/src/lib/learner-access.ts`
3. `services/engagement-svc/src/routes/sel.ts`, `events.ts`, `shop.ts`, `siblings.ts`, `xp.ts`
4. `services/engagement-svc/src/routes/quests.ts` (correct usage example)
5. `packages/db/src/learner-access.ts` (`resolveLearnerAccess`, ADR 0011 rule "same-tenant membership alone is never a relationship")
6. `services/assessment-svc/src/routes/assessments.ts`
7. `services/assessment-svc/src/lib/profile-read-authorization.ts` (hardened pattern)
8. `services/audit-client` usage in engagement-svc, if any; otherwise `packages/audit-client/src`

## Required changes
1. engagement-svc: replace every `requireSelfOrRole(...)` on learnerId-keyed routes with the existing `requireLearnerAccess` from `src/lib/learner-access.ts` (or `resolveLearnerAccess` from `@aivo/db`), passing the action (`read` or `write`). Call sites to change at minimum: `sel.ts:225,265,328,370`, `events.ts:253`, `shop.ts:49,75,174`, `siblings.ts:30,80,105,151`, all of `xp.ts`. Grep `requireSelfOrRole(` afterward; the only remaining uses must be routes keyed by the caller's own `sub`.
2. engagement-svc: SEL queries also filter by the learner's resolved `tenantId` (belt and braces).
3. engagement-svc: emit an audit event `engagement.sel.read` (actor, role, learnerId, count, no content) on every SEL check-in read by someone other than the learner. Use the existing audit client pattern; do not block the response on audit failure, but log a warning with no PII.
4. engagement-svc: delete `requireSelfOrRole` if unused, or rename it to `requireSelf` and drop the role varargs.
5. assessment-svc `POST /api/assessments`: `loadLearner(db, body.learnerId)`; 404 if missing; `checkAccess(user, learner)` else 404 (change the existing GET's 403 to 404 too for consistency); insert with `learner.id` and `learner.tenantId` from the DB row, never from the body.
6. assessment-svc `/:id/responses` and `/:id/complete`: load the attempt, load its learner, `checkAccess`; 404 on any failure; also require the attempt is not already completed for `/responses` (409 `assessment.completed`).
7. Review `checkAccess` itself: it currently grants TEACHER/THERAPIST/CAREGIVER/DISTRICT_ADMIN/SPED_LEAD on bare tenant equality. Replace the tenant branch with `resolveLearnerAccess` so teachers and therapists need an accepted grant, matching ADR 0011. Keep PLATFORM_ADMIN, self and parent-of-record branches.

API contract changes: denied requests change from 200/403 to 404 `{ error: "not_found" }`. No success-shape change.

## Constraints
- Do not change success response shapes; the web and mobile clients consume them (`apps/web/src/lib/api/index.ts`).
- No schema migration needed. If you find one is needed, it must be additive and reversible with a reviewed down file.
- No new dependencies.
- engagement-svc tests: `vitest run && node --test --import tsx tests/*.test.ts`. assessment-svc: `tsx --test test/*.test.ts` after `@aivo/db` migrate.

## Tests to write
- `services/engagement-svc/tests/learner-access-sel.test.ts`: parent of learner A (tenant 1) reads A's check-ins → 200; parent in tenant 2 reads A → 404; same-tenant parent who is not guardian → 404; teacher without accepted grant → 404; teacher with grant → 200; learner reads self → 200; audit event emitted for the parent read and not for the self read. Repeat the negative cases for one route each in shop, siblings, xp, events.
- `services/assessment-svc/test/assessments-ownership.test.ts`: create for unrelated learner → 404 and no row inserted; responses on another tenant's attempt → 404 and no row; complete on another tenant's attempt → 404 and attempt unchanged; body `tenantId` ignored; guardian create → 201; responses after complete → 409.

## Verification commands
```
pnpm --filter @aivo/engagement-svc test
pnpm --filter @aivo/engagement-svc exec tsc --noEmit
pnpm --filter @aivo/assessment-svc test
pnpm --filter @aivo/assessment-svc exec tsc --noEmit
grep -rn "requireSelfOrRole(" services/engagement-svc/src
node scripts/check-rbac-audit.mjs
```
Staging proof: as a parent in tenant A, `GET /api/bff/engagement/api/engagement/sel/checkins/<tenant-B learner>` → 404.

## Definition of done
- All verification commands pass.
- Cross-tenant and same-tenant-unrelated callers get 404 on every engagement learner route and on all three assessment POSTs; no row is written on a denied request.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B02`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.

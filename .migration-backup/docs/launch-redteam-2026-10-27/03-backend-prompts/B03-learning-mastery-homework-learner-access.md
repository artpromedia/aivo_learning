# [B03] learning-svc, mastery-svc, homework-svc, problem-session-svc: relationship-based learner access

## Gaps closed
- G-014 learning-svc tenant-equality-only guard on ~68 endpoints; `x-tenant-id` header fallback (P1)
- G-015 mastery-svc reads ignore claims (P1)
- G-073 homework/problem-session grant tenant-wide access by role; existence oracle (P2, same files)

## Prerequisites
None. Can run in parallel with B02.

## Context
The platform rule (ADR 0011, `packages/db/src/learner-access.ts:31`) is that same-tenant membership is never a relationship. learning-svc violates it in `src/lib/tenant.ts:180-230`: `requireLearnerAccess` admits any JWT whose tenant equals the learner's. It is used at ~68 call sites including CBM probe writes (`src/routes/progress.ts:49,75`) and sessions (`src/routes/sessions.ts:1960,2000`). The same module's `resolveTenantId` (`:155-158`) falls back to the client `x-tenant-id` header (used at `routes/assignments.ts:96`). learning-svc already uses the strict resolver in `lib/learning-experience.ts:179`.
mastery-svc (`src/mastery_svc/routes/mastery.py`) binds claims to `_` on `/next-skill` (153), `/difficulty-target` (169), `/theta-reconciliation` (188), `/{learner_id}/{skill_id}` (268), `/{learner_id}` (291). Only `review-due` uses `_tenant_scope`.
homework-svc and problem-session-svc `src/lib/learner-access.ts:96-125` admit any same-tenant TEACHER/CAREGIVER/THERAPIST/ADMIN role, return 404 vs 403 depending on learner existence, and treat a `role === "service"` claim as full access.

## Files to read first
1. `packages/db/src/learner-access.ts`
2. `services/learning-svc/src/lib/tenant.ts`
3. `services/learning-svc/src/lib/learning-experience.ts` (strict usage at :179)
4. `services/learning-svc/src/routes/progress.ts`, `sessions.ts`, `assignments.ts`
5. `services/mastery-svc/src/mastery_svc/auth.py`, `routes/mastery.py`
6. `services/homework-svc/src/lib/learner-access.ts`, `services/problem-session-svc/src/lib/learner-access.ts`
7. `services/identity-svc/src/routes/auth.ts:777-827` (claims identity-svc mints; confirm `service` can never be a user role)

## Required changes
1. learning-svc: reimplement `requireLearnerAccess(request, reply, learnerId, action)` on top of `resolveLearnerAccess` from `@aivo/db` (relationship: self, guardian, accepted grant, scoped admin, platform admin, internal service token). Keep the function name so the 68 call sites need no edits; add an `action: "read" | "write"` parameter with default `"read"` and pass `"write"` at write call sites (grep `app.post|app.put|app.patch|app.delete` handlers that call it).
2. learning-svc: delete the `x-tenant-id` fallback in `resolveTenantId`; tenant comes from verified claims or the service-token context only. Fix `routes/assignments.ts:96` accordingly.
3. learning-svc: denial returns 404 `{ error: "not_found" }` uniformly.
4. mastery-svc: add `require_learner_read(claims, learner_id, db)` in `auth.py`: service-token callers pass; user JWTs must resolve a relationship. Simplest correct option for launch: mastery-svc has no browser caller (it is not in the BFF registry), so restrict all `/api/mastery/*` learner reads to service-token callers and return 403 for user JWTs. Confirm with grep that no frontend or service calls mastery-svc with a forwarded user token; if one does, implement the relationship check by calling family-svc or by reading the same tables `resolveLearnerAccess` uses.
5. mastery-svc: apply the same rule to `POST observe` (`mastery.py:81`) if it is not already service-token-only.
6. mastery-svc: constant-time service token compare (`hmac.compare_digest`) in `auth.py:61`.
7. homework-svc and problem-session-svc: replace the role branch with `resolveLearnerAccess`; uniform 403 for both nonexistent and unauthorized learners; remove the `role === "service"` string grant and accept service identity only via the internal token path.

API contract changes: denied requests return 404 (learning-svc) or 403 (homework, problem-session, mastery). Success shapes unchanged.

## Constraints
- Do not change success response shapes consumed by `apps/web/src/lib/api/index.ts` and mobile.
- Internal service-to-service calls with `x-service-token` must keep working: run the golden-journey e2e to prove it.
- No new dependencies. No migrations.
- learning-svc tests: `tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`; mastery-svc: `pytest`; homework/problem-session: `vitest run`.

## Tests to write
- `services/learning-svc/tests/learner-access-relationship.test.ts`: same-tenant unrelated parent GET `/api/learning/progress/:id` → 404; same-tenant unrelated learner POST CBM probe → 404 and no row; guardian → 200; teacher with accepted grant → 200, without → 404; `x-tenant-id` header ignored; service token → 200.
- `services/mastery-svc/tests/test_learner_read_scope.py`: user JWT from another tenant → 403 on all five routes; service token → 200.
- `services/homework-svc/src/__tests__/learner-access.test.ts` and the problem-session twin: same-tenant teacher without grant → 403; nonexistent learner → 403 (same body as unauthorized); `role: "service"` user JWT → 403.

## Verification commands
```
pnpm --filter @aivo/learning-svc test && pnpm --filter @aivo/learning-svc typecheck
cd services/mastery-svc && python -m pytest -q
pnpm --filter @aivo/homework-svc test && pnpm --filter @aivo/problem-session-svc test
pnpm e2e:iep-canonical
pnpm e2e:golden-journey
node scripts/check-rbac-audit.mjs
```

## Definition of done
- All verification commands pass, including the golden journey (proves service-to-service paths still work).
- Same-tenant unrelated callers are denied on every learner-keyed route in the four services.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B03`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List any caller you found that relied on the tenant-only behavior.

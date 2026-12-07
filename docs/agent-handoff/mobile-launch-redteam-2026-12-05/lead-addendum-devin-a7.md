# Lead addendum to Devin item A7 (RT-04): where adults read Feelings check-ins

Added 2026-12-05 by the lead, after D3 was decided. This overrides one bullet in A7 ("Adults can see Feelings check-ins"). Everything else in A7 stands.

## What A7 says

Show the learner's recent check-ins on the parent's `LearnerDetail`, read through engagement-svc `GET /api/engagement/sel/checkins/:learnerId`.

## Why that route will not show them

The Feelings tab writes through the web app's Special Needs service (`apps/web/src/server/services/special-needs/service.ts:209-218`). It inserts into the `sel_checkins` table defined in `apps/web/src/server/db/schema/learn.ts:42` and created by `apps/web/src/server/db/migrations/0007_learn_interventions.sql:22`. That table has a text `id`, `tenant_id`, a text `learner_id`, `emotion` and `created_at`.

engagement-svc reads a different `sel_checkins` table. It is defined in `packages/db/src/schema/engagement.ts:330` and created by `packages/db/drizzle/0002_goofy_malice.sql:205`. That one has a uuid `id`, a uuid `learner_id` with a foreign key to `learners`, `intensity`, `notes` and `xp_awarded`, and no `tenant_id`.

Both migrations run a plain `CREATE TABLE "sel_checkins"`, so the two tables cannot share a database. The web app runs on its own database: `infra/k8s/web/base/web-learner.yaml:95-99` reads `DATABASE_URL` from the `aivo-web-env` secret, and the comment above it describes the dedicated web database. engagement-svc reads the platform `DATABASE_URL`. A check-in tapped on the Feelings tab therefore never reaches the table engagement-svc reads. The route would answer 200 with check-ins from elsewhere, or with none, and the parent would never see what the child tapped.

## What to do instead

Read the check-ins from the store that writes them, inside your lane:

1. In the Special Needs service, return the learner's recent check-ins (for example the last 14 days, at most 30) as `{ code, at }` when the caller is an adult the service already admits for this learner (`canParticipate`: guardian, teacher, therapist). A learner reading their own Special Needs gets the current response with no history list. Keep the change backward-compatible for `SpecialNeedsExperience.tsx`.
2. Expose it through `apps/web/src/app/api/learn/special-needs/[learnerId]/route.ts`, the route mobile already calls. Do not add an engagement-svc call.
3. On `LearnerDetail`, render the list with localized labels from the codes, newest first, with a short empty state.
4. Tests: a service test for each case (an adult in scope gets check-ins, the learner does not get the history, an adult out of scope is refused as today), and the `LearnerDetail` jest test from A7.

Report under "New gaps you found" that SEL check-ins now live in two stores (web `sel_checkins` and engagement-svc `sel_checkins`). Do not try to unify them in this pass.

The lead's RT-04 therapist item will read through the same web route.

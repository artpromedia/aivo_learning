# Proposal: a create-only fixture account route (Gate B line B6.5)

From the lead, for the owner, 2026-12-15. Written from the code on `main` `0345ef40c`. Nothing was run on staging to write it. **Nothing here is built.** A new route needs the owner's approval of this proposal first (rule 11).

## What is broken

Since PR 579 the public register route answers every request `410 use_family_signup` when account entry v2 is on (`services/identity-svc/src/routes/auth.ts`, near line 1019). Staging has it on.

The fixture controller creates an account that cannot sign in by calling that register route. It does so in four places (`scripts/ops/staging-fixture-controller-core.mts`):

| Fixture | Role | Near line |
| --- | --- | --- |
| `parent.primary` | PARENT | 2718 |
| `learner.foreign` (the second family) | PARENT | 3940 |
| the collaboration recipient | PARENT | 4772 |
| `teacher.primary` | TEACHER | 6320 |

The accounts of the long-lived fixture families already exist, so their lanes sign in and never register. **The `pr` fixture family has no accounts on staging.** So on every pull request `seed-preflight` fails at the register, and `mobile-e2e-verdict` fails after it. Neither is a required check, so no merge is blocked, but the phone lanes prove nothing on a pull request.

## Why the two existing test routes do not fit

Both are in `services/identity-svc/src/routes/test-helpers.ts`.

1. **`POST /api/__test__/clerk-cohort`, kind `pre_clerk_parent`** (through `seedParentFamily`, line 1373):
   - It also creates a learner named "E2ELearner" with PIN 0000. That name is outside the controller's own naming rule (`isE2EManagedName`), so the controller can never count, repair or remove it.
   - For a parent that already exists it renames **every** learner of that parent to "E2ELearner".
   - The controller reaches its register step on any failed sign-in, including a throttled one. A swap to this route could rename a healthy family's learners.
2. **`POST /api/__test__/seed-account`** (line 1280):
   - It accepts only CAREGIVER, THERAPIST and TEACHER; a parent cannot be made with it.
   - It puts a new teacher in the one shared "E2E Fixture District" tenant. The register route gave a teacher a school tenant of its own. What the teacher flows do in a shared district tenant is not shown from code.
   - For an account that exists it resets the password, turns MFA off and reactivates it.

## The proposal

**One new route: `POST /api/__test__/fixture-register`.**

- **Guard:** the stricter one that `seed-account` and `mint-invite` already use. The route is registered only with `IDENTITY_TEST_MODE=1`, outside production and with `FIXTURE_AUTH_TOKEN` set, and each request must carry the exact `x-fixture-auth` header. Anything else answers the same `404` as an unregistered route.
- **Body:** `email`, `password`, `name`, `role`, where `role` is `PARENT` or `TEACHER` only.
- **When the email does not exist:** it creates what the register route created for that role and nothing more:
  - a tenant of the account's own (`B2C_FAMILY` for a parent, `B2B_SCHOOL` for a teacher, named as register names it);
  - the user in that tenant, with the password hashed by the same function register uses, the email marked verified and MFA off;
  - no learner.
  - It answers `201 { userId, created: true }`.
- **When the email exists: it changes nothing.** No password reset, no rename, no tenant move, no reactivation. It answers `200 { userId, created: false }` for the same role and `409` for another role. Two runs racing on the first creation: the unique email decides, and the loser gets `created: false`.
- **It writes one audit event** per creation, as the other fixture routes do.

**The controller change.** At the four places above, when the register answers `410 use_family_signup`, the controller calls the new route instead and then signs in as it does today. A register that still works (account entry v2 off) is used as before. Nothing else in the controller changes: no lease, wait, floor or journey.

**Tests.**

- Route: `404` without the header and when test mode is off; not registered in production; a new parent and a new teacher get the tenant type register gave; an existing account is byte-for-byte unchanged after a second call; `409` on another role; two concurrent first calls leave one account.
- Controller: each of the four sites takes the new path on `410` and the old path otherwise; a failed sign-in for an account that exists leads to no write.

## Cost and risk

- **A new route, in test mode only.** It adds no table and no migration. Production does not register it.
- **It can create a parent or teacher account on staging for anyone who holds the fixture token.** That is already true of `seed-account` for three roles; this adds PARENT and a tenant of its own.
- **Create-only is the safety property.** The route cannot touch an existing account, so a throttled sign-in or a rotated secret cannot damage a healthy fixture family. The price: if a fixture account's password and the run's secret ever differ, this route does not repair it, and the run fails with a named sign-in error.

## What is not known

- Whether an account created this way can sign in by password on staging under account entry v2. The existing families do, and they were created by the register route before it closed. This needs one run on staging to show.
- Whether staging's deployed identity-svc matches this code.
- Whether any flow of the `pr` lane depends on something register did beyond the tenant and the user (a welcome email, a consent row). The implementer reads the register transaction to its end and lists every row it writes before building.

## Alternatives the lead does not recommend

1. **Create the `pr` family's accounts once by hand.** There is no route to do it with, and the next closed door would break it again.
2. **Let the register route through for the fixture header.** It puts a test door in a product route.
3. **Leave it.** The two checks stay red on every pull request, and a pull request never proves the phone lanes.

## The line to approve

One new test-mode route in identity-svc, `POST /api/__test__/fixture-register`, create-only, for PARENT and TEACHER, behind the fixture guard; and the controller's use of it at the four register sites when register answers `410`. Built by Devin (the route and its tests) and the lead (the controller and its tests), on the integration branch.

**Recommendation:** approve.

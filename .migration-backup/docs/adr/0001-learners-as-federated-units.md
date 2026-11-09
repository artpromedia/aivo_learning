# ADR 0001 — Learners are federated units, not tenants

**Status:** Accepted
**Context tags:** tenancy (§3), RBAC (§4), seat enforcement (§16)

## Question

The implementation spec (§3) describes a *learner-as-tenant* model: each learner
is the isolation boundary with its own brain, curriculum, credentials, and
memberships. The shipped system instead uses an **org-tenant** model (tenant =
family / district / school / nonprofit / foundation) with learners as
tenant-scoped rows. The open question this ADR answers:

> Can a learner be a **federated unit** — an independently isolated,
> independently authorized, independently credentialed subject — **without**
> being a `tenants` row?

## Answer

**Yes, and it already is.** Every property the spec wanted from "learner = tenant"
is delivered today by three existing mechanisms, none of which require a tenant
row per learner:

1. **The learner is the unit of identity.** `learners.id` (a stable UUID, shared
   verbatim across the web BFF and identity-svc) is the federated unit's
   identifier. Each learner has its own learning brain
   (`learner_brain_profiles`), assessment state, curriculum assignment
   (`learners.curriculum_alignment` / `jurisdiction`, resolved per learner), and
   its own credential (`learner_pin_credentials`, keyed by the learner user —
   consolidated to a single authoritative store; see the §5 work).

2. **The learner is the unit of authorization.** `learner_access_grants` is the
   authoritative *per-learner* record of "who can do what on which learner under
   which relationship" (caregiver / therapist / teacher / guardian, each with a
   permission set, status, suspension, revocation). Access is resolved per
   learner per action by `family-svc`'s `resolveLearnerAccess`, which **fails
   closed** when no grant exists. A user with a grant on learner A gets nothing
   on learner B — the exact boundary a tenant would give.

3. **The learner is inside an enforced isolation envelope.** Every learner read
   runs inside `withTenantContext` (Postgres RLS). Even a query that "forgets" a
   `WHERE learner_id` clause cannot leak another family's/grant-holder's learner,
   because RLS plus the per-learner grant check bound the result set.

So a learner is a **federated unit of {identity, brain, curriculum, credential,
authorization, isolation}** layered *on top of* an org tenant, rather than being
its own tenant.

## Decision

Keep learners as **federated rows + per-learner grants + RLS**. Do **not** make
each learner a `tenants` row.

## Why not literally tenant-per-learner

- **Cardinality.** ~186K active learners would mean ~186K tenants. Tenant-level
  machinery (provisioning, billing/subscription, seat pools, settings, RLS
  policy seeding, audit partitions) is designed for thousands of orgs, not
  hundreds of thousands of leaf subjects.
- **The money model is per-org.** Seats, subscriptions, and entitlements
  (`seat_pools`, `subscriptions`, §16 enforcement) are allocated and enforced at
  the org tenant. A learner-tenant would have no coherent seat/billing parent and
  would duplicate the family/district relationship the org tenant already models.
- **Family & classroom are cross-learner by design.** "One parent, three
  children" and "one teacher, a caseload" are first-class reads. With learners as
  rows under a family/district tenant these are simple scoped queries; with
  learner-tenants they become cross-tenant joins fighting the very isolation the
  model imposes.
- **No isolation gain.** The protection a tenant boundary would add (one
  learner's data never reaching another principal) is already provided by RLS +
  per-learner grants. A learner-tenant would add cost without adding a guarantee.

## Federated-unit guarantees (the contract)

| Guarantee | Mechanism | Evidence |
|---|---|---|
| A learner has its own credential/login | `learner_pin_credentials` (argon2 + lockout), learner-id-only verify | `services/identity-svc/tests/learner-pin.test.ts` |
| Access is per-learner; no grant → no access | `learner_access_grants` + `resolveLearnerAccess` (fail-closed) | `services/family-svc/test/policy-resolver.test.ts` |
| A principal scoped to learner A cannot reach learner B | per-learner grants + RLS | `services/family-svc/test/therapist-scope.test.ts`, `apps/web/src/server/__tests__/teacher-scope.test.ts` |
| No cross-tenant leakage of learners | `withTenantContext` (RLS) | `apps/web/src/server/__tests__/teacher-scope.test.ts` |
| Each learner has its own brain/curriculum | `learner_brain_profiles`, per-learner curriculum resolution | curriculum-by-location work (§11) |

## Consequences

- The §3 "learner-as-tenant" language is satisfied *functionally* by the
  federated-unit model; we treat §3 as a requirement on learner **isolation /
  federation**, not on the physical `tenants` table.
- New learner-scoped capabilities should be expressed as `learner_access_grants`
  relationships + `getLearnerPermission` catalogue entries, resolved through
  `resolveLearnerAccess` — never by minting a tenant.

## When we would revisit

Only if a requirement appears that genuinely needs a *physical* per-learner
boundary that RLS + grants cannot express — e.g. per-learner data residency in a
separate database/region, or per-learner encryption keys with independent
key-management lifecycles. At that point the unit of physical partitioning would
change; the authorization model above would not.

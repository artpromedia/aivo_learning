# Learner Collaboration Entitlements

Plan-based, **per-learner** access limits for the care team — how many
parents, caregivers, therapists, and parent-invited teachers may have access
to a specific learner. These limits are **separate from** tutor/subject
entitlements (`resolveLearnerTutorAccess`). A learner's plan controls both:

1. Which subjects/tutors the learner can use (`access.ts`).
2. How many people of each role may access that learner (`collaboration.ts`).

> Canonical source of truth: `@aivo/billing-entitlements`
> (`packages/billing-entitlements/src/{plans,collaboration}.ts`). Parent web,
> parent mobile, family-svc, billing-svc, invitation routes, marketing, the
> Help Center, and email templates must all read these definitions — never
> re-declare role caps.

## 1. Canonical access matrix

> **Versioned since November 2026.** The matrix below is the **baseline
> offer** (`2026-08-15.1`). Seat caps are now read from the offer version a
> family bought (`learner_plan_assignments.plan_version`), and from the offer
> on sale for a Free learner. The family offer `2026-11-21.1` has different
> caps (two parents on every plan; one caregiver on Pro; three caregivers,
> one therapist and one optional teacher on Premium). See
> [`family-offer-2026-11.md`](./family-offer-2026-11.md) and
> `collaborationLimitForOffer(planId, role, version)`.

Limits apply **independently to each learner**.

| Plan | Parents | Caregivers | Therapists | Teachers |
|---|---:|---:|---:|---:|
| AIVO Free | 1 | 0 | 0 | 0 |
| AIVO Pro | 1 | 1 | 1 | 1 |
| AIVO Premium | 2 | 2 | 2 | 2 |
| AIVO Enterprise | contract | contract | contract | contract |

Machine-readable: [`learner-role-limit-matrix.json`](./learner-role-limit-matrix.json).
In code: `PLAN_COLLABORATION_LIMITS` and `getPlanCollaborationLimit(planId, role)`.

### The primary-parent seat

The subscribing / primary guardian **always occupies the first parent seat**
and always counts toward the parent limit. Consequently:

- **Free** — one primary parent only; no second parent, caregiver,
  parent-invited teacher, or parent-invited therapist.
- **Pro** — one primary parent (no co-parent); one caregiver; one
  parent-invited therapist; one parent-invited teacher.
- **Premium** — primary parent **plus one** additional parent/guardian; two
  caregivers; two parent-invited therapists; two parent-invited teachers.
- **Enterprise** — every limit is resolved from the active provisioned
  contract; **never** hardcoded to Premium.

A **second parent** is a learner-level co-parent/guardian. A second parent
does **not** automatically become the Stripe customer, the family-account
owner, the subscription owner, or gain billing / account-transfer / family-
deletion rights. Those concepts are tracked separately and are never implied
by a parent seat:

```
Family account ownership   (subscriptions / account owner)
Billing ownership          (Stripe customer)
Learner-level parent access (learner_parents)  ← this document
Legal guardian status
Caregiver access            (learner_caregivers)
Professional access         (learner_teachers / learner_therapists)
```

## 2. What consumes a seat

A role seat is **occupied** by relationships in these canonical states:

```
PENDING  ACCEPTED  ACTIVE  SUSPENDED
```

- A **pending** invitation reserves the seat so simultaneous invitations
  cannot exceed the limit. Pending invitations carry an expiry; when they
  lapse the seat is released.
- A **suspended** relationship retains the seat until the primary parent
  revokes or replaces it.

These states **release** the seat:

```
DECLINED  EXPIRED  CANCELLED  REVOKED  REMOVED
```

Legacy status spellings are normalized into this model
(`normalizeRelationshipStatus`); unknown values fail safe to released so a
typo can never silently hold a seat open. `seatBucketFor` buckets a status
into `active | pending | suspended | released` for counting.

## 3. Family-managed vs. organization-assigned

Consumer (Free/Pro/Premium) limits apply only to **family-managed**
relationships: the primary parent and family invitations
(`source ∈ {primary_parent, family_invitation}`). The relationship `source`
discriminator distinguishes:

```
parent_invited_teacher     district_assigned_teacher    school_assigned_teacher
parent_invited_therapist   district_assigned_therapist  school_assigned_therapist
```

A teacher/therapist assigned through a school or district is governed by the
organization's Enterprise contract, roster/caseload assignment, school/
district scope, and organizational RBAC. **It never consumes a family-managed
Pro/Premium seat** (`counts_toward_plan = false`, and
`isFamilyManagedSource(source) === false`). A parent-invited professional gets
access only to the named learner and consumes one consumer seat for that
learner. A dual-context professional (e.g. a district teacher who is also
parent-invited for a sibling) is permissioned **per learner per relationship**,
never the union of their highest role.

## 4. The resolver

```ts
resolveLearnerCollaborationEntitlement({
  learnerId, planId, planVersion, sponsorshipType,
  role, source, requestedAction,
  activeCount, pendingReservedCount, suspendedCount,
  subscriptionActive, enterpriseLimits,
}): CollaborationEntitlementResult
```

It is **pure**. Callers (family-svc `collaboration-seats.ts`) resolve the
learner's plan, subscription status, current per-learner family-managed seat
counts, and (for Enterprise) the provisioned contract limits, then pass them
in. The result includes `limit`, `activeCount`, `pendingReservedCount`,
`suspendedCount`, `availableCount`, `allowed`, `denialReason`,
`recommendedPlanId`, and `availableActions`.

`occupied = active + pending + suspended`. `availableCount = limit - occupied`
(or `null` when unlimited). The counts passed in **exclude** the relationship
being acted upon, so a reactivation check has room for the row coming back.

### Denial reasons

| `denialReason` | When | `recommendedPlanId` | `availableActions` |
|---|---|---|---|
| `role_not_included` | plan limit is 0 (e.g. Free caregiver) | lowest plan that includes the role | `upgrade_plan`, `contact_support` |
| `relationship_limit_reached` | limit > 0, occupied = limit | lowest plan with a free seat (or `null` on Premium) | `upgrade_plan?`, `replace_existing_member`, `contact_support?` |
| `subscription_inactive` | paid plan, no active subscription | current plan | `upgrade_plan` |
| `contract_limit_reached` | Enterprise contract seat full | `null` | `contact_organization_admin`, `replace_existing_member?` |
| `organization_assignment_required` | Enterprise w/ no provisioned limits or role disallowed | `null` | `contact_organization_admin` |

### Deterministic upgrade recommendations

`lowestConsumerPlanSatisfying(role, occupied)` returns the lowest **consumer**
plan whose limit admits `occupied + 1`:

- Free caregiver/therapist/teacher → **Pro**.
- A second parent → **Premium** (Pro still allows only one parent).
- A second caregiver/therapist/teacher on Pro → **Premium**.
- A third member of any role on Premium → **`null`** — there is no consumer
  plan above Premium. The UI shows the two existing relationships and offers
  replace / contact-support; it never promises a consumer Enterprise plan.

Enterprise denials never route to consumer checkout — they route to the
organization administrator.

## 5. Enterprise resolution

Enterprise limits come from the active provisioned contract
(`enterprise_contracts`), mapped by `toEnterpriseCollaborationLimits`. A
contract only supplies limits when `collaboration_limits_provisioned = true`;
otherwise the resolver receives `null` and **fails safe (deny)** with
`organization_assignment_required`. A `null` on an individual contract field
means "unlimited for that role on this contract". This guarantees a contract
is **never silently treated as unlimited or as Premium**.

## 6. Transactional enforcement

Frontend checks are **not** security controls. Every invitation, acceptance,
reassignment, and reactivation path goes through
`withSeatReservation(db, tenantId, learnerId, role, fn, opts)` which, in **one
tenant transaction**:

1. takes `pg_advisory_xact_lock(hashtext(learnerId), hashtext(role))` — so
   concurrent operations on the same `(learner, role)` serialize;
2. materializes the primary-parent seat (`ensurePrimaryParentSeat`);
3. recomputes authoritative seat counts under the lock;
4. resolves the entitlement and throws `SeatLimitError` (rolling back) if
   denied; otherwise
5. runs the mutation in the **same** transaction, so the seat reservation and
   the relationship row commit together or not at all.

This defeats the classic race (two invitations both seeing an empty seat). It
relies on a transactional lock, not frontend button-disabling, an in-process
`Map`, a cached entitlement, or client-provided counts.

## 7. APIs

All under `/api/learners/:learnerId/team` (family-svc `routes/learner-team.ts`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/entitlements` | per-role seat snapshot (limit/used/available/allowed/recommendation) |
| GET | `/members` | members across roles + per-role seat summary |
| POST | `/parents/invite` · `/caregivers/invite` · `/teachers/invite` · `/therapists/invite` | invite (transactional seat reservation) |
| POST | `/invitations/:inviteId/resend` · `/cancel` | resend / cancel (cancel releases the seat) |
| POST | `/members/:memberId/suspend` · `/reactivate` | suspend (retains seat) / reactivate (re-checks capacity) |
| DELETE | `/members/:memberId` | soft-remove (REVOKED; releases seat, preserves history) |
| POST | `/upgrade-request` | open a durable relationship-limit upgrade request |
| GET | `/downgrade-impact` | preview which relationships exceed a target plan |
| POST | `/downgrade-selections` | retain selected relationships; suspend the rest |

Every mutation authenticates, authorizes the parent-owner, resolves the
plan/contract, enforces the seat limit transactionally, emits an audit event,
and (on a consumer denial) opens a durable upgrade request + parent
notification. Limit denials return the structured envelope:

```json
{
  "code": "LEARNER_RELATIONSHIP_LIMIT_REACHED",
  "role": "caregiver",
  "planId": "pro",
  "limit": 1,
  "activeCount": 1,
  "pendingReservedCount": 0,
  "suspendedCount": 0,
  "recommendedPlanId": "premium",
  "availableActions": ["upgrade_plan", "replace_existing_member"]
}
```

HTTP status: `402` (subscription inactive), `409` (consumer seat full / role
excluded), `422` (Enterprise — routed to org admin).

## 8. Plan changes

- **Upgrade** — after entitlement activation, limits expand immediately; the
  parent may restore eligible suspended relationships (and chooses which when
  more are suspended than seats are available). Nothing is silently
  reactivated.
- **Downgrade** — `GET /downgrade-impact?targetPlan=…` previews the
  over-limit relationships per role; `POST /downgrade-selections` retains the
  parent's chosen relationships and **suspends** (never deletes) the rest. The
  primary parent is always retained. History, contributions, messages,
  assessment provenance, notes, and audit records are preserved.

## 9. Authorization is separate from capacity

Plan capacity is **not** authorization. A relationship existing (a seat being
available) never implies permission. Every request still evaluates role,
relationship, source, status, permission grant, tenant/school/district scope,
contract, subscription, resource sensitivity, consent, revocation, and
expiration — see
[`docs/security/learner-relationship-authorization.md`](../security/learner-relationship-authorization.md).

## 10. Where things live

| Concern | Location |
|---|---|
| Canonical limits + plan data | `packages/billing-entitlements/src/plans.ts` |
| Resolver, status/source models, recommendations | `packages/billing-entitlements/src/collaboration.ts` |
| Schema (ledger + role columns + contract limits) | `packages/db/src/schema/{collaboration,learner-billing}.ts` |
| Migration | `packages/db/drizzle/0135_learner_relationship_limits.sql` |
| Seat counting + transactional enforcement | `services/family-svc/src/lib/collaboration-seats.ts` |
| API | `services/family-svc/src/routes/learner-team.ts` |
| Tests | `packages/billing-entitlements/tests/collaboration-entitlements.test.ts`, `services/family-svc/test/learner-team-seats.test.ts` |

## 11. Enterprise & Sponsor Seat Pools, Vouchers, Privacy, and Expiry Floor (J1)

- **One seat model (`seat_pools`):** District, school, foundation, and nonprofit contracts own one authoritative `seat_pools` row locked with `FOR UPDATE` on every learner assignment, revocation, reassignment, and seat-request approval. `tenants.seat_limit` and `settings.subscription.limits` are derived display fields only.
- **Per-learner contract assignments:** Assigning or rostering any B2B learner (SIS, CSV, district/school provisioning, or sponsor voucher redemption) writes both `enterprise_seat_assignments` and `learner_plan_assignments` (`enterpriseContractId`, tier `planId`, `sponsorshipType = 'enterprise'`) so every learner (1..N) resolves to the contract's plan and collaboration caps across `@aivo/entitlement-runtime`, `billing-svc`, and `family-svc`.
- **Sponsor vouchers & family data ownership:** `FOUNDATION_ADMIN` and `NONPROFIT_ADMIN` are minted by sales tenant provisioning and may allocate seats and issue single-use voucher codes/links (with optional eligibility attestation and waitlist when full). Redeeming a voucher keeps or creates the family's own `B2C_FAMILY` account so learner data remains owned by the family.
- **Sponsor privacy:** Sponsor tenants are aggregate-only by default with small-cell suppression (`n < 5` suppressed). Sponsor admins cannot self-enable `perLearnerDrilldown` and hold no IEP scope in `iep-svc`. Child-level sharing requires explicit per-family consent surfaced as "What your sponsor sees" and logged on every read.
- **Sponsorship expiry floor:** 60 / 30 / 7-day notices are enqueued for both sponsor and covered families before term end, followed by any configured grace window, and then a universal floor to **Aivo Free** for every tenant type while all learner data remains with the family.

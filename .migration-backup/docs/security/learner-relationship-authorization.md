# Learner Relationship Authorization

How per-learner care-team **access** is authorized — and why it is strictly
separate from plan **capacity**. Companion to
[`docs/billing/learner-collaboration-entitlements.md`](../billing/learner-collaboration-entitlements.md).

## Capacity is not authorization

A plan seat being available means a relationship **may exist**. It never
implies what that person **may do**. The two are independent gates and both
must pass:

```
Plan capacity gate   →  resolveLearnerCollaborationEntitlement  (may this relationship exist?)
Authorization gate   →  role + relationship + permissions       (may this request proceed?)
```

Every request — read or write — must still evaluate, regardless of seats:

```
User role                Relationship (to THIS learner)   Relationship source
Relationship status      Permission grant                 Tenant scope
School scope             District scope                   Contract
Subscription             Resource sensitivity             Consent
Revocation               Expiration
```

The caregiver/teacher/therapist **seat limit is not the permission model.**
RBAC (the per-grant permission set) decides capability; the seat limit only
decides whether the relationship may be created at all. Two caregivers on a
Premium learner can hold entirely different permission sets.

## Per-learner, per-relationship scope

- Access to one learner **never** implies access to another learner in the
  same family. A teacher invited for Learner A cannot read Learner B.
- A parent-invited professional receives access **only** to the named learner,
  with only the parent-granted permissions, and **no** district caseload or
  school roster access.
- A **dual-context** professional (e.g. a district teacher who is also
  parent-invited for a sibling) is permissioned **per learner per
  relationship** — never the union of their highest role across contexts.
- `source` is the discriminator that decides whether parent-controlled
  permission editing applies (`parent_invited` / `family_invitation`) versus
  organization control (`district` / `school` / `enterprise_contract`).

## Account-owner vs. learner-level parent

A second parent (co-parent/guardian) holding a learner-level parent seat does
**not** acquire any of:

- Stripe customer / billing modification
- Family-account ownership / account transfer
- Subscription ownership
- Family-account deletion
- The ability to remove the **primary** parent

These remain explicitly controlled and are checked independently of the
parent seat. The API enforces:

- Only the **primary parent** (`learners.parent_id`) — or `PLATFORM_ADMIN` —
  may manage a learner's team (`requireParentOwner`).
- The **primary parent's own seat cannot be suspended or removed** through
  team management (`is_primary` guard on suspend / delete).
- An additional parent cannot grant themselves broader access or escalate to
  billing/account-owner capabilities.

The primary parent may **delegate** specific learner-management capabilities
to a second parent via `learner_parents.permission_profile` (view progress /
assessments / reports / support plans, message authorized professionals,
manage routines, approve selected settings, invite care-team members, manage
profile). Billing and account-owner permissions are never part of that
profile.

## Enforcement is server-side and transactional

- Frontend checks are advisory only. The authoritative gate is server-side
  (`withSeatReservation` + the authorization checks in
  `routes/learner-team.ts`). Direct API calls cannot bypass the limit.
- Seat reservation is transactional (`pg_advisory_xact_lock` keyed by
  `(learner, role)` + same-transaction commit), so concurrent invites cannot
  over-allocate. Client-provided counts are ignored; the server recomputes
  under the lock.
- Invitation tokens are single-use (sha256 hash stored, raw emailed) with a
  TTL; acceptance requires a verified email and cannot be reused.

## Overage / suspension blocks access everywhere

A relationship that is over-limit, `SUSPENDED`, `REVOKED`, or `EXPIRED` must
block: API reads/writes, file access, messaging, real-time subscriptions,
notifications, exports, cached responses, and mobile offline refresh.
Revocation and plan suspension must invalidate the relevant sessions, caches,
and real-time channels.

> **Status (this change).** Implemented and tested: the canonical seat/status
> model; the transactional reservation; per-learner team API authorization
> (parent-owner, primary-parent immutability); audit emission; and the
> **revocation fan-out** — suspend / revoke / reactivate / plan-downgrade
> publish `learner_relationship.{suspended,revoked,reactivated}` (and a
> per-user `learner_relationship.user.<userId>`) to the shared realtime bus
> (`services/family-svc/src/lib/relationship-events.ts`), so other services can
> drop the affected user's live channels. Sensitive reads (`/team/members`,
> `/team/entitlements`) send `cache-control: private, no-store`. The
> per-request relationship-status gate (only `ACCEPTED`/`ACTIVE` rows authorize
> a read; reactivation restores `ACCEPTED`) remains the source of truth, so a
> suspended/revoked member is denied on the very next request even if a
> subscriber misses the event. The consuming subscriptions inside tutor-svc /
> learning-svc realtime channels are the integration point each of those
> services wires against this bus subject.

## Audit & observability

Mutations emit hash-chained `audit_events` via `emitFamilyAudit`:

```
RELATIONSHIP_INVITE_CREATED        RELATIONSHIP_INVITE_DENIED_LIMIT
RELATIONSHIP_SUSPENDED             RELATIONSHIP_SUSPENDED_PLAN_LIMIT
RELATIONSHIP_REACTIVATED           RELATIONSHIP_UPGRADE_REQUESTED
RELATIONSHIP_LIMIT_RECALCULATED    TEAM_INVITE_RESENT / TEAM_INVITE_REVOKED / TEAM_MEMBER_REMOVED
```

Sensitive learner assessment/disability details are never included in
billing/entitlement analytics or upgrade emails.

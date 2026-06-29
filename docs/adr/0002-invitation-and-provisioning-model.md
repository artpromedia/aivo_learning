# ADR 0002 — Invitation & learner-provisioning model

Status: Accepted · Supersedes nothing · Relates to
[ADR 0001](./0001-learners-as-federated-units.md)

## Context

Two different kinds of people need to "join" an organization, and they arrive
from opposite starting points:

1. **People with no account yet** — district/school/sponsor staff invited by an
   admin, and **guardians** whose child is provisioned by a school/NGO. They must
   be able to act on a link with no prior sign-in.
2. **People who already have an account** — a caregiver/teacher/therapist
   accepting per-learner access on a parent's or district's team.

Separately, `learners.parent_id` is **NOT NULL** (ADR 0001 keeps learners as
federated units owned by a parent), so a school can't provision a child before a
guardian account exists — yet we don't want to block provisioning on the guardian
signing up first.

## Decision

### Two invitation systems, one acceptance link

- **Password-based identity invites** — `identity-svc`, table
  `district_admin_invites`. Used for staff **and** guardians (no account yet).
  Acceptance (`POST /api/auth/accept-invite`) creates or activates the account
  from the token + a chosen password.
- **Family-svc collaboration invites** — per-learner team access for
  already-signed-in users (caregiver/teacher/therapist/co-parent, both
  directions). Acceptance matches the caller's verified email.

Both are emailed as `/accept-invite?token=…`. The web page probes identity-svc
first; a recognized token renders the set-password surface, otherwise it falls
back to the signed-in collaboration flow. One URL, the right surface.

### Pending-guardian pattern (satisfies `parent_id NOT NULL`)

When an org provisions a learner with a guardian email, create (or reuse) a
**PENDING** `PARENT` user (no `password_hash`, `email_verified = false`) and set
it as `learners.parent_id`. The guardian invite is a `district_admin_invites` row
with `role = PARENT` and the provisioned **`learner_id`** attached. On accept we
**activate** that pending user (set the password) instead of returning 409, link
the learner, and return an onboarding handoff so the guardian lands on the parent
assessment + learner baseline for that child.

`district_admin_invites.learner_id` (FK → `learners`, `ON DELETE SET NULL`,
migration `0139`) is what carries the learner through the invite envelope.

### Token security & state machine

- Single-use; only the **sha256 hash** is persisted; the plaintext token exists
  only long enough to build the email URL and is never logged.
- TTL 72h. States: `PENDING → ACCEPTED | EXPIRED | REVOKED/CANCELLED`. Resend
  rotates the token and resets the TTL.
- Every mutation is audited (`admin_audit_log` for staff/guardian invites; the
  relationship status history for collaboration invites).

### Fail-soft provisioning

Email delivery and each post-create linkage step (guardian invite, teacher
caseload link, classroom enrollment) are **fail-soft**: a delivery hiccup never
rolls back a successfully provisioned learner, and every persisted invite row can
be resent. Billing entitlement during org creation is the exception — it
compensates (rolls back the bare tenant) so there is never a half-provisioned org.

## Consequences

- A guardian onboarding link works for someone with no account, and a school can
  provision a child before the guardian ever signs up — without weakening the
  `parent_id NOT NULL` invariant.
- Two invite tables exist (identity vs family-svc). This is deliberate: different
  trust models (account-creation vs per-learner grant) and different
  authorities. The single `/accept-invite` entry hides the split from users.
- A teacher who provisions a learner is auto-linked to their caseload **and**
  their classroom, keeping classroom-scoped surfaces correct (parity with the
  legacy quick-enroll path, which is now retired on web).

## Alternatives considered

- **Make `parent_id` nullable** — large blast radius; many queries assume an
  owning parent. Rejected in favour of the pending-guardian pattern.
- **One unified invite table** — would conflate account creation with per-learner
  grants and force one service to own both trust models. Rejected.
- **Require the guardian to self-register first** — breaks the school/NGO
  provisioning UX the product requires. Rejected.

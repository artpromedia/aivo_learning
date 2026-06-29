# Staff & collaborator invitations

How people get accounts in an organization. Two distinct invitation systems back
this, by design (see [ADR 0002](../adr/0002-invitation-and-provisioning-model.md)):

- **Password-based identity invites** (`identity-svc`, `district_admin_invites`)
  — for people who have **no account yet**: district/school/sponsor **staff** and
  school/NGO-provisioned **guardians**. The recipient sets a password to
  create/activate the account.
- **Family-svc collaboration invites** — for an **already-signed-in** user
  accepting per-learner access (caregiver / teacher / therapist on a parent's or
  district's team). Matched on the caller's verified email.

Both land on the same deep link — `/accept-invite?token=…` — which probes
identity-svc first and renders the right surface (see
[Acceptance](#acceptance-one-link-two-surfaces)).

## Who can invite whom

| Inviter | Can invite | Endpoint | UI |
|---|---|---|---|
| Platform admin | District/nonprofit/foundation **first admin** | `POST /api/admin/pilots` (onboarding) | `/platform/provision` |
| District admin | **School admin, SPED lead, teacher, therapist, caregiver** | `POST /api/district/staff` | `/admin/district/staff` → **Invite staff** |
| School admin | **Teacher** | `POST /api/school/teachers` | `/admin/school/staff` → **Invite teacher** |
| Teacher / school / district admin | **Guardian** (during learner provisioning) | `POST /api/users/learners` → guardian invite | learner provisioning wizard |
| Parent | **Co-parent, teacher, caregiver, therapist** (per learner) | `family-svc` `/api/learners/:id/team/*/invite` | `/parent/learners/[id]/team`, `/parent/team` |
| Teacher | **Parent** (per learner) | `family-svc` `/api/family/collaboration/invite-parent` | teacher surfaces |

Each invited role receives exactly its role's permission set on acceptance
(`@aivo/security` `rolePermissions`); the server re-authorizes every request from
the signed JWT regardless of how the account was created.

## District staff invites (`POST /api/district/staff`)

District admins provision school staff from `/admin/district/staff` → **Invite
staff**. The modal collects name, email, **role**
(`SCHOOL_ADMIN | SPED_LEAD | TEACHER | THERAPIST | CAREGIVER`) and an optional
school. The backend:

1. Validates the role is in the allow-list and the email is free in the tenant
   (409 if a user or an open invite already exists).
2. Writes a single-use, token-hashed `district_admin_invites` row (sha256 hash
   only; the raw token lives just long enough to build the email link), 72h TTL.
3. Emails the **role-appropriate template** — `school-admin-invite` for
   `SCHOOL_ADMIN`, otherwise `teacher-invite` — via the durable comms outbox.
4. Writes a hash-chained `admin_audit_log` `staff.invited` row.

List / resend / revoke pending invites from the same console; revoke marks
`revokedAt` and is idempotent. Email failure is non-fatal — the invite row is
durable, so an admin can resend.

## School admin teacher invites (`POST /api/school/teachers`)

A school admin's tenant **is** their school, so `/admin/school/staff` → **Invite
teacher** is school-scoped automatically. Same token-hashed mechanics and
acceptance surface as district staff invites; the role is fixed to `TEACHER`.
This is the **individual** path; bulk teacher onboarding uses the
[teacher CSV importer](./admin-guide.md#csv-import-contract-15).

## Guardian invites (learner provisioning)

When a teacher/school/district admin provisions a learner with a guardian email,
the same `district_admin_invites` envelope is used with `role = PARENT` and the
provisioned `learner_id` attached, so acceptance links the guardian to that child
and routes them into onboarding. Full flow:
[Flows → School / NGO learner provisioning](./flows.md#school--ngo-learner-provisioning--guardian-onboarding-24).

## Collaborator invites (caregiver / therapist / co-parent / teacher↔parent)

Per-learner team access uses the **family-svc** collaboration + learner-team +
access-grant routes (parent-initiated and teacher-initiated, both directions),
with seat enforcement, suspend/restore/revoke, and a full status history. See
[Flows → Bidirectional invitations](./flows.md#bidirectional-invitations-10) and
the detailed model in [`docs/caregiver-therapist/`](../caregiver-therapist/00-overview.md).

## Acceptance: one link, two surfaces

`/accept-invite?token=…` (`apps/web`) resolves the token:

1. **Identity invite recognized** (staff or guardian) → renders the
   **set-password** surface (`WelcomeAcceptForm`), no prior sign-in required.
   `POST /api/auth/accept-invite` creates the account — or **activates** a pending
   guardian (sets the password instead of 409) — establishes the web session, and
   redirects: a guardian goes to `/onboarding/assessment?learnerId=…`; staff go to
   their role home. Already-active account → 409 ("sign in instead");
   expired/used → a clear "ask your administrator to resend" state.
2. **Not an identity invite** → falls back to the signed-in **collaboration**
   accept (`AcceptInviteClient` → family-svc), which matches the caller's verified
   email and requires sign-in first.

## Invitation lifecycle (all systems)

`PENDING → ACCEPTED` on accept; `PENDING → EXPIRED` after the 72h TTL;
`PENDING → REVOKED/CANCELLED` on admin action. Tokens are single-use and stored
only as sha256 hashes; the plaintext token is never persisted or logged. Resend
rotates the token and resets the TTL.

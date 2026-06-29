# Admin guide

## Platform admin (control plane — `apps/platform-admin`, `/platform/*`)

| Console | Path | What it does | Backend |
|---|---|---|---|
| Provision | `/platform/provision` | Guided wizard: create a district/nonprofit/foundation (pilot or subscription) → tenant + seats + first-admin invite | identity `POST /api/admin/pilots` |
| Pilots | `/platform/pilots` | List pilot tenants | admin-svc tenants |
| Subscriptions | `/platform/subscriptions` | Provision/upgrade a tenant entitlement | billing `POST /api/billing/admin/subscriptions/create` |
| Seat enforcement | `/platform/seats` | Cross-tenant seat utilization; adjust caps (override) | admin-svc `GET /api/admin-svc/seats`, `PATCH …/tenants/:id/seat-limit` |
| Tenants | `/platform/tenants` | View/suspend/reactivate/edit orgs | admin-svc / identity |
| Curriculum mappings | `/platform/curriculum-mappings` | CRUD location→framework jurisdictions + preview | admin-svc → curriculum-svc |
| Email delivery | `/platform/emails` | View + resend failed transactional email | admin-svc settings/emails |
| Global audit | `/platform/audit` | Hash-chained audit stream | admin-svc audit-log |

### Provisioning wizard (`/platform/provision`)

A multi-step guided flow (Type → Organization → Seats & term → Curriculum →
Review → Confirm). Confirm atomically creates the tenant, allocates the seat
cap + billing entitlement, and emails the **first-admin invite** (single-use, no
temp password). Nonprofit/foundation get their own tenant type + admin role
(`NONPROFIT_ADMIN`/`FOUNDATION_ADMIN`). The result screen links to the downstream
steps: CSV-import schools/teachers, review curriculum mappings, watch seats.
PLATFORM_ADMIN + step-up gated; audited (`district.created`, billing audits).

### Seat enforcement & override (§16)

`/platform/seats` shows live utilization (`used` = learner count — the exact
metric identity-svc caps `learner-create` against) with `ok / near (≥90%) /
over / unlimited` status. "Adjust seat cap" overrides the cap (tenant:write +
step-up, audited `tenant.seat_limit_changed`). Raising lets provisioning
continue; lowering blocks new learners without removing existing ones; clearing
makes it unlimited.

### Email operations (§6.6)

`/platform/emails` reads the durable outbox (`email_outbox`): recipient,
template/tag, status (`pending|sending|sent|failed|dead_letter|bounced|
complained`), attempts, last error, provider message id, timestamps. Failed rows
can be **resent** (re-queued for the comms drain worker). See
[Operations → Email](./operations.md#email).

## District admin (`apps/web`, `/admin/district/*`)

Real, tenant-scoped (the admin's tenant from their JWT):

- `schools`, `staff`, `learners`, `classrooms`, `analytics`, `activity` — live reads.
- **Provision a learner**: `/admin/district/learners/provision` — guided wizard
  (learner → guardian → teacher → school & location → review) that creates the
  canonical learner (seat-enforced, curriculum-resolved), emails the guardian an
  onboarding invite (→ parent assessment + learner baseline), and links a
  teacher to the caseload. The result screen shows the resolved curriculum + real
  invite outcomes. See [Flows → School / NGO learner provisioning](./flows.md#school--ngo-learner-provisioning--guardian-onboarding-24).
- **Invite staff**: `/admin/district/staff` → **Invite staff** issues a single
  individual invite — **school admin, SPED lead, teacher, therapist, or
  caregiver** — with an optional school. See
  [Staff & collaborator invitations](./staff-invites.md#district-staff-invites-post-apidistrictstaff).
- **Provision a learner**: `/admin/district/learners/provision` (the wizard
  above), or **bulk CSV import** at `/admin/district/schools/import` and
  `/admin/district/teachers/import` (validate → preview per-row issues → run).
  Schools upsert by name; teachers are **invited** (token-hashed invite + email)
  for new emails and updated in place for existing ones. See the
  [CSV import contract](#csv-import-contract-15).

## School admin (`apps/web`, `/admin/school/*`)

- `classes`, `staff`, `import` — school-scoped (the admin's `tenantId` is their
  school id).
- **Invite teacher**: `/admin/school/staff` → **Invite teacher** (individual,
  `POST /api/school/teachers`). See
  [Staff & collaborator invitations](./staff-invites.md#school-admin-teacher-invites-post-apischoolteachers).
- **Provision a learner**: `/admin/school/learners/provision` (the shared wizard,
  scoped to this school) — single learner with guardian onboarding. Learner **CSV
  import** lives at `/admin/school/import`
  (`POST /admin/schools/:id/learners/import/*`).

## Teacher (`apps/web`, `/teacher/*`)

- **Add learner**: `/teacher/students` → **Add learner** opens the shared
  provisioning wizard (`/teacher/learners/provision`). A teacher provisions into
  their own school, auto-joins the learner's **caseload**, and the learner is
  enrolled in the teacher's **classroom** — so it appears on the roster and in
  classroom-scoped surfaces. The guardian is invited into onboarding. This is the
  single learner-entry point (the legacy quick-enroll modal was retired).

## CSV import contract (§15)

All importers share the validate → run shape:

- **Validate** returns `{ summary, mapping, missingColumns, issues[], errorReportCsv }`.
- **Run** is idempotent and audited; teachers auto-enqueue invites.

| Entity | Endpoint base | Key |
|---|---|---|
| Learners | `/admin/schools/:schoolId/learners/import` (admin-svc) | `external_id` |
| Schools | `/api/admin-svc/schools/import` (admin-svc) | name |
| Teachers | `/api/admin-svc/teachers/import` (admin-svc) | email (invite) |

Templates are downloadable from each importer UI / the `…/template` route.

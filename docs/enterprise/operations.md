# Operations

## Environment variables

### Core
| Var | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | all services, `apps/web` (prod) | Postgres. `apps/web` uses PGlite when unset (local/dev). |
| `NODE_ENV` | all | `production` turns on fail-closed guards. |
| `INTERNAL_SERVICE_KEY` / `INTERNAL_SERVICE_TOKEN` | service-to-service | **Required in production** (comms refuses to boot without it). Dev default `aivo-internal-dev-key`/`-token`. |

### Service URLs (BFF + cross-service calls)
`IDENTITY_SVC_URL`, `BILLING_SVC_URL`, `ADMIN_SVC_URL`, `COMMS_SVC_URL`,
`CURRICULUM_SVC_URL`, `AUDIT_SVC_URL`, `FAMILY_SVC_URL`, plus the others in
`apps/web/src/lib/services/registry.ts` /
`apps/platform-admin/src/lib/platform-api/service-registry.ts`. When a URL is
unset the BFF returns 503 and `apps/web` keeps using its in-process backend.

### Email (comms-svc)
| Var | Notes |
|---|---|
| `POSTMARK_API_TOKEN` | Required in production (comms refuses to boot without it). |
| `EMAIL_OUTBOX_DISABLED=1` | Bypass the durable outbox (tests/scripts only). |
| `SALES_EMAIL` | Enterprise-lead notifications. |

### Billing (Stripe)
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_FAMILY`,
`INVOICE_PDF_SIGNED_URL_BASE` (optional, signed invoice PDFs).

### Curriculum
`CURRICULUM_PERSISTENCE` = `snapshot` (default, read-only) | `memory` | `postgres`.
**Authoring writes (curriculum mappings) require `postgres` (or `memory` for
dev).** `JWT_PUBLIC_KEY` for Bearer auth to curriculum-svc.

### Platform-admin / auth
`WEB_BASE_URL` (invite accept links), `APP_BASE_URL` (email deep links),
`ADMIN_ENTERPRISE_STEP_UP_AUTH` (enables step-up enforcement),
`NEXT_PUBLIC_PLATFORM_FIXTURES=true` (dev-only fixture fallback — never set in prod).

## Email setup

comms-svc is the single email layer: `sendEmail`/`sendTemplateEmail` persist to
the durable `email_outbox`; a drain worker is the only thing that talks to
Postmark; Postmark webhooks (`/api/comms/internal/webhook-email-events`)
reconcile delivery/bounce/complaint. Billing → comms uses a second durable
outbox (`billing_outbox_events`) so the request path never depends on comms
availability. Production fail-closed: missing `POSTMARK_API_TOKEN` or
`INTERNAL_SERVICE_KEY` is a loud boot failure, not a silent drop.

## Seed data (§22)

```bash
DATABASE_URL=… pnpm --filter @aivo/db run db:migrate
DATABASE_URL=… pnpm --filter @aivo/db run db:seed:enterprise
```

Produces the exact §22 QA fixture (1 platform admin; 1 parent + 3 learners +
active subscription; 1 district + 2 schools; 5 SPED teachers × 4 learners; 1
nonprofit + admin; active + expiring pilots; pending invites; a failed email;
curriculum mappings at every granularity). Idempotent. Full details + the QA
password in `packages/db/README.md`.

## QA checklist (run before declaring a release)

- [ ] Parent subscribes → confirmation email appears in `/platform/emails`.
- [ ] Parent creates 3 learners; each completes baseline; each logs in by PIN to
      its own experience; a PIN does **not** open another learner.
- [ ] Platform admin runs `/platform/provision` for a district pilot → tenant +
      seats + admin invite created.
- [ ] District admin CSV-imports schools + teachers (teachers receive invites).
- [ ] Teacher provisions a learner; teacher sees only their caseload.
- [ ] Parent→teacher and teacher→parent invitations accept end-to-end; no
      cross-learner leakage.
- [ ] A learner created with a ZIP/city resolves the expected curriculum;
      manual override is audited.
- [ ] Force an email failure → it shows in `/platform/emails` → resend works.
- [ ] `/platform/seats` shows utilization; adjusting a cap requires step-up and
      is audited.
- [ ] `pnpm release:gate` is green (23/23).

## Deployment notes

- Run `db:migrate` before deploying new service versions. Migration `0138`
  adds the nonprofit/foundation enum values (additive, `ADD VALUE IF NOT
  EXISTS`, transaction-safe on PG12+). Migration `0139` adds
  `district_admin_invites.learner_id` (FK, `ON DELETE SET NULL`) so a guardian
  onboarding invite can carry the learner it grants (additive, idempotent).
- Set `INTERNAL_SERVICE_KEY` and `POSTMARK_API_TOKEN` in production or comms-svc
  will refuse to boot (by design).
- For curriculum authoring in production set `CURRICULUM_PERSISTENCE=postgres`.
- After deploy, run the learner-PIN backfill once if migrating legacy web PINs:
  `pnpm tsx apps/web/scripts/backfill-learner-pins.ts --commit`.

## Troubleshooting runbook

| Symptom | Likely cause / fix |
|---|---|
| **PIN created but learner can't log in** | identity-svc unreachable or learner not provisioned canonically (check `learner_pin_credentials` for the learner id; confirm `IDENTITY_SVC_URL`). Web falls back to local scrypt only in dev/migration. |
| **Subscription email not delivered** | Check `/platform/emails` for the row + `last_error`; verify `POSTMARK_API_TOKEN` + `INTERNAL_SERVICE_KEY`; resend from the console. Confirmation is enqueued on `subscription.created`/`checkout.completed`. |
| **Invitation email not delivered** | Same outbox path; the invite row persists even if email fails — resend from the relevant admin surface. |
| **Learner has no curriculum** | Location missing/unmapped; check `/platform/curriculum-mappings`, use Preview, or manual override. Unmapped → falls back to country default. |
| **Seat limit exceeded** | Expected — `learner-create` returns 409 at the cap. Raise the cap in `/platform/seats` (override, step-up + audited). |
| **Admin can't see a learner** | No per-learner grant / wrong tenant. Grants live in `learner_access_grants`; resolution is fail-closed by design. |
| **District pilot provisioning fails** | Billing entitlement step failed → the bare tenant is rolled back (no half-provisioned org). Check billing-svc reachability + logs; retry the wizard. |
| **Curriculum mapping write returns 503** | curriculum-svc is in `snapshot` mode — set `CURRICULUM_PERSISTENCE=postgres`. |

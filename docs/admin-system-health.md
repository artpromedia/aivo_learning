# Platform Admin — System Health

The `/platform/system-health` console and the overview's Service-health table give
operators a fast read on platform state and a starting point for diagnosing failures
(undelivered email, failed provisioning, missing webhooks, stuck jobs).

## What it shows

- **`/platform/system-health`** — one status card per service with live latency and
  uptime, plus a rollup strip (Operational / Degraded / Down / Avg latency).
- **`/platform` overview** — the Service-health table + an "Operational summary"
  card (operational vs degraded count, AI 24h spend) for at-a-glance triage.

Both read `getPlatformHealth()` →
`GET /api/admin-svc/platform/system-health` (admin-svc, `requirePermission(PlatformRead)`).

## How the health aggregate degrades (not 500s)

`admin-svc` builds the snapshot from five independent reads (tenants, users,
learners, lesson runs, AI usage). Each is wrapped so a single broken read (a missing
table after a partial migration, a dropped grant, a bad `DATABASE_URL`) is **logged
and named in `issues[]`** and that signal degrades — it does not fail the whole
landing page. Only if **all five** reads fail does the endpoint return `503
system_health_unavailable` with the first error detail, so even a total outage is
diagnosable rather than a blank page. A per-widget fault can be injected in
`ADMIN_TEST_MODE` to prove the degradation path in E2E.

The response carries `degraded: boolean` and `issues: [{ source, error }]`; the
overview surfaces "N degraded" and the chart cards fall back to error/empty states.

## Using it to diagnose common failures

| Failure | Where to look | Likely env / cause |
|---|---|---|
| Subscription / invite email not delivered | `/platform/emails` (status, attempts, provider error) → Postmark or SendGrid (comms-svc `EMAIL_PROVIDER_PRIMARY`; the other is failover, `services/comms-svc/src/lib/channels.ts`) | `POSTMARK_*`, comms-svc outbox worker |
| Pilot provisioning failed | wizard error message → `/platform/audit`, `/platform/pilots` | `BILLING_SVC_URL`, internal service token — see `admin-provisioning-flow.md` |
| Background job stuck | `/platform/jobs` (last run, status) → Run now (answers `ran` or `skipped` + reason, e.g. `not-leader`) | owning service `*_URL` for `/internal/jobs/:name/run-now`; `AIVO_INTERNAL_SECRET` on admin-svc and the owning service (the route answers 503 without it, 401 on a mismatch) |
| Tenant/learner counts wrong or zero | `/platform/system-health` `issues[]` | partial migration / dropped grant on a specific table |
| Webhook not firing | `/platform/settings` → Webhooks (read-only) | webhooks are managed via IaC/API (no create route in the console) |
| Step-up dialog loops / 400 | `/api/auth/step-up` config | `IDENTITY_SVC_URL`, step-up signing keys |

## Required environment (control plane)

| Var | Purpose | Symptom if missing |
|---|---|---|
| `IDENTITY_SVC_URL` | BFF → identity-svc (provisioning, staff, step-up) | mutations 503 `SERVICE_UNCONFIGURED` |
| `BILLING_SVC_URL` | BFF → billing-svc (subscriptions, Pilots read model) | empty Pilots/subscriptions; provisioning 502 |
| `ADMIN_SVC_URL` | BFF/server reads → admin-svc (most consoles) | empty/error cards platform-wide |
| `INTERNAL_SERVICE_TOKEN` **or** `INTERNAL_SERVICE_KEY` | server-to-server auth (unified in `@aivo/security` — either name works) | provisioning/invite fail closed (401/503) if neither is set; set one value across identity/billing/comms |
| `AIVO_INTERNAL_SECRET` (admin-svc) | authenticates `/internal/jobs/:name/run-now` and the console's Run now calls | admin-svc refuses to boot in production/staging (`src/boot-env.ts`); elsewhere run-now answers 503 `internal_secret_unconfigured` |
| `POSTMARK_*` / `COMMS_SVC_URL` | transactional email | invites/upgrades never send; visible in `/platform/emails` |
| `CURRICULUM_PERSISTENCE` | curriculum authoring mode | curriculum writes 503 in `snapshot` mode |
| `NEXT_PUBLIC_PLATFORM_FIXTURES` | dev/preview only | when `true`, unconfigured reads render typed fixtures (must be **unset in prod**) |
| Session / step-up signing keys | mint/verify platform session + step-up grants | login or step-up fails closed |

Secrets are never echoed by the console; the env table above documents *names and
purpose* only. `pnpm env:inventory` / `pnpm env:check:*` validate required vars per
environment.

## Production safety checklist (health-related)

- [ ] `NEXT_PUBLIC_PLATFORM_FIXTURES` unset in production (no fixture data).
- [ ] All `*_SVC_URL` set; `pnpm env:check:production` passes.
- [ ] Internal service secret identical across identity-/billing-/comms-svc.
- [ ] `system-health` returns `degraded: false` and an empty `issues[]`.

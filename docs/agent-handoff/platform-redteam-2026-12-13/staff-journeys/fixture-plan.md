# D18 Phase A — Staff Journeys Fixture Plan (9 Roles & Journey Records)

**Status:** Phase A plan (no product code).
**Production safety (SHARED-BRIEF rule 5):** Fixtures are seeded ONLY by a standalone CLI script (`scripts/fixtures/seed-d18-staff-journeys.mjs`) that hard-refuses to run when `NODE_ENV === "production"`, when `AIVO_ENV === "production"`, or when `DATABASE_URL` points at a production host/DB name. Zero fixture code or env flags are imported into any production Next.js or service bundle.

## 1. Nine test operators (one per role family)
Seeded in `users` (with deterministic test UUIDs in the `00000000-0000-4000-80d8-00000000000X` range, active MFA passkey/TOTP test secret, and matching Cloudflare Access test email header in staging/CI):

| Role | Email | Primary journey verified |
| --- | --- | --- |
| `PLATFORM_ADMIN` | `d18-super@fixture.aivo.test` | Cross-team activity log, super home panels, approvals |
| `SALES` | `d18-sales@fixture.aivo.test` | Lead detail, outreach log, quote issue, pilot lifecycle |
| `MARKETING` | `d18-marketing@fixture.aivo.test` | Coupon request, draft campaign, read-only content, masked outbox refusal |
| `FINANCE` | `d18-finance@fixture.aivo.test` | Maker-checker coupon approval, >USD 500 second-person refund, invoices/MRR |
| `SUPPORT` | `d18-support@fixture.aivo.test` | Case intake, customer reply, API036/037 fixes, hand-off, consented support view |
| `CUSTOMER_CARE` | `d18-care@fixture.aivo.test` | Case reply & status/Focus reads; refused on support view |
| `DEVOPS` | `d18-devops@fixture.aivo.test` | Incident declare/update/resolve on status-page-svc, flags, jobs |
| `SECURITY` | `d18-security@fixture.aivo.test` | Control/risk/vendor/vulnerability registers, activity log, quarterly super-seat review |
| `ENGINEERING` | `d18-engineering@fixture.aivo.test` | Health, jobs, flags read, escalations, activity log |

## 2. Journey seed records (per staging test tenant `d18-district-fixture`)
- **Leads (one per stage):** `new`, `contacted`, `qualified`, `proposal`, `won`, `lost`, plus one opted-out lead (for Choice 11/12 refusal tests).
- **Pilots:** one active pilot expiring in 5 days (near-expiry), one expired pilot (for T4 tab filtering), and one paid district subscription (to prove paid orders are not misclassified as pilots).
- **Support cases:** one open help-center case with requester email (`parent@fixture.aivo.test`), one escalated case, one urgent case, and one closed case.
- **Coupons & money:** one published `DISCOUNT` campaign + code (for T1 checkout), one pending `MARKETING` coupon request (for Choice 4 maker-checker), one >USD 500 refund candidate (for Choice 6 second-person gate), and one `PROVISIONING` pilot code (for T8 tenant-admin check).
- **Status page:** one active `investigating` incident and one resolved historical incident (for T11/Choice 8 actor-audited writes).
- **Idempotency & teardown:** Seeder uses `ON CONFLICT DO UPDATE` and ships a matching `--clean` mode that deletes only records tagged with the `d18-fixture` tenant/prefix.

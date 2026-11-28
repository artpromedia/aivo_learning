---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# AIVO Platform — Production-Failure Risk Checklist

> Sweep date: 2026-07-01. Finding IDs (F-xx) reference `docs/e2e-platform-production-readiness-gap-report.md`. **Legend:** 🔴 blocker · 🟠 must-fix-soon · 🟢 OK/verified · ⚪ verify in your environment.

## Cross-cutting architecture risk: two deployment topologies

The web app runs in either **(a) self-contained** (PGlite/managed-Postgres, no `*_SVC_URL` set) or **(b) microservice-backed** (`IDENTITY_SVC_URL`, `ADMIN_SVC_URL`, `BILLING_SVC_URL`, … set). **Critical enforcement — seat/plan limits (F-31), subscription checkout (F-34), real login (F-13), org/admin data (F-20/org-admin) — exists only in topology (b).** Decide and lock the production topology, then fail-closed when a required service URL is unset. Running (a) in production silently disables billing/seat enforcement and real auth.

## Checklist

### Authentication & session
- 🔴 **Session cookie has no integrity protection** — forgeable → full auth bypass + privilege escalation + cross-tenant (F-01). Fix before any traffic.
- 🔴 **BFF mints a signed service token from the unverified session** → propagates to all microservices (F-02).
- 🟠 **Platform-admin cookie also unsigned**, mitigated only by Cloudflare Access; assert `CF_ACCESS.enforce=true` in prod (F-27).
- 🟠 **No BFF-layer rate limiting on `/api/auth/login`, `/reset-password`** — delegated to identity-svc; add defense-in-depth (F-28).
- 🟢 Learner PIN: scrypt/argon2 + per-learner + per-account lockout (verified robust).
- ⚪ Session cookie flags: `httpOnly` set; confirm `secure` + `sameSite` are appropriate for prod once the cookie is signed.
- 🟠 **Ungated impersonation server action** (no permission/audit) alongside the audited route (F-16).
- 🟠 **Session cookies omit the `secure` flag** — can be sent over plain HTTP (F-51).
- 🔴 **Platform-admin session cookie also unsigned** — platform-wide bypass unless `CF_ACCESS.enforce=true` (F-27).

### Tenancy & data hygiene
- 🔴 **DB seed is ungated by `NODE_ENV`** — demo tenant + demo learners seeded into production Postgres on first boot (F-05).
- 🔴 **Tenant-less sessions fall back to the seeded `tenant-demo`** (F-13).
- 🟠 **`assertCanReadLearner` is tenant-scoped, not relationship-scoped** — cross-caseload/cross-learner reads (F-15).
- 🟠 **Public `/blog` listing has no tenant filter** → seeded demo posts appear on the public marketing site (F-50).
- 🔴 **Caregiver invite acceptance IDOR** — any authed user can accept any invite by row id, no email match (F-45).

### Learner engagement (new learner)
- 🔴 **COPPA consent never persisted by onboarding** → every tutor turn 409s for new learners (F-06).
- 🔴 **Learner web profile chooser is an empty Phase-3 stub** (F-07).
- 🔴 **Progress `cbmSeries` never created at runtime** → blank dashboards for new learners (F-08).
- 🟠 **Learner content surface hardcoded** (single problem for all) (F-09).
- 🟠 **Learner stage requires tutor-svc** with no fallback (F-10).

### IEP / support plans
- 🔴 **IEP authoring/editing does not persist** (fake-success no-ops) (F-03).
- 🔴 **No from-scratch IEP creation wizard** (F-04).
- 🟠 IEP draft→active never happens; header always "Active" (F-11); duplicate profiles (F-25); export fake `export://` (F-12); e-sign never signs (F-24); compliance dashboard reads a different store (F-14).

### Provisioning & billing
- 🔴 **Bulk learner CSV import never promotes staging rows to `learners`** (F-21).
- 🔴 **Seat/plan enforcement absent in self-contained default** (F-31).
- 🟠 **Webhook HMAC verification skipped when secret unset** — fail-closed instead (F-32).
- 🟠 **Stripe signature format not parsed** (`t=,v1=`) → real Stripe webhooks won't verify (F-33).
- 🟠 **Parent checkout depends on billing-svc** — 503 in self-contained default (F-34).
- 🟠 NGO/nonprofit/foundation **sponsor admins can't log in** (role not in district-login allow-list) (F-19/org-types).

### Config, migrations, jobs, observability
- 🟢 **DB migrations** applied on connect (`client.ts` `migrate`) for both drivers.
- 🟠 **69 required production env vars** validated by `pnpm env:check:production` (currently all-missing in a bare env — provision via Vault→ESO→K8s). `MFA_ENCRYPTION_KEY` is self-flagged "TOTP secrets stored unencrypted without it".
- 🟢 **Durable events run in-process** (at-least-once bus, DB-committed idempotent offsets; NATS optional P4). Kill-switch `EVENTS_DURABLE_CONSUMERS`. Note: in-process subscribers assume a long-running server (K8s/Docker) — verify if ever deployed serverless/multi-instance.
- 🟢 **Observability**: OTel bootstrap (`packages/otel-bootstrap`, `server/core/observability.ts`).
- ⚪ **curriculum-svc `_DEV_FALLBACK_TOKEN`** — confirm disabled under production config (F-29).
- ⚪ **Curriculum silent default** at learner creation (identity-svc swallows curriculum-svc 404 → default framework) instead of manual-review queue (F-org-types).
- 🟢 **Payments idempotency, CSP, security headers, HSTS** present (`middleware.ts`).
- 🟢 **No secrets committed** (`.gitleaks.toml`, env examples are shapes only).

### Frontend robustness
- 🟢 Loading/empty/error states consistently present on admin/persona surfaces (`components/states/*`).
- 🟠 A few **fire-and-forget mutations** with unconditional success toasts (parent billing/recommendations; therapist session-note) (F-persona).
- 🟠 3 **orphan API routes** with no caller (F-22).
- 🟢 Mobile uses `expo-secure-store` for tokens/PIN (not AsyncStorage).
- 🔴 **Mobile has no API base URL configured** — production builds resolve `API_BASE=""`, every call fails (F-52).
- 🟠 **Mobile push silently no-ops** — `expo-notifications` not a dependency (F-53).

## Production smoke sequence (run in a staging clone)

```bash
pnpm install
pnpm env:check:production        # provision the 69 required vars first
pnpm typecheck                   # (see note: not run here — deps not installed)
pnpm lint
pnpm test
pnpm build
# runtime:
DATABASE_URL=... IDENTITY_SVC_URL=... ADMIN_SVC_URL=... BILLING_SVC_URL=... pnpm --filter @aivo/web start
node scripts/run-all-audits.mjs  # release gate (add the hardening gates below)
```

**Commands NOT run in this sweep (fresh clone, `node_modules` not installed):** `pnpm install/typecheck/lint/test/build`. The critical findings are code-level and independently evidenced; run the above in staging to complement. Pure-node audits (`run-all-audits.mjs`, `i18n-audit.mjs`, `env/check-env.mjs`) were run and are reflected here.

## Recommended new gates (prevent regression)
1. **Cookie-integrity gate:** assert the session cookie is signed/verified; a forged/unsigned cookie must 401. (Covers F-01/F-02/F-27.)
2. **Seed-in-prod gate:** scan `server/db/seed.ts` reachability and fail if it can run under `NODE_ENV=production`. (Covers F-05/F-13.)
3. **Write-persistence gate:** flag any submit/onClick that fires a success toast without an awaited network mutation. (Covers F-03/F-21/F-persona.)
4. **Topology gate:** in production config, require the service URLs the enabled features depend on; fail-closed. (Covers F-31/F-34/F-20.)
5. **Webhook gate:** require webhook secrets in prod and use the provider's signature scheme. (Covers F-32/F-33.)

# AIVO Phase 3 — Security (PROMPT 2)

Threat model per boundary, the controls that mitigate each, and a remediation log. Every control row
cites real code. Bar: **deny-by-default**, no finding left "wontfix" without written rationale.

## 1. Trust boundaries & threat model

| Boundary | Primary threats | Mitigation (evidence) |
|---|---|---|
| Browser → Next route handler (`app/api/**`) | Broken authN/Z, IDOR, injection, flooding | `core/http.authorize(perm)` on **every** route (401/403/429); `core/scope.assertCanReadLearner` blocks IDOR; `core/validate.parseJson` (zod) on mutating routes; `core/ratelimit` per-actor budget |
| Route handler → service → DB | Cross-tenant read, SQL injection | Every query scoped by `actor.tenantId` (`db/schema/_shared.tenantCol`); Drizzle parameterizes all SQL (no string concat); isolation proven in `__tests__/security.test.ts` |
| Service → LLM (`brain/llm`) | Prompt injection, child-PII egress, unsafe output | `brain/guardrails.screen()` filters/redacts/escalates **before** any text reaches a learner; PII redaction; deterministic fallback when no key |
| Audit log | Tampering, repudiation | `core/audit` SHA-256 hash chain (`verifyAuditChain`); append-only; PII allowlist-redacted |
| Response → browser | XSS, clickjacking, MIME sniff, transport downgrade | `src/middleware.ts`: CSP, XFO=DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS |
| Repo/CI | Secret leakage, dependency CVEs | `.env*` git-ignored; no secrets in code (LLM key via env only); CI green-gate (`.github/workflows/ci.yml`) |

## 2. Controls implemented this phase

- **AuthZ, deny-by-default** — `core/http.authorize()` returns 401 (unauth) / 403 (missing
  permission) / 429 (rate-limited) before any handler logic. Proven end-to-end in
  `__tests__/route.test.ts` (401 → 403 → 200 across roles).
- **Multi-tenant isolation** — every `get*/list*` filters by `actor.tenantId`; parents/caregivers are
  further scoped to `guardianIds` (`core/scope`). Proven on IEP, progress, trust, integrations,
  content, and the audit log in `__tests__/security.test.ts` (a second tenant sees **zero** rows of
  the seeded tenant; positive control confirms own-tenant reads still work).
- **Input validation** — `core/validate.parseJson` rejects malformed/unknown bodies with a structured
  400 on the data-bearing routes (`progress/probe`, `integrations/lti/.../score`, `content` create,
  `integrations/.../sync`). zod schemas reject wrong types and over-long payloads.
- **Rate limiting** — `core/ratelimit.hitRateLimit` (fixed window, per `actor:permission`, default
  300/min via `RATE_LIMIT_MAX`). App-layer defense-in-depth.
- **Security headers / CSP** — `src/middleware.ts` on all non-asset routes.
- **Output contract freeze** — `lib/contracts/schemas.ts` prevents accidental over-exposure of new
  fields (the response shape is asserted, not ad-hoc).

## 3. Pen-test checklist

| Check | Status | Evidence / note |
|---|---|---|
| AuthN required on protected routes | PASS | 401 path tested |
| AuthZ enforced (no privilege escalation) | PASS | 403 path tested; role→permission matrix in `core/rbac` |
| IDOR (read another learner) | PASS | `assertCanReadLearner`; cross-tenant + non-guardian tests |
| SQL injection | PASS (by construction) | Drizzle parameterized queries; no raw string SQL |
| Mass assignment | PASS | services map explicit fields; no `insert(req.body)` |
| Rate limiting / brute force | PASS (app-layer) | `hitRateLimit`; edge/gateway recommended for L3/4 DDoS |
| Security headers / CSP | PASS | `middleware.ts` |
| Sensitive data in logs | PASS | audit redaction allowlist (`core/audit`) |
| Secrets in repo | PASS | `.env*` ignored; gitleaks-style scan recommended in CI |
| Dependency CVEs | OPEN | run `npm audit` / Dependabot in CI (infra task) |
| MFA + SSO enforcement (staff/admin) | OPEN | SSO connector mappings exist (`services/integrations/connectors/sso`); enforcement is an IdP/session concern — see rationale below |

## 4. Remediation log / accepted risks (with rationale)

- **CSP `'unsafe-inline'` for script/style** — *Accepted, documented.* Next.js streams inline hydration
  scripts and injects styles; eliminating inline requires per-request nonces, which force dynamic
  rendering on every page (including static marketing pages). Upgrade path: nonce middleware once the
  static/dynamic split is finalized. Tracked here, not silently ignored.
- **MFA/SSO enforcement** — *Deferred to IdP.* This app authenticates via the session cookie; staff/
  admin MFA is enforced at the district IdP (SAML/OIDC) whose connector shapes are in
  `connectors/sso.ts`. App-side enforcement (block password login for SSO tenants) is the next step.
- **Distributed rate limiting** — *App-layer implemented; edge recommended.* `hitRateLimit` guards a
  single node; horizontal scale needs a shared store (Redis) or gateway limiter.
- **`npm audit` / SAST in CI** — *Open.* Add a `npm audit --audit-level=high` step + CodeQL to the
  workflow; no known high-severity advisory in the current lockfile at authoring time.

No finding is closed as "wontfix" without a rationale above.

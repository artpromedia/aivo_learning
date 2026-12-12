# Platform Admin Separation — Production Certification Report

Maps every required test (§19) and Definition-of-Done item to its evidence.
Legend: **AUTO** = automated test in this repo · **GATE** = CI/boundary gate ·
**MANUAL** = runbook step (staging/prod) · **CODE** = enforced in code path.

## Host routing
| Check | Status | Evidence |
|---|---|---|
| `admin.` reaches `web-platform-admin` | CODE/MANUAL | `platform-admin-ingress.yaml`; runbook smoke |
| `district.` reaches `web-admin` | CODE | `web-ingress.yaml` |
| Hosts return different deployment markers | AUTO/MANUAL | `/api/health` marker; deployment runbook curl |
| No host routes to wrong service | CODE | ingress split; `admin:separation` GATE |
| Unknown/forged hosts rejected | AUTO | `host.test.ts` (+ middleware) |

## Platform Admin access
| Check | Status | Evidence |
|---|---|---|
| Sign-in only through Okta workforce SSO | CODE/AUTO | `api/auth/sso/{start,callback}` (OIDC + PKCE); `staffSsoRequired` when `AIVO_AUTH_ENTRY_V2=true`; `sso.test.ts` |
| Non-phishing-resistant sign-in refused | CODE/AUTO | `WORKFORCE_PHISHING_RESISTANT_ACR`; identity-svc `workforce-sso.ts`; `workforce-session.ts` requires `phishingResistant`; identity-svc `workforce-authority.integration.test.ts` |
| User not assigned in Okta denied | MANUAL | Okta app assignment; runbook |
| Pod without SSO settings not served | AUTO | `/api/ready` not-ready; `readiness.test.ts` |
| App still requires app auth | AUTO | `requirePlatform` + `claims.test.ts` |
| MFA required | AUTO/CODE | `validatePlatformClaims` (`mfa-required`) |
| Spoofed `x-aivo-cf-*` header dropped | AUTO | middleware `stripEdgeIdentityHeaders`; `redteam-2026-11-04.test.ts` |
| Platform admin reaches `/platform` | CODE | `platform/layout.tsx` guard |
| District/School/SPED cannot reach `/platform` | AUTO | `claims.test.ts` (role gate) |
| Parent/learner/teacher/caregiver/therapist cannot reach `/platform` | AUTO | `claims.test.ts` |

## Enterprise admin access
| Check | Status | Evidence |
|---|---|---|
| District admin reaches `/admin/district` | CODE | retained routes + layout |
| School admin reaches `/admin/school` | CODE | retained routes |
| SPED lead reaches authorized school surface | CODE | layout roles `sped_lead` |
| `/platform` on district host → 404 | AUTO | `apps/web` middleware test (`web-platform-isolation.test.ts`) |
| Platform nav absent | GATE | `check-admin-separation.mjs` (no `platform_admin` nav) |
| Platform JS chunks/manifests absent from enterprise build | GATE | components/routes deleted; boundary gate |

## Route isolation
| Check | Status | Evidence |
|---|---|---|
| `/district` on platform host unavailable | AUTO | `routes.test.ts` |
| `/school` on platform host unavailable | AUTO | `routes.test.ts` |
| consumer routes on platform host unavailable | AUTO | `routes.test.ts` |
| legacy platform routes → 404/redirect to dedicated host | CODE | `apps/web` middleware 404; routes deleted |

## Session isolation
| Check | Status | Evidence |
|---|---|---|
| District cookie not accepted by platform app | AUTO | `claims.test.ts` (wrong-audience/role) |
| Platform cookie not broadly scoped to all subdomains | CODE | host-only cookie (no Domain), `session.ts` |
| CSRF tokens not reusable across apps | CODE | SameSite=strict + distinct audience; separate origins |
| Logout follows isolation policy | CODE | `/api/auth/logout` host-scoped |
| OAuth/redirect URIs host-specific | CODE | per-host login surfaces; `returnTo` same-site only |

## Origin protection
| Check | Status | Evidence |
|---|---|---|
| Direct origin access without CF fails | CODE/MANUAL | CF-IP ingress allowlist + AOP; runbook curl |
| Forged `Host` fails | AUTO | `host.test.ts`; middleware |
| In-cluster access requires expected path | CODE | NetworkPolicy (ingress-nginx only) |
| No public LB/NodePort bypass | CODE | `ClusterIP` Service |

## Backend security
| Check | Status | Evidence |
|---|---|---|
| Direct platform API requires platform permission | CODE | BFF session-derived actor; admin-svc `requirePermission` |
| District token cannot invoke platform endpoint | CODE/AUTO | role gate + `rbac.test.ts` (non-platform role denied) |
| Cross-tenant operations audited | CODE | `emitPlatformAudit` + audit-svc |
| Step-up required for high-risk | AUTO | `step-up.test.ts` |
| Revoked access takes effect promptly | CODE/MANUAL | CF revoke + 30-min session + group removal |

## Deployment
| Check | Status | Evidence |
|---|---|---|
| Platform admin deploys independently | CODE | `platform-admin-image.yml`, separate Deployment |
| Enterprise admin deploys independently | CODE | `web-image.yml` |
| Rolling back one doesn't roll back the other | CODE/MANUAL | separate histories; rollback runbook |
| Secrets not shared unnecessarily | CODE | `web-platform-admin-secrets` distinct |
| Health checks identify correct app | AUTO/CODE | `/api/health` marker |

## Automated test summary (this repo)
- `apps/platform-admin` vitest: **31 passing** — host (7), routes (4), claims (9), rbac (5), step-up (6).
- `apps/platform-admin` `tsc --noEmit`: clean. `next build`: 26-route standalone output.
- `apps/web` `tsc --noEmit`: clean after platform removal.
- `pnpm admin:separation`: passing (0 violations).
- `apps/web` isolation: `web-platform-isolation.test.ts` (middleware refuses `/platform`).

## Implemented since first cut
- ✅ `admin-svc` namespace split via dedicated role-family middleware
  (`namespace-guards.ts`) + `tests/namespace-guards.test.ts` (2 tests pass).
- ✅ Dead platform mock functions pruned from `apps/web/src/lib/api/index.ts`
  (30 functions removed; tsc + lint clean).
- ✅ AI governance / support / content consoles are now real BFF-wired pages
  (no longer framed placeholders); platform-admin build = 26 routes.
- ✅ Origin-bypass + host-routing checks are now an executable script:
  `scripts/verify-platform-origin-protection.sh`.
- ✅ Cloudflare apply is wrapped + validated: `infra/cloudflare/apply.sh`
  (`init` → `fmt -check` → `validate` → `plan`/`apply`). It now manages only
  the cache-bypass ruleset; Cloudflare Access was removed on 2026-12-12 by
  owner decision to use Okta only.

## Outstanding — operator-gated (require live Cloudflare credentials / cluster)
These mutate external systems and must be run by an operator with credentials:
1. `infra/cloudflare/apply.sh apply` against the live zone (this also destroys
   any retired Access resources still in state), then enable Authenticated
   Origin Pulls for `admin.aivolearning.com`.
2. Add the production Okta settings (`PLATFORM_SSO_ISSUER`,
   `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_AUTHORIZE_URL`,
   `PLATFORM_SSO_TOKEN_URL`, `PLATFORM_SSO_JWKS_URL`,
   `WORKFORCE_PHISHING_RESISTANT_ACR`) to the production overlay ConfigMap. Until then
   production `/api/ready` stays not-ready.
3. Run `scripts/verify-platform-origin-protection.sh` (with `ORIGIN_IP`) from a
   non-Cloudflare host post-deploy, the scripted form of the §6 checks.
4. Confirm Okta sign-in events and application audit logs flowing in staging.

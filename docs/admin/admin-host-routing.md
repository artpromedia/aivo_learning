# Admin Host → Route Matrix

Strict host-to-route isolation for the admin surfaces (§4). Enforced in three
places: (a) physical app separation, (b) edge middleware in each app, (c)
ingress host routing.

## `admin.aivolearning.com` → `web-platform-admin` (apps/platform-admin)

| Path | Result |
|---|---|
| `/` | 200 → redirect to `/platform` |
| `/login`, `/login/mfa` | 200 (internal login surface: email + password, then MFA through identity-svc) |
| `/platform/**` | 200 for authorized platform staff; per-route RBAC otherwise → `/platform/denied` |
| `/health`, `/api/health` | 200 (deployment marker; exempt from the app's host, route and Access checks; the Cloudflare Access edge still gates the public host) |
| `/api/**` | server routes (BFF/auth), session-guarded |
| `/district/**`, `/school/**` | **404 (non-disclosing)** |
| consumer routes, `/signup`, `/checkout`, `/onboarding`, legacy `/admin/**` | **404 (non-disclosing)** |
| unknown / forged `Host` | **404 (non-disclosing)** before any route runs |

Edge enforcement: Cloudflare Access (dashboard-managed application, team
`aivolearning`) gates the public host first. Then
`apps/platform-admin/src/middleware.ts` runs (strip client-sent `x-aivo-cf-*`
headers → host allowlist → route allowlist → same-origin gate → Cloudflare
Access assertion verify when `CF_ACCESS_ENFORCE=true`, production only →
security headers). Pure logic
covered by `host.test.ts` + `routes.test.ts`.

## `district.aivolearning.com` → `web-admin` (apps/web)

| Path | Result |
|---|---|
| `/`, `/login`, `/login/mfa` | 200 |
| `/admin` | 200 → district/school overview (role-switched) |
| `/admin/district/**` | 200 (district_admin) |
| `/admin/school/**` | 200 (school_admin, sped_lead) |
| `/admin/settings` | 200 (shared org-admin settings) |
| `/platform`, `/platform/**` | **404 (non-disclosing)** — middleware refuses |
| legacy `/admin/platform/**` | **404 (non-disclosing)** |
| `/admin/{brain,districts,users,learners,billing,devices,integrations,trust,impersonation,content,blog,reports}` | **404** — routes deleted |

A request to `https://district.aivolearning.com/platform` exposes no platform
login, route, page source, nav entry, or bundle. `/admin/**` is `noindex`.

Edge enforcement: `apps/web/src/middleware.ts` (`isPlatformSurfaceRequest` →
non-disclosing 404; `withAdminNoindex`).

## Other hosts

`aivolearning.com` (marketing), `app.` (learner), `teacher.`, `parent.`,
`author.`, `creator.`, `docs.`, `help.` — none contain or route to Platform
Admin. They are separate Services in `web-ingress.yaml` / `help-center-ingress.yaml`
and the platform routes exist only in `apps/platform-admin`.

## Deployment markers (host-routing test hook)

`GET /api/health` on the platform app returns `{ "app": "platform-admin",
"marker": "platform-admin" }`. The enterprise app returns its own marker. The
two markers differing proves the hosts resolve to different deployments (§19).

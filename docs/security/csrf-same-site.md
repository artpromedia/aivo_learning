# CSRF and same-site subdomains

Red team, 4 November 2026 (SEC-1, step 5).

## Why `SameSite=Lax` is not enough

Browsers decide "same site" by registrable domain. Every host under
`aivolearning.com` is the same site as `app.aivolearning.com`:

| Host | Served by | Same site as the app | Same origin as the app |
|---|---|---|---|
| `aivolearning.com` | apps/web (marketing) | yes | no |
| `app.aivolearning.com` | apps/web | yes | yes |
| `help.aivolearning.com` | apps/help-center | yes | no |
| `shop.aivolearning.com` | apps/shop | yes | no |
| `district.aivolearning.com` | district console | yes | no |
| `admin.aivolearning.com` | apps/platform-admin | yes | no |

`SameSite=Lax` keeps the `aivo_session` cookie off cross-site posts, but a
page on any host in the table can post to the app and the browser attaches
the cookie. A bug or injected script on the help centre or the shop would
therefore be able to act as the signed-in user.

## The rule

Middleware in apps/web and apps/platform-admin checks every request with an
unsafe method (anything but GET, HEAD and OPTIONS) before any route or server
action runs:

1. If `Origin` is present, it must be one of the app's own origins. For the
   web app that is the host the request was addressed to plus the configured
   public and app hosts (`AIVO_PUBLIC_HOST`, `AIVO_PUBLIC_WWW_HOST`,
   `AIVO_APP_HOST`, `NEXT_PUBLIC_APP_URL`). For the admin console it is the
   host allowlist (`PLATFORM_ADMIN_ALLOWED_HOSTS`). `Origin: null` is refused.
2. If `Origin` is absent and `Sec-Fetch-Site` is present, only `same-origin`
   and `none` pass.
3. If both are absent the request did not come from a browser (the native
   app with a Bearer token, a server-to-server call). It passes; the route's
   own authentication still applies.

Refusals answer `403` with code `CSRF_REFUSED` and log `csrf_refused` with
the reason, method and path.

## Hosts and paths outside the rule

- `help.`, `shop.`, `district.` and `admin.` are excluded from the web app's
  origin set on purpose: they are separate applications and have no reason
  to change state in the web app with the user's cookie. The marketing apex
  is included because the web app serves it.
- Payment webhooks (`/api/billing/webhook/*`, `/api/waitlist/deposit/webhook/*`)
  are exempt by path. They are server-to-server and authenticate by
  signature.
- Next.js server actions are covered by the same middleware check, in
  addition to Next's own Origin check.

## Related rule: "View As" is read-only

The same middleware refuses every unsafe request from an impersonation
session except `POST /api/auth/impersonate/stop` and `POST /api/auth/signout`.
See `apps/web/src/lib/security/request-gate.ts`.

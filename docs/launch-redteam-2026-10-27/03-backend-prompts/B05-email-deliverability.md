# [B05] Email deliverability: SendGrid events, unsubscribe headers, tracking policy, dead links

## Gaps closed
- G-043 (code half) Primary email provider SendGrid has no event webhook
- G-062 Open/click tracking on IEP, MFA and password emails; recipient email in tracked URLs
- G-063 No List-Unsubscribe; newsletter "reply STOP"
- G-096 49 templates fall back to `href="#"`

## Prerequisites
B04 (same files in comms-svc; avoids merge conflicts).

## Context
Production sends through SendGrid (`infra/helm/aivo-service/values-production.yaml:191-194`, `EMAIL_PROVIDER_PRIMARY: "sendgrid"`), with Postmark as fallback (`services/comms-svc/src/lib/email-dispatch.ts`). The event webhook `services/comms-svc/src/routes/webhook-email-events.ts:20` verifies Postmark, Mailgun and an SES relay only, so bounces and spam complaints on most launch-week mail (invites, verification, reset) are never recorded and suppression never happens. Postmark sends set `TrackOpens: true` and `TrackLinks: HtmlAndText` unconditionally (`src/lib/postmark.ts:164-165,188-189,241-242`); `notifications.ts:1814` puts the recipient address in a tracked query string. No `List-Unsubscribe` header exists; `templates.ts:1475-1480` tells newsletter subscribers to "reply STOP"; reminder templates render an unsubscribe link only when the caller passes one (`templates.ts:1053` and siblings). 49 templates use `|| "#"` for missing CTA URLs.

## Files to read first
1. `services/comms-svc/src/routes/webhook-email-events.ts`
2. `services/comms-svc/src/providers/sendgrid.ts`, `src/lib/email-dispatch.ts:27-30,133-138` (`sendgrid:` message id prefix)
3. `services/comms-svc/src/lib/postmark.ts`
4. `services/comms-svc/src/lib/templates.ts`, `src/lib/email-layout.ts`
5. `services/comms-svc/src/routes/notifications.ts` (preferences routes, `unsubscribeUrl` callers ~:1815-1831, :2019)
6. `apps/web/src/app` for an existing unsubscribe or notification-preferences route (`grep -rn unsubscribe apps/web/src/app`)

## Required changes
1. SendGrid Event Webhook: add provider `sendgrid` to `webhook-email-events.ts`. Verify the ECDSA signature (`X-Twilio-Email-Event-Webhook-Signature` and `-Timestamp`) with the public key from env `SENDGRID_WEBHOOK_PUBLIC_KEY` using Node `crypto.verify` over `timestamp + rawBody`; reject timestamps older than 5 minutes; verify before parse. Map `bounce`, `dropped`, `spamreport`, `unsubscribe`, `delivered` onto the existing event handling and suppression list, joining on the `sendgrid:<id>` message id. Add `SENDGRID_WEBHOOK_PUBLIC_KEY` to `docs/devops/environment-credential-matrix.json` and the production ESO list in `infra/helm/aivo-service/values-production.yaml`. Fail closed (401) when the key is unset in production.
2. Mailgun: add a 5-minute timestamp freshness check (replay protection) at `webhook-email-events.ts:47-55`.
3. Tracking: introduce a per-template `tracking: "off" | "on"` policy in `templates.ts`. Default off. On only for `newsletter_confirmation` and marketing-type templates. Off for every `iep_*`, `mfa_code`, `password_reset`, `verify_email`, `staff_credentials`, invite and billing templates. Apply in both Postmark (`TrackOpens`, `TrackLinks: "None"`) and SendGrid (`tracking_settings.click_tracking.enable=false`, `open_tracking.enable=false`) senders.
4. Remove the recipient email from `contributeUrl` at `notifications.ts:1814`; carry the invite token or a signed opaque id instead.
5. Unsubscribe: generate a signed unsubscribe token per (recipient, category) inside comms-svc, expose `GET|POST /api/comms/public/unsubscribe?token=` (public, idempotent, no auth; POST handles RFC 8058 one-click), and add `List-Unsubscribe: <https://app.aivolearning.com/api/bff/comms/api/comms/public/unsubscribe?token=...>, <mailto:...>` plus `List-Unsubscribe-Post: List-Unsubscribe=One-Click` on every non-transactional template. Add this route to the B01 allowlist. Replace "reply STOP" copy with the link.
6. Dead links: change every `|| "#"` CTA fallback to omit the CTA block when the URL is absent, and log a warning `template_missing_cta_url` with the template name (no recipient).

API contract changes: new public `GET|POST /api/comms/public/unsubscribe?token=<string>` → `200 { status: "unsubscribed", category }`, `400` on bad token. New webhook provider path value `sendgrid`.

## Constraints
- Do not change existing Postmark, Mailgun or SES webhook signatures or payload handling beyond the replay check.
- Do not change template names or the `data` fields internal callers pass.
- No new dependencies (Node crypto supports ECDSA verify).
- Tests: `node --test --import tsx tests/*.test.ts`.

## Tests to write
`services/comms-svc/tests/sendgrid-webhook.test.ts`: valid signature → events applied and bounce suppresses future sends; tampered body → 401; stale timestamp → 401; unset key in production → 401.
`services/comms-svc/tests/tracking-policy.test.ts`: `iep_update` and `mfa_code` send with tracking disabled on both providers; newsletter with tracking on.
`services/comms-svc/tests/unsubscribe.test.ts`: header present on reminder template; one-click POST unsubscribes; replayed token idempotent; forged token 400.
`services/comms-svc/tests/template-cta.test.ts`: `welcome` without `dashboardUrl` renders no `href="#"`.

## Verification commands
```
pnpm --filter @aivo/comms-svc test
pnpm --filter @aivo/comms-svc exec tsc --noEmit
grep -c '|| "#"' services/comms-svc/src/lib/templates.ts   # expect 0
node scripts/check-comms-audit.mjs
```

## Definition of done
- All verification commands pass.
- A SendGrid test event posted from the SendGrid console to staging is accepted and recorded; an unsigned post is rejected.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B05`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Include the exact SendGrid console settings the operator must configure (URL, signed webhook on).

## Added 2026-10-25 from the B04 report (same service, do these too)
7. `POST /api/comms/email/batch` still lets PLATFORM_ADMIN and DISTRICT_ADMIN send raw `htmlBody` to up to 500 arbitrary recipients. Apply the B04 rule: internal key or PLATFORM_ADMIN only, templates only, no secret-bearing templates, district admins limited to recipients who are users of their own tenant (resolve server-side), per-caller rate limit. Same for `POST /api/comms/push` recipient scoping if it lacks it.
8. identity-svc posts to `/api/comms/internal/mfa-recovery-used` (`services/identity-svc/src/routes/auth.ts:4549`), which comms-svc does not define, so the "recovery code used" security notice is a silent 404. Add the internal route and template (no secret content; tell the user a recovery code was used and how to secure the account).
9. status-page-svc posts to `/api/comms/alerts/admin` (`services/status-page-svc/src/routes/status.ts:184`, `src/statuspage/ops-alerts-outbox.ts:200`), which comms-svc does not have, so service-down alerts never send. Point the caller at the existing `/api/comms/internal/admin-alert` (or add the route if the payload differs), with a contract test on both sides.
Tests for 7 to 9 in `services/comms-svc/tests/` and `services/status-page-svc` / `services/identity-svc` as needed.

# [B04] comms-svc: close the open relay, fix help-center acknowledgements, stop storing and logging secrets

## Gaps closed
- G-003 comms-svc open mail relay for any authenticated user (P0)
- G-089 Help-center support confirmation email always fails (P2, same route)
- G-060 `email_outbox` keeps MFA codes, temp passwords, reset links (P2)
- G-061 Recipient emails logged in plaintext (P2)

## Prerequisites
None.

## Context
comms-svc sends all platform email and push. `POST /api/comms/send` (`services/comms-svc/src/routes/notifications.ts:163`) and `POST /api/comms/email` (`:259`) are `preHandler: requireAuth`, so any role, including learners, can send arbitrary recipient, subject and raw `htmlBody`, or render any template with caller-controlled `data`, from `noreply@aivolearning.com`. Internal senders already have dedicated `/api/comms/internal/*` routes gated by `x-internal-key` (`matchesInternalServiceToken`). The only real caller of `/api/comms/send` found in the repo is help-center (`apps/help-center/src/lib/support.ts:250-262`), which posts `{ to, subject, textBody, tag, dedupeKey }` with `authorization: Bearer ${INTERNAL_SERVICE_TOKEN}`; the route requires `{ channel, recipient, template }` and a user JWT, so that email fails today.
Every send is persisted to `email_outbox` with rendered `html_body`, `text_body` and `template_model` (`src/lib/email-outbox.ts:63-66`), including MFA codes and temporary staff passwords, with no purge. Provider modules log `to` in plaintext (`src/lib/postmark.ts:97-99,117-118,171,194-195`; `notifications.ts:2671,2767`); the shared redaction set (`packages/observability/src/index.ts:14`) does not cover `to`, `email` or `recipient`.

## Files to read first
1. `services/comms-svc/src/routes/notifications.ts` (send, email, internal routes, MFA route ~:588)
2. `services/comms-svc/src/lib/postmark.ts`, `src/providers/sendgrid.ts`, `src/lib/email-dispatch.ts`
3. `services/comms-svc/src/lib/email-outbox.ts`, `src/lib/email-worker.ts`, `src/lib/digest-cleanup.ts`
4. `packages/observability/src/index.ts`, `src/safe-logger.ts`
5. `apps/help-center/src/lib/support.ts`
6. `services/comms-svc/tests/` (conventions)

## Required changes
1. `POST /api/comms/send` and `POST /api/comms/email`: require `matchesInternalServiceToken` on `x-internal-key` **or** a JWT with role `PLATFORM_ADMIN`. All other callers → 403 `{ error: "forbidden" }`. For PLATFORM_ADMIN callers, reject raw `htmlBody` (templates only) and audit `NOTIFICATION_SENT` with actor.
2. Add `POST /api/comms/internal/support-ack` (internal key only) taking `{ to, requestId, name, subject }`, rendering a new `help_center_support_ack` template (plain, no tracking), deduped on `support-ack-<requestId>`. Update `apps/help-center/src/lib/support.ts` `sendConfirmationEmail` to call it with `x-internal-key: INTERNAL_SERVICE_TOKEN` and the new body. This is the only frontend-adjacent file this prompt touches, and it is server-side.
3. Rate-limit both locked routes and the new internal route per caller (reuse `@aivo/rate-limit`).
4. `email_outbox`: never persist `template_model` or bodies for templates tagged sensitive (`mfa_code`, `password_reset`, `verify_email`, `staff_credentials`, any `*_invite` containing a token link). Store a placeholder body `"[redacted: sensitive template]"` once the row is sent. Add a purge job alongside `digest-cleanup.ts` that nulls `html_body`, `text_body`, `template_model` on rows `status='sent'` older than 7 days and deletes rows older than 90 days. Migration if a column must become nullable: additive, reversible, with reviewed down file.
5. Logging: add `to`, `email`, `recipient`, `recipients` to the redaction key families in `packages/observability/src/index.ts`; in comms logs replace addresses with `sha256(lowercase(addr)).slice(0,12)`.

API contract changes:
- `/api/comms/send`, `/api/comms/email`: callers other than internal key or PLATFORM_ADMIN now get 403. No browser caller exists (verify with `grep -rn "comms/send\|comms/email" apps`).
- New `POST /api/comms/internal/support-ack` → `202 { status: "queued", messageId }`.

## Constraints
- Do not change any `/api/comms/internal/*` contract other callers depend on (`grep -rn "/api/comms/internal" services apps`).
- Do not change in-app notification or messaging routes.
- Migrations reversible and safe on a populated `email_outbox`.
- No new dependencies.
- Tests: `node --test --import tsx tests/*.test.ts` after `@aivo/db` migrate.

## Tests to write
`services/comms-svc/tests/send-lockdown.test.ts`:
- learner, parent, teacher JWT → 403 on both routes, no outbox row created, no provider call.
- internal key → 202; PLATFORM_ADMIN with template → 202; PLATFORM_ADMIN with raw `htmlBody` → 400.
- support-ack: internal key → 202 and dedupes on second call; no key → 401/403.
`services/comms-svc/tests/outbox-sensitive.test.ts`:
- `mfa_code` send persists no code anywhere in the row after send.
- purge job nulls bodies older than 7 days and deletes older than 90 days; leaves pending rows.
`packages/observability/src/__tests__/redaction-email.test.ts`: `{ to: "a@b.com" }` is redacted.
`apps/help-center` unit test for `sendConfirmationEmail` request shape (mock fetch).

## Verification commands
```
pnpm --filter @aivo/comms-svc test
pnpm --filter @aivo/comms-svc exec tsc --noEmit
pnpm --filter @aivo/observability test
pnpm --filter @aivo/help-center test && pnpm --filter @aivo/help-center typecheck
pnpm db:check:down
bash scripts/migrations/test-migration-reversibility.sh
```
Staging proof: submit one help-center support request and receive the acknowledgement; `curl` as a learner to `/api/comms/email` returns 403 (or 404 if B01 landed).

## Definition of done
- All verification commands pass.
- No non-internal, non-platform-admin caller can send mail; help-center acknowledgements arrive; no MFA code or temp password survives in `email_outbox` after send.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B04`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.

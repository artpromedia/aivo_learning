# Runbook — "I signed up but never received the verification email"

Symptom: signup succeeds, the user lands on `/verify-email?email=…` ("Check
your inbox"), but no email arrives. Verification links, password-reset links,
MFA codes, invitations, subscription notices, and other transactional messages
share the same delivery rail, so treat this as a platform-wide email outage until
proven otherwise.

## How the rail works

```text
identity-svc ──HTTP──▶ comms-svc /api/comms/internal/verify-email
                              │
                              │ sendEmail() → INSERT email_outbox (pending)
                              ▼
                       email_outbox table
                              │
                              │ workers reserve rows atomically with
                              │ SELECT … FOR UPDATE SKIP LOCKED
                              ▼
              provider chain (email-dispatch)
              primary first — EMAIL_PROVIDER_PRIMARY,
              default postmark — then automatic failover
                    ┌─────────┴─────────┐
                    ▼                   ▼
               Postmark API        SendGrid API
                    │
                    └── Postmark webhooks reconcile bounce/complaint
```

Which provider accepted a row is recorded in its `provider_message_id`:
a bare id is a Postmark MessageID; a `sendgrid:<id>` prefix means SendGrid.
Failover triggers only for errors a different provider could get right
(network, 5xx, rate limit, auth/account problems). Message-level rejections
(invalid recipient, oversize, malformed) dead-letter without failover — the
same envelope would fail everywhere.

Every comms-svc replica may drain the queue. The atomic row reservation prevents
duplicate claims; there is no process-wide advisory-lock leader. This is
intentional: PostgreSQL advisory locks are session-scoped and are unsafe when
lock and unlock calls can be issued through different pooled connections.

> **Known follow-up:** issue #43 tracks consolidation of identity-svc and
> comms-svc verification dispatch onto one canonical outbox row. Until that is
> complete, a verification attempt can have both an identity-created template
> row and a comms-created raw row. A `sent` row without a provider message ID is
> not proof of provider acceptance.

## Checklist

### 0. One-click: run the "Diagnose — Email Rail" workflow

GitHub → Actions → **Diagnose — Email Rail** → Run workflow. Pick the
environment; optionally paste the affected (existing, unverified) address as
`test_email` to trigger a REAL resend and capture the provider's verdict for
it. The job summary walks the whole rail — deep health, both services'
outbox views (masked), the identity→comms auth/reachability probe, and the
per-row Postmark outcome — and every step below is a manual version of what
it prints. The job binds the chosen GitHub Environment: a `production` run
waits for the production Environment's reviewer before it uses the
production kubeconfig (it runs `kubectl exec` inside production pods).

### 1. Check the transactional-email readiness endpoint

From inside the cluster:

```bash
curl -fsS http://comms-svc.<namespace>.svc.cluster.local:3010/api/comms/health | jq
```

This deep endpoint must return HTTP 200 and report healthy checks for:

- the service database;
- the `email_outbox` table;
- the enabled durable outbox/worker posture; and
- an authenticated Postmark server-token request.

`/health` and `/healthz` are deliberately shallow Kubernetes liveness probes.
They only prove the process is running and must not be used to certify email
delivery.

### 2. Confirm production configuration

In production, comms-svc refuses to boot when NO email provider is configured
(neither `POSTMARK_API_TOKEN` nor `SENDGRID_API_KEY`), when the declared
`EMAIL_PROVIDER_PRIMARY`'s credential is missing, or when either of these
local-only switches is enabled:

```text
EMAIL_OUTBOX_WORKER_DISABLED=1
EMAIL_OUTBOX_DISABLED=1
```

Also verify:

- `FROM_EMAIL` is the intended sender;
- the sender domain is verified with EVERY configured provider — Postmark
  Sender Signatures for Postmark, SendGrid Sender Authentication for SendGrid
  (failover is useless if the fallback provider's mail gets junked for
  missing DKIM alignment);
- identity-svc and comms-svc use the same `INTERNAL_SERVICE_TOKEN` or compatible
  `INTERNAL_SERVICE_KEY`; and
- identity-svc points to the correct `COMMS_SVC_URL`.

### 3. Inspect the outbox

```sql
SELECT status, count(*), max(updated_at)
FROM email_outbox
GROUP BY status
ORDER BY status;

-- One recipient, newest first
SELECT id,
       dedupe_key,
       send_kind,
       template_alias,
       tag,
       status,
       attempt,
       max_attempts,
       last_error,
       next_retry_at,
       provider_message_id,
       created_at,
       updated_at
FROM email_outbox
WHERE lower(to_email) = lower('<user email>')
ORDER BY created_at DESC
LIMIT 20;

-- Rows that claim sent without provider proof. Investigate; see issue #43.
SELECT id, to_email, send_kind, template_alias, tag, created_at, updated_at
FROM email_outbox
WHERE status = 'sent'
  AND provider_message_id IS NULL
ORDER BY updated_at DESC
LIMIT 100;
```

Interpretation:

- `pending` with no recent worker activity: worker disabled, service not running,
  stranded old advisory lock from a pre-fix deployment, or the current build has
  not been deployed.
- `failed` with increasing `attempt`: transient network/provider error; inspect
  `last_error` and `next_retry_at`.
- `dead_letter`: permanent provider rejection or retry exhaustion. Correct the
  sender/recipient/template/configuration problem before requeueing.
- `sent` **with** `provider_message_id`: a provider explicitly accepted the
  message — bare id = Postmark, `sendgrid:` prefix = SendGrid. Check that
  provider's Activity and (for Postmark) webhook-reconciled
  `bounced`/`complained` states. A SendGrid-accepted row will never appear in
  Postmark Activity or the diagnosis workflow's Postmark listings.
- `sent` **without** `provider_message_id`: not authoritative provider proof;
  investigate the duplicate verification-row behavior tracked in issue #43.
- no row: the originating service never enqueued the message, is using the wrong
  database, or failed before persistence.

### 4. Inspect comms-svc logs and metrics

Look for:

- `email-outbox drain worker started` at boot;
- `email-outbox drain tick` with nonzero reserved/sent/failed/dead-letter counts;
- `Email enqueued to outbox` for the recipient;
- Postmark authentication, sender-signature, inactive-recipient, or network errors;
- repeated `email moved to dead_letter`; and
- deep-health failures for `postmark` or `emailOutbox`.

The worker now throws on every nonzero Postmark `ErrorCode` and requires an
explicit `sent` provider result before it marks an outbox row sent. A resolved SDK
promise is not, by itself, delivery success.

### 5. Confirm the sender/domain and provider activity

Postmark rejects messages when the server token is invalid or the sender/domain
is not authorized. Confirm the configured server, verified sender/domain, outbound
message stream, suppressions, and recipient activity. For a row with a provider
message ID, use that ID to trace the provider event.

**Provider-accepted but nothing arrives anywhere (including the sending
domain's own mailboxes):** check the domain's email authentication before
anything else — this exact incident occurred with
`v=spf1 ip4:<web-server> ~all` (no `include:spf.mtasv.net`), no Postmark DKIM
record, and a published DMARC `p=quarantine`: every receiver was instructed to
junk/drop the mail while Postmark truthfully reported acceptance. Fix: add the
Postmark DKIM TXT + Return-Path CNAME shown under Sender Signatures for the
domain, include `spf.mtasv.net` in the existing SPF record (one SPF record
only — modify, don't add a second), then Verify in Postmark. The diagnosis
workflow's step 6 prints the receiving servers' SMTP responses to confirm
before/after.

A deep-health `postmark` failure such as `Postmark credential probe returned
HTTP 401/403 — <provider message>` includes Postmark's own explanation. Two
common cases:

- a revoked/wrong token → replace the secret (staging: the `aivo-staging/comms`
  key in the cluster secret store; external-secrets refreshes within ~5 min,
  then restart comms-svc);
- the sandbox token `POSTMARK_API_TEST` → it can never pass the probe and never
  delivers real mail. Create a dedicated Postmark Server (e.g. "Staging") and
  use its real Server API token instead.

While a rotation is pending, the staging deploy may carry a scoped waiver
(`allow-degraded-postmark: true` on the smoke-backend job in
`deploy-staging.yml`, surfaced as `SMOKE_ALLOW_DEGRADED_POSTMARK=1`). It waives
ONLY the `postmark` credential sub-check — db/outbox/worker failures still
block, and every waived run prints a `WAIVED checks` block in the smoke summary.
Remove the waiver as soon as the token is rotated; production never sets it.

**SendGrid (second provider, COMM-009).** `SENDGRID_API_KEY` lives in the same
Vault doc (`aivo-<env>/comms`); the field is pre-seeded EMPTY by
`scripts/ops/vault-seed-paths.sh` because the chart's externalSecrets remoteRef
requires it to exist — an empty value simply means "not configured". To enable:

1. Create a SendGrid API key with the **Mail Send** permission (`SG.` prefix).
2. SendGrid → Settings → **Sender Authentication → Authenticate Your Domain**
   for the sending domain, add the three CNAMEs it issues (two `s1`/`s2`
   DKIM CNAMEs + one `em…` return-path CNAME), and Verify. Without this the
   published DMARC policy junks SendGrid mail exactly like the incident above.
3. Write the key into Vault: `vault kv patch secret/aivo-<env>/comms
   SENDGRID_API_KEY=SG.…` (ESO refreshes within ~5 min; restart comms-svc).
4. `/api/comms/health` then gains a `sendgrid` sub-check (auth + `mail.send`
   scope). The Diagnose — Email Rail workflow's step 6 header shows both
   providers' fingerprints and the SendGrid credential probe verdict.

`EMAIL_PROVIDER_PRIMARY` (helm values, default `postmark`) picks who is tried
first; the other configured provider is automatic failover. Flipping it to
`sendgrid` is the supported way to route around a broken Postmark account
without waiting for its fix.

### 6. Recover historical rows carefully

Do not bulk-requeue until the root cause is corrected. First export the affected
row IDs and classify them by status/error. Requeue only rows that were not
provider-accepted and use `dedupe_key`/recipient/template data to avoid duplicates.
Treat historical `sent` rows without a provider message ID as ambiguous until
issue #43 is resolved.

### 7. Run a controlled end-to-end test

After deployment and configuration repair:

1. Register a new controlled test parent.
2. Verify exactly one intended message reaches the controlled inbox.
3. Confirm the canonical outbox row transitions through `pending`/`sending` to
   `sent` with a provider message ID.
4. Open the verification link and confirm the user becomes verified.
5. Exercise password reset and one additional transactional template, because all
   messages share the same worker/provider rail.

## User support note

Sign-in is not blocked solely by email verification in the current product; the
verification state gates downstream features. Do not tell users the outage is
resolved merely because login succeeds. Use the resend flow only after the email
rail is healthy, and avoid repeated resends that can create multiple valid links
or duplicate rows while issue #43 remains open.

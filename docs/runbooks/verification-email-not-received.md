# Runbook — "I signed up but never received the verification email"

Symptom: signup succeeds, the user lands on `/verify-email?email=…` ("Check
your inbox"), but no email arrives — for verification links, the same rail
also carries password-reset links and MFA codes, so treat this as a
platform-wide email outage until proven otherwise.

## How the rail works

```
identity-svc ──HTTP──▶ comms-svc /api/comms/internal/verify-email
     │                        │
     │ (dispatch fails:       │ sendEmail() → INSERT email_outbox (status=pending)
     │  writes its own        │
     │  pending outbox row)   ▼
     └──────────▶ email_outbox table ◀── drain worker (inside comms-svc,
                                          advisory-lock leader, 15s tick)
                                          └──▶ Postmark API
```

Everything durable funnels through the shared `email_outbox` table
(`@aivo/db` → `packages/db/src/schema/comms.ts`); the drain worker inside
comms-svc is the only thing that talks to Postmark.

## Checklist (in order of likelihood)

1. **Is comms-svc up?** In production it REFUSES TO BOOT when
   `POSTMARK_API_TOKEN` is unset ("refusing to start comms-svc with email
   fail-open"). A crash-looping comms-svc means no dispatch AND no drain
   worker — signups still succeed (email is best-effort by design), so the
   outage is silent except for identity-svc error logs
   (`Failed to send verification email`).

2. **Is the Postmark sender verified?** The From address is
   `FROM_EMAIL` (default `noreply@aivolearning.com`). Postmark rejects
   sends until the sender signature / DKIM for the domain is confirmed
   (API error 400/422 family). Check Postmark → Sender Signatures, and the
   Activity feed for rejected messages.

3. **What does the outbox say?** This is the ground truth:

   ```sql
   SELECT status, count(*), max(updated_at)
   FROM email_outbox
   WHERE tag = 'verify_email'
   GROUP BY status;

   -- The specific user:
   SELECT status, attempt, last_error, next_retry_at, provider_message_id
   FROM email_outbox
   WHERE to_email = '<user email>'
   ORDER BY created_at DESC LIMIT 5;
   ```

   - `pending`/`failed` with rising `attempt` → read `last_error`
     (Postmark auth? template? network egress?).
   - `dead_letter` with `501 Template Not Found` → you're on a build
     older than the local-first worker fix (deliverOne in
     `services/comms-svc/src/lib/email-worker.ts`); deploy current main.
   - `sent` with a `provider_message_id` → the platform delivered it;
     check Postmark Activity for bounce/spam placement (Outlook/Hotmail
     junk folders are the usual suspect), and the `bounced`/`complained`
     statuses reconciled by the webhook.
   - **No row at all** → identity-svc never reached the enqueue: check
     `COMMS_SVC_URL`/identity logs, and that identity + comms share the
     same `DATABASE_URL` Postgres.

4. **Is the drain worker running?** `EMAIL_OUTBOX_WORKER_DISABLED=1`
   parks the queue (rows accumulate as `pending`). One replica logs
   `email-outbox drain tick`.

5. **Internal auth between services.** comms 401s dispatches when
   `INTERNAL_SERVICE_TOKEN`/`INTERNAL_SERVICE_KEY` differs between
   identity-svc and comms-svc. identity logs
   `comms-svc rejected verify-email dispatch: HTTP 401`; the durable row
   still drains, so a 401 here delays nothing — but fix the key mismatch.

6. **User-side.** Junk/spam folder (especially Outlook), or the resend
   button on `/verify-email` (unauthenticated, enumeration-safe, and — since
   the same fix — honest about failures instead of always showing "Resent").

## Notes

- Sign-in is NOT blocked on verification: the account works immediately;
  `email_verified` gates only downstream features. Tell stuck users they
  can sign in while the email rail is being fixed.
- Every transactional template the platform enqueues is rendered locally
  from `services/comms-svc/src/lib/templates.ts`. No Postmark server-side
  templates are required, including for `template`-kind outbox rows.

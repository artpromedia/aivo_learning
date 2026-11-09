# Clerk migration — user communication plan

**Referenced by:** the migration CLI's usage text
(`services/identity-svc/scripts/clerk-migrate.ts`) — the CLI **never sends
email or SMS**; every user-facing message about the migration is operated
here, through the existing comms pipeline (comms-svc → Postmark/SendGrid,
approved templates only).

**Copy rules (binding):** all copy follows the design contract's voice and
enumeration-safety rules (`docs/design/clerk-auth-ux.md` §5): no
"JWT/IdP/token/webhook" vocabulary, no confirmation or denial of whether an
address has an account beyond what the recipient already proved by receiving
mail from us, "parent or guardian" phrasing wherever custody is implied, and
never any child name or learner identifier in an adult auth email.

## Waves (aligned to `docs/auth/clerk-cutover-runbook.md`)

| Wave | Trigger (cutover step) | Audience | Message |
|---|---|---|---|
| 0 — internal | step 3 | staff test adults | ops-channel note only; no user comms |
| 1 — heads-up | ≥ 3 days before step 6 exposure flip | adults of the cohort tenants | "Sign-in is getting an upgrade. Your email and password keep working — you'll see a new sign-in screen. Nothing else changes." |
| 2 — live | at each tenant policy flip (steps 6/8/11) | adults of the flipped tenants | "The new sign-in is live. Use your usual email — we'll send a code, or use your existing password. Need help? support@aivolearning.com" |
| 3 — enterprise | step 11, per tenant | tenant admins first, then their adults | admin briefing pack + the wave-2 message; scheduled inside the tenant's agreed window |
| 4 — legacy retirement notice | ≥ 30 days before step 12 | any adult who used a legacy public login in the prior 90 days (`legacy_auth_usage_total` cohort via audit log, not metrics) | "The old sign-in page is retiring on <date>. Your account and password are unchanged — just sign in from the main page." |

## Rules

1. **No message ever asks the user to click a sign-in link in the email.**
   Users are always directed to type `aivolearning.com` / open the app —
   this migration must not train phishing behavior.
2. Waves go out through comms-svc with the standard unsubscribe-exempt
   transactional classification; SMS is **never** used for migration
   comms (SMS is an auth factor, not a campaign channel — see
   `docs/auth/clerk-sms-operations.md`).
3. Support gets each wave's copy + the FAQ 48 h before the wave sends,
   with the collision/`identity_review` escalation path
   (`docs/auth/clerk-migration-runbook.md` §6–§7) linked.
4. Every wave send is recorded in the cutover log (date, audience count,
   template id). Template approval follows the existing comms review
   process; templates live with the other transactional templates, not in
   this file.

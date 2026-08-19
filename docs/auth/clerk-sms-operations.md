# Runbook — SMS operations for Clerk adult auth

**Domain:** ADR 0022; UX contract screens C1/C2 (phone entry / SMS code) and
MFA SMS.
**Alert:** `ClerkSmsAbuseIndicator` (`infra/prometheus/clerk-auth-alerts.yaml`).
**Server gate:** `CLERK_SMS_ENABLED` (helm env, matrix ID-023) — controls
whether AIVO surfaces offer phone flows at all.
**Dashboard gate:** SMS country allowlist
(`docs/auth/clerk-dashboard-configuration.md` §12) — controls what Clerk will
actually deliver.

SMS OTP is the single spend-bearing, abuse-attractive factor in the stack.
It ships **dark** and both gates must be opened deliberately, in this order:
allowlist first, server flag second.

**Posture — production: SERVER FLAG ON (2026-08-19).** `CLERK_SMS_ENABLED`
is `"true"` in `infra/helm/aivo-service/values-production.yaml`, the web
overlay patch, and the mobile `production` EAS profile. That opens the AIVO
surfaces only. The dashboard **country allowlist is the gate that decides
what Clerk will actually send** and must be set to the launch list (US + CA,
§2) before production traffic reaches this — with the allowlist unset, every
route on earth is deliverable and §1's pumping economics apply in full.
Staging remains a rehearsal gap: its Clerk instance still has phone
identification disabled, so the staging flag is on against an instance that
cannot deliver. Enable phone on that instance to rehearse the lane before
trusting it in production.

---

## 1. How SMS is billed and why pumping matters

Clerk meters SMS per message with country-dependent pass-through pricing
(fractions of a cent for US/CA; 10–30× that for high-risk routes). SMS
pumping = bots requesting OTPs to premium-rate numbers they profit from.
The defense stack, outermost first: country allowlist → Clerk bot
protection/CAPTCHA → Clerk's per-number abuse pause → AIVO exchange rate
limiting (which caps what a Clerk session is worth, not what it costs).

## 2. Country allowlist operations

Change process (any expansion or contraction):

1. Open a change request naming: countries, expected adult population
   (support/sales data), price per SMS for those routes (Clerk pricing page),
   projected monthly cost (§5 worksheet).
2. Dashboard → **User & Authentication → Phone** → update the allowed-country
   list. Initial launch posture: **US + Canada only.**
3. Verify immediately from the UX side: a phone number from a non-allowlisted
   region must render the `unsupported-region` state (copy token
   `auth.phone.unsupported`: "We can't text this region yet. Continue with
   email or a Google, Apple, or Microsoft account instead.") — never a raw
   provider error.
4. Record the change + rationale in the ops log and update this runbook's
   posture line above.

Contraction (dropping a country) is always allowed during an abuse incident —
existing users in that country fall back to email OTP/social (every adult has
email as a factor; phone is optional by configuration).

## 3. Spend & volume monitoring

**Clerk dashboard (authoritative for spend):**

- Dashboard → **Usage** (or the billing page) → SMS message counts by month.
  Review weekly during rollout, monthly at steady state.
- Set the Clerk usage/spend email alert (Usage page) at the projected
  monthly cost ×2. The dashboard is the ONLY place with per-country message
  counts — Prometheus never sees Clerk-side OTP requests that fail
  authentication.

**Prometheus (authoritative for platform impact):**

```promql
# Exchange refusals from rate limiting — the pumping side-effect we can see
sum(increase(clerk_exchange_failure_total{reason="rate_limited"}[15m]))

# Post-auth door mix — a phone-heavy shift shows up here after the fact
sum by (resolution) (rate(clerk_exchange_success_total[1h]))
```

`ClerkSmsAbuseIndicator` fires at > 50 rate-limited refusals / 15 min. It is
an **indicator**, not a spend measure — on firing, go straight to the Clerk
dashboard usage page and compare today's SMS count to the 7-day median.

## 4. Abuse response — including the abuse-pause UX

Clerk automatically pauses OTP delivery to a number showing abuse patterns.
The UX contract has a first-class state for this (C2 `abuse-paused`, copy
token `auth.sms.abuse`): *"We've paused codes to this number for now to keep
accounts safe. Use email instead, or contact support."* — the user is never
stranded; email OTP and social remain offered on the same screen.

Incident ladder (any trigger from §3):

1. **Confirm** in the Clerk dashboard: Users → recent sign-up attempts;
   Usage → SMS counts. Identify the country/prefix pattern.
2. **Contract the allowlist** to exclude the abused routes (§2 — no approval
   needed mid-incident, document after).
3. Verify CAPTCHA is active (`clerk-dashboard-configuration.md` §11) — a
   broken CAPTCHA mount is the most common root cause of pumping bursts.
4. If pumping continues within allowlisted countries: set
   `CLERK_SMS_ENABLED: "false"` in the affected environment's values file
   and deploy — this removes phone entry from AIVO surfaces entirely
   (email/social unaffected). This is a partial rollback, not a cutover
   abort.
5. Never respond by raising the exchange rate limits, and never disable
   Clerk's per-number abuse pause.

Support playbook for legitimately paused users: verify identity through the
existing support process, direct them to email OTP; the pause expires on
Clerk's schedule — there is no dashboard "unpause this number" to lean on, so
never promise one.

## 5. Cost estimation from the migration dry-run

The migration dry-run (`pnpm auth:migrate:clerk` with no flags —
`docs/auth/clerk-migration-runbook.md` §4.1) prints an **`smsEligible`**
total and writes it into the plan report
(`migration-reports/clerk-migration-plan-<runId>.json`, `totals.smsEligible`
plus a per-entry `smsEligible` column in the CSV). That count — adults with
a usable phone identifier — is the honest basis for the worksheet.

After an apply run, the ledger gives the same number by country prefix:

```sql
-- SMS-eligible adults by country prefix (E.164), applied cohorts only
SELECT substring(phone_normalized from 1 for 2) AS cc_prefix, count(*)
FROM clerk_migration_ledger
WHERE phone_normalized IS NOT NULL
GROUP BY 1 ORDER BY 2 DESC;
```

Worksheet (per country):

```
monthly_sms_cost ≈ eligible_adults
                 × phone_share            # fraction who will actually pick SMS over email/social (assume 0.2 until measured)
                 × signins_per_month      # ≈ 4 for parents (weekly habit), + resends ×1.3
                 × price_per_sms          # Clerk pricing page, per country
```

Worked example: 10,000 US-eligible adults × 0.2 × (4 × 1.3) × $0.013
≈ **$135/month**. Re-run the worksheet with measured `phone_share`
(`resolution` mix + Clerk dashboard factor stats) one month after SMS
enablement, and set the §3 spend alert from the measured number.

MFA SMS adds a second term with the same shape (MFA-enrolled share ×
challenge rate); it is typically < 10 % of the sign-in term while TOTP is
the recommended factor.

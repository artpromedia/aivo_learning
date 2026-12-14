# Production settings for the owner's approval (D18, T15)

Written by the lead on 2026-12-14. **Nothing on this page is applied.** Each line needs the owner's approval before it changes production. Each line says the file, the value today, the value proposed, what breaks without it, and who supplies the secret.

Not checked: the live cluster, Vault, the Okta admin console and the Stripe dashboard. This page is read from the repository only.

## 1. Help center (CS-1): approve first

Today the production help center gets one setting, `PORT`, and a read-only filesystem (`infra/k8s/web/base/web-help-center.yaml:35-48`). The app stores a request in Postgres when `DATABASE_URL` is set, and otherwise in files under `HELP_DATA_DIR` (`apps/help-center/src/lib/store.ts:14-16, :61`). With neither a database nor a writable directory, a Contact Support request is stored nowhere and reaches no one.

| # | Setting | File | Today | Proposed | Without it | Secret from |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | `DATABASE_URL` | production overlay of `infra/k8s/web` (patch on `web-help-center`) | unset | from `help-center-secrets`, key `database-url` | requests are not stored | owner or DevOps: a database and a role for the help center |
| 1.2 | `SUPPORT_SVC_URL` | same | unset | `http://admin-svc.aivo-prod.svc.cluster.local:3005` | a request never becomes a case in the support queue | none |
| 1.3 | `COMMS_SVC_URL` | same | unset | `http://comms-svc.aivo-prod.svc.cluster.local:3008` | no confirmation email to the customer | none |
| 1.4 | `INTERNAL_SERVICE_TOKEN` | same | unset | from `help-center-secrets`, key `internal-service-token` | admin-svc and comms-svc refuse the help center's calls | DevOps: a service token for the help center |
| 1.5 | `COOKIE_SECRET` | same | unset | from `help-center-secrets`, key `cookie-secret` | the app throws when it reads a session cookie in production (`apps/help-center/src/lib/cookie-crypto.ts:28-35`) | DevOps: a new random secret |
| 1.6 | The commented block | `infra/k8s/overlays/hetzner/help-center.yaml:54-66` | commented out | the same five settings, uncommented, if that overlay is the one deployed | as above | as above |

**Corrected and built on 2026-12-14 (`082da4ea`).** The lines below asked for a new database and a new secret. Neither is needed: `aivo-common-env` already carries `DATABASE_URL`, `COOKIE_SECRET` and `INTERNAL_SERVICE_TOKEN` in staging and production (`infra/helm/aivo-service/values-production.yaml:365-384`, `values-staging.yaml:351-375`), `aivo-svc-urls` carries the admin-svc and comms-svc addresses, and the help center's tables are in the shared schema (`packages/db/drizzle/0145_help_center.sql`). The base manifest now reads those five values by name, so staging and production both get them at their next deploy. It reaches production only through a merge to `main` and a production deploy, each with the owner's approval; staging goes first and is where it is checked. Not checked: that the database role may write the help-center tables, and that no cluster network policy blocks the help center from admin-svc, comms-svc or Postgres. The original text follows for the record. **Adopted by the owner on 2026-12-14 as a set, not yet applied.** Before the lead adds the lines to the overlay, DevOps creates the help center's database and role and the secret `help-center-secrets` with the keys `database-url`, `internal-service-token` and `cookie-secret`. A manifest that names a secret which does not exist stops the help center from starting, so the lines wait for the secret.

Two things to settle with the lines above:

- **Which manifest runs in production.** The production deploy applies `infra/k8s/web/overlays/production` (`.github/workflows/deploy-production.yml:1026`), so the lines go there, on `web-help-center` from `infra/k8s/web/base`. `infra/k8s/overlays/hetzner/help-center.yaml` is not applied by that workflow; line 1.6 is dropped unless DevOps says the cluster runs it. Not confirmed against the cluster.
- **The bridge is broken in code too (CS-2).** Setting 1.2 alone does not make a case appear; Devin's proposal 1 (support intake) fixes the route. Lines 1.1, 1.3, 1.4 and 1.5 are useful at once: requests are stored and the customer gets a confirmation.

Until these are approved and deployed, the contact page must promise no reply time and no confirmation email (Codex's part of T15).

## 2. Staff identity: Okta out, Cloudflare in (OPS-6, OPS-13)

**The owner's answer to choice 2 (2026-12-14): Okta is dropped and Cloudflare is used.** The lines below replace the earlier Okta lines. None is applied.

What production has today:

- **Cloudflare Access is already enforced.** `CF_ACCESS_ENFORCE: "true"` and `CF_ACCESS_TEAM_DOMAIN: "aivolearning.cloudflareaccess.com"` (`infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:49-50`); the console verifies the Access token on every request and answers 404 without it (`apps/platform-admin/src/middleware.ts:115-124`).
- **The Okta settings point at a trial organisation** (`PLATFORM_SSO_*` in the same file, `:74-79`, and in `infra/helm/aivo-service/values-production-identity-svc.yaml:36-42`).
- **`PLATFORM_STAFF_SSO_REQUIRED` is "false"**, so staff sign in with a password and MFA behind Cloudflare.

| # | Setting | File | Today | Proposed | Without it | Who |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | `PLATFORM_SSO_ISSUER`, `_CLIENT_ID`, `_AUTHORIZE_URL`, `_TOKEN_URL`, `_JWKS_URL` | the two files above | the Okta trial organisation | removed, after the code that reads them is removed | a "Sign in with SSO" button keeps pointing at a trial organisation that can expire | lead (manifests), Devin (identity-svc), after the owner approves |
| 2.2 | `PLATFORM_SSO_CLIENT_SECRET` | Vault `aivo-prod/platform-admin` | the trial application's secret | deleted, and the Okta application revoked | a live secret for a retired path | owner or DevOps |
| 2.3 | `WORKFORCE_PHISHING_RESISTANT_ACR`, `WORKFORCE_ACTION_REDIRECT_URI` | identity-svc values `:41-42` | `phr`, the action-return URL | removed with the Okta step-up, once its replacement is chosen | privileged actions ask Okta to re-confirm | Devin, after the owner's answer below |
| 2.4 | `PLATFORM_STAFF_SSO_REQUIRED` | console base manifest | "false" | stays "false", then removed with the code | set to "true" it would lock every password sign-in out | lead |
| 2.5 | `CF_ACCESS_ENFORCE`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` | console production overlay; Vault for the AUD | on | unchanged | the console is reachable without the edge gate | none |
| 2.6 | The Cloudflare Access policy for the console (in Cloudflare, not in this repository) | Cloudflare Zero Trust | not read by the lead | staff identity source, MFA at Cloudflare, session length of 8 hours or less, device posture if used | anyone the policy admits reaches the sign-in page | owner or DevOps |

Two things the owner still decides:

- **Which identity source Cloudflare Access uses for staff.** Cloudflare Access is a gate, and it asks another directory who the person is. Recommended: the company directory staff already use for email (Google Workspace or Microsoft Entra), with one-time email codes switched off.
- **How a privileged action is re-confirmed.** Okta's phishing-resistant check goes. Recommended: the console's own MFA with a passkey or security key at the moment of the action, which identity-svc already supports for password sign-in.

## 3. Stripe promotion codes (MK-6)

| # | Setting | File | Today | Proposed | Without it | Who |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | `allow_promotion_codes` on plan checkout | `services/billing-svc/src/lib/stripe.ts:635` | `true` when no Aivo discount is attached | `false` | a code made in the Stripe dashboard works outside Aivo's roles, audit and ledger | a code change by Devin, after the owner's answer to choice 13 |
| 3.2 | `allow_promotion_codes` on add-on checkout | `services/billing-svc/src/lib/stripe.ts:1104` | `true` | `false` | as 3.1 | as 3.1 |

**Answered by the owner on 2026-12-14:** five coupons exist in the Stripe dashboard, none redeemed, and no code has been shared publicly. Lines 3.1 and 3.2 go ahead as a code change by Devin. The two sibling coupons (10% and 15% forever) stay, because billing-svc applies them by ID for the household discount. The other three are archived by the owner after the change is live. The question as first asked, for the record: **Ask finance first:** does any promotion code exist in the Stripe dashboard today, and is any customer relying on one? If yes, those codes are moved into Aivo's coupons before 3.1 and 3.2 change. The lead has no access to the Stripe dashboard and has not checked.

## 4. CRM hand-off

| # | Setting | File | Today | Proposed | Without it | Secret from |
| --- | --- | --- | --- | --- | --- | --- |
| 4.1 | `CRM_WEBHOOK_URL` | admin-svc production values (no line today) | unset | the CRM's inbound URL, if the owner uses one | new leads stay in Aivo only; the sales inbox shows the hand-off as not configured (`services/admin-svc/src/routes/leads.ts:521`) | owner: the CRM |
| 4.2 | `CRM_WEBHOOK_SECRET` | admin-svc secrets | unset | a shared secret | with the URL set and no secret, delivery is skipped (`services/admin-svc/src/lib/crm-webhook.ts:62-69`) | owner or DevOps |

**The owner's answer (2026-12-14): no CRM for now; both stay unset.** A CRM is a new outside dependency. If the owner has none, this section stays as it is and the lead record in Aivo (Devin's proposal 4) is the record of outreach.

## 5. Household (sibling) discount coupons

Added on 2026-12-14 from the owner's answers: the Stripe list shown is the live account, and the sibling coupons are meant to be the ones billing-svc uses but are not wired yet. None of this is applied.

What the code does: for a second or later paid learner, billing-svc works out a percentage from the household schedule and looks up a Stripe coupon ID in `STRIPE_COUPON_HOUSEHOLD_<percent>`. If that setting is missing it refuses the checkout (`services/billing-svc/src/lib/stripe.ts:689-700`, `:778`). The whole policy is off in production today: `AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY: "false"` (`infra/helm/aivo-service/values-production-billing-svc.yaml:31`).

**The schedule in code and the coupons in Stripe do not match.** The owner confirmed on 2026-12-14 that the schedule in code is the right one (line 5.1 is answered, no code change) and will create the missing coupons (line 5.2). The owner created the coupons and gave the IDs as "SIBLING15 - SIBLING40"; the lead read that as `SIBLING15`, `SIBLING25`, `SIBLING35` and `SIBLING40`, which the owner confirmed. Line 5.3 is written in the production values file on the integration branch; it reaches production only when that branch is merged and deployed, each with the owner's approval. Line 5.4 is unchanged: the policy stays "false".

| Paid learner | Schedule in code (`packages/billing-entitlements/src/household-discount.ts:65-70`, version `household-graduated.v3`) | Coupon in live Stripe |
| --- | --- | --- |
| 1st | 0% | none needed |
| 2nd | 15% | "2nd Sibling Discount", 15% forever. "1st Sibling Discount", 10% forever, matches no tier |
| 3rd | 25% | none |
| 4th | 35% | none |
| 5th and later | 40% | none |

| # | Setting | File | Today | Proposed | Without it | Who |
| --- | --- | --- | --- | --- | --- | --- |
| 5.1 | The schedule itself | `household-discount.ts` | 15, 25, 35, 40 | the owner confirms this schedule, or names another. A different schedule is a new policy version by Devin; the old one is kept, never edited | the code and the offer the owner intends disagree | owner |
| 5.2 | Stripe coupons, one per percentage in the schedule, each "forever" | live Stripe dashboard | 10% and 15% exist | for the schedule in code: keep the 15%, create 25%, 35% and 40%; the 10% is unused | checkout is refused for a 3rd, 4th or 5th child once the policy is on | owner |
| 5.3 | `STRIPE_COUPON_HOUSEHOLD_15`, `_25`, `_35`, `_40` | `infra/helm/aivo-service/values-production-billing-svc.yaml`, `env` (coupon IDs are not secrets) | unset | the four coupon IDs from 5.2 | as 5.2, and for a 2nd child too | owner supplies the IDs; lead adds the lines |
| 5.4 | `AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY` | same file, `:31` | "false" | stays "false" until 5.1 to 5.3 are deployed and checked on staging with its own coupons; then the owner approves "true" | turned on early, families with more than one child cannot check out | owner |

Staging needs the same four settings with test-mode coupon IDs before 5.4 can be checked there.

## What the lead needs from the owner

1. Approve or refuse lines 1.1 to 1.5, and name the manifest that runs in production.
2. Lines 2.1 to 2.4 (retire the Okta path), the identity source for Cloudflare Access, and how a privileged action is re-confirmed.
3. Finance's answer on Stripe dashboard codes, then choice 13.
4. Whether a CRM is used at all.
5. Section 5: confirm the sibling discount schedule (15, 25, 35, 40, as in code, or another), then send the Stripe coupon IDs.

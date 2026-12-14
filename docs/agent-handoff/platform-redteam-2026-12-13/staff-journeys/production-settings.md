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

Two things to settle with the lines above:

- **Which manifest runs in production.** The repository holds two help-center manifests: `infra/k8s/web/base` (with staging and production overlays) and `infra/k8s/overlays/hetzner`. The lead has not confirmed against the cluster which one is live. The approval should name it.
- **The bridge is broken in code too (CS-2).** Setting 1.2 alone does not make a case appear; Devin's proposal 1 (support intake) fixes the route. Lines 1.1, 1.3, 1.4 and 1.5 are useful at once: requests are stored and the customer gets a confirmation.

Until these are approved and deployed, the contact page must promise no reply time and no confirmation email (Codex's part of T15).

## 2. Okta (OPS-6)

Production points staff single sign-on at an Okta trial organisation, in two files that must match.

| # | Setting | File | Today | Proposed | Without it | Secret from |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | `PLATFORM_SSO_ISSUER` | `infra/k8s/web/platform-admin/overlays/production/kustomization.yaml:74` and `infra/helm/aivo-service/values-production-identity-svc.yaml:36` | `https://trial-7047755.okta.com/oauth2/default` | the production organisation's issuer | staff sign-in depends on a trial organisation that can expire | owner: the production Okta organisation (choice 2) |
| 2.2 | `PLATFORM_SSO_CLIENT_ID` | same files, `:75` and `:37` | `0oa1apkknh5AUDVz0698` | the client id of the production application | as 2.1 | owner or DevOps |
| 2.3 | `PLATFORM_SSO_AUTHORIZE_URL`, `_TOKEN_URL`, `_JWKS_URL` | same files, `:76-78` and `:38-40` | the trial organisation's URLs | the production organisation's URLs | as 2.1 | none |
| 2.4 | `PLATFORM_SSO_CLIENT_SECRET` | Vault `aivo-prod/platform-admin` (`infra/k8s/external-secrets/production/externalsecrets.yaml:320-321`) | the trial application's secret | the production application's secret | the callback fails | owner or DevOps |
| 2.5 | `WORKFORCE_PHISHING_RESISTANT_ACR` | both files (`:41` in identity-svc) | `phr` | keep `phr` if the production organisation offers it; otherwise the value it offers | privileged actions cannot be re-confirmed | none |
| 2.6 | `WORKFORCE_ACTION_REDIRECT_URI` | identity-svc values `:42` | `https://admin.aivolearning.com/api/auth/action-return` | unchanged, and registered as a redirect on the production application | step-up returns fail | none |

`PLATFORM_STAFF_SSO_REQUIRED` is "false" today, so password sign-in works without Okta. This section matters before any team is told to use single sign-on for daily work.

## 3. Stripe promotion codes (MK-6)

| # | Setting | File | Today | Proposed | Without it | Who |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | `allow_promotion_codes` on plan checkout | `services/billing-svc/src/lib/stripe.ts:635` | `true` when no Aivo discount is attached | `false` | a code made in the Stripe dashboard works outside Aivo's roles, audit and ledger | a code change by Devin, after the owner's answer to choice 13 |
| 3.2 | `allow_promotion_codes` on add-on checkout | `services/billing-svc/src/lib/stripe.ts:1104` | `true` | `false` | as 3.1 | as 3.1 |

**Ask finance first:** does any promotion code exist in the Stripe dashboard today, and is any customer relying on one? If yes, those codes are moved into Aivo's coupons before 3.1 and 3.2 change. The lead has no access to the Stripe dashboard and has not checked.

## 4. CRM hand-off

| # | Setting | File | Today | Proposed | Without it | Secret from |
| --- | --- | --- | --- | --- | --- | --- |
| 4.1 | `CRM_WEBHOOK_URL` | admin-svc production values (no line today) | unset | the CRM's inbound URL, if the owner uses one | new leads stay in Aivo only; the sales inbox shows the hand-off as not configured (`services/admin-svc/src/routes/leads.ts:521`) | owner: the CRM |
| 4.2 | `CRM_WEBHOOK_SECRET` | admin-svc secrets | unset | a shared secret | with the URL set and no secret, delivery is skipped (`services/admin-svc/src/lib/crm-webhook.ts:62-69`) | owner or DevOps |

A CRM is a new outside dependency. If the owner has none, this section stays as it is and the lead record in Aivo (Devin's proposal 4) is the record of outreach.

## What the lead needs from the owner

1. Approve or refuse lines 1.1 to 1.5, and name the manifest that runs in production.
2. Choice 2: the production Okta organisation, for lines 2.1 to 2.4.
3. Finance's answer on Stripe dashboard codes, then choice 13.
4. Whether a CRM is used at all.

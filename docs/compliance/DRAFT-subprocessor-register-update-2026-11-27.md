# DRAFT — Subprocessor Register Update for Owner & Legal Approval (2026-11-27)

> **STATUS: DRAFT — DO NOT PUBLISH WITHOUT OWNER AND LEGAL APPROVAL.**
>
> Per PR1 (release blocker B5), this draft reconciles the published Trust Center
> subprocessor table (`apps/web/src/content/legal/trust.md` and
> `packages/subprocessor-registry/src/registry.json`) against actual
> infrastructure and runtime code on branch `release/completeness`.
> Do **not** edit `trust.md` or `registry.json` until counsel confirms each row,
> vendor DPA, retention term, region, and the 30-day district advance-notice
> window (`changeNoticeDays: 30`).

## 1. Gaps Identified Against Current Published Register (6 rows)

The currently published register lists:
1. Amazon Web Services, Inc. (Cloud hosting and storage)
2. Anthropic, PBC ("AI lesson generation and tutor dialogue")
3. Stripe, Inc. (Payment processing)
4. Twilio Inc. (SendGrid — Transactional email, pending activation)
5. Functional Software, Inc. (Sentry — Error monitoring)
6. Expo (650 Industries, Inc. — Mobile push notification delivery)

Infrastructure and code inspection found the following discrepancies:

| Vendor / Infrastructure | Current Register Status | Code / Infra Evidence | Required Owner / Legal Action |
| --- | --- | --- | --- |
| **Clerk, Inc.** | **Omitted** | `infra/k8s/web/overlays/production/kustomization.yaml:48-50` (`AUTH_PROVIDER: "dual"`), `apps/mobile/eas.json` (`EXPO_PUBLIC_AUTH_PROVIDER: "dual"` with live publishable keys) | Add subprocessor row (Authentication & identity; adult/staff/learner account credentials, email/phone verification, passkeys; US; DPA + retention confirmation). |
| **Hetzner Online GmbH / Hetzner Cloud** | **Omitted** | Production/staging Kubernetes cluster hosting (`infra/k8s/`, `infra/helm/aivo-service/values-production.yaml`) | Confirm hosting entity & data-center region (US Ashburn/Hillsboro vs EU), execute DPA, and clarify AWS vs Hetzner split (object storage in production is in-cluster MinIO, `values-production.yaml:22`). |
| **RunPod, Inc.** | **Omitted** | `infra/runpod/` GPU inference & training orchestration (`docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md`) | Add subprocessor row prior to binding any learner traffic to RunPod-hosted owned models (or mark explicitly "internal evaluation only; no learner data until traffic binding"). |
| **Cloudflare, Inc.** | **Omitted** | Edge DNS / WAF / TLS termination (`infra/`) | Add subprocessor row (Edge DNS, TLS termination, DDoS/WAF protection; HTTP metadata/IP addresses; global edge; confirm DPA). |
| **Wildbit / ActiveCampaign (Postmark)** | **Omitted** (mentioned only in internal comment on Twilio row) | `services/comms-svc/src/lib/email-dispatch.ts` (default primary transactional email provider; SendGrid is fallback) | Add Postmark row or confirm whether Postmark or SendGrid is the active production mail rail; align retention & DPA. |
| **Anthropic, PBC** | **Inaccurate scope** ("AI lesson generation and tutor dialogue") | `services/ai-svc/src/ai_svc/services/anthropic_fallback.py:22-41` unconditionally **excludes** all lesson-generation purposes; production lesson scripts are `authored_only`. | Update service description to: *"Temporary consent-gated tutor dialogue and homework-helper fallback (lesson generation excluded)"*. |
| **Google LLC / OpenAI, LLC** (legacy provisioned keys) | **Omitted** | `docs/aivo-model-program/LEGACY_PROVIDER_AUDIT.md` — legacy inference chains isolated (`_LEGACY_CHAINS_ISOLATED = True`), zero live learner inference calls. | Confirm keys are removed from production Vault/ExternalSecrets before launch; if any non-inference API remains active, add a scoped row. |
| **In-cluster MinIO** (First-party software, not third-party vendor) | **Misstated under AWS** | `infra/helm/aivo-service/values-production.yaml:22` uses in-cluster MinIO for S3-compatible object storage rather than AWS S3. | Update hosting/storage row so districts are not told all object storage resides on AWS S3 if it runs on in-cluster MinIO over Hetzner/cluster nodes. |
| **Functional Software, Inc. (Sentry)** | **Listed as active, SDK not installed** | DSN secret wired, but no Sentry SDK is installed in `apps/web` or native crash reporting in `apps/mobile`. | Either install and configure Sentry with PII scrubbing prior to launch, or note "wired, pending activation". |

## 2. Proposed Subprocessor Register Rows (Pending Owner & Legal Approval)

| Provider | Service | Data processed | Data subjects | Region | Retention | AI training |
| --- | --- | --- | --- | --- | --- | --- |
| Hetzner Online GmbH (US Cloud) | Primary Kubernetes cluster hosting (including encrypted PostgreSQL and in-cluster MinIO object storage) | All service data (encrypted) | Learners, parents, staff | United States (owner to confirm exact datacenter) | Life of contract plus 30-day deletion | Not used for AI |
| Amazon Web Services, Inc. | Cloud infrastructure / backup & KMS services (confirm exact active scope) | Encrypted backups / infrastructure artifacts | Learners, parents, staff | United States (us-east-1, us-west-2) | Life of contract plus 30-day deletion | Not used for AI |
| Cloudflare, Inc. | Edge DNS, TLS termination, WAF and DDoS mitigation | Network routing metadata, IP addresses, HTTP headers | All visitors, parents, staff, learners | Global edge with US origin | Per Cloudflare log retention policy (confirm days) | Not used for AI |
| Clerk, Inc. | Authentication, session management, passkeys, and MFA | Email address, phone number (if MFA/SMS), auth identifiers | Parents, staff, learners (where SSO/dual auth applies) | United States | Life of account plus deletion window (confirm) | Not used for AI |
| Anthropic, PBC | Temporary consent-gated tutor dialogue & homework-helper fallback (lesson generation excluded) | Pseudonymized tutoring context, no learner names | Learners with recorded `third_party_ai` consent | United States | Zero-retention API terms | Training prohibited by contract |
| RunPod, Inc. | Self-hosted open-weight model GPU compute (currently internal evaluation only; zero live learner traffic) | Currently none (synthetic evaluation only); pseudonymized prompts once traffic binding approved | Currently none | United States | Ephemeral pod memory; no prompt persistence | Not used for AI |
| Stripe, Inc. | Payment processing | Payment details, billing contact | Parents, districts | United States | Per financial regulation | Not used for AI |
| ActiveCampaign, LLC (Postmark) | Transactional email delivery (primary rail; confirm activation) | Email address, message content | Parents, staff | United States | 45 days of delivery logs (confirm) | Not used for AI |
| Twilio Inc. (SendGrid) | Transactional email delivery (fallback rail; pending activation) | Email address, message content | Parents, staff | United States | 30 days of logs | Not used for AI |
| Functional Software, Inc. (Sentry) | Error monitoring (pending SDK activation) | Diagnostics with personal information scrubbed before send | None (pseudonymous) | United States | 90 days | Not used for AI |
| Expo (650 Industries, Inc.) | Mobile push notification delivery | Device push tokens | Parents, staff, learners | United States | Until the device unregisters | Not used for AI |

## 3. Publication Procedure (After Approval)

1. Legal/Compliance verifies every vendor DPA, region, retention window, and `contractStatus`.
2. Send 30-day advance notice to subscribed districts per `trust.md` (`changeNoticeDays: 30`).
3. Update `packages/subprocessor-registry/src/registry.json` and `apps/web/src/content/legal/trust.md` in the same commit and run `node scripts/check-public-claims.mjs` (enforces exact table/register parity).

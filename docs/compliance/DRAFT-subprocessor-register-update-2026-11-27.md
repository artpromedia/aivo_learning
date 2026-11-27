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
2. Anthropic, PBC ("AI lesson generation and tutor dialogue"; corrected on 2026-11-27 to "Tutor dialogue and Homework Helper (consent-gated; not used for lesson generation)")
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
| **Anthropic, PBC** | **Scope corrected 2026-11-27** (was "AI lesson generation and tutor dialogue") | Production lesson scripts are `authored_only` (`values-production-learning-svc.yaml:42`) and the hosted fallback excludes lesson-generation purposes (`anthropic_fallback.py`). The staging test bridge (section 1a) serves every model-backed role, lesson generation included, for allow-listed test tenants only. Retention and training terms are recorded in `registry.json` as `contractStatus: "verified"` (security review 2026-08-26) with the attestation "Anthropic Commercial Terms of Service — zero data retention configuration; no training on customer content". | Done: service text narrowed in `registry.json` and `trust.md` (register `2026-11-27.1`). Still for the owner: confirm the zero-retention configuration covers the API key and the features the test bridge uses (prompt caching, server-side fallbacks, streaming), and approve the history entry. |
| **Google LLC / OpenAI, LLC** (legacy provisioned keys) | **Omitted** | `docs/aivo-model-program/LEGACY_PROVIDER_AUDIT.md` — legacy inference chains isolated (`_LEGACY_CHAINS_ISOLATED = True`), zero live learner inference calls. | Confirm keys are removed from production Vault/ExternalSecrets before launch; if any non-inference API remains active, add a scoped row. |
| **In-cluster MinIO** (First-party software, not third-party vendor) | **Misstated under AWS** | `infra/helm/aivo-service/values-production.yaml:22` uses in-cluster MinIO for S3-compatible object storage rather than AWS S3. | Update hosting/storage row so districts are not told all object storage resides on AWS S3 if it runs on in-cluster MinIO over Hetzner/cluster nodes. |
| **Functional Software, Inc. (Sentry)** | **Listed as active, SDK not installed** | DSN secret wired, but no Sentry SDK is installed in `apps/web` or native crash reporting in `apps/mobile`. | Either install and configure Sentry with PII scrubbing prior to launch, or note "wired, pending activation". |

## 1a. Anthropic: two uses, two approvals

The register must not describe the two uses as one. They differ in scope, environment and approval.

| Use | Environment | Who it serves | Roles | Status | Approval needed |
| --- | --- | --- | --- | --- | --- |
| **Interim staging test bridge** (decision D7, Prompt T0) | Staging; production only for tenants in `AIVO_TEST_BRIDGE_TENANTS` (none in production values today) | Allow-listed test and pilot tenants; synthetic personas | Tutor, Homework Helper, lesson generation, leveling, review agent, vision OCR (homework photos and IEP document scans) | Enabled in staging (`AIVO_TEST_BRIDGE_ENABLED: "true"` in `values-staging-ai-svc.yaml`, `-learning-svc.yaml`, `-assessment-svc.yaml`); off in production values | Owner approval to use for testing. Not a production subprocessor while it serves synthetic data only; becomes one the moment a real family's data is sent. |
| **Production hosted fallback** (Phase 2) | Production | Real learners with recorded `third_party_ai` consent, in allow-listed tenants (`AIVO_ANTHROPIC_FALLBACK_TENANTS`) | Tutor dialogue and Homework Helper; lesson generation excluded | `AIVO_ANTHROPIC_FALLBACK_ENABLED: "true"` with model `anthropic/claude-sonnet-4-6` in `values-production-ai-svc.yaml:63-64`; no tenant list in values files (comes from Vault or is empty) | Phase 2: executed agreement, confirmed retention and training terms, counsel sign-off, 30-day district notice. Deferred by owner decision on 2026-11-27. |

Request settings verified in code for the test bridge: `inference_geo="us"`, official Anthropic SDK, default model `claude-opus-5-5`. Retention and training terms rest on the register's verified attestation (security review 2026-08-26), not on a contract document in this repository; the owner should confirm that attestation covers the test bridge's features before real families use it (deferred to Phase 2).

## 2. Proposed Subprocessor Register Rows (Pending Owner & Legal Approval)

| Provider | Service | Data processed | Data subjects | Region | Retention | AI training |
| --- | --- | --- | --- | --- | --- | --- |
| Hetzner Online GmbH (US Cloud) | Primary Kubernetes cluster hosting (including encrypted PostgreSQL and in-cluster MinIO object storage) | All service data (encrypted) | Learners, parents, staff | United States (owner to confirm exact datacenter) | Life of contract plus 30-day deletion | Not used for AI |
| Amazon Web Services, Inc. | Cloud infrastructure / backup & KMS services (confirm exact active scope) | Encrypted backups / infrastructure artifacts | Learners, parents, staff | United States (us-east-1, us-west-2) | Life of contract plus 30-day deletion | Not used for AI |
| Cloudflare, Inc. | Edge DNS, TLS termination, WAF and DDoS mitigation | Network routing metadata, IP addresses, HTTP headers | All visitors, parents, staff, learners | Global edge with US origin | Per Cloudflare log retention policy (confirm days) | Not used for AI |
| Clerk, Inc. | Authentication, session management, passkeys, and MFA | Email address, phone number (if MFA/SMS), auth identifiers | Parents, staff, learners (where SSO/dual auth applies) | United States | Life of account plus deletion window (confirm) | Not used for AI |
| Anthropic, PBC (production hosted fallback; Phase 2) | Consent-gated tutor dialogue and Homework Helper fallback (lesson generation excluded) | Tutoring context sent under the per-learner consent check (owner to confirm the minimisation rule before publishing) | Learners with recorded `third_party_ai` consent | United States (`inference_geo` to be confirmed for this path) | Zero-retention configuration (register attestation, review 2026-08-26; owner to confirm coverage) | Training prohibited (register attestation; owner to confirm coverage) |
| Anthropic, PBC (interim staging test bridge; not for real families) | Model serving for testing every AI feature (tutor, homework, lesson generation, leveling, review agent, vision OCR) | Synthetic personas and test-tenant data only | Test and pilot tenants listed in `AIVO_TEST_BRIDGE_TENANTS` | United States (`inference_geo="us"`) | Zero-retention configuration (register attestation, review 2026-08-26; owner to confirm coverage) | Training prohibited (register attestation; owner to confirm coverage) |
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

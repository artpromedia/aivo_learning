# Data Processing Agreement (DPA) — Template

> Signable template between **AIVO Learning** ("Processor") and the **District/School** ("Controller").
> Reflects the controls implemented in this repo (see `COMPLIANCE.md` / `SECURITY.md`). Not legal advice;
> have counsel review before execution.

**Effective date:** ____________  **Controller:** ____________  **Processor:** AIVO Learning

## 1. Subject matter & duration
Processor provides AI‑assisted special‑education tutoring and IEP/progress tooling. This DPA runs for
the term of the underlying service agreement and survives until all Controller data is returned or
deleted per §8.

## 2. Nature & purpose of processing
Delivery of adaptive instruction, progress monitoring, and IEP support for students designated by the
Controller. Processing is limited to these purposes (no secondary use, no advertising, **no sale of
data**, **no use of student PII to train models** — see `model_disclosures.noChildPiiInTraining`).

## 3. Categories of data subjects & data
Students (incl. students with disabilities), guardians, and staff. Data: roster/identity, IEP records
(PLAAFP, goals, services), progress/CBM probes, learning interactions, and audit metadata.

## 4. Controller instructions
Processor acts only on documented Controller instructions (FERPA "school official" under direct
control). Roles/permissions are enforced in `core/rbac`; impersonation and access are audited.

## 5. Confidentiality & security
Processor maintains the technical/organizational measures in `SECURITY.md`: RBAC deny‑by‑default,
multi‑tenant isolation (tested), encryption in transit (HSTS/TLS), input validation, rate limiting,
PII redaction in logs, and a tamper‑evident audit chain.

## 6. Sub‑processors
Listed in Schedule A (e.g., model provider for inference under a no‑training‑on‑PII commitment, cloud
host). Controller is notified of changes with a right to object.

## 7. Data‑subject & parental rights
- **COPPA**: verifiable parental consent is recorded, auditable, and revocable (`consents`); consent
  gates child‑facing AI.
- **FERPA**: access logging on every child‑record read/write; export, correction, and erasure of
  the education record (`services/compliance/dataRights.ts`).

## 8. Retention, return & deletion
Transient telemetry is purged on the retention schedule (`retentionSweep`). On termination, Controller
data is exported and deleted within 30 days, except audit records retained for the legal retention
period. Right‑to‑erasure honored per §7.

## 9. Breach notification
Processor notifies Controller without undue delay (target ≤ 72h) of a confirmed breach affecting
Controller data, with scope, impact, and remediation.

## 10. Audits
Controller may request the SOC 2 evidence index (`COMPLIANCE.md`) and the VPAT; on‑site/independent
audit on reasonable notice.

---
**Controller signature:** ____________ Date: ______  **Processor signature:** ____________ Date: ______

### Schedule A — Sub‑processors
| Sub‑processor | Purpose | Location | Safeguards |
|---|---|---|---|
| (model inference provider) | LLM inference | ____ | No training on student PII; DPA on file |
| (cloud host) | Hosting/storage | ____ | Encryption at rest; access controls |

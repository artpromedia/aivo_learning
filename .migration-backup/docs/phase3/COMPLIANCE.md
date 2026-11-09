# AIVO Phase 3 — Compliance: COPPA · FERPA · SOC 2 (PROMPT 3)

Every claim is grounded in real code + a passing test. Suite: `__tests__/compliance.test.ts`.

## COPPA — verifiable parental consent

- **Record / revoke** — `services/compliance/consent.ts` (`recordConsent`, `revokeConsent`): consent
  carries a verifiable `method` (signed_form | credit_card | gov_id | district_authority), is
  scoped, audited, and revocable. Table `consents` (migration `0002`).
- **Gate** — `hasActiveConsent` is enforced in the brain teach path
  (`brain/orchestrator.runTutorTurn`): **no child-facing AI runs without an active consent**. Proven:
  revoke → `runTutorTurn` throws `coppa_consent_required`; re-grant → allowed.
- **No pre-consent data** — the tutor cannot execute (and so cannot collect interaction data) until a
  guardian consent row exists. Seeded for all demo learners (`db/seed.ts`).
- **Route** — `POST /api/compliance/consent` (`{action: grant|revoke}`), parent-scoped via
  `assertCanReadLearner` (a guardian may only consent for their own learner).

## FERPA — access logging + data rights

- **Access logging** — every child-record read/write writes to the tamper-evident audit chain
  (`core/audit`); proven across IEP/progress/trust and the data-rights flows.
- **Export** — `dataRights.exportLearnerData` returns the full education record (learner, IEP,
  progress, brain) and logs a `data_subject_requests` row + `ferpa_export` audit.
- **Correction** — `dataRights.correctLearnerField` amends a directory field (allowlisted;
  non-correctable fields rejected) with audit.
- **Erasure** — `dataRights.eraseLearnerData` cascades a delete across every learner-scoped table and
  revokes consent; the erasure is recorded in the **retained** audit chain. Admin-only at the route.
- **Routes** — `POST /api/learners/[learnerId]/data-rights` (`export` read-scoped, `correct` staff,
  `erase` admin). Wired in `lib/api` (`exportLearnerData`, `correctLearnerData`, `eraseLearnerData`).

## SOC 2 — control → evidence matrix

| Control area | Control | Evidence (file) |
|---|---|---|
| CC6.1 Logical access | RBAC deny-by-default on every route | `core/http.authorize`, `core/rbac` |
| CC6.1 | Multi-tenant isolation (no cross-tenant read) | `__tests__/security.test.ts` |
| CC6.6 Auth | Verifiable consent + teach gate | `services/compliance/consent.ts`, `brain/orchestrator.ts` |
| CC7.2 Monitoring | Tamper-evident audit chain + verify | `core/audit.verifyAuditChain` |
| CC7.2 | Safety escalation + human review queue | `brain/guardrails.screen` |
| CC8.1 Change mgmt | CI green-gate (typecheck/lint/test/build) | `.github/workflows/ci.yml` |
| CC8.1 | Journaled, additive DB migrations | `db/migrations/000{0,1,2}_*` |
| A1.2 Availability | Health/readiness endpoint | `app/api/health` (PROMPT 6) |
| C1.1 Confidentiality | PII redaction in logs | `core/audit.redact` |
| **P4 Retention** | Idempotent retention sweep; audit retained 7 yr | `services/compliance/retention.ts` |
| Data rights | Export / correction / erasure | `services/compliance/dataRights.ts` |

## Data retention

- `retentionSweep` purges the **transient** stores (`event_log`, `analytics_egress`) past their
  windows (`EVENT_RETENTION_DAYS=90`, `EGRESS_RETENTION_DAYS=180`); idempotent, safe to schedule.
- The **audit chain is retained** (FERPA 7-yr access record) — deleting it would break the hash chain
  and the legal record; erasure of audit rows is out of scope (documented, not silently skipped).

## Artifacts
- VPAT (WCAG 2.2 AA): `services/trust/vpat.ts` (see `A11Y.md`).
- DPA template: `docs/phase3/DPA-TEMPLATE.md` (signable).

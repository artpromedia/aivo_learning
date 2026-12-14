# Gate B Proposal 7 — Lead Privacy, Retention, and Erasure (D18: SJ-14, Choice 12)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied (Choice 12):**
- **Retention period:** **24 months** from last contact (`COALESCE(last_contacted_at, updated_at, created_at)`), followed by an automatic purge across all three lead stores (`lead_submissions`, `demo_requests`, `enterprise_enquiries`).
- **Erasure SLA:** Erasure completed within **30 days** of a requester's erasure request across all three lead stores plus `sales_contacts` and `sales_activities`.
- **Counsel gate (hard hold):** **Counsel must confirm the 24-month period in writing before the scheduled purge job is enabled/run in production.** The purge job ships disabled by default behind an explicit counsel-confirmed schedule gate.

## 1. What the screen shows without it
- Public lead forms record no privacy notice version, lawful basis, or consent timestamp.
- Unconverted leads stay indefinitely across three tables, erasure requests have no automated sweep across all three stores, and opted-out contacts can still be emailed.

## 2. Smallest option (recommended)
- Store `privacy_notice_version`, `lawful_basis` (`'consent' | 'legitimate_interest' | 'contract'`), `consent_recorded_at`, `opted_out_at`, and `erasure_requested_at` on `lead_submissions` (and mirror opt-out into `comms-svc` suppression list).
- Add a Compliance/Security erasure endpoint `POST /api/admin-svc/compliance/lead-erasure` (step-up `data:erase`) that scrubs PII across all three lead stores + `sales_contacts` + `sales_activities` within the 30-day SLA and writes an irreversible audit receipt (retaining zero PII in the receipt).
- Add a scheduled retention purge job (`purgeExpiredLeads`) deleting/anonymizing unconverted leads older than 24 months from last contact across all three stores — **gated off until counsel confirms the period**.

## 3. Schema changes (Gate B)
- Additive columns on `lead_submissions`: `privacy_notice_version text`, `lawful_basis text`, `consent_recorded_at timestamptz`, `opted_out_at timestamptz`, `erasure_requested_at timestamptz`, `erased_at timestamptz`.
- New table `lead_erasure_requests (id uuid PK, email_sha256 text, requested_at timestamptz, due_at timestamptz, completed_at timestamptz, completed_by uuid, stores_scrubbed text[])`.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/admin-svc/sales/leads/:id/opt-out` | `sales.manage` or `compliance.manage` | Single lead | Subsequent outbound email to lead returns `409 recipient_opted_out`. |
| `POST /api/admin-svc/compliance/lead-erasure` | `compliance.manage` (`SECURITY`, `PLATFORM_ADMIN`) + step-up (`data:erase`) | Cross-store by email | `SALES`/`MARKETING` -> `403`; missing step-up -> `401`; proves PII scrubbed from all 3 lead stores. |
| Retention purge job | Internal cron (disabled until counsel sign-off) | Unconverted leads > 24 months | Refuses to run when `LEAD_RETENTION_COUNSEL_CONFIRMED` is unset; never touches leads with active deals/customers. |

## 5. Audit, personal data, and PR fit
- **Audit:** `admin_audit_log` + `audit_events` (`lead.opted_out`, `lead.erased`, `lead.retention_purged`) storing only `email_sha256` and row counts (never plaintext email).
- **Personal data:** Lead email/name/phone/message scrubbed on erasure or 24-month expiry.

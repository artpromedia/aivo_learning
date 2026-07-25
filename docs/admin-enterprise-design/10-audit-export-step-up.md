# 10 — Audit Receipts, Sensitive Exports, Step-Up

## Operation receipt (gap K — `OperationReceipt` contract in 14)

Returned by every significant mutation; rendered inline post-submit and retrievable from Activity/Audit consoles.

Fields: operation ID · action (key + human label) · resource (type, id, name) · scope (org/school/env) · effective actor · impersonating actor (when acting-for — always shown, never collapsed) · reason · ticket/case ref · before → after summary (DiffViewer for config-class ops) · result (ok / blocked / error / partial) · timestamp (locale) · **audit status** · related job ID (link) · follow-up action (link) · rollback availability (button or "not reversible — {why}") · partial-success details (per-item table) · failed-service details.

**Audit status states** (fixes the overclaiming banner, D3): `audit.pending` ("Recording…", spinner ≤3s) → `audit.confirmed` (audit-svc ack + reference id, green) · `audit.delayed` ("Recorded locally; delivery to the audit service is delayed — will retry", amber, background retry) · `audit.failed` ("Operator attention: audit delivery failed", red, blocks FURTHER high-risk ops for this operator until acknowledged + creates an ops incident). Backend requirement: audit-svc ack + receipt persistence (emitPlatformAudit today is fire-and-forget — packet A5). The internal banner copy changes to "Actions are recorded to the audit log" with the per-action receipt carrying the truthful status.

## Sensitive export workflow (gap D — `ExportWizard` + `ExportJobCard` contracts)

Steps (all in one wizard, back-navigable, state preserved):
1. Dataset (from the console's dataClass) 2. Scope confirm (org/school chips; SPED = caseload) 3. Fields (checklist; **policy-removed fields listed greyed with the removing policy named** — "SSN-class: removed by platform policy") 4. Filters + date range 5. Estimated rows (server estimate w/ freshness; >policy threshold shows scope-warning) 6. Reason (required) 7. Case/ticket/legal ref (per policy matrix 03) 8. Retention + handling notice (ack checkbox) 9. **Fresh step-up** (`data.export`) 10. Submit → job.

Job states: queued → generating (progress + cancel) → ready (row count, size, checksum, expires-in) · failed (error class + retry) · expired (re-request only) · cancelled. Download: short-lived signed link (≤15 min), download click itself audited + appended to the receipt; repeat downloads listed. Policy violations (excessive scope, off-hours bulk PII) → submit blocked with named policy or flagged-for-review state per policy config. Export job history grid per console + org-wide in Reports & exports / platform Exports.

## Step-up (extends the live platform mechanism to customer admin)

Trigger: mutation returns `step_up_required` → StepUpDialog (passkey → TOTP fallback; existing component pattern) with action name, scope, 5-minute expiry note, audit note. Grant chip w/ countdown in topbar (exists platform; add customer). Expired mid-form: dialog reopens, form state preserved (12). Matrix in 03; every high-risk flow (28 list) names its scope. Customer-side backend: identity-svc step-up verify + admin-svc enforcement — packet A6 lists the endpoints.

## Mutation lifecycle (gap L — canonical states)

idle → validating → step-up-required → step-up-in-progress → submitting → server-accepted → background-processing → succeeded │ partially-succeeded │ failed │ conflict │ rolled-back │ cancelled │ timed-out.

Rules: dialogs stay open on failed/conflict (error inline, inputs preserved); success copy only after server confirmation (background ops confirm ACCEPTANCE then track the job — copy says "Started", not "Done"); conflict offers review-diff/keep/take-newest; timed-out offers status-check (idempotency key) before retry; every terminal state emits/updates the receipt; `aria-live=polite` announces transitions; progressbar semantics on background processing.

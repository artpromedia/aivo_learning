# Interoperability plan — canonical IEP platform

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Owner: `services/integration-svc` (external synchronization) with
  `services/iep-svc` as the only canonical writer (imports land through
  iep-svc's migration/import APIs, never by direct table writes).

## Boundary rule

Roster sync is **not** IEP sync. Roster providers supply organizations,
users, roles, schools, classes, and enrollments. The IEP legal record moves
only through the IEP import/export framework below, with receipts.

## Roster integrations (existing, preserved)

OneRoster / Clever / ClassLink (and other roster providers wired in
`integration-svc`) continue to own: organizations, users, roles, schools,
classes, enrollments. The canonical IEP plane consumes identity through
identity-svc/`@aivo/db`, not through its own copies.

## Ed-Fi Special Education Data Model (early access)

A versioned adapter targeting **Ed-Fi Data Standard 6.1 SEDM**, feature-gated
per tenant (`edfi_sedm_61` flag), exposing — where the district's Ed-Fi
environment implements them:

| Ed-Fi surface | Canonical source | Direction |
| --- | --- | --- |
| IDEA events | `sped_idea_events` | export |
| Student IEP | `sped_iep_plans` + active `sped_iep_versions` | export |
| Student IEP goals | `sped_goals` (+ measurement plans summarized) | export |
| Service prescriptions | `sped_service_prescriptions` | export |
| Service delivery | `sped_service_deliveries` | export |

Constraints (the domain is early access upstream):

- the data-standard version is **pinned** per adapter version; upgrades ship
  as a new adapter version with mapping-diff review — historical records are
  never rewritten;
- unknown/unmapped fields are **preserved** in a passthrough envelope and
  surfaced in the mapping report, never dropped silently;
- mapping versions are recorded on every exchange receipt;
- contract tests run against recorded Ed-Fi fixtures per adapter version;
- **Ed-Fi is never the internal source of truth** — a divergence between an
  Ed-Fi read-back and the canonical record is a finding, not an auto-fix.

## Import & migration framework

Supported channels: CSV, JSON, XML, SFTP drops, API pulls, Ed-Fi reads,
secure batch archives, vendor exports, and PDF/scanned document import.

Adapters are built **only** from verified vendor specifications or
customer-provided export fixtures. No proprietary API is invented: a vendor
without a spec or fixture set gets a documented `blocked_on_vendor_fixture`
status in the adapter registry, and the district sees that status — not a
guessed importer.

Every migration run (`sped_migration_runs`):

1. dry run first (always available, default);
2. malware scanning on every file; SHA-256 recorded per source file;
3. integrity checks: row counts, referential checks, duplicate detection;
4. source-system identifier preservation into `sped_id_mappings`
   (deterministic source→canonical mapping, unique per source id);
5. transformation report + rejected-row report (per row, with reasons);
6. human mapping review before apply; conflicts queue to
   `sped_migration_conflicts` (kinds: conflicting active plans, duplicate
   goals, version mismatch, orphaned progress, inconsistent lifecycle,
   duplicate learner mapping, missing reference, unmapped field);
7. apply locked until conflicts are zero, a dry run has passed, and a
   district administrator signs;
8. signed receipt (`sped_migration_receipts`) with tallies + digests;
9. rollback anchor recorded pre-apply; rollback restores it with a receipt.

Unsigned legacy IEPs import as **historical** versions, never active.

## Document intelligence

For imported IEP documents (`sped_source_documents` +
`sped_document_extractions`): encrypted original stored immutably; malware
scan; digest; text extraction; OCR for scans; page anchors preserved;
state-form classification with version + confidence; section identification;
typed candidate extraction with per-item confidence; **item-by-item human
review** (accept/edit/reject) — extraction never auto-activates anything;
corrected extractions append without altering the original.

## Export & portability

- complete canonical JSON export (contract-versioned, `@aivo/iep-contracts`
  shapes);
- Ed-Fi SEDM export where the tenant's environment supports it;
- state form rendering (from the active compliance pack's form schema);
- accessible tagged PDF (language, headings, table headers, chart alt text);
- CSV reporting exports; service-delivery export; goal-progress export;
- audit export (district);
- transfer packet (receiving-district bundle: history, versions, evidence
  metadata, signatures, notices);
- parent record package (plain-language + full record, no charge, receipted).

## Failure honesty

Connector health, freshness timestamps, and failures are first-class
(`integration.sync.completed|failed` events): stale data renders stale with
its timestamp — never zeroed, never silently refreshed-looking.

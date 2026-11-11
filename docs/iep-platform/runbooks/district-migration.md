# Runbook — district data migration

Scope: importing a district's IEP data (vendor export, legacy stores, scanned
documents) into the canonical plane. Authority: `migration:manage` to run,
`migration:apply` + district-administrator signature to apply.

## Preconditions

- Roster/identity sync complete and verified for the tenant (learners, staff,
  schools resolve).
- Source files delivered through the secure channel; SHA-256 recorded on
  receipt; malware scan CLEAN (an `infected` file quarantines the run).
- Adapter status for the vendor is `verified` (spec- or fixture-backed). A
  `blocked_on_vendor_fixture` adapter is a hard stop — never guess a format.

## Procedure

1. **Create the run** — `POST /api/iep/migration/runs` with source metadata.
   Every run starts in dry-run mode; there is no create-and-apply shortcut.
2. **Inventory** — the run records per-family row counts and digests.
   Compare against the district's own counts; a mismatch >0.1% pauses the run
   for source verification.
3. **Dry run** — full transform. Review the transformation report and the
   rejected-row report (every rejected row carries a reason). Rejected rows
   are the district's homework or an adapter defect — decide which before
   proceeding.
4. **Conflicts** — work the queue (`sped_migration_conflicts`) to zero:
   conflicting active plans, duplicate goals, version mismatches, orphaned
   progress, inconsistent lifecycle, duplicate learner mappings, missing
   references, unmapped fields. Each resolution records chooser + reason;
   both source values are retained. **Apply is locked while conflicts > 0.**
5. **Mapping review** — a human reviews the field-mapping report
   (unknown/unmapped fields are surfaced, never dropped silently).
6. **Sign & apply** — district administrator signs the receipt (typed name;
   service accounts and agent actors are rejected). Apply is transactional;
   provenance columns land on every row; unsigned legacy IEPs import as
   `historical` versions, never `active`.
7. **Reconciliation report** — generated per tenant; deliver to the district
   contact. File the signed receipt id in the engagement tracker.
8. **Dual-read window** — enable the comparator; cutover requires ≥3 clean
   windows (DATA_MIGRATION_PLAN.md).

## Rollback

`POST /api/iep/migration/runs/:id/rollback` removes exactly the rows the run
wrote (by `migration_run_id`), its review tasks and id mappings, and writes a
rollback receipt. Sources were read-only inputs, so the legacy plane is intact
by construction. It is refused while the tenant's cutover flag is on, and when
a version was created on a migrated plan after the migration — human work is
never removed to make a rollback succeed. Never hand-delete `sped_*` rows —
rollback is the only sanctioned undo. Full procedure and the conflict
resolutions each conflict accepts: `cutover-rehearsal.md`.

## Verification checklist

- [ ] Receipt signed and stored; tallies match inventory.
- [ ] Spot-check 5 learners end-to-end (versions, signatures re-verify
      against migrated hashes, documents open, history complete).
- [ ] `pnpm iep:canonical` and drift comparator green.
- [ ] District confirms the reconciliation report.

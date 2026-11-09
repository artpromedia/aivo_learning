# Runbook — Ed-Fi adapter / data-standard upgrade

Scope: moving a tenant from one pinned Ed-Fi SEDM data-standard version (or
adapter version) to the next. The domain is early access upstream — assume
breaking drift between versions.

## Procedure

1. Ship the new adapter VERSION alongside the old (adapters are versioned;
   tenants pin). Never mutate the existing adapter in place.
2. Generate the mapping diff (old vs new field maps, including passthrough
   fields the old version preserved as unknown). Review with the district's
   Ed-Fi administrator: fields gaining meaning, fields disappearing
   upstream, semantic changes.
3. Run contract tests against recorded fixtures for BOTH versions, plus a
   read-back test against the district's staging Ed-Fi environment where
   available.
4. Flip the tenant's pin in a maintenance window. First exchange after the
   flip runs in compare mode: export via both adapter versions, diff, and
   surface divergences as findings before the new output is transmitted.
5. Historical exchange receipts keep their original mapping version —
   **historical records are never rewritten** to the new mapping.
6. Rollback = repoint the pin; receipts identify which mapping produced
   every exchange, so mixed history stays auditable.

## Failure modes

- Upstream removes a surface the district relies on: the adapter marks it
  `unsupported_upstream`; the district dashboard shows the gap; do not
  synthesize the data from other fields.
- Divergence between canonical record and Ed-Fi read-back: finding, not
  auto-fix (Ed-Fi is never the internal source of truth).

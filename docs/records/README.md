---
status: record
owner: release-engineering
last_verified: 2026-11-27
---

# Immutable Records (`docs/records/`)

This directory holds immutable point-in-time records that must not be rewritten as live documentation:

- Signed legal, privacy, and subprocessor approval decisions
- SME and educator review attestations
- Signed release certificates, pilot outcome summaries, and red-team sign-offs
- Model-program governance and approval evidence snapshots

## Existing Certified Paths

Existing certified records under [`docs/release/`](../release/) (such as `launch-coverage-matrix.json`, `production-certificate-requirements.json`, and `store-submission-checklist.md`) and [`docs/aivo-model-program/`](../aivo-model-program/) remain at their established paths so release-certificate and CI verification scripts continue to resolve them deterministically.

New standalone historical records should be added under `docs/records/` with YAML front-matter:

```yaml
---
status: record
owner: <team-slug>
last_verified: YYYY-MM-DD
---
```

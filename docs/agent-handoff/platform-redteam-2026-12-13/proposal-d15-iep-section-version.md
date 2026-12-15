# Proposal D15: Optimistic version check on IEP section edits (IA-13)

**Status:** Proposed (Gate B — not built; requires owner approval)
**Author:** Devin
**Refs:** IA-13, SHARED-BRIEF rules 9 & 11

## Problem
On canonical `iep-svc`, plan-head transitions check `stale_version`, but concurrent edits to individual sections (PLAAFP, goals, accommodations, services) can last-write-win overwrite another staff member's text. On legacy `/api/iep/*`, `editPlaafp`, `toggleAccommodation`, and `addGoal` write with zero version check.

## Smallest option (recommended)
- **No new table.** Add an optional `expectedVersion` (or HTTP `If-Match` carrying `updatedAt` / `version` already present on `iep_plan_versions` and `iep_profiles`) to every section `PATCH`/`PUT` endpoint in `iep-svc` and legacy `/api/iep/*`.
- **Contract change:** When `expectedVersion` is supplied and does not match the current row's `version` (or `updated_at` epoch ms on legacy), return **HTTP 409** `{ code: "STALE_VERSION", currentVersion, updatedBy, updatedAt }`.
- **Migration:** None on `iep-svc` (uses existing version/updated_at columns); on legacy, uses existing `iep_profiles.updated_at` + `iep_plaafp.updated_at`.

## Larger option (if per-section locking is wanted)
Add an integer `section_version` column on `iep_version_goals`, `iep_version_accommodations`, and `iep_plaafp` via migration, incremented atomically on every write.

## What the screen shows without this
Concurrent edits silently overwrite the earlier writer's changes; the editor sees no conflict banner and must manually check revision history to notice lost work.

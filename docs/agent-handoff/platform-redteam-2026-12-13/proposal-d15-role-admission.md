# Proposal D15: Support-role admission after owner decision on BRIEF §8 item 7 (ED-1, ED-2, IA-14)

**Status:** Proposed (Gate B — not built; awaits owner answer to BRIEF §8 item 7)
**Author:** Devin
**Refs:** ED-1, ED-2, IA-14, `one-product/role-map.md` §5

## Problem
Five district-provisionable support roles (`CASE_MANAGER`, `COUNSELOR`, `PARAPROFESSIONAL`, `INTERVENER`, `SCHOOL_NURSE`) currently land on the translated "workspace not set up" page (Phase 0 S1 `c943c117a`) because no web layout admits them cleanly without over-exposing teacher gradebooks or therapist clinical notes.

## Smallest option (recommended — no DB migration)
1. **`CASE_MANAGER`:** Add `"case_manager"` to `IEP_WORKSPACE_ROLES` (`apps/web/src/lib/iep/workspaceAccess.ts`) and route `roleHome("case_manager")` to a caseload/IEP landing page (scoped to assigned learners; no therapist clinical notes).
2. **`COUNSELOR` & `PARAPROFESSIONAL`:** Add minimal read-only landing routes scoped to assigned learners (`counselor`: IEP summary + non-clinical progress + team messages; `paraprofessional`: approved classroom accommodations + "how to help during a task" + today's plan).
3. **`INTERVENER` & `SCHOOL_NURSE`:** Add to `ROLE_MAP` in `apps/web/src/lib/auth/identity.ts` and `@aivo/security` least-privilege grants ONLY when their narrow surfaces are ready (`intervener`: 1:1 access/communication supports; `school_nurse`: routed health-check inbox per `permissions.csv` line 84).
4. **`identity-svc` deactivation parity:** Add all five roles to `DEACTIVATABLE_STAFF_ROLES` in `services/identity-svc/src/routes/district.ts:1795`.

## What the screen shows without this
Phase 0 S1's translated `/signin/workspace-not-set-up` / `RoleDenied` page (names the area, offers Sign out / Back to sign in and `support@aivolearning.com`, never loops).

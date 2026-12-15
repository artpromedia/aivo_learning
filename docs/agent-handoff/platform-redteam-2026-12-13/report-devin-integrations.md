# Devin Report — D20 Integrations (Phase 0 & Phase A Gate B Proposals)

**Branch:** `integration/platform-redteam-2026-12-13`
**Lane:** `devin`
**PRs / Workflows opened:** None (lead-owned).

---

## 1. Phase 0 Status & Commits

| Item | Finding(s) | Commit | Verification |
| --- | --- | --- | --- |
| **N1** — Close instant login | IN-1 | Reviewed `40b6dbaa3` on `claude/laughing-ritchie-8qm4se` (not rewritten) | **Gap for lead:** `40b6dbaa3` itself is solid (returns `403 provider_assertion_required` with `cache-control: no-store` before reading body/DB, removes BFF allowlist entry, adds real-Postgres no-session test), **but it is not merged onto `integration/platform-redteam-2026-12-13` yet** — old instant-login references remain in `apps/web/src/lib/services/bff-allowlist.ts:698` and `services/identity-svc/src/routes/learner-sso.ts:142-164` until the lead merges `claude/laughing-ritchie-8qm4se`. |
| **N2** — Tenant isolation in `matching.ts` + admin RBAC on `/api/sis/import-export` | IN-17, IN-9 | `d823c3cb3` | Real Postgres: `d20-n2-tenant-isolation-and-sis-rbac.test.ts` + `sis-import-idempotency.test.ts` + `enterprise-flag-gating.test.ts` — **3 files, 14/14 PASS**. |
| **N3** — Full canonical records in `sis-import-job.ts` against real receivers | IN-8 | `e5a20b6e0` | Real Postgres: `d20-n3-sis-import-real-receivers.test.ts` (Clever, ClassLink, OneRoster CSV against real `identity-svc` + `tenant-svc` receivers; no-consent student skip + audit verified) + `sis-import-job.test.ts` — **2 files, 5/5 PASS**. |
| **N6 & N7** — Boolean provider credential posture + Clever connect/reconnect/sync route tests | IN-2, IN-13 | `589bb0ccd` | Real Postgres: `d20-n6-n7-posture-and-clever-routes.test.ts` — **2/2 PASS**; `@aivo/admin-svc` & `@aivo/integration-svc` builds exit 0. |
| **N8** — Watchdog `error` re-sync, full-sync Retry, Canvas `only_visible_to_overrides` fail-closed, drop `announcements.readonly` | IN-15, IN-16 | `1d32b87b9` | Real Postgres: `d20-n8-four-small-fixes.test.ts` + `workstream1-classroom-sync.test.ts` — **2 files, 11/11 PASS**; `@aivo/integration-svc` build exit 0. |
| **N9** — Correct `docs/integrations/` false statements + counsel draft note | IN-19, IN-20 | `f916f07c5` | Updated `clever-setup.md`, `classroom-sync-canvas-setup.md`, `classroom-sync-google-setup.md` with Helm callback URLs (`https://api.aivolearning.com/api/integrations/oauth/callback`), Clever Connect prerequisites, and accurate gated write-back notes. Drafted `integrations/counsel-draft-privacy-and-subprocessors.md` without editing any public legal page. |

---

## 2. Phase A Gate B Proposals (Docs Only — No Product Code)

All 9 proposals are written under `docs/agent-handoff/platform-redteam-2026-12-13/integrations/` with tables & additive migrations, routes & roles, scopes, audit events, Postgres tests, and out-of-scope boundaries:

1. `proposal-1-clever-signin.md` — **Proposed** (verified Clever OAuth sign-in for students/teachers + optional Google student sign-in; no JIT account creation).
2. `proposal-2-syllabus-review.md` — **Proposed** (post-sync convergence into D16 syllabus review on confirmed course mappings; teacher confirms before steering lessons).
3. `proposal-3-student-matching.md` — **Proposed** (auto-match by SIS ID -> email -> LTI link; unmatched/conflicts to school-admin queue).
4. `proposal-4-roster-upkeep.md` — **Proposed** (nightly roster reconcile, soft-delete, 429/timeout/paging, Clever v3.0 `roles` shape fix).
5. `proposal-5-guardians.md` — **Proposed** (Clever `roles.contact` guardian links + family notice naming source system).
6. `proposal-6-disconnect.md` — **Proposed** (district disconnect route, Google/Canvas token revocation, scheduled deletion with receipt).
7. `proposal-7-encryption-key.md` — **Proposed** (dedicated `INTEGRATION_TOKEN_ENCRYPTION_KEY`, `kid` rotation, fail-closed boot guard).
8. `proposal-8-attachments.md` — **Proposed (conditional on Owner Choice 5)** (Google Drive attachment text extraction into D16 review; notes `drive.readonly` Google Restricted Scope + CASA review).
9. `proposal-9-canva.md` — **Proposed (conditional on Owner Choice 1)** (Canva link detection + Canva Connect API read-only teacher import with official docs & scopes).

---

## 3. Requests for the Lead

1. **Merge N1 (`40b6dbaa3`) from `claude/laughing-ritchie-8qm4se`** onto `integration/platform-redteam-2026-12-13` so the closed instant-login route and BFF removal are live on the integration branch.
2. **BFF allowlist entries for N7 (Clever district console)** in `apps/web/src/lib/services/bff-allowlist.ts`:
   - `GET /api/integrations/oauth/clever/authorize` (initial Clever connect & reconnect with `?tenantId=...&connectionId=...`)
   - `GET /api/integrations/providers/posture` (staff/admin boolean credential posture)
   - `POST /api/integrations/sync/:connectionId` (district admin roster sync)
   - `GET /api/integrations/connections/:tenantId` (if not already allowlisted for district admin console)
3. **Gate B review:** Present Proposals 1–9 (and `counsel-draft-privacy-and-subprocessors.md`) to the owner/counsel before Phase B begins.

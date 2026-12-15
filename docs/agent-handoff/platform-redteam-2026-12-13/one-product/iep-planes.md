# IEP plane map (D15 Phase A.3)

**Author:** Devin
**Branch:** `integration/platform-redteam-2026-12-13`
**Purpose:** Answers BRIEF §8 item 27 with verified facts across the legacy web-local IEP plane (`apps/web/src/server/services/iep/`) and the canonical `iep-svc` plane (`services/iep-svc`).

---

## 1. Legacy vs. canonical routes and what the cutover flag changes

| Surface / role | Legacy plane (production default) | Canonical plane (`iep-svc`) | What cutover (`assertLegacyIepWritesAllowed`, `server/services/iep/cutover.ts`) changes |
|---|---|---|---|
| Staff learner IEP workspace (`teacher`, `therapist`, `school_admin`, `sped_lead`; `parent` read-scoped) | `/learners/[learnerId]/iep` rendering `LivingIEP.tsx` → `/api/iep/[learnerId]/*` (web-local PGlite/Postgres tables `iep_profiles`, `iep_goals`, `iep_accommodations`, `iep_plaafp`, `iep_revisions`) | `/learners/[learnerId]/iep/**` canonical workspace → `/api/bff/iep/api/iep/*` (`services/iep-svc`: immutable `iep_plan_versions`, `iep_version_goals`, `iep_version_accommodations`, W4 authoring) | For cut-over tenants, every legacy write (`addGoal`, `addAccommodation`, `toggleAccommodation`, `logGoalProgress`, `editPlaafp`, `amendIep`, `agreeProposal`, `requestSignature`, `captureSignature`, `promoteToActive`) returns **HTTP 410** pointing to the canonical `iep-svc` endpoint. Non-cut-over tenants (production default today) still execute legacy writes directly against `iep_profiles`. |
| Family IEP view (`parent`) | `/parent/learners/[learnerId]/iep` → `getIEPForLearner` (`family-svc /api/family/iep/:id/{progress,profile}`) + legacy `LivingIEP` read-only view | `/family/[learnerId]/iep` (`ParentIepOverview` — consent, refusal, signature, notice receipt, input requests) | Canonical family route has **no app shell, logo, or locale switcher** today (`IA-19`: no `app/family/layout.tsx`). |
| Eligible learner transition (`learner`) | None | `/family/[learnerId]/transition` (`StudentTransition.tsx` via narrow `authorizeIepCanonicalRead` override in `server/core/http.ts`) | Canonical only. |
| School SPED pipeline (`school_admin`, `sped_lead`) | `/admin/school/[schoolId]/sped` links into `/learners/[learnerId]/iep` | Same URL; `IEP_WORKSPACE_ROLES` (`lib/iep/workspaceAccess.ts:22`) admits `teacher`, `therapist`, `parent`, `school_admin`, `sped_lead` (still excludes `case_manager` and `counselor` — `IA-14`). | Same URL; backend switches from web-local tables to `iep-svc`. |

---

## 2. Mobile parity on each plane (`IA-10`)

- **Parent on mobile:** `ParentIepReviewCanonical.tsx` (`apps/mobile/App.tsx:127`) reads the **canonical** `iep-svc` family review flow. On legacy (non-cut-over) tenants, mobile parents see `ParentReports`/summary from `family-svc` rather than the full `LivingIEP` authoring view.
- **Teacher / Therapist on mobile:** `IepCreate.tsx` and `IepImport.tsx` (`apps/mobile/src/lib/iepCanonicalAuthoring.ts`) target **canonical `iep-svc`** endpoints and explicitly handle canonical refusal codes (`no_plan_head`, `not_case_manager`, `plan_in_force`, `draft_under_review`, `stale_version`). Mobile educators cannot use the legacy `/api/iep/*` authoring mutations.
- **Gap (`IA-10`):** Until production tenants cut over to canonical `iep-svc`, web defaults to the legacy plane while mobile's IEP authoring/review screens target the canonical plane.

---

## 3. UI claims vs. real data paths (linked to DV2-1 and DV2-2)

| Claim in UI today | Where it appears | Actual data path today | What would make it true |
|---|---|---|---|
| **"Live" pill + "Aivo updates present levels and goal progress in real time from {name}'s engagement"** (`IA-1`) | `apps/web/src/components/iep/LivingIEP.tsx:236-248`, `messages/en.json:26800` | **False.** The only writer of `lastAutoUpdate` is `bumpProfile` (`apps/web/src/server/services/iep/service.ts:195-196`), called exclusively from manual team edits (`goal added by team`, `accommodation toggled by team`, etc.). Lesson results never write to IEP goals (`SE-03`). | **DV2-1** (lesson results to IEP goals) + labeling each figure with its evidence source and observation date. Until DV2-1 lands, remove "Live" / real-time copy (Phase 0 S4). |
| **"✓ Applied in lessons: {support}"** (`IA-3`) | Canonical W4 authoring confirmation badge (`sped_accommodation_confirmations`) | **False.** No service outside `iep-svc` reads `sped_accommodation_confirmations`. Lessons read required accommodations from the approved learning-profile revision (`SE-05`). | **DV2-2** (IEP accommodation changes propagated to approved learning-profile revision and read by `learning-svc`). Until DV2-2 lands, relabel as "Confirmed in IEP" (never "Applied in lessons"). |
| **Accommodation switch-off in plan in force** (`IA-2`) | `LivingIEP.tsx:712-745`, `service.ts:257-310` | **Mitigated in Phase 0 S5 (`e16f92cc9`):** `toggleAccommodation` now rejects `enabled: false` without a non-empty `reason` and records `reason`, `actorId`/`changedBy`, `actorRole`, and `changedAt` in `iep_revisions` and `audit_events` (no migration). | Full amendment/PWN workflow requires canonical cutover or owner decision on BRIEF §8 item 19. |

---

## 4. Version check on section edits (`IA-13`)

- **Canonical `iep-svc`:** Plan-head/wizard mutations check `stale_version` on the version aggregate (surfaced in `iepCanonicalAuthoring.ts:52`), **but individual section edits** (PLAAFP, goals, accommodations, services) do not uniformly require `If-Match` / `expectedVersion` per section — two concurrent staff editors can last-write-win overwrite each other's section text.
- **Legacy `/api/iep/*`:** Zero optimistic concurrency check (`editPlaafp`, `toggleAccommodation`, `addGoal` all write unconditionally).
- **Gate B proposal:** `one-product/proposal-d15-iep-section-version.md`.

---

## 5. Where AI origin is kept and where it is dropped (`IA-12`)

- **Kept:**
  - `iep_goal_progress.source` (`"manual"` vs `"ai"`) in legacy DB; `blendProgress` explicitly filters `e.source !== "ai"` (`service.ts:274`).
  - `iep_extracted_candidates` (document import / AI draft candidates) carry extraction provenance before human acceptance.
  - `brain_recommendations` rows carry AI proposal metadata until an adult decides.
- **Dropped:**
  - Once an AI-drafted goal, PLAAFP paragraph, or accommodation is accepted/copied into `iep_goals`, `iep_plaafp`, `iep_accommodations` (legacy) or `iep_version_goals` / `iep_version_accommodations` (canonical), **AI origin (`origin: "ai_assisted" | "human"`, `acceptedBy`, `acceptedAt`, `sourceCandidateId`) is not retained on the persisted IEP item**.
- **Gate B proposal:** `one-product/proposal-d15-iep-ai-origin.md`.

---

## 6. Consent, signature, and Prior Written Notice (PWN) flows & languages (`IA-4`, `IA-24`)

- **Legacy plane:**
  - `captureSignature` stores a version-bound typed signature per signer; `promoteToActive` enforces the ADR 0010 activation chain.
  - `amendIep` generates a deterministic HTML PWN artifact (`pwnUrl`), **English-only**.
- **Canonical plane (`iep-svc`):**
  - Supports family consent, refusal (equal choices), typed signature, and PWN notice receipt (`/family/[learnerId]/iep`, `useNoticeReceipt.ts`).
  - **Language gap (`IA-24`):** Notice language is currently free text rather than constrained to the 10 supported locale codes (`en`, `es`, `fr`, `de`, `pt`, `ar`, `hi`, `ja`, `ko`, `zh`), and translated legal document generation is not yet wired to localized server-side templates/PDFs.

---

## 7. What moving production tenants to the canonical plane requires (BRIEF §8 item 27)

1. **Data backfill & verification:** Migrate active `iep_profiles` (goals, accommodations, PLAAFP, signatures, revisions) from web-local DB into immutable `iep-svc` `iep_plan_versions` with zero loss of active plan state or signature history.
2. **Role gate unification (`IA-14`, `IA-15`):** Align `IEP_WORKSPACE_ROLES` and `iep-svc` authz (admit `case_manager` if approved in item 7; remove unilateral `iep:write` from `therapist`).
3. **Family shell & localization (`IA-19`, `IA-24`):** Add `app/family/layout.tsx` (official logo, nav, `LanguageSwitcher`), constrain notice language to the 10-locale enum, and ship server-side localized IEP PDFs (`one-product/documents.md`).
4. **Concurrency & provenance (`IA-12`, `IA-13`):** Land optimistic version checks on section edits and AI-origin metadata on persisted IEP items (Gate B proposals).
5. **Close DV2-1 & DV2-2:** Wire lesson evidence to IEP goals and confirmed IEP accommodations to `learning-svc` before re-enabling any automatic-update or "Applied in lessons" wording.
6. **Per-tenant cutover flag:** Flip tenant cutover marker so legacy writes return 410 and web + mobile read/write the single canonical `iep-svc` plane.

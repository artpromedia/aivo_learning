# AIVO Brain — Loop GAP-MAP (PROMPT 0 discovery)

EXISTS / PARTIAL / MISSING for each loop stage, with file evidence. The **backend** is largely
present (built/ported as P0–P6 — see the `feat(brain): …` commits); the **frontend screens** in the
brain handoff are the principal gap. "New" items are what INTEGRATION-PROMPT.md asks us to build.

| # | Loop stage | Backend status (evidence) | Frontend status |
|---|---|---|---|
| 1 | **Master knowledge model** | **EXISTS** — `brain-svc/services/master_brain.py` (versioned master store, `brain_seed_templates`); KT priors; `mastery-svc` BKT+DKT (`services/mastery-svc`); `packages/skill-graphs`, `services/curriculum-svc` | **MISSING** — `AivoBrain` admin (app/admin/brain) not built |
| 2 | **Clone at onboarding (imprint profile)** | **EXISTS** — `brain-svc/services/clone_pipeline.py` `clone_brain()` forks a per-learner `brain_states` from the master template + lineage (`master_brain_version`); `ai-svc` drafts profile; iep/sensory backfilled (P6) | **PARTIAL** — `app/onboarding/brain-review` is a presentational wizard (navigates, no clone fork); needs the real BrainReview |
| 3 | **Bring grade-level down to ability** | **EXISTS** — `learning-svc` reads delivery level from `mastery-svc` (P0 seam); `packages/level-transforms`; mastery model drives `delivery_level`/`current_mastery` into ai-svc prompt | **EXISTS** — `StandardsProgress` decision-trace view (`apps/web` `components/progress`), reachable at `/learners/[id]/progress` |
| 3b | Decision trace (persisted) | **EXISTS (apps/web)** — the app server unifies it: `src/server/brain/orchestrator.ts` → `writeTrace()` → `decision_traces` ({signal,profile,rule+confidence,action,outcome}+sourceEventIds); `services/progress/service.ts` reads the latest (never fabricated; empty-state when none). Tested (`progress.test.ts`, `brain.test.ts`). | **EXISTS** — rendered + flag/override/export wired |
| 4 | **Clone improves → proposes** | **EXISTS** — `recommendation-svc` (propose/candidates), every tutor can propose (P5 `propose_recommendation`); `brain-svc` `recommendation_generator.py`; regression→proposal (P2) | **MISSING** — `AivoBrain` Improvement pipeline |
| 5 | **Reported to parent/teacher** | **EXISTS** — `family-svc/recommendations` + `recommendation-svc`; `comms-svc` recommendation emails | **PARTIAL** — `NotificationsView` lists recs (real `listRecommendations`) |
| 6 | **Approve / amend / deny** | **EXISTS** — `recommendation-svc` `/accept` `/amend` `/decline` (role+tenant gated); `family-svc` respond (APPROVED/DECLINED/**ADJUSTED+amendedPayload**); `apps/web respondToRecommendation` wired (P4); brain-svc `/amend` applies values (P6) | **PARTIAL → MISSING amend** — inbox has Accept/Add-context/Deny; **first-class Amend (edit the value) is not in the UI** |
| 7 | **Clone updates (human-gated)** | **EXISTS** — recommendation effect → `learners`/`brain_states` (`apply-persistence.ts`); master upgrade apply + `main_brain_upgrade` snapshot (P3); audit on every write | **PARTIAL** — decided states shown; no LearnerProfile Brain-Clone tab / AivoBrain "merged" |

## Critical invariants — code status
- **No auto-apply** — **HOLDS.** Proposals are `PENDING`; effects apply only on approve/amend (`recommendation-svc/routes/recommendations.ts`, `family-svc` respond). 
- **Amend is first-class** — **BACKEND HOLDS** (`amendedValue` stored + applied: `recommendation-svc /amend`; `family-svc` `amendedPayload`). **FRONTEND MISSING** — the inbox cannot yet edit the proposed value. ← key gap for the loop's heart.
- **Privacy by design** — **HOLDS.** The master brain stores curriculum templates + KT priors, never child PII (`master_brain.py`); clones are tenant-scoped (`brain_states.tenant_id`).
- **Audit on every clone read/write** — **EXISTS** (`brain-svc/audit.py`, `services/audit-svc`, `packages/audit-client`).
- **Decision trace is real** — **PARTIAL** — engine emits decisions; no persisted read-model for the StandardsProgress screen yet.

## Screens to build (from designs/, source of truth) → wiring
- `AivoBrain.dc.html` → **app/admin/brain** (3 tabs) → admin-svc brain composite over `brain_states` / `brain_recommendations` / `brain_seed_templates`. **DONE (PROMPT 1).**
- `ParentApp.dc.html` recs inbox → `NotificationsView` with **first-class Amend** (edit value → ADJUSTED+amendedPayload). **DONE (P4).**
- `BrainReview.dc.html` → onboarding clone review; approve now flips the **real teach gate** (`approveBrainClone` → `brain_states.approval_status=approved`, snapshot+audit+event). **DONE (PROMPT 3).**
- `LearnerProfile.dc.html` Brain-Clone tab → `getBrainProfile` (real) + **regenerate→review** (`regenerateBrainClone` → status `pending_parent_review`, closes the teach gate — never silently applies). **DONE (PROMPT 3).**
- `StandardsProgress.dc.html` → decision-trace view over the real `decision_traces` read-model (orchestrator-written). **DONE (pre-existing, real + tested).**

## Brain-Clone review gate (PROMPT 3, apps/web)
The human gate lives in `brain_states.approval_status` (only `approved|amended` may teach — orchestrator
teach gate). `src/server/services/brain/clone.ts` exposes the only two ways it moves — `regenerateBrainClone`
(→ review) and `approveBrainClone` (→ teach-ready) — each snapshotted (`brain_state_snapshots`), audited,
and announced (`brain.clone.regenerated` / `brain.clone.approved`). Routes `POST /api/brain/[learnerId]/{regenerate,approve}`
+ `GET …/clone`; gated by `brain:write`/`brain:read` + learner-scope. Proof: `brain-clone.test.ts`
(regenerate closes the gate, approve re-opens it, cross-guardian writes refused).

## Build order (per INTEGRATION-PROMPT): 0 ✅ → 2 (amend, loop's heart) ✅ → 1 (admin) ✅ → 3 (review surfaces) ✅.

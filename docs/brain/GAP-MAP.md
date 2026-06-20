# AIVO Brain — Loop GAP-MAP (PROMPT 0 discovery)

EXISTS / PARTIAL / MISSING for each loop stage, with file evidence. The **backend** is largely
present (built/ported as P0–P6 — see the `feat(brain): …` commits); the **frontend screens** in the
brain handoff are the principal gap. "New" items are what INTEGRATION-PROMPT.md asks us to build.

| # | Loop stage | Backend status (evidence) | Frontend status |
|---|---|---|---|
| 1 | **Master knowledge model** | **EXISTS** — `brain-svc/services/master_brain.py` (versioned master store, `brain_seed_templates`); KT priors; `mastery-svc` BKT+DKT (`services/mastery-svc`); `packages/skill-graphs`, `services/curriculum-svc` | **MISSING** — `AivoBrain` admin (app/admin/brain) not built |
| 2 | **Clone at onboarding (imprint profile)** | **EXISTS** — `brain-svc/services/clone_pipeline.py` `clone_brain()` forks a per-learner `brain_states` from the master template + lineage (`master_brain_version`); `ai-svc` drafts profile; iep/sensory backfilled (P6) | **PARTIAL** — `app/onboarding/brain-review` is a presentational wizard (navigates, no clone fork); needs the real BrainReview |
| 3 | **Bring grade-level down to ability** | **EXISTS** — `learning-svc` reads delivery level from `mastery-svc` (P0 seam); `packages/level-transforms`; mastery model drives `delivery_level`/`current_mastery` into ai-svc prompt | **MISSING** — `StandardsProgress` decision trace view |
| 3b | Decision trace (persisted) | **PARTIAL** — `learning-svc/src/routes/governance.ts`, tutor-svc `agent/orchestrator.ts` decision trace; no single `decision_trace` read-model for the screen | **MISSING** |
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
- `AivoBrain.dc.html` → **app/admin/brain** (3 tabs) → `brain-svc` master + clone fleet + `recommendation-svc` pipeline. **MISSING.**
- `ParentApp.dc.html` recs inbox → extend `NotificationsView` with **first-class Amend** (edit value → ADJUSTED+amendedPayload). **PARTIAL.**
- `BrainReview.dc.html` → onboarding clone review → real `ai-svc` draft + `brain-svc` clone fork. **PARTIAL (wizard stub).**
- `LearnerProfile.dc.html` Brain-Clone tab → `getBrainProfile` (real) + regenerate→review. **PARTIAL.**
- `StandardsProgress.dc.html` → decision-trace read-model + view. **MISSING (needs trace read-model).**

## Build order (per INTEGRATION-PROMPT): 0 ✅ → 2 (amend, loop's heart) → 1 (admin) → 3 (review surfaces).

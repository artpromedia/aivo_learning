---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Brain Clone — Source → Target Implementation Matrix

**Source / legacy reference:** `AIVO-LMS` (parent experience under `apps/web-v2`, mobile under
`apps/mobile`, backend `services/brain-svc`).
**Target:** `AIVO-LEARNING-ENTERPRISE-READY` (`apps/web`, `apps/mobile`, `services/brain-svc`,
`packages/db`).

This matrix is the result of a full audit of both repositories. Status legend:

- **Ported** — equivalent exists and is wired in the target.
- **Admin-only** — exists in the target but as the platform-admin console, not the parent experience.
- **Partial** — some of the capability exists.
- **Missing** — not present in the target.
- **Both-missing** — absent in *both* repos (a true greenfield gap, not a port regression).
- **Closed (this pass)** — implemented or scaffolded by this change set.

> Key finding: the target is **not** a behind copy of LMS. Its backend is in several respects
> *ahead* (master-brain versioning `0124`, IEP/sensory backfill, amendments that actually mutate the
> profile, confidence-aware regression). The gap is concentrated in the **parent-facing experience**,
> the **explainability/provenance layer**, **mobile**, and the **durable/truthful job model** — the
> last of which is missing in *both* repos.

---

## 1. Parent-facing web experience

| Capability | LMS path | Target before | Status | This pass |
|---|---|---|---|---|
| Brain Clone watch route | `apps/web-v2/app/parent/learners/[id]/brain-clone-watch/page.tsx` | — | Missing | **Closed** — `apps/web/src/app/parent/learners/[learnerId]/brain-clone-watch/page.tsx` |
| Master→learner two-brain visual | `components/brain/master-to-child-clone.tsx` | — | Missing | **Closed** — `components/brain-clone/TwoBrainsVisual.tsx` |
| Building sequence / stages | `components/brain/brain-building-sequence.tsx` | — | Missing | **Closed** — `lib/brain-clone/storyboard.ts` + `BrainCloneWatch.tsx` |
| GPU brain sphere | `components/brain/pixi-brain-sphere.tsx` | — | Missing | Intentionally **not** ported (no pixi dep); SVG visual used instead |
| Reveal flow (inputs/strengths/how/where) | `brain-clone-watch/reveal/*` | — | Missing | **Closed (functional equiv.)** — explanatory stages + provenance in `BrainCloneWatch` |
| Explanatory replay vs live build | implicit in `building-client.tsx` | — | Missing | **Closed** — `storyboard.modeForStatus` + truthful live/replay |
| Evidence provenance chips | `lib/learner/brain-explainability.ts` | — | Missing | **Closed** — `lib/brain-clone/provenance.ts` + chips in UI |
| Reduced motion / skip / replay | scattered in cinematic components | — | Missing | **Closed** — `TwoBrainsVisual` + `BrainCloneWatch` controls |
| Text alternative / SR narration | partial | — | Missing | **Closed** — `lib/brain-clone/narration.ts` (full text equivalent + aria-live) |
| Readiness panel ("built from N") | `lib/learner/readiness.ts` | — | Missing | **Closed** — `lib/brain-clone/readiness.ts` + `SourcePanel` |
| Approval ceremony / consent | `brain-clone-watch/approve-action.ts` | API only (`/api/brain/[id]/approve`) | Partial | **Improved** — versioned approval CTA wired; full RAI ceremony remains a follow-up |
| Brain review & correction (C-05) | `brain-review/{page,actions}.tsx` | `onboarding/brain-review` (different flow) | Partial | Links to existing review; durable corrections table added (DB) |
| Brain timeline / change history | `brain-timeline/*` | — | Missing | Backend `brain_profile_changes` exists; parent timeline UI is a follow-up |
| Admin brain console | — | `components/brain/AivoBrainConsole.tsx` | Admin-only | unchanged |

## 2. Mobile

| Capability | LMS path | Target before | Status | This pass |
|---|---|---|---|---|
| Mobile stack | Expo + expo-router (RN 0.81) | Expo, custom `App.tsx` routing (RN 0.76) | differs | — |
| Two-brain visual | `src/components/brain/BrainCloneInteractive.tsx` | text-only | Missing | **Closed** — `components/BrainCloneVisual.tsx` (react-native-svg) |
| Watch / stage timeline | `app/(parent)/brain-clone-watch/[childId].tsx` | — | Missing | **Closed** — `screens/BrainCloneWatch.tsx` |
| Live vs replay, no fake % | — | — | Missing | **Closed** — same `lib/brain-clone` core as web |
| Evidence provenance + confidence + conflicts | partial | — | Missing | **Closed** |
| Review + approval | watch + web handoff | single onboarding checkbox | Partial | **Closed** — in-app approve wired to audited endpoint |
| Readiness "built from N sources" | — | — | Missing | **Closed** |
| Failure recovery | — | — | Missing | **Closed** |
| Reduced motion | `useReducedMotion()` | — | Missing | **Closed** — `AccessibilityInfo` reduce-motion |
| SR narration / read-aloud | partial | — | Missing | **Closed** — live region + TTS (`speak()`) |
| Entry point | parent dashboard card | — | Missing | **Closed** — `LearnerDetail` brain tab → `brain-clone-watch` |

The mobile screen reuses the **same `api` and the same isomorphic `lib/brain-clone` core as web**
(mobile tsconfig maps `@/*` → `apps/web/src/*`), so web and mobile stay truthful in lockstep. Native
SVG has no SMIL, so the reveal advances by re-render as stages progress (and renders the end state
under reduced motion).

## 3. Backend (`services/brain-svc`)

| Capability | LMS | Target before | Status |
|---|---|---|---|
| Clone pipeline | `services/clone_pipeline.py` (synchronous, single-shot) | same + master-brain/IEP/sensory backfill | Ported, target ahead |
| Master brain versioning | — | `services/master_brain.py` + `0124` | Target-only |
| Amendments apply changes | recorded only (bug) | `services/amendments.py` (applies) | Target ahead |
| Approve / amend / decline | `routes/brain.py` | `routes/brain.py` | Ported |
| Durable job state machine | — | — | **Both-missing** → schema **Closed (this pass)** (`packages/db` 0134) |
| Per-stage events / SSE | — | — | **Both-missing** (designed; orchestration is a follow-up) |
| Readiness endpoint | `lib/learner/readiness.ts` (web) | `/pre-clone-data` (partial) | Partial → **Closed (web BFF)** `/api/brain/[id]/readiness` |

## 4. Required API surface (prompt §15)

| Required | Exists in target | This pass |
|---|---|---|
| `GET …/brain-clone/readiness` | no (only `/pre-clone-data`) | **Closed** `GET /api/brain/:id/readiness` |
| `POST …/brain-clone` | `POST /api/brain/clone` | exists |
| `GET …/brain-clone/jobs/:jobId` | no | designed (DB `brain_clone_jobs`); endpoint is a follow-up |
| `GET …/brain-clone/events` (SSE) | no | designed (`brain_clone_job_events`); follow-up |
| `GET …/brain-profile` | `GET /api/brain/:id` / `…/profile` | exists |
| `GET …/brain-profile/revisions` | `GET /api/brain/:id/history` | exists |
| `…/:revision/explainability` | partial (`/review` returns `xai_explanation`) | provenance model added; dedicated endpoint is a follow-up |
| `POST …/:revision/corrections` | `POST /api/brain/:id/amend` | exists; durable `brain_profile_parent_corrections` added |
| `POST …/:revision/approve` | `POST /api/brain/:id/approve` | exists |
| `POST …/:revision/rebuild` | `POST /api/brain/:id/regenerate` | exists |

## 5. Database (`packages/db`)

| Prompt table | Target before | This pass |
|---|---|---|
| `brain_clone_jobs` | missing | **Added** (0134) |
| `brain_clone_job_events` | missing | **Added** (0134) |
| `brain_profile_revisions` | `learner_brain_profiles.revision` | exists (partial) |
| `brain_profile_sources` | missing | **Added** (0134) |
| `brain_profile_evidence` | embedded in JSONB | **Added** (0134) |
| `brain_profile_decisions` | embedded | **Added** (0134) |
| `brain_profile_conflicts` | missing | **Added** (0134) |
| `brain_profile_approvals` | exists | exists |
| `brain_profile_parent_corrections` | `approvals.modifications` (JSONB) | **Added** (0134, durable) |

## 6. Tests

| Area | LMS | Target before | This pass |
|---|---|---|---|
| Readiness policy | `readiness.brain-build.test.ts` | missing | **Closed** `lib/brain-clone/readiness.test.ts` |
| Explainability / provenance | `brain-explainability.test.ts` | missing | **Closed** `provenance.test.ts` |
| Truthfulness (no fake %, live/replay) | — | — | **Closed** `language.test.ts`, `storyboard.test.ts` |
| Narration / a11y text equivalent | partial | missing | **Closed** `narration.test.ts` |
| Profile→lesson adapter | `lib/learner/lesson-plan.ts` | missing | **Closed (adapter)** `adapt.test.ts`; tutor consumption audit is a follow-up |
| E2E / visual / security | `e2e/` (some) | `e2e/tests/brain.spec.ts` (admin) | scoped in readiness report |

See **docs/brain-clone-production-readiness.md** for the prioritized remaining roadmap.

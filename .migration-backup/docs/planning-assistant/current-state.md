# Planning Assistant — current state (WS0 audit)

Audited on branch `claude/aivo-syllabus-sync-holiday-learning-om64uh`
(which already carries the full Syllabus Sync + Holiday Learning program:
canonical curriculum plane, hierarchical calendars, holiday domain,
lesson-shell provenance, readiness center, release gates).

## 1. Teacher upload-to-publication journey (preserve, extend)

- `apps/web/src/app/teacher/syllabus/page.tsx` — four tabs (requests /
  mine / needsReview / published); IntakeModal (upload / paste / author,
  all via `api.uploadCurriculumDocument`, parse polling ~3s×20, real
  retry); ReviewEditor (units/objectives/standards editing via
  `saveCurriculumVersionUnits`, catalogue chips from validationEvidence);
  PublishSheet (scope targets, three invariants, pending-standards ack,
  honest 422/403) — the ONLY publish path.
- `services/family-svc/src/routes/curriculum-workspace.ts` — documents
  (upload/list/retry-parse), versions (list/get/meta/units/
  validate-standards/publish/archive), assignable targets, will-teach.
  Standards become `valid` ONLY through the curriculum-svc catalogue via
  `POST /versions/:id/validate-standards`.
- `services/family-svc/src/lib/curriculum-parse.ts` +
  `curriculum-storage.ts` — object storage, validation, malware scan,
  extraction, async parse jobs with retry/dead-letter.
- `services/ai-svc/src/ai_svc/routes/term_syllabus.py` +
  `term_syllabus_parser.py` — internal parse of term syllabi
  (X-Internal-Auth pattern).

## 2. Parent curriculum journey (preserve, extend)

- `parent/learners/[learnerId]/curriculum/page.tsx` — composite hub read,
  per-subject truth table, holiday plan card (prior program), request
  lifecycle, resolver-down banners; server-computed states only.
- Holiday domain (prior program, LIVE on this branch):
  `holiday_learning_preferences/plans/plan_items/progress_events`
  (migration 0240), family-svc `holiday-plans.ts` route family
  (eligibility/list/get/preview/create/edit/approve/activate/pause/
  resume/replan/archive/items mark), caregiver read-only scope,
  deterministic planner `brain_svc/services/holiday_planner.py`
  (age caps, rest days, prerequisite-first, summer-bridge opt-in,
  workload policy), learner runtime routes in learning-svc.

## 3. Calendar, holiday prep, summer bridge

- Hierarchical `school_calendars` (0241) with LEARNER > CLASSROOM >
  SCHOOL > DISTRICT precedence; ICS/CSV importer; effective-calendar
  resolution (`calendar_resolution.py`); pacing engine + explicit rebase;
  summer bridge opt-in per plan.

## 4. Adaptive Lesson Shell target selection

- `learning-svc` lesson-shell resolves the canonical instructional target
  through the brain-svc resolver before selection; ten provenance columns
  + resolution hash persisted on `lesson_sessions`; holiday item launches
  pass `holidayPlanItemId` server-resolved (never a client objective
  payload); WhyLesson descriptor assembled server-side.

## 5. ai-svc bounded agent + model gateway

- `agent/actions.py` — strict pydantic discriminated action union
  (`extra="forbid"`, bounded lengths), `parse_agent_reply` with
  allowlists, one JSON object protocol.
- `agent/loop.py` — stateless turn: roundtrip cap 3, token envelope with
  floor, tier chain, validation retry (exactly one), quality gate on
  visible text, typed fallback, honest serving receipt
  (self-hosted only on gateway attribution), decision-trace log.
- `agent/tiering.py` — `model_tier` ∈ decision|teach|plan already
  supported; `llm_gateway.generate_completion` with response_format
  json_object, budget caps, self-hosted → hosted cascade.
- `tutor-svc/src/agent/orchestrator.ts` — the caller-side pattern:
  session state ownership, tool registry split (READ/DOMAIN/WRITE with
  caps), server-side tool execution, decision trace persistence.
- Route exposure pattern: `routes/tutor_agent.py` — X-Internal-Auth
  shared token, stateless POST /turn.

## 6. Manual workflows that must remain available

- Teacher: upload / paste / author → parse → ReviewEditor →
  validate-standards → PublishSheet. (Untouched by the assistant.)
- Parent: structured break selection → preferences → deterministic
  preview → create → edit → approve → activate → items. (The existing
  holiday-plans routes ARE this manual path.)

## 7. Conventions confirmed

- Latest migration: 0241 (journal idx 239 series); down migrations via
  generator OVERRIDES + `destructive-exports.json`.
- Flags: `resolveEnterpriseFlags` manifest + kill layer in the base
  resolver; every flag needs a static consumer (feature-flag:audit).
- Release gates: zero-tolerance GATES list in
  `scripts/run-all-audits.mjs`; journeys inventory regenerated via
  `pnpm journeys:inventory:write`.
- Web: Result contracts + useResult + DataStateBoundary; split api
  modules; next-intl (10 locales, ratchet). Mobile: parity contracts +
  destination contracts + strict evidence.

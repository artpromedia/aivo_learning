# AIVO Phase 2 — Capability Gap Map (Prompt 0)

> **Discovery-first deliverable.** No feature code. This classifies every Phase‑2 capability
> as **EXISTS / PARTIAL / MISSING** in the legacy **AIVO‑LMS** monorepo (the source of truth),
> maps the DB tables and domain events that exist vs. need adding, and states the **port plan**
> into this repo (**AIVO‑LEARNING‑ENTERPRISE‑READY**).
>
> Evidence was gathered by reading the legacy code directly (six cluster studies, archived under
> `docs/phase2/legacy-study/`). File paths below are relative to `/AIVO-LMS` unless noted.

---

## 0. Architecture decision (how the port lands here)

**Legacy (AIVO‑LMS)** is a mature pnpm/turbo monorepo: ~29 **Fastify 5** services (`services/*`) +
~40 packages (`packages/*`), **Postgres 16 via Drizzle ORM** (`postgres-js`), JWT (RS256/`jose`)
RBAC, hash‑chained audit, and a Python (FastAPI) `brain-svc`/`ai-svc` pair for the LLM layer.

**This repo (ENTERPRISE‑READY)** is the Next.js 15 frontend. Its README targets the same stack, but
today it ships **mock‑backed** only: every screen reads through `src/lib/api/index.ts`, whose comment
says *"In Phase 3, swap each body for a real fetch — signatures (the contract) stay identical."*
`src/lib/contracts/types.ts` is the frozen contract.

**Decision:** build the real backend **inside this Next.js app** under `src/server/**` (mirroring the
legacy domain decomposition), exposed via `src/app/api/**` route handlers, then swap the enterprise
mock bodies in `src/lib/api` to `fetch` them — signatures unchanged. Persistence is **Drizzle ORM**
(schema = source of truth, journaled migrations) on **PGlite** in‑process Postgres by default,
swappable to Postgres 16 by setting `DATABASE_URL`. This is faithful to the legacy data models and
logic, runs/tests with zero external infra, and is exactly what the frontend contract was built for.

Non‑enterprise mock functions (parent/teacher/learner Phase‑1 surfaces) are **left as mocks** — out
of scope for Phase 2.

---

## 1. Cross‑cutting infrastructure (built first; every surface depends on it)

| Capability | Legacy status | Evidence | Port plan (this repo) |
|---|---|---|---|
| DB client + schema + migrations | EXISTS | `packages/db/src/index.ts` `createDb(url)=drizzle(postgres(url),{schema})`; journaled `drizzle/0000..0122`; `drizzle.config.ts` | `src/server/db/{client,schema/*,migrate,seed}.ts`; PGlite default / Postgres via `DATABASE_URL`; journaled migrations in `src/server/db/migrations` |
| Multi‑tenant isolation | EXISTS | `tenant_id uuid().references(tenants.id).notNull()` everywhere; `tenant-context.ts withTenantContext` + RLS backstop `drizzle/0106_rls_backstop.sql` | `tenantId` column on every table + `core/tenant.ts` scope helper asserted in every query |
| RBAC + impersonation | EXISTS | `packages/security` RS256 `jose`, `Role`/`Permission` + `rolePermissions` matrix, `requirePermission` preHandler; `identity-svc/lib/impersonation.ts` (RBAC+consent+TTL, immutable `impersonation_sessions`) | `core/rbac.ts` (roles/permissions/`requireRole`) reusing the repo's existing cookie session; impersonation audited |
| Audit log (immutable, tamper‑evident, 7‑yr) | EXISTS | `audit_events_v2` hash chain `lib/hashChain.ts` (`hash=sha256(prev‖canonical(payload))`), daily WORM `audit_anchors`, FERPA 2555‑day retention `audit-svc/jobs/retention.ts`; `packages/audit-client` allowlist‑redacted emit | `core/audit.ts` `appendAudit()` SHA‑256 hash chain + `audit_events` table; PII redaction allowlist |
| Event spine | PARTIAL (types‑only) | `packages/events` is **contract‑only** (`EVENTS` const, `AivoEvent<T>`); transport per‑service (HTTP route + lazy NATS + BullMQ). **No central bus.** | `events/{types,bus}.ts`: typed in‑process pub/sub (the spine of IEP/progress/trace/analytics) persisting to an `event_log` table — publish + subscribe, never poll |
| Service anatomy / tests | EXISTS | Fastify `buildApp(handles,db)` factory; vitest‑dominant | Next route handlers + `core/http.ts`; **vitest** unit tests per domain |

**Existing domain events to reuse** (`packages/events/src/index.ts` + `learning-events.ts`):
`assessment.completed`, `brain.clone.requested/completed`, `brain.mastery.updated` (**MASTERY_UPDATED**),
`learner.session.completed` (**LESSON_SESSION_COMPLETED**), `tutor.session.completed`,
`engagement.xp_earned`, `learner.level_changed`, `caregiver.observation.created`,
`recommendation.suggested`, and learning‑events `answer_attempted`, `hint_requested`,
`frustration_signal_detected`, `profile_recommendation_candidate_detected`.
**Events to add:** `iep.proposal.created/agreed/applied`, `iep.signature.requested/signed`,
`probe.recorded`, `decision.traced`, `guardrail.triggered`, `safety.crisis.detected`,
`analytics.caliper.emitted`, `lesson.published`.

---

## 2. Living IEP — **PROMPT 1**  (the moat)

Owning legacy: `services/assessment-svc/routes/iep*.ts` (authoring), `services/admin-svc/routes/iep.ts`
(oversight), `services/family-svc` (parent reads), `ai-svc iep_drafter.py`, `packages/db/schema/learners.ts`.

| Capability | Legacy status | Evidence | Plan |
|---|---|---|---|
| IEP document model (profiles/goals/PLAAFP/services) | **EXISTS** | `learners.ts`: `iep_profiles` (lifecycleState draft→in_review→finalised→archived, revisionCounter), `iep_goals`, `iep_present_levels`, `iep_services` (minutesPerWeek **planned‑only**) | Port the table shapes |
| AI IEP drafter (parse / draft / draft‑goal) | **EXISTS** | `ai-svc/services/iep_drafter.py` SMART‑goal schema + decision‑support‑only system prompt; `assessment-svc/routes/iep.ts POST /parse` | Reuse via brain LLM gateway for **proposal text** |
| Read‑only oversight (counts, review‑due) | **EXISTS** | `admin-svc/routes/iep.ts` tenant‑scoped SELECTs | Fold into IEP service reads |
| e‑signatures | **EXISTS (not gate‑enforced)** | `iep_signatures` (typedName, signedAt, ipHash, unique per signer/role) | Port + **enforce N‑of‑M sign gate** |
| Revisions / amendments | **PARTIAL** | `iep_revisions` (post‑mutation snapshot only), `iep_amendments` (single `acknowledgedBy`, **not** N‑of‑M) | Replace with append‑only `iep_revisions` + diff |
| **Dynamic‑update engine** (event‑driven proposals) | **MISSING** | no subscriber to MASTERY_UPDATED/session events; `iep_goals.currentProgress` hand‑authored | **BUILD**: subscribe to brain/mastery/probe events → generate *proposals* (never auto‑apply) |
| **N‑of‑M team‑agreement state machine** | **MISSING** | `iep_team_members` roster + `iep_signatures` exist, no vote tally / agreement gate | **BUILD**: `iep_proposals` + `iep_proposal_votes`; proposal→pending→(N‑of‑M)→applied / discussing |
| **PLAAFP with evidence links** | **MISSING** | `iep_present_levels` stores narrative only; evidence concatenated at read time | **BUILD**: `iep_plaafp_evidence` linking each claim → source event/probe IDs |
| **Goal bank (templates)** | **MISSING** | none | **BUILD**: `goal_bank` standards‑aligned templates, searchable by domain/standard |
| Accommodations **vs** modifications | **PARTIAL** | `iep_profiles.accommodations` JSONB, no mod taxonomy | **BUILD**: typed `iep_accommodations` (enabled toggle) + `modifications` |
| Service minutes **planned vs delivered** + Medicaid/CPT | **MISSING** | `iep_services.minutesPerWeek` planned only; no delivery log, no CPT/Medicaid | **BUILD**: `iep_service_delivery` (deliveredPct, cptCode, medicaidBillable) |
| Meetings + **Prior Written Notice** generator | **MISSING** | none | **BUILD**: `iep_meetings` + `generatePwn` |

DB to add: `iep_profiles, iep_goals, iep_plaafp, iep_plaafp_evidence, iep_accommodations,
iep_services, iep_service_delivery, iep_meetings, iep_signers, iep_proposals, iep_proposal_votes,
iep_revisions, goal_bank`. Powers `designs/IEPLifecycle.dc.html` (6 tabs + living‑IEP banner) →
contract `LivingIEP`, `GoalBankItem`, `IEPProposal`.

---

## 3. Progress monitoring, standards graph & decision trace — **PROMPT 2**

Owning legacy: `services/curriculum-svc`, `services/learning-svc`, `packages/{skill-graphs,scoring,pedagogy,item-bank}`.

| Capability | Legacy status | Evidence | Plan |
|---|---|---|---|
| **CBM probe store + analytics** (baseline, aim‑line, least‑squares trend, 4‑point rule, projection) | **MISSING** | grep: zero `cbm/probe/aimline/least‑square`; `gradebook_entries.trend` is a placeholder string | **BUILD**: `cbm_probes` + analytics module (real math) |
| Standards graph (CCSS/TEKS/state‑SPED/WIDA) | **EXISTS (substantial)** | `packages/skill-graphs/src/types.ts` DAG + `FrameworkRef` (16 frameworks: CCSS‑Math/ELA, NGSS, WIDA, CSTA, CASEL, ASHA…); `curriculum.ts` `curriculum_skills/_prereqs/_frameworks/_jurisdictions` | Port a focused `standards` + `standard_alignments` model; **add TEKS/state‑SPED** |
| Coverage / mastery / gap queries | **EXISTS** | `item-bank/src/coverage-query.ts` (subject×grade×skill → counts + `uncoveredSkillIds`) | Port coverage query |
| Mastery + adaptation (the real engine behind the trace) | **EXISTS** | `scoring/mastery.ts` EWMA + 5 buckets; `pedagogy` (scaffolding/spaced‑rep/retrieval/error‑correction); `adaptive-baseline` 2‑PL IRT; `recommendation-svc` signal→rule→confidence | Port into `brain/` (see §6) — the trace reflects **this** engine |
| **Decision trace** `{signal,profile,rule(+confidence),action,outcome}` | **PARTIAL (two stores)** | `tutor_decision_traces` (per turn) **and** `profile_recommendations_v2 + snapshots` (per profile change, before/after) — together a trace, not unified | **BUILD**: one unified `decision_traces` written by the real brain engine |

DB to add: `cbm_probes, standards, standard_alignments, decision_traces`. Powers
`designs/StandardsProgress.dc.html` → `LearnerProgress`, `ProgressMonitoring`, `DecisionTrace`.

---

## 4. Interoperability & analytics egress — **PROMPT 3**

Owning legacy: `services/integration-svc` (`connectors/`, `lti/`, `pipeline/`, `queue/`), `packages/sso`, `services/reports-svc`.

| Capability | Legacy status | Evidence |
|---|---|---|
| OneRoster 1.1/1.2 (REST + CSV) | **EXISTS (full)** | `connectors/oneroster/{rest,csv}.ts` (OAuth2, pagination, RFC‑4180, all 6 entities) |
| Clever Secure Sync / ClassLink | **EXISTS (full)** | `connectors/clever/index.ts` v3.0; `connectors/classlink/index.ts` OneRoster wrapper |
| Google Classroom / Canvas / Schoology / PowerSchool roster | **PARTIAL** | `routes/connectors.ts` roster sync only; no grade write‑back |
| Sync health / error queue | **EXISTS (full)** | `migrations/0047_sis_roster_sync.sql` `sync_runs/_rows/_errors/_mappings`; BullMQ worker |
| SAML 2.0 / OIDC / SCIM | **EXISTS (full)** | `packages/sso/index.ts` (SAML, IdP presets); `identity-svc/oidc-rp.ts` (PKCE); `identity-svc/routes/scim.ts` (CRUD+filter+audit) |
| LTI 1.3 launch + **AGS grade passback** | **EXISTS (full)** | `routes/lti.ts` JWT/JWKS launch + `POST /api/lti/ags/score`; `migrations/0045_lti_13_runtime.sql` |
| **Caliper 1.2 + xAPI egress** | **MISSING** | no emitters found |
| Scoped REST/GraphQL read APIs | **MISSING** | roster routes are write‑only |
| Cohort/subgroup (IEP/EL/FRL/504), IDEA Part B / Title I | **PARTIAL** | `reports-svc/registry` declarative reports; no special‑pop cohorts |
| FERPA‑scoped export (CSV/XLSX/PDF) | **PARTIAL** | formats exist, not scope‑limited |

Plan: port the **connector mapping logic** (OneRoster/Clever/LTI‑AGS) into `services/integrations` as
real, spec‑shaped modules; **BUILD** Caliper/xAPI emitters off the event spine; sync‑health + exports
to satisfy `IntegrationsData`. (Formal cert suites — OneRoster/LTI conformance — are out of session
scope; logic is spec‑shaped and unit‑tested.) Powers `designs/Integrations.dc.html`.

---

## 5. Trust, safety, audit & accessibility — **PROMPT 4**

Owning legacy: `services/responsible-ai-svc`, `services/audit-svc`, `packages/{audit-client,accessibility-contract,aac-bridge,level-transforms,learner-surfaces}`.

| Capability | Legacy status | Evidence | Plan |
|---|---|---|---|
| Guardrails: age/profile filter, scaffold enforce, moderation | **PARTIAL** | `responsible-ai-svc` evaluators; `ai-svc quality_gate.py` (safety/PII/readability/compliance) + `scaffold_enforcer.py` + moderation circuit‑breaker | Port a 4‑stage guardrail chain into `brain/guardrails.ts`, **gate the generation path** |
| Groundedness / citation | **PARTIAL** | pattern‑based hallucination check only | Build a groundedness check |
| PII redaction | **EXISTS** | `audit-svc/audit-redaction.ts` (43 keys + 7 value patterns) | Port redaction |
| **Crisis‑language → human handoff + alert** | **MISSING** | not found | **BUILD** crisis detector → handoff + guardian/counselor alert |
| Human‑in‑the‑loop review queue | **PARTIAL** | escalation **logged**, no queue | **BUILD** `guardrail_reviews` queue |
| AI transparency (model disclosure) | **PARTIAL** | `responsible-ai-svc/routes/models.ts` model cards server‑side, not surfaced | Build disclosure records surfaced to UI |
| Audit log (chain, retention, query/export) | **EXISTS** | see §1 | Port; add query/export API |
| Accessibility engine (5 levels, AAC/switch/eye‑gaze, symbols, dwell/scan) | **EXISTS (comprehensive)** | `level-transforms` (5 pure transforms), `accessibility-contract` (input methods, CSS vars), `aac-bridge` (switch/eye‑gaze pipeline, OBF, certified PRC/Tobii/AssistiveWare) | Port a focused engine model + level contract |
| VPAT artifact | **MISSING** | none | **BUILD** VPAT generator |

DB to add: `guardrails, guardrail_events, guardrail_reviews, model_disclosures, a11y_profiles`.
Powers `designs/TrustSafety.dc.html` → `TrustSafetyData`.

---

## 6. Content Studio (curriculum CMS) — **PROMPT 5**

Owning legacy: `packages/{curriculum-authoring,content-pack,item-bank}`, `services/curriculum-svc`.

| Capability | Legacy status | Evidence | Plan |
|---|---|---|---|
| Lesson/activity/step model | **PARTIAL** | `content-pack` Activity (type/prompt/choices/difficulty/adaptations) + `curriculum-authoring` SkillNode/UnitBlueprint | Build a lesson model on these (no parallel content model) |
| Versioned draft→review→published | **PARTIAL** | `curriculum-authoring ExpertReview` (draft/sme_review/approved); item `ItemVariant` versioning | Build `lesson_versions` + workflow |
| Standards + IEP‑domain tagging | **EXISTS (standards)** | `StandardReference`, skill‑graph framework refs | Shared with §3 standards graph |
| QTI 3.0 items | **PARTIAL** | `item-bank` IRT params, QTI‑like `body`, surface types | Build `qti_items` (QTI 3.0‑shaped) |
| Functioning‑level targeting (L1–L5) | **EXISTS** | `content-pack AdaptationProfile.functioningLevels`; `level-transforms` | Honor on lessons |
| Review/publish workflow (+ a11y reviewer checks) | **PARTIAL** | review status, no a11y check gate | Build review queue + checks |

DB to add: `lessons, lesson_versions, activity_steps, lesson_tags, qti_items, lesson_review_checks`.
Powers `designs/ContentStudio.dc.html` → `ContentStudioData`.

---

## 7. Agentic brain — the spine the task asks us to strengthen

Legacy is **two layers** (`docs/phase2/legacy-study/01-brain-tutor-adaptation.md`): (1) a rule‑based
**Brain Clone** profile/state layer (`brain-svc`, parent‑approval **teach gate** `assert_can_teach`,
XAI record) + adaptation engine (`recommendation-svc` + `pedagogy`, confidence `0.5+0.1·n`); (2) a
genuinely **agentic tutor turn loop** (`tutor-svc/agent/orchestrator.ts`: one action from a fixed
vocabulary, read/domain/write/memory tools, ≤3 roundtrips, deterministic `SessionMachine` guard,
`full→checkpoint→deterministic` degradation ladder, decision trace per turn). LLM = **LiteLLM,
Claude primary**, 4‑stage guardrail stack. 14 tutors (nova…muse) via `TutorDefinition`; 5 functioning
levels drive action policy + content transforms.

**Improvements to make it more agentic** (per the study's recommendations):
1. **In‑session planner** — maintain a session goal and sequence moves toward it (today each turn is myopic).
2. **Unify the two decision stores** into one `{signal,profile,rule(+confidence),action,outcome}` trace → directly powers Prompt 2.
3. **Close the learning loop** — feed trace outcomes back into action/policy selection.
4. **Subject‑brain as a first‑class agent tool** (not a side fetch).
5. **Evidence‑quality‑weighted confidence** (use the existing role weights in the score, not just sufficiency).
6. Keep the **teach gate**, **degradation ladder**, and **per‑turn trace** — production‑grade safety patterns.

Port target: `src/server/brain/{state,tutors,pedagogy,adaptation,planner,orchestrator,llm,trace,guardrails}.ts`,
LLM via `@anthropic-ai/sdk` with a deterministic fallback (no key required to run/test).

---

## 8. Build order (Prompt 0 §"Suggested order", adapted) — STATUS

Each milestone: real data end‑to‑end, tenant‑scoped, RBAC‑gated, audited, **vitest** tests, wired
into `src/lib/api`, committed + pushed.

- [x] **0. Gap map** (this doc)
- [x] **1. Foundation** — `db/{client,schema,migrations,seed}`, `events/{types,bus}` spine,
  `core/{rbac,audit,scope,http}` (tamper‑evident hash‑chain audit, tenant scope guard).
- [x] **2. Agentic brain** — `brain/{pedagogy,tutors,adaptation,planner,subjectBrain,learningLoop,
  guardrails,trace,llm,orchestrator}`. Improvements landed: in‑session planner (#1), unified
  decision trace (#2), **closed learning loop (#3)** = action efficacy → confidence, **subject‑brain
  as a first‑class tool (#4)**, evidence‑weighted confidence (#5), teach gate + degradation ladder
  + per‑turn trace retained (#6).
- [x] **3. Living IEP** (PROMPT 1) — dynamic‑update engine, N‑of‑M agreement, PLAAFP+evidence,
  goal bank, services planned‑vs‑delivered (Medicaid/CPT), meetings/PWN, e‑sign gate.
- [x] **4. Progress / standards / decision‑trace** (PROMPT 2) — real CBM analytics, standards‑graph
  alignment, unified decision trace; `recordProbe` closes progress → IEP‑proposal loop.
- [x] **5. Trust / safety / audit / accessibility** (PROMPT 4) — live safety‑counter KPIs, HITL
  review queue, crisis escalation, guardrail toggles, audit query/export, VPAT 2.5 (WCAG 2.2).
- [x] **6. Interop / analytics** (PROMPT 3) — OneRoster 1.2 / Clever / SCIM / LTI 1.3 AGS / SSO
  connector mappings (spec‑shaped, tested), sync health, Caliper/xAPI egress, FERPA export.
- [x] **7. Content Studio** (PROMPT 5) — versioned draft→review→published CMS gated on curriculum +
  accessibility reviewer checks, on the existing authoring model.

**Cross‑cutting (asserted in every service):** tenant scoping on every query · RBAC via `core/rbac`
+ route guards · event‑driven spine (publish/subscribe, no polling) · Drizzle migrations in
`db/migrations` (journaled, incremental) · every child‑record read/write audited.

Result: **56 vitest tests green**, `tsc --noEmit` clean, `next build` compiles all 22 `/api/**`
route handlers. Enterprise mock bodies in `src/lib/api` for IEP, progress, trust, integrations, and
content now `fetch` the real backend — signatures unchanged.

---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Existing-owner map (F1–F7)

Inventory taken on `main` at `6c6d94cbd87ea3e84168c609e46e5cdd86272bab` by reading
current source, migrations and tests (older documentation was treated as a lead,
not proof). Every row names the owner that is EXTENDED; nothing in this
programme creates a second canonical store for a row marked EXISTS.

Vocabulary: `EXISTS-WIRED` (built and serving) · `EXISTS-UNWIRED` (built, not
serving) · `PARTIAL` (real pieces, capability absent) · `ABSENT` · `EXTERNAL`
(needs evidence or a decision outside the repo).

## F1 — Learning-error correction and recall

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Served content identity (`cv1:<sha256>` digest over served beats, echoed on completion; `STALE_CONTENT_VERSION` refusal) | EXISTS-WIRED | learning-svc | `packages/aivo-intelligence-contracts/src/mastery-observation.ts:269`, `services/learning-svc/src/services/mastery-observation-contract.ts:197,315` |
| Server-held answer keys and regrading (`gradeAgainstServedItem`; keys in `lesson_sessions.session_data.stagePlan`, redacted on the wire; rubric version `recall-cloze/1`) | EXISTS-WIRED | learning-svc | `mastery-observation-contract.ts:208`, `stageplan-builder.ts:68,192` |
| Session provenance (`curriculum_version_id`, `generated_script_id`, `content_model`, `prompt_version`, `content_hash`) | EXISTS-WIRED | learning-svc / `lesson_sessions` | `packages/db/src/schema/learning.ts:69-100` |
| Mastery evidence ledgers (`mastery_observations` append-only, `mastery_observation_intake` batch verdicts with `content_version`, `evidence_hash`) | EXISTS-WIRED | mastery-svc | `packages/db/src/schema/learner-skill-mastery.ts:112`, `mastery-write-authority.ts:98` |
| Brain projection fold / anchored replay | EXISTS-WIRED | brain-svc inbox | `services/brain-svc/src/brain_svc/services/inbox.py:267,740` |
| Transactional outbox with lease, backoff, dead-letter, replay | EXISTS-WIRED | `@aivo/db` adaptive outbox | `packages/db/src/adaptive-outbox.ts:214,349,381` |
| Hash-chained audit (`appendAudit`) | EXISTS-WIRED | `@aivo/db` | `packages/db/src/audit-append.ts:28` |
| Serving levers (`generated_lesson_scripts.status='retired'`, curriculum pack `retired`, `baseline_generated_items.retired`, model kill switch) | EXISTS-WIRED, not content-scoped | learning-svc / curriculum-svc / model-serving-svc | `lesson-script-generator.ts:577`, `curriculum_svc/lifecycle.py:11` |
| Scorer provenance on attempts (`mastery_observations.model_version` only; `tutor_scoring_receipts` carries no scorer version; speech/math/science evaluators persist nothing) | PARTIAL | mastery-svc, tutor-svc | `learning.ts:494`, `speech-eval-svc/src/services/scoring-method.ts:13` |
| Recall / incident ledger, impact preview, retraction/correction records on evidence | ABSENT | **add** in learning-svc (incident) + mastery-svc (owner-side adjudication) | — |
| Full deterministic rebuild of `learner_skill_mastery` from the observation log | ABSENT (BKT is incremental; `reconcile-mastery-authority.mjs` is dry-run only) | **add** in mastery-svc | `mastery_store.py:54` |
| Content-scoped quarantine + offline/resumed revalidation | ABSENT (web `lessonCache` is TTL-only; mobile outbox has no revalidation) | **add** in learning-svc; client wiring is Devin's | `apps/web/src/lib/offline/lessonCache.ts:67` |
| Recommendation supersede on evidence change | ABSENT (`SUPERSEDED`/`WITHDRAWN` exist in the vocabulary, nothing writes them) | **add** internal route in recommendation-svc | `recommendation-svc/src/services/types.ts:92` |

## F2 — Learner continuity

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Learner identity pinned to ONE tenant, one primary guardian (`parent_id`), co-parent seats (`learner_parents`), care-team grants (`learner_access_grants` + permissions + status history + revocations) | EXISTS-WIRED | identity-svc (`learners`), family-svc (grants) | `packages/db/src/schema/learners.ts:21`, `learner-access-grants.ts:33` |
| Relationship revocation fan-out (NATS `learner_relationship.*`, durable mirror to assessment-svc) and live-channel drops in tutor-svc / learning-svc | EXISTS-WIRED | family-svc | `services/family-svc/src/lib/relationship-events.ts:38`, `relationship-outbox.ts:94` |
| Canonical learner-access resolver (cross-tenant denied) | EXISTS-WIRED | `@aivo/db` | `packages/db/src/learner-access.ts:114,166` |
| Payer / plan ownership separate from authority (`learner_plan_assignments`, `learner_subscriptions.funding_source`, `applyProviderTransition`) | EXISTS-WIRED | billing-svc | `packages/db/src/schema/learner-billing.ts:37`, `services/billing-svc/src/lib/household-billing.ts:1356` |
| School affiliation change inside the tenant + `learner_affiliation_history` | EXISTS-WIRED | identity-svc | `services/identity-svc/src/routes/affiliation.ts:369,905` |
| Rebaseline policy (90-day evidence age; parent-approved `rebaseline_request`) | EXISTS-WIRED | recommendation-svc / assessment-svc | `packages/scoring/src/evidence-sufficiency.ts:46`, `progression-candidates.ts:268` |
| Governance (deletion, legal holds, retention by data class, DSAR, consents) | EXISTS-WIRED | data-governance-svc | `packages/db/src/schema/data-governance.ts` |
| Grant expiry sweeper (`expires_at` enforced at read time only) | PARTIAL | family-svc | `learner-language-repository.ts:184` |
| Family→school link request, cross-tenant scoped sharing, school change across tenants, duplicate detection/review, account-manager recovery, compensating transitions | ABSENT | **add** in family-svc (transitions, links, duplicate review, recovery) | — |
| Reassessment routing on framework/scale change | ABSENT (affiliation change does not trigger it) | **wire** to the existing `rebaseline_request` candidate | `affiliation.ts:711` |
| Learner-level data retention/read-only rule on access expiry | ABSENT | EXTERNAL policy + data-governance-svc | — |

## F3 — Content sufficiency

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Content lifecycle states (pack draft→in_review→approved→retired; only approved serves; license on packs/skills/sources; license blockers incl. expiry on sources) | EXISTS-WIRED | curriculum-svc, `@aivo/curriculum-source-contract` | `curriculum_svc/lifecycle.py:11`, `curriculum-source-contract/src/gates.ts:46` |
| Item bank counting authority (active items per subject × band), coverage gate (`MIN_AUTHORED_ITEMS_PER_BAND=3`, `MIN_FULL_ITEMS_PER_SUBJECT_BAND=12`) | EXISTS-WIRED | `@aivo/item-bank`, tutor-svc coverage script | `packages/item-bank/src/coverage-query.ts:86`, `services/tutor-svc/scripts/curriculum-coverage-check.ts:66` |
| Assessment bank inventory (approved/frozen, response modes, language) | EXISTS-WIRED (operator CLI) | assessment-svc | `services/assessment-svc/src/services/bank-inventory.ts:616` |
| Certified authored-variant matrix + variant request queue | EXISTS-WIRED | learning-svc | `packages/db/src/schema/content-variants.ts:37,101` |
| Generated scripts qualification (`generated_lesson_scripts.status`, authored_only default, sealed scorecard) | EXISTS-WIRED | learning-svc | `lesson-shell.ts:60`, `lesson-script-mode.ts:30` |
| Retention/delayed probes (`learner_skill_memory`, mastery-svc `/probe`, `/review-due`) | EXISTS-UNWIRED (no producer/consumer) | mastery-svc | `learner-skill-mastery.ts:70`, `routes/mastery.py:106` |
| Privacy aggregates (k=10 suppression) | EXISTS-WIRED | `@aivo/learning-analytics`, admin-svc rollups | `packages/learning-analytics/src/cohorts.ts:179` |
| 30/60/90 forecast per launch scope, item content-kind tags, exposure ledger, unified inventory, replenishment tasks | ABSENT | **add** in admin-svc content platform (forecast + tasks), reading the existing inventories | — |

## F4 — Learning-outcome measurement

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| research-svc service (5 GET routes; cohort/metric values are hardcoded literals; export has pseudonyms but no consent gate, k-suppression, audit or version) | PARTIAL (stub) | research-svc | `services/research-svc/src/routes/analytics.ts:30-142` |
| Purpose model: `research` purpose, `research_participation` consent → forbidden for learner-private data by policy | EXISTS-WIRED | `@aivo/aivo-intelligence-contracts`, data-governance-svc | `packages/aivo-intelligence-contracts/src/privacy.ts:60-102` |
| Evidence channels `independent` / `supported`; access-barrier class; `insufficient-evidence` | EXISTS-WIRED | mastery-svc, contracts | `vocabulary.ts:212`, `learner-state.ts:36` |
| M20 "≥8 independent observations" metric | EXISTS-UNWIRED (defined, never computed) | `@aivo/learning-analytics` | `packages/learning-analytics/src/metrics.ts:428` |
| Answer-key firewall for prompts and training | EXISTS-WIRED | ai-svc, tutor-svc, ml/ | `prompt_builder.py:896`, `ml/src/aivo_ml/corpus/release_gates.py:841` |
| Signed human approvals (datasets, scale artifacts) | EXISTS-WIRED (not for outcome analyses) | model-program | `packages/db/src/schema/model-program.ts:221,937` |
| Public claim gate (`efficacy-metrics` withdrawn; requires `external_report`) | EXISTS-WIRED | `@aivo/public-claims-registry` | `records.json:890` |
| Protocol records, amendments, participant/denominator ledger, outcome-only probes, reviewer assignments, signed review records, minimized provenance-bearing exports | ABSENT | **add** in research-svc | — |
| External efficacy evidence, IRB/ethics approval | EXTERNAL | — | — |

## F5 — Human case resolution

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Findings monitor (plateau, access_barrier, prerequisite_gap, sustained_regression…; open-dedup unique) | EXISTS-WIRED | recommendation-svc | `main-brain-monitor.ts:163`, `packages/db/src/schema/main-brain.ts:47` |
| Recommendation lifecycle with decision roles, relationship checks, apply receipts | EXISTS-WIRED | recommendation-svc | `routes/recommendations.ts:101`, `apply-persistence.ts:246` |
| Role-specific notification tasks with dedupe and a single 72h escalation stamp | EXISTS-WIRED | comms-svc | `notification-tasks.ts:166` |
| Caseload assignments, IEP reassignment, role task requests | EXISTS-WIRED | family-svc / iep-svc | `learner-access-grants.ts:204`, `iep-svc/src/routes/responsibilities.ts:312` |
| Safeguarding/support incident processes (safety notifications, support tickets, rai incidents) | EXISTS-WIRED, separate | web BFF / admin-svc / responsible-ai-svc | `support.ts:11`, `responsible-ai.ts:108` |
| Case entity with owner, acknowledgement, next action, deadlines, escalation ladder, applied-action receipts, outcome checks, closure/reopen criteria, absence reassignment, "no qualified reviewer" state | ABSENT | **add** in recommendation-svc over findings + notification tasks | — |
| Server-side repeated-error / adult-rescue signals (client analytics only today) | PARTIAL | learning-svc → recommendation-svc | `packages/learning-analytics/src/events.ts:74` |

## F6 — Full service cost

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Per-completion routing receipts with served/requested model, attempt chain (fallback/retry), tokens, cost_cents (tenant/day; no learner) | EXISTS-WIRED (SQL-only, Python writer) | ai-svc | `packages/db/drizzle/0204_ai_routing_receipts.sql:20`, `routing_receipts.py:164` |
| Tenant daily budget ledger (spend, blocked, warned) | EXISTS-WIRED | ai-svc | `0203_ai_tenant_budget_ledger.sql:11`, `budget_caps.py:244` |
| Model-serving monthly GPU budget shed | EXISTS-WIRED (in-memory state) | model-serving-svc | `request_controls.py:382` |
| RunPod billing-export cost evidence (content-addressed) | EXISTS-WIRED | infra/runpod | `aivo_runpod/costevidence.py:89` |
| Billing: subscriptions, invoices, coupons, household pricing snapshots (currency, discounts), refunds only revoke Focus | PARTIAL | billing-svc | `billing.ts:191`, `webhooks.ts:1390` |
| Active learner definitions (three inconsistent ones) | PARTIAL | engagement-svc / identity-svc / reports-svc | `engagement-svc/src/routes/internal-reports.ts:115` |
| Role model (FINANCE lacks `ai.read`) | EXISTS-WIRED | `@aivo/security` | `permissions.ts:223` |
| `ai_usage_log`, `token_usage`, `rai_usage_aggregates`: seeded or unwritten | EXISTS-UNWIRED | — (not extended; superseded by receipts) | `admin.ts:149`, `learning.ts:584` |
| Cost periods reconciled to provider ledgers, labelled value status, allocation policy versions, revenue joins with FX provenance, per-active-learner / per-session / per-cohort read model, alerts via existing budgets | ABSENT | **add** in billing-svc | — |
| Provider billing exports (OpenAI/Anthropic/RunPod/Stripe fees) for a real month | EXTERNAL | — | — |

## F7 — School implementation and renewal

| Capability | Condition | Owner to extend | Evidence |
|---|---|---|---|
| Pilot creation (step-up `pilot.create`, atomic tenant + entitlement + coupon + first-admin invite) and pilot status (seats, onboarded adults, expiry) | EXISTS-WIRED | identity-svc + billing-svc | `identity-svc/src/routes/pilots.ts:62`, `billing-svc/src/routes/pilot-status.ts:77` |
| Provisioning wizard, district onboarding, invites with `accepted_at`, roster/SIS sync, setup signals | EXISTS-WIRED | identity-svc, tenant-svc, admin-svc | `district-overview-read.ts:395` |
| Seat changes, renewal as re-provision, expiry reminders; expiry enforced at read time | EXISTS-WIRED | billing-svc | `seats.ts`, `expiryReminderService.ts` |
| First assignment / first completion telemetry sources | EXISTS-WIRED (not aggregated per school) | learning-svc tables | `learning.ts:604`, `learning.ts:40` |
| Admin operation receipts (`runAdminOperation`: mutation + audit + receipt + outbox) | EXISTS-WIRED | admin-svc | `services/admin-svc/src/lib/operations.ts` |
| `pilot_programs` (named district initiatives, static enrolled count) | EXISTS-UNWIRED | admin-svc read only | `pilots.ts:15` |
| Deployment record (contacts, scope, objectives, milestones, review schedule), observed-vs-attested milestones, deduplicated tasks, pilot review outcomes, renewal/expiry preview | ABSENT | **add** in admin-svc platform namespace + billing-svc entitlement preview | — |
| First-login timestamp (only `last_login_at`) | PARTIAL | identity-svc | `users.ts:34` |

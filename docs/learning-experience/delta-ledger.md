# Complete Learning Experience — current-state / delta ledger

Source: *AIVO Complete Learning Experience E2E Master Prompt* (19 Oct 2026),
§3. Discovery ran on 20 Oct 2026 against:

| Ref | SHA | Meaning |
|---|---|---|
| `origin/main` | `04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe` | Same SHA the prompt's prior review used; nothing merged since. |
| Integration base | `da835226b0c25208b70734cdc5883ca034ed8d0f` | Tip of the dependency stack, fast-forwarded into `claude/confident-turing-aa7rbp`: [#244](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/244) (mobile pedagogy alias) → [#249](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/249) (Claude adaptive-teaching backend + Devin F/F2) → [#250](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/250) (Codex N1–N6 backend) → [#251](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/251) (Devin N1–N4 frontend). All four are still open; this work therefore lands on top of them and must merge after them. |

Prior-pack work this builds on (dependencies, not re-implemented):
Child-Profile Adaptive Teaching (adaptive action policy, `exposedItemIds`
ledger, concept intake, objective-bound plans), Platform-Promise follow-up
PF01–PF06 (bound evidence, mastery summary v2, outcome lifecycle), Next-Stage
N1–N6 (response interpretation, speech-capture policy, day workload
`day-workload/v1`, notification delivery `notification-delivery/v1`, data
lifecycle N5, shared capacity N6), Product Success F1–F7 (correction/recall,
continuity, content sufficiency, outcome measurement, support cases, service
cost, school deployments).

Classification vocabulary: **verified existing** · **partial** · **absent in
inspected scope** · **in-flight dependency** · **unverified**. Absence claims
come from tracing source, routes and both clients, not from a text search
alone.

## E1 — Help me help my child

| Requirement | Current behaviour (evidence) | Class | Owner | Change | Acceptance |
|---|---|---|---|---|---|
| Parent joins the child's live lesson | `POST /api/tutor/session/:id/co-learn` (`services/tutor-svc/src/routes/chat.ts:861-911`) sets `session_type="co-learning"` and `brain_context.coLearning`; nothing reads it; no client calls it. | partial (defective) | tutor-svc → **learning-svc** | Canonical co-learning bound to the learner's `lesson_sessions` row (the state the adult must see). Legacy route kept for compatibility but fixed. | A01, A03 |
| Joining adult bound to caller | Body `parentId` trusted, never compared with `auth.sub` (chat.ts:866-867). | **defect** | tutor-svc | Adult = verified caller; body spoof → 403; learner → 403. | A03 |
| Agent lesson preserved | Activation overwrites `session_type`, which breaks agent-lesson turn/orchestrator/review (`agentSession.ts:989`, `orchestrator.ts:774`). | **defect** | tutor-svc | Never overwrite `agent_lesson`. | A03 regression |
| Explicit short-lived pairing | Focus device pairing (`apps/web/src/server/services/focus/pairing.ts`, 10-min single-use hashed codes) links a device to a learner, not an adult to a session. | absent (pattern reusable) | learning-svc | `co_learning_sessions` invite: 8 chars, sha256 at rest, 10-min TTL, single use, attempt cap, relationship-checked join. | A03 |
| Visible co-learning, no invisible observation | Adult release screen ends the learner session (`apps/web/src/app/learner/exit/page.tsx`). | absent | learning-svc + clients | Adult-initiated join needs learner acceptance; learner view always shows who is helping. | A03/A05 |
| Adult-only cues | `whyThis.adultExplanation` (tutor plan), policy `adultExplanation` (adaptive action), prose facilitator lines — none live or structured. | partial | learning-svc | Coach view derived from the served step, answer-bearing fields flagged, adult tokens only. | A04 |
| Answer exposure → fresh check | Learner-side only: `adaptive.exposedItemIds` + `answer_exposed_by_support` (`packages/lesson-shell/src/adaptive-insertion.ts:94`, `lesson-shell.ts:2768`). | verified existing (learner side) | learning-svc | Answer route also consults co-learning item effects; adult-assisted/exposed/unconfirmed items and answers during active coaching are guided practice (`adult_co_learning`). | A04, A09 |
| Low-effort adult observations/help | `/outcome` `adultObservations` result-only; CAREGIVER/THERAPIST excluded (`learningPlan.ts:1062-1069`); no "help given". | partial | learning-svc | Closed help vocabulary + observations, separate from validated evidence. | A04 |
| Human support request | F5 cases exist; only `main-brain-monitor` opens them; learning-svc is an allowed signal caller (`recommendation-svc/src/routes/support-cases.ts:44`). | partial | recommendation-svc (F5) | Co-learning `request_human_support` opens a signal; honest unavailable state on failure. | A05 |
| Debrief + offscreen follow-up | Lesson summary + AI parent note exist; no co-learning debrief; DAPE library has partner cues. | partial | learning-svc | `co-learning-debrief/v1` + optional follow-up from a template registry marked `draft_pending_review`. | A01 |

## E2 — Project workspace and learner portfolio

| Requirement | Current behaviour (evidence) | Class | Owner | Change | Acceptance |
|---|---|---|---|---|---|
| Durable multi-session project | Muse "portfolio" is prose only (`services/tutor-svc/src/modes/creativeArtsTutor.ts:5`, `muse.pedagogy.ts:46-48,1259`); repo audit marks portfolio absent. | absent | **learning-svc** (owner of learner work + N5 lifecycle) | `learner_projects` + milestones. | A01, A02 |
| Editable artifact + revisions | Scratch pad: stroke ledger + one snapshot; `submitted` blocks edits (`learning-svc/src/routes/scratch-pad.ts:375-377`). | partial | learning-svc | Revision identity with base revision on every write. | A07 |
| Two-device conflicts | Scratch pad drops a second device's same-`seq` edits as `duplicate:true` (`scratch-pad-store.ts:247-276`, every cursor starts at 1). | **defect (scratch pad, out of scope to rewrite)** | learning-svc | New artifacts preserve both versions as `conflicted` until reconciled. Scratch-pad defect recorded for its owner. | A07 |
| Private media | No learner photo/audio pipeline; scratch storage allows json/svg/pdf only, no delete/scan. | absent | learning-svc | Opaque keys committed before I/O, magic-byte + sha256 + size validation, private no-store reads, deletion queue. | A08, A20 |
| Tutor help on the same revision | Muse critique refuses images; suggestions never persisted. | absent | learning-svc | Tutor context endpoint + revision-pinned feedback/suggestions; only the learner accepts. | A06 |
| Authorship provenance | Pattern only (web IEP `createdByKind` + `aiMeta`). | absent | learning-svc | Per-revision `provenance.contributions`. | A09 |
| Evidence only via reviewed rubric | — | absent | learning-svc (qualification) → mastery-svc (intake) | `qualifyArtifactEvidence`; rubric reviews store a class and `pending_canonical_intake`, never mastery. | A09 |
| Portfolio + pinned shares | `learner_milestones.shared` has no writer; grants exist but not wired to work; scratch pad uses tenant-role access. | absent | learning-svc | Learner-curated entries, previewed shares pinned to a revision, revocation, short-lived media links, export. | A08 |
| One workload path | Day allocator merges by id (`civil-day.ts:91-107`); no project items. | hook verified | family-svc read model + web composer | `project-milestone:<p>:<m>` items in `learner-day-context/v1` → composer. | A19 |

## E3 — Teacher prepare, teach and review

| Requirement | Current behaviour (evidence) | Class | Owner | Change | Acceptance |
|---|---|---|---|---|---|
| Multi-class scope | `classrooms` one `teacher_id`; only `assignable-learners` lists classes; TeacherHomeV2 states no multi-class read. | partial | learning-svc | `GET /api/learning/teacher/classes`. | A10 |
| Co-teacher authority | Only in admin console jsonb `admin_classrooms.co_teacher_ids` (string ids not referencing `classrooms`); no resolver reads it. | absent | learning-svc (+ admin-svc follow-up) | `classroom_co_teachers` written under school-admin scope; class authority resolver. | A10 |
| Server-side class authority | learning-svc `requireLearnerAccess` is tenant-only (`lib/tenant.ts:180-229`); assignment create stores any `learnerIds` (`assignments.ts:103`). | **defect** | learning-svc | Roster-checked assignment create; class authority on every command. | A10 |
| Assignment version integrity | PATCH bumps version and inserts the version row in two statements, no CAS (`assignments.ts:208-246`). | **defect** | learning-svc | One transaction + optional `expectedVersion`. | A10 |
| Temporary groups | — | absent | learning-svc | Objective-specific, reversible, neutral names. | A11 |
| Live session + ordered commands | Learner self-pause only; device MDM queue has no lesson scope. | absent | learning-svc | Session-scoped, sequenced, expiring commands; one live session per class; auto-end horizon. | A11 |
| Help requests to the teacher | `/api/family/notify` reaches parents only. | absent | learning-svc | `classroom_help_requests`. | A12 |
| Signals with freshness | Roster attention flags; web-local queue. | partial | learning-svc | Distinct signal kinds with freshness. | A12 |
| Review → next action via existing owners | No class-level review. | absent | learning-svc | Review read model; approvals go to `POST /api/learning/assignments`. | A01 |

## E4 — Download for later

| Requirement | Current behaviour (evidence) | Class | Owner | Change | Acceptance |
|---|---|---|---|---|---|
| Approved package catalog + manifest | Lesson cache is a 50-entry SecureStore list written but never read (`apps/mobile/src/screens/TutorStage.tsx:317-323`; SecureStore ~2 KB/value). | absent | learning-svc | `offline_packages` + assets with sha256/size; readiness gate in SQL. | A13 |
| Authorization + bounded validity | Device-clock TTL only; no grant. | absent | learning-svc | Device grants, Ed25519-signed manifest, monotonic offline window, rollback detection. | A15 |
| Recall on reconnection | Revalidation covers queued completions only; denylist (`corrections/quarantine.ts:102-107`). | partial | learning-svc (F1) | Contact/reconcile re-check grant, recall, quarantine, relationship. | A15 |
| Idempotent replay with version checks | Verified for answers/completion/explainer/scratch; Idempotency-Key header ignored. | verified existing (partial) | learning-svc | Per-op ledger with digests. | A14 |
| Evidence pending until server validation | Verified: scoring server-only. | verified existing | learning-svc | Grants bound to a server-served session; existing completion validator re-grades. | A14 |
| Account isolation | Mobile logout verified; learner switch clears nothing; web localStorage queues not account-scoped. | partial | clients (Devin) + learning-svc | Grants bound to account + device hash; server refuses cross-account access. Client purge gaps are frontend work. | A16 |

## E5 — My learning, my voice

| Requirement | Current behaviour (evidence) | Class | Owner | Change | Acceptance |
|---|---|---|---|---|---|
| Learner-owned goals | All goal tables adult-written; `personal_goal` recognition kind has no producer. | absent | **family-svc** (API) + learning-svc (lifecycle) | `learner_voice_goals` with authorized objective refs and workload fit; legacy `learner_goals` remains separate. | A17 |
| Optional reflections | Reflect step stores chip text; exit ticket → `learnerVoice`. | partial | family-svc | `learner_reflections`, skip first-class, never evidence. | A17 |
| Support card + previewed shares | Preferences and accommodation requests exist (closed keys, parent decides). | partial | family-svc | Revisioned card, pinned audience shares, acknowledgement. | A17 |
| Conflicts routed to adult review | Accommodation requests → parent; no learner route to IEP/role tasks; workload conflict display-only. | partial | family-svc → existing owners | Review items routed to `accommodation_change_requests` / `notification_tasks`. | A18 |

## Defects found in existing owners (fixed in this change)

1. tutor-svc co-learn route trusts a body `parentId` and breaks agent lessons.
2. learning-svc assignment create accepts arbitrary `learnerIds`; PATCH can race (non-transactional version bump).

## Defects found and recorded for their owners (not fixed here)

1. Scratch pad: a second device's edits at a colliding `seq` are dropped as duplicates (`packages/scratch-pad/src/autosave.ts:29-31`, `scratch-pad-store.ts:247-298`). E2 artifacts do not use this path.
2. Web offline: `aivo.lesson-shell.event-outbox.v1` and the pending-attempt store are not account-scoped or purged on sign-out; mobile learner switch clears nothing (frontend, Devin).
3. A fresh `prepare` response carries no `contentVersion`, so a completion queued after it skips F1 revalidation (`docs/product-success/frontend/route-persona-inventory.md:51-54`).

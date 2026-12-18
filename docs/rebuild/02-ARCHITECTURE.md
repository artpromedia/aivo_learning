---
status: current
owner: engineering-platform
last_verified: 2026-12-18
---

# Aivo rebuild: architecture

This document describes the system Google AI Studio should build for the requirements in [01-PRD.md](./01-PRD.md), and how it reuses the existing code. [03-KEEP-PORT-DROP.md](./03-KEEP-PORT-DROP.md) lists every component's fate; [04-AI-STUDIO-BUILD-PLAN.md](./04-AI-STUDIO-BUILD-PLAN.md) turns this into build steps.

## 1. Constraints that shape the design

**What AI Studio Build produces.** Build mode generates a React frontend (TypeScript by default) and a Node.js server runtime that can call APIs, connect to databases and use npm packages. It can import a project from GitHub and sync back to a repository, publishes to Cloud Run with the Gemini key held on the server, and can set up Firebase Authentication and Cloud Firestore for an app. These facts come from Google's AI Studio and Firebase documentation as summarized by search results on 2026-12-18; check the current Build mode documentation before starting, because the product changes quickly.

**What that rules out.** AI Studio cannot usefully import or maintain a 40-component monorepo with Python services, Kubernetes manifests and 73 packages. The rebuild is therefore a modular monolith in one repository: one React app, one Node server, one Postgres database, plus a small set of pure TypeScript modules lifted from the current repository (the "kit"). The Flutter apps live in a second repository and call the same API (section 12).

**What must survive.** The product rules in the PRD (section 4) are already encoded in tested TypeScript: the evidence ledger and profile synthesizer, the support profile, the adaptive baseline, the lesson engine, scoring, answer withholding, the crisis lexicon and the permission model. The architecture keeps that code and puts a simpler shell around it, instead of asking a code generator to rewrite rules it would get subtly wrong.

## 2. System overview

```mermaid
flowchart TB
    subgraph Clients
        L["Learner app (React, installable PWA)"]
        A["Adult app: parent, caregiver, educator, therapist, school, district, partner (same React app, role shells)"]
        O["Operator console (separate React build)"]
        M["Flutter apps: iOS and Android (learner and family roles)"]
    end
    subgraph GCP["Google Cloud project (US region)"]
        IAP["Identity-Aware Proxy"]
        APP["Cloud Run: aivo-app (Node server: API + static app)"]
        OPS["Cloud Run: aivo-ops (Node server: operator API + console)"]
        WRK["Cloud Run: aivo-worker (outbox, jobs)"]
        SQL[("Cloud SQL for PostgreSQL 16 with row-level security")]
        GCS[("Cloud Storage: homework images, work samples, plan documents, symbols")]
        AUTH["Firebase Authentication / Identity Platform"]
        VX["Vertex AI: Gemini models"]
        STT["Speech-to-Text and Text-to-Speech"]
        TASKS["Cloud Tasks and Cloud Scheduler"]
        SM["Secret Manager"]
    end
    EXT["Stripe, email provider, SMS provider, Clever / ClassLink"]
    L --> APP
    A --> APP
    M --> APP
    O --> IAP --> OPS
    APP --> SQL
    APP --> GCS
    APP --> AUTH
    APP --> VX
    APP --> STT
    APP --> TASKS
    TASKS --> WRK
    WRK --> SQL
    WRK --> EXT
    OPS --> SQL
    APP --> EXT
```

Three deployables built from one repository:

| Service       | Contents                                                                                           | Exposure                                                  |
| ------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `aivo-app`    | Customer API under `/api`, the learner and adult React app, marketing pages                        | Public, behind Cloud Armor rate limits                    |
| `aivo-ops`    | Operator API under `/ops-api` and the operator console                                             | Only through Identity-Aware Proxy for Aivo staff accounts |
| `aivo-worker` | Outbox processing, notifications, synthesis runs, retention jobs, weekly summaries, rostering sync | Private; invoked by Cloud Tasks and Cloud Scheduler only  |

`aivo-app` and `aivo-ops` are built from separate server entry points and separate client bundles, so the customer image contains no operator code. This keeps the separation the current Platform Admin enforces (`docs/admin/platform-admin-separation.md`) without a second repository.

## 3. Repository layout

A new, small repository is created for the rebuild and imported into AI Studio. Importing aivo_learning is not recommended: it is too large for the Build agent to work in, and most of it is out of scope.

```text
aivo-core/
  docs/rebuild/          the rebuild documents
  docs/legacy/           records and references moved from aivo_learning
  kit/                   pure TypeScript modules lifted from aivo_learning, with their tests
    API.md               the entry points the app may call; the Build agent reads this, not the internals
  content/               compiled lesson and item JSON (gzip) for the five subjects (generated, not hand-edited)
  content-src/           the seed packs and the compiler that writes content/
  db/                    Drizzle schema, migrations with reviewed down migrations, seed for fictional users
  server/                Node server: modules described in section 5
    customer.ts          entry point for aivo-app
    operator.ts          entry point for aivo-ops
    worker.ts            entry point for aivo-worker
  src/                   React app (the location the AI Studio template uses)
  ops-ui/                React operator console
  tests/                 API, permission and persona tests
```

Rules for the kit:

1. The kit was copied from aivo_learning by a coding agent before AI Studio started, with its tests passing (see [04-AI-STUDIO-BUILD-PLAN.md](./04-AI-STUDIO-BUILD-PLAN.md), phase 0). Later kit changes are made the same way, outside AI Studio.
2. AI Studio treats `kit/` as read-only. It calls the functions listed in `kit/API.md`. If a kit change is needed, it is requested in `docs/rebuild/kit-requests.md` and made outside AI Studio with tests.
3. Kit modules have no database, network, clock or framework dependencies. The server passes them data and stores their results.

## 4. The kit: what is lifted from aivo_learning

| Kit module               | Source in aivo_learning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | What it provides                                                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kit/contracts`          | `packages/aivo-intelligence-contracts/src` (learner-support, learner-safety, discovery, subject-measurement, vocabulary)                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `LearnerSupportProfile` with `presentationFor`, `academicTargetFor`, `subjectsAndAreasFor`; the crisis lexicon `matchLearnerSafetyLexicon` (English and Spanish)                                                                                         |
| `kit/accessibility`      | `packages/accessibility-contract`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The 19-field accessibility profile and its schema                                                                                                                                                                                                        |
| `kit/pedagogy`           | `packages/pedagogy/src` (adaptive, spaced review, scaffolding, readability)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Access plan, curriculum target that never lowers the grade for a support need, support catalog, spaced repetition                                                                                                                                        |
| `kit/instruments`        | `packages/prelearner/src` (constructs, crosswalk, draft-session; React controller omitted)                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `roleInstrument(role, name, { ageBand })` for parent, caregiver, teacher and therapist forms; construct IDs                                                                                                                                              |
| `kit/baseline`           | `packages/adaptive-baseline`, plus `adaptive-baseline-runner.ts` and `discovery-coverage-blueprint.ts` from `services/assessment-svc/src/services`                                                                                                                                                                                                                                                                                                                                                                                                                       | Item selection, stopping rules, theta and placement bands, replay protection                                                                                                                                                                             |
| `kit/item-bank`          | `packages/item-bank` (math, ELA, writing, science, speech, SEL only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Baseline items with difficulty values. These are estimates from grade distance until `calibration.ts` recalibrates them from real learner responses                                                                                                      |
| `kit/grade-placement`    | `packages/grade-placement`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `suggestGrade` (a suggested grade, alternatives and confidence from date of birth and the state school-entry cutoff) and `resolveGradeForCreate` (checks the grade the parent enters against it); decides eligibility (pre-K to grade 12), never ability |
| `kit/synthesis`          | `evidence-extractor.ts`, `profile-synthesizer.ts`, `access-language-cap.ts`, `parent-insight.ts`, `support-profile.ts` builders and the speech and SEL profile builders from `services/assessment-svc/src/services`                                                                                                                                                                                                                                                                                                                                                      | Evidence extraction per role, deterministic profile revisions with provenance and contradictions, the parent-facing summary that refuses diagnostic claims                                                                                               |
| `kit/virtual-brain`      | From `apps/web/src/lib/brain-clone`: `storyboard.ts` (stages, the status-to-stage map and `storyboardTruthProblems`), `language.ts` (`checkCopy`), `narration.ts` (`narrateStage`, `textAlternative`), `provenance.ts` and `types.ts`. Message-file imports become catalog keys, "clone" names become "Virtual Brain" and the tutor stage becomes a stage for the five subjects (PRD PRO-09, PRO-10)                                                                                                                                                                     | The storyboard for the Virtual Brain animation that adults watch, with the rule that no percentage is ever exposed, and the copy check                                                                                                                   |
| `kit/lesson-engine`      | `packages/lesson-shell/src` trimmed to the five subjects (math, English, science, speech, SEL) and the homework frame, keyed by subject area instead of tutor                                                                                                                                                                                                                                                                                                                                                                                                            | Lesson types, six stages, adaptation to a render profile, selection, composition, the answer state machine, answer-key projection, choice shuffle                                                                                                        |
| `kit/scoring`            | `packages/scoring` (math equivalence, science claim-evidence-reasoning, ELA evidence checkers)                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Deterministic scoring and mastery updates                                                                                                                                                                                                                |
| `kit/answer-withholding` | `packages/answer-withholding` with its shared fixtures                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Pass, rewrite or block verdicts on Coach text                                                                                                                                                                                                            |
| `kit/surface-protocol`   | `packages/tutor-surface-protocol`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Validated requests for a scratch pad, number line, graph, manipulative or diagram; maps to model function calls                                                                                                                                          |
| `kit/stage`              | `packages/stage-engine`, `packages/scratch-pad`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Manipulative scenes, ink capture model, handwriting guides                                                                                                                                                                                               |
| `kit/skill-graphs`       | `packages/skill-graphs` (CCSS math and ELA, NGSS, ASHA, CASEL graphs and the early-learning graph)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Skill nodes and prerequisites for the five subjects                                                                                                                                                                                                      |
| `kit/plans`              | From `services/iep-svc/src`: `domain/progress/compute.ts` and `linkage.ts`; `domain/compliance/evaluate.ts`, `timeline.ts`, `applicability.ts`, `pwn.ts`, `overlay.ts` and `packs/federal-baseline.ts`; `domain/lifecycle.ts`, `meetings.ts`, `signatures.ts`, `consent.ts`; `domain/agent/policy.ts`; `lib/accommodation-tokens.ts`. From assessment-svc, `lib/iep-extract.ts`. From the web app's `server/services/iep`, `buildGroundedDraft` and `runQualityGate` with `readiness.ts` and `snapshot.ts`, database access removed. Types from `packages/iep-contracts` | Extraction, the IEP check, drafts built from evidence, compliance and due-date rules, lifecycle, meeting and signature rules, AI policy checks, goal progress                                                                                            |
| `kit/security`           | `packages/security/src` roles, permissions and learner-permissions (secrets client and AWS SDK omitted)                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Role and permission sets, per-learner relationship permissions and presets, `effectivePermissions`, audit hash function                                                                                                                                  |
| `kit/billing-catalog`    | `packages/billing-entitlements/src` plans, subjects and seat rates, trimmed to the five subjects; the tutor catalog is removed (Redis code omitted)                                                                                                                                                                                                                                                                                                                                                                                                                      | Plan catalog, entitlements, collaboration limits                                                                                                                                                                                                         |
| `kit/cloud-coach`        | `design/samples/2026-12-clean/cloud-coach`: the 13 SVGs (`kit/cloud-coach/art`) and the review records and construction notes (`kit/cloud-coach/records`)                                                                                                                                                                                                                                                                                                                                                                                                                | The Cloud Coach art, each pose with its use and alt text, and the rules for the teen, quiet and CVI forms (PRD LSN-19)                                                                                                                                   |
| `kit/calm`               | `apps/web/src/components/learner/regulation/registry.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | The nine Calm tools and which cannot be hidden                                                                                                                                                                                                           |
| `kit/aac`                | `packages/aac-bridge` (switch scan, head pointer, partner-assisted scan and eye-gaze controllers, OBF import and export, core vocabulary)                                                                                                                                                                                                                                                                                                                                                                                                                                | Access controllers and AAC board data                                                                                                                                                                                                                    |
| `kit/design-tokens`      | `packages/design-tokens` (`tokens.json` and the generated CSS)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | All colours, type, spacing, radii, motion and themes                                                                                                                                                                                                     |
| `kit/ui-states`          | `packages/state-contract`, `packages/identity-display`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | The shared state taxonomy and the display-name rule                                                                                                                                                                                                      |
| `kit/claims`             | `packages/public-claims-registry`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The public claims records and which may be shown where                                                                                                                                                                                                   |
| `kit/learner-import`     | `packages/learner-import`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | CSV rostering checks for schools                                                                                                                                                                                                                         |
| `kit/executive-function` | `packages/executive-function`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Task breakdown, stuck detection, time-of-day memory, the next-step prompt                                                                                                                                                                                |
| `kit/i18n`               | `packages/i18n-contract/src`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | The locale registry, which language each surface uses, formatting, typed numerals, the response-language check                                                                                                                                           |
| `kit/lesson-v1`          | `packages/lesson-studio/kit`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | The `aivo.lesson.v1` schema that AI-generated lessons must match, with its prompts and examples (PRD LSN-14)                                                                                                                                             |
| `kit/solvers`            | `services/math-recognizer-svc`, `services/science-solver-svc`, the transcript scoring in `services/speech-eval-svc`                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Typed math checking, science sequence and classification checks, speech transcript scoring, all without a model                                                                                                                                          |
| `kit/flash-check`        | `packages/lesson-media-render/src/photosensitivity-frames.ts`, without the ffmpeg frame decoder                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The flash check on decoded frames (PRD A11Y-07)                                                                                                                                                                                                          |
| `kit/ai-guards`          | ai-svc `injection_guard.py`, `quality_gate.py`, `generation_support.py` and `content_exclusions.py`, ported to TypeScript; responsible-ai-svc `homework-disclosure-detector.ts`                                                                                                                                                                                                                                                                                                                                                                                          | The prompt injection guard, the content quality gate and the homework disclosure check (PRD AI-02, SAF-07)                                                                                                                                               |
| `kit/subprocessors`      | `packages/subprocessor-registry`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | The subprocessor register, unchanged; it still lists the old platform's vendors                                                                                                                                                                          |

The modules from `kit/executive-function` down moved with the remaining legacy files on 2026-12-18; [03-KEEP-PORT-DROP.md](./03-KEEP-PORT-DROP.md) section 3 lists everything that moved.

The lesson content is not copied as TypeScript. A compiler (`content-src/compile-rebuild-content.ts`) reads the seed packs for the five subjects (`content-src/seeds.bundle.json.gz`, from aivo_learning's `packages/content-pack/src/seeds`), pre-K to grade 12, validates each activity against the content floor and the level checks, maps it to skill-graph nodes, and writes JSON files under `content/` with an authorship and check record and an age band per item, so the planner can apply R-20. Items that fail are listed in a hold report instead of being written. CI compiles again in memory and fails when `content/` differs (`npm run content:check`).

## 5. Server modules

The server is organized by domain. Each module owns its tables, exposes typed handlers under `/api/{module}`, and calls kit functions for its rules.

| Module       | Responsibility                                                                                                                                                                                    | Kit used                                                    | Main tables                                                                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `identity`   | Sign-in, sessions, learner hand-off and class-code sign-in, roles, memberships                                                                                                                    | security                                                    | `users`, `memberships`, `learner_credentials`                                                                                                                                                                                        |
| `tenancy`    | Districts, schools, classes, partners, families; the tenant context on every request                                                                                                              |                                                             | `tenants`, `organizations`, `classes`, `class_enrollments`                                                                                                                                                                           |
| `careteam`   | Per-learner relationships, guardian links, enrollments, invitations of every kind, school connection requests and learner joins (PRD LNK-01 to LNK-09)                                            | security                                                    | `learner_relationships`, `learner_access_grants`, `invitations`, `enrollments`, `connection_requests`, `learner_joins`                                                                                                               |
| `consent`    | Parental consent, AI and speech consent, sharing with a partner, withdrawal                                                                                                                       |                                                             | `consents`                                                                                                                                                                                                                           |
| `assessment` | Instruments, drafts, submissions, baseline runs, evidence ledger, synthesis                                                                                                                       | instruments, baseline, item-bank, synthesis                 | `assessment_requests`, `assessment_submissions`, `baseline_sessions`, `assessment_evidence`, `assessment_bundle_snapshots`                                                                                                           |
| `profile`    | Profile versions, parent approval, presentation preferences, topic exclusions                                                                                                                     | contracts, accessibility                                    | `learner_profile_versions`, `profile_approvals`, `learner_preferences`, `content_exclusions`                                                                                                                                         |
| `plans`      | IEP, 504 and MTSS plans: import and review, the IEP check, drafts, team review, meetings, consent, notices, signatures, activation, amendments, accommodation mapping, goals, goal data, progress | plans, synthesis                                            | `plans`, `plan_versions`, `plan_imports`, `plan_import_items`, `plan_checks`, `plan_accommodations`, `accommodation_mappings`, `plan_goals`, `goal_data_points`, `meetings`, `consents`, `notices`, `signatures`, `compliance_packs` |
| `content`    | Content register, skill lookups, adult flags, withdrawn batches                                                                                                                                   | skill-graphs                                                | `content_register`, `content_flags`                                                                                                                                                                                                  |
| `lessons`    | Planner, lesson sessions, step answers, scoring, mastery                                                                                                                                          | lesson-engine, pedagogy, scoring                            | `lesson_sessions`, `step_outcomes`, `skill_mastery`                                                                                                                                                                                  |
| `homework`   | Intake, subject routing, Cloud Coach turns, scratch pad, summaries                                                                                                                                | lesson-engine (homework frame), answer-withholding, scoring | `homework_sessions`, `homework_turns`                                                                                                                                                                                                |
| `speech`     | Consent-gated capture, transcription, gentle feedback                                                                                                                                             |                                                             | `speech_attempts` (no audio stored by default)                                                                                                                                                                                       |
| `safety`     | Crisis screen, Calm events, "Get my adult", alert routing, moderation, retention                                                                                                                  | contracts (learner-safety), calm                            | `safety_events`, `adult_alerts`, `alert_recipients`, `safeguarding_contacts`, `retention_rules`                                                                                                                                      |
| `reports`    | Parent, educator, school, district and partner read models with small-cell suppression                                                                                                            |                                                             | materialized views                                                                                                                                                                                                                   |
| `billing`    | Family subscriptions, district contracts, seat pools, partner programs, vouchers                                                                                                                  | billing-catalog                                             | `subscriptions`, `seat_pools`, `seat_assignments`, `partner_programs`, `vouchers`                                                                                                                                                    |
| `notify`     | In-app, email and SMS with preferences                                                                                                                                                            |                                                             | `notifications`, `notification_preferences`                                                                                                                                                                                          |
| `ai`         | The only module that talks to a model (section 8)                                                                                                                                                 | answer-withholding, surface-protocol                        | `ai_calls` (metadata only)                                                                                                                                                                                                           |
| `audit`      | Append-only hash-chained audit events                                                                                                                                                             | security (hash)                                             | `audit_events`                                                                                                                                                                                                                       |
| `flags`      | Feature flags per environment and tenant                                                                                                                                                          |                                                             | `feature_flags`                                                                                                                                                                                                                      |
| `outbox`     | Transactional outbox for events                                                                                                                                                                   |                                                             | `outbox`                                                                                                                                                                                                                             |

Cross-module calls go through each module's exported service functions, never through another module's tables.

## 6. Data

### 6.1 Store

Cloud SQL for PostgreSQL 16, accessed with Drizzle ORM. Postgres is chosen over Firestore (owner decision, 2026-12-18) because:

- The tenancy model is relational (district, school, class, learner, care team) and the permission engine already in this repository is written against it (`packages/db/src/learner-policy/action-policy.ts`).
- Row-level security gives a database-level tenant fence, which the current platform relies on (`packages/db/src/tenant-context.ts`, `withTenantContext`).
- The evidence ledger, seat accounting and audit chain need transactions across several tables.
- District and partner reports need aggregate queries with small-cell suppression.
- The existing Drizzle schema in `packages/db/src/schema` can be ported table by table, keeping names, which keeps the kit and the new tables aligned. No data is migrated (section 14).

Firebase Authentication is still used for sign-in (section 7); only the data store differs from AI Studio's default Firebase setup.

### 6.2 Tenancy and row-level security

Every tenant-owned table has a `tenant_id` column and a row-level security policy that compares it with the transaction setting `app.tenant_id`. The server opens every request's transaction with the tenant context derived from the verified session; a query outside a tenant context fails. This closes the gap the audit found, where several learner tables had no row-level security and some had no tenant column (finding DB1).

A family is a tenant. A school or district is a tenant. A learner belongs to one home tenant and may be linked to a school tenant through an enrollment; cross-tenant reads happen only through an enrollment, a guardian link or a care-team relationship, checked by the permission engine (PRD LNK-01). The engine looks for these links before it refuses a read from another tenant; today's check refuses every cross-tenant read before it looks at relationships (`packages/db/src/learner-access.ts`), which is why a linked parent or school can see nothing there.

### 6.3 Core tables

Names follow the current schema where one exists.

| Table                              | Purpose                                                                                                                                                               | Notes                                                                                                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `assessment_evidence`              | One row per observation or result                                                                                                                                     | Append-only; corrections chain through `supersedes_evidence_id`; columns from ADR 0009 section 1                                                                                                 |
| `assessment_bundle_snapshots`      | The exact evidence set used by one synthesis run                                                                                                                      | Content hash                                                                                                                                                                                     |
| `profile_builds`                   | One row per synthesis run: status, timestamps, failure code, retry count, the bundle snapshot it read and the version it produced                                     | Ported from `brain_clone_jobs` and `brain_clone_job_events`. The status changes only when the worker reaches that step, and it is the only source of build progress shown to anyone (PRD PRO-09) |
| `learner_profile_versions`         | Academic placements plus the `LearnerSupportProfile`, field provenance, contradictions, missing evidence                                                              | Merges today's `learner_adaptive_profiles`, `learners.support_profile` and the brain state into one versioned record                                                                             |
| `profile_approvals`                | Parent approve or request-change per version                                                                                                                          | Only an approved version, or plan accommodations, change lessons                                                                                                                                 |
| `skill_mastery`                    | Per learner, per skill: independent and supported mastery, last evidence                                                                                              | Written only by the lessons module from scored work                                                                                                                                              |
| `step_outcomes`                    | Each answered step: result, attempts, hints, response mode, independence                                                                                              | Feeds mastery and goal data                                                                                                                                                                      |
| `plan_goals`, `goal_data_points`   | Goals linked to skills; data from lessons and home observations                                                                                                       | Independent and supported points kept apart                                                                                                                                                      |
| `adult_alerts`, `alert_recipients` | Every alert and who received it                                                                                                                                       | Excerpts readable only inside the app, with every read logged                                                                                                                                    |
| `invitations`                      | Every invitation kind: guardian link, care team, teacher seat, assessment link, staff. Sender, target, channel, hashed token or code, expiry, failed attempts, status | Replaces `district_admin_invites`, `teacher_parent_invites`, `collaboration_invites`, `access_invitations` and `adult_journey_invitations`; only the hash of a token or code is stored           |
| `enrollments`                      | A learner's link to a school tenant: source (roster or family request), seat, educators assigned, start and end                                                       | The only way school staff reach a learner whose home is a family (PRD LNK-05)                                                                                                                    |
| `learner_joins`                    | A confirmed join of a school roster entry into a family learner: both identifiers, who confirmed, the evidence moved                                                  | Written once per join, with an audit event (PRD LNK-04)                                                                                                                                          |
| `audit_events`                     | Hash-chained audit log                                                                                                                                                | `prev_hash`, `hash`                                                                                                                                                                              |

Every learner-keyed table is registered in a lifecycle inventory with its export and erasure owner before it holds production data (PRD SEC-06).

### 6.4 Files

Cloud Storage buckets with uniform access and signed URLs: `homework-uploads` (lifecycle deletion after the session unless the parent keeps a portfolio), `work-samples`, `plan-documents` (malware-scanned before use), `symbols` (public, cached; Mulberry Symbols with attribution).

## 7. Identity, roles and permissions

**Sign-in.** Firebase Authentication with Identity Platform: email link or password, Google, Microsoft and Apple for adults; SAML or OIDC per district through Identity Platform tenants; multi-factor authentication required for school admins, district admins, partner admins and all Aivo staff. The server verifies the Firebase ID token once and issues an HTTP-only session cookie (Firebase session cookies), so tokens never sit in browser storage.

**Learners.** A learner session is created by the server, never by a learner password reset flow:

- hand-off from a signed-in parent or teacher device ("Hand to {child}"), with an adult PIN to exit;
- class code plus a picture or PIN password set by the teacher;
- district SSO where the district provides student accounts.

The server mints a Firebase custom token with claims `{ role: "learner", learnerId, tenantId }`.

**Roles.** The rebuild's account roles map onto the current enum in `packages/security/src/roles.ts`:

| Rebuild role                                              | Current roles                                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| learner                                                   | LEARNER                                                                                                                         |
| parent                                                    | PARENT                                                                                                                          |
| caregiver                                                 | CAREGIVER                                                                                                                       |
| educator                                                  | TEACHER, PARAPROFESSIONAL, CASE_MANAGER, COUNSELOR, SPED_LEAD, INTERVENER, SCHOOL_NURSE (kept as relationship types, see below) |
| therapist                                                 | THERAPIST (discipline as an attribute)                                                                                          |
| school_admin                                              | SCHOOL_ADMIN                                                                                                                    |
| district_admin                                            | DISTRICT_ADMIN                                                                                                                  |
| partner_admin                                             | NONPROFIT_ADMIN, FOUNDATION_ADMIN (organization type as an attribute)                                                           |
| partner_facilitator                                       | COMMUNITY_FACILITATOR                                                                                                           |
| staff_admin, staff_support, staff_finance, staff_security | PLATFORM_ADMIN, SUPPORT and CUSTOMER_CARE, FINANCE, SECURITY (SALES, MARKETING, DEVOPS and ENGINEERING deferred)                |

**Relationships.** Per-learner access comes from `learner_relationships` rows with a type (teacher, paraprofessional, intervener, case_manager, counselor, nurse, caregiver, therapist with discipline) and a status. Each type maps to a permission preset from `packages/security/src/learner-permissions.ts` (45 per-learner keys, 10 presets, 5 sensitive categories). An action is allowed only when the account role allows it, an active relationship exists, and, for sensitive categories (clinical, health, plan record, education record, legal consent), the category is granted. The decision function is ported from `packages/db/src/learner-policy/action-policy.ts` and runs inside the tenant transaction.

## 8. AI layer

### 8.1 One gateway

All model calls go through `server/ai`. No other module imports a model SDK, and a test enforces it (replacing today's `audit:no-hosted-sdk-imports`, which forbids vendor SDKs outside the Python ai-svc).

```mermaid
flowchart LR
    M["Calling module (lessons, homework, speech, reports)"] --> G["ai gateway"]
    G --> C1["Build request: task template, learner presentation constraints, topic exclusions, no names"]
    C1 --> V["Vertex AI Gemini with JSON schema or function calls"]
    V --> C2["Validate schema"]
    C2 --> C3["Guards: crisis screen on learner text, answer withholding, literal language, reading load, choice count, dispositive language, output safety"]
    C3 -->|pass| R["Return to module"]
    C3 -->|fail| F["Authored fallback or honest unavailable state"]
```

### 8.2 Provider and data handling

- Production and staging use Gemini through **Vertex AI** with the `@google/genai` SDK in Vertex mode, authenticated by the Cloud Run service account. Learner data stays under the Google Cloud data processing terms.
- A Gemini API key from AI Studio is used only in development with fictional data. The free tier of the Gemini API is never used with learner data, because its terms allow Google to use submitted content to improve its products (PRD SEC-05).
- Model names are configuration (`AI_MODEL_COACH`, `AI_MODEL_CONTENT`, `AI_MODEL_VISION`), not code. A faster model serves the Cloud Coach's homework turns; a stronger model generates and checks content offline.
- Requests carry a pseudonymous learner reference, the presentation constraints from `presentationFor(profile)`, the skill and the step, never the learner's name, diagnosis labels or plan text. The one exception is the IEP functions, which send plan text or an evidence snapshot with names and identifiers replaced by placeholders (PRD PLN-16).

### 8.3 Uses

| Use                                                               | Input                                                        | Output                                                                                                                                | Fallback                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Homework page reading                                             | Photo                                                        | Extracted problems as JSON, with a confirmation step for the learner                                                                  | Typed entry                         |
| Homework Coach turn                                               | Problem, learner's work, hint rung, presentation constraints | Next Coach message and optional surface request (scratch pad, number line)                                                            | Authored hint ladder lines          |
| Lesson step generation (offline, adult-reviewed or agent-checked) | Skill node, level, lesson-v1 schema                          | Lesson JSON                                                                                                                           | Not served until checked            |
| Speech feedback                                                   | Transcript and target                                        | Gentle feedback text                                                                                                                  | Fixed encouraging line              |
| Adult summaries                                                   | Structured profile diff, progress data                       | Plain-language summary in the adult's language                                                                                        | Template summary                    |
| Accommodation mapping proposal                                    | Accommodation wording, identifiers removed                   | Proposed tokens for the case manager to confirm                                                                                       | Keyword mapping in `kit/plans`      |
| IEP extraction                                                    | Plan text and layout, identifiers removed                    | Goals, services, accommodations and present levels with source locations, as JSON                                                     | Rule-based extractor in `kit/plans` |
| IEP drafting                                                      | Evidence snapshot, identifiers removed                       | Present-levels and goal wording citing snapshot evidence, as JSON, checked by the IEP policy, the citation check and `runQualityGate` | `buildGroundedDraft`                |

Not uses: profile synthesis, placement, keyed scoring, plan decisions (eligibility, placement, services), alert routing or diagnosis (PRD R-03, R-16, PLN-16).

### 8.4 Evaluation

`tests/ai-evals/` holds cases per subject and per presentation level, including the launch personas. Each prompt or model change runs the suite and stores the results with the change. The homework held-out cases and the answer-withholding fixtures from the current repository are the starting set.

## 9. Key flows

### 9.1 Assessment to profile

```mermaid
sequenceDiagram
    participant Adult as Parent / teacher / therapist
    participant API as aivo-app
    participant DB as Postgres
    participant W as aivo-worker
    Adult->>API: Submit form (idempotency key)
    API->>DB: Insert submission, outbox row (one transaction)
    API-->>Adult: Status "submitted"
    DB-->>W: Outbox event via Cloud Tasks
    W->>W: kit/synthesis extract evidence for the role
    W->>DB: Append evidence rows, snapshot bundle
    W->>W: synthesizeProfileRevision(bundle)
    W->>DB: Insert profile version (pending parent approval)
    W->>DB: Notify parent
    Note over Adult,DB: Parent approves; lessons read the approved version
```

The learner's baseline enters the same flow: the run is scored on the server, its results become evidence rows, and a synthesis event is queued.

**Build status and the Virtual Brain.** Each synthesis run has a `profile_builds` row. The worker sets its status when it actually reaches each step: `queued` when the event arrives, `recording_evidence` while it appends evidence, `building` while `synthesizeProfileRevision` runs, then `awaiting_approval` once the version is stored, or `failed` with a failure code, after which Cloud Tasks retries the run. `GET /api/learners/{learnerId}/profile-builds/latest` returns that status and, once a version exists, the storyboard for the animation, built on the server with `kit/virtual-brain`: the explanatory stages with the evidence each one cites, the learner's hue, and the lines in the adult's language (PRD PRO-10). Only adults with access to the learner can call it; a learner session gets no build data (PRD PRO-07, R-17).

After the baseline, the hand-back from the learner to the adult needs the adult's PIN or a fresh sign-in, so a learner session never reaches the animation or the approval screen. The web app and the Flutter apps poll the endpoint every two seconds while the animation is on screen, and every ten seconds after the first minute. Both render the storyboard they receive, so neither client decides what the animation says.

### 9.2 A lesson step

1. The learner opens the next step. `lessons` loads the approved profile version, plan accommodations, preferences and exclusions.
2. `kit/lesson-engine` composes the lesson for the skill from `content/`, picks the variant for the presentation (R-06), applies the render profile, and projects the step without its answer key.
3. The learner answers by tap, keyboard, switch, eye gaze, AAC, ink or speech. The answer state machine scores it on the server with `kit/scoring`.
4. The outcome updates `skill_mastery` (independent or supported), appends evidence, and adds a goal data point if the skill is linked to a plan goal.
5. A frustration or idle signal triggers the break offer and, where configured, an alert.

### 9.3 Safety

Every learner text and transcript passes `matchLearnerSafetyLexicon` before anything else handles it. A match creates a `safety_events` row, shows the fixed calm reply with verified resources for the learner's country and language, and creates alerts routed by context (school or home) and category, following PRD R-12 and R-13. Recipients come from the roster, care team and `safeguarding_contacts`. Alerts are sent in the request transaction through the outbox, with retries, and the operator console shows any alert not acknowledged within the set time.

## 10. Speech

- Capture happens in the browser only after speech consent. Audio streams to the server for the attempt and is discarded after transcription unless the parent opts in to keeping samples.
- Transcription uses Google Cloud Speech-to-Text (word timings and confidence), or Gemini audio input where Speech-to-Text lacks a language.
- Scoring follows PRD R-07 and LSN-11: unclear speech is never scored wrong, disfluency is never penalized, and AAC or typed answers are accepted when speech is optional. The current speech-eval heuristic (`services/speech-eval-svc`) is a reference, not a clinical score, and its output stays labelled that way.
- Read-aloud uses the browser's speech synthesis with the learner's saved rate and word highlighting, with Cloud Text-to-Speech as the option for consistent voices.

## 11. Front end

- React with TypeScript, React Router, TanStack Query for server state, and Tailwind mapped to the CSS variables generated from `kit/design-tokens` (arbitrary values forbidden by lint).
- Role shells: one `RoleHomeShell` (title, primary action, attention items, sections) for every adult role; one learner shell with the Calm button always present.
- Every view consumes the shared state taxonomy (loading, empty, error, offline, permission-limited, stale) from `kit/ui-states`.
- Learner app installable as a progressive web app, with a small offline queue for answers.
- Internationalization with message catalogs (English and Spanish), `lang` and `dir` set per locale.
- The current React components are design references, not code to import: `apps/web/src/components/learner/lesson-shell`, `apps/web/src/components/learner/regulation`, `packages/stage-ui`, `packages/studio-slices` and `design/prototype`.
- The Virtual Brain animation that adults watch (PRD PRO-07 to PRO-12) is SVG with CSS transitions driven by the storyboard, not a video or an animation file, so the regions, colour and text come from the server and screen readers get real text. The still version renders the same SVG without motion. Design references: `LearnerBrainVisual.tsx`, `BrainBuildProgress.tsx` and `BrainVisualizationFallback.tsx` in `apps/web/src/components/brain-clone`.

## 12. Mobile apps (Flutter)

The owner chose a web app plus Flutter apps for iOS and Android (PRD MOB-01).

**Why the apps are built outside AI Studio.** AI Studio Build generates React web apps and native Android apps in Kotlin; its documentation does not list Flutter (checked 2026-12-18). Firebase Studio, which had a Flutter template, stopped accepting new workspaces on 2026-06-22 and shuts down on 2027-03-22. The apps are therefore built code-first in Google Antigravity, which Google recommends for code-first work and which the current team already uses (D17), or in any editor with the Flutter SDK.

**Repository.** A second repository, `aivo-mobile`, holds the Flutter code, so the AI Studio agent never sees Dart and the Flutter agent never edits the server. It consumes three artifacts that `aivo-core` CI publishes on every release:

| Artifact           | Produced from                                                | Used for                                                             |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| `openapi.json`     | The request and response schemas every `/api` route declares | A generated Dart API client; the apps call nothing else              |
| `aivo_tokens.dart` | `kit/design-tokens`                                          | The Flutter theme, so colours, type, spacing and radii match the web |
| ARB message files  | The `en` and `es` message catalogs                           | App copy, kept in step with the web                                  |

**Thin client.** The kit is TypeScript and cannot run in Dart, so every rule stays on the server: scoring, synthesis, adaptation, entitlements and the crisis screen. A lesson step reaches the app with its kind, content and presentation settings already decided, and the app renders it. Answer keys never reach the app.

**Platform features.**

- Sign-in with Firebase Authentication through FlutterFire, the same project as the web; learners sign in with the same server-issued custom token.
- Push notifications through Firebase Cloud Messaging, sent by `aivo-worker` for alerts and weekly summaries.
- Step renderers in Dart for every step kind the web supports, with read-aloud, captions and the presentation settings. Aivo's own switch scanning and eye-gaze dwell are re-implemented in Dart from the timing settings in the profile, and the apps expose full semantics for VoiceOver, TalkBack, Switch Control and Switch Access.
- The Virtual Brain animation drawn from the same storyboard with Flutter's `CustomPainter` and implicit animations, for adults only. `MediaQuery.disableAnimations` selects the still version (PRD PRO-10).
- Lesson lock and Screen Time shielding ported as Flutter plugins from the Kotlin and Swift code of the old React Native app's `lesson-lock` and `aivo-focus` modules (in `docs/legacy/reference.bundle.json.gz`; `npm run legacy:reference:unpack` writes them to `docs/legacy/reference/mobile/modules`), keeping their rule of reporting only what the operating system confirmed.
- No in-app purchase. The apps read the server-confirmed plan, and families pay on the web (PRD MOB-06, `docs/legacy/adr-0006-mobile-billing-topology.md`).
- Homework photo capture with the camera, uploaded to the same signed Cloud Storage URL flow as the web.
- A small offline queue for answers, as on the web.

## 13. Operations

| Concern       | Approach                                                                                                                                                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environments  | `dev` (fictional data, Gemini API key allowed), `staging` and `production` (Vertex AI, separate projects)                                                                                                                                                                                       |
| Secrets       | Secret Manager, mounted into Cloud Run; nothing in code or client bundles                                                                                                                                                                                                                       |
| CI            | GitHub Actions: typecheck, lint, kit tests, server tests, OpenAPI, Dart token and ARB artifacts published per release, a contract test that fails when a route changes without a schema change, migration up, down and up, permission tests, axe on key routes, AI eval suite on prompt changes |
| Logging       | Structured logs with learner identifiers pseudonymized and free text redacted; Error Reporting; uptime checks on sign-in, next step and alert delivery                                                                                                                                          |
| Backups       | Cloud SQL automated backups and point-in-time recovery; quarterly restore drill                                                                                                                                                                                                                 |
| Feature flags | `flags` table, changed only through audited operator actions                                                                                                                                                                                                                                    |
| Releases      | Staging first, persona tests, then production with a rollback to the previous Cloud Run revision                                                                                                                                                                                                |

## 14. Moving from the current system

1. **Freeze scope in the current repository.** Fix only safety issues there while the rebuild proceeds.
2. **Build the kit and content (phase 0).** Copy the kit modules with tests; run the content compiler; produce the hold report.
3. **Build R0 to R5 in AI Studio** against fictional data (see the build plan).
4. **Start clean** (owner decision, 2026-12-18). The current system holds only test, staging and demo data, so nothing is imported. The new database starts empty apart from the fictional persona seed.
5. **Retire the current environments** once the rebuild's first production release is live, after exporting anything the owner wants to keep for reference. No learner data moves.

## 15. Risks

| Risk                                                                                 | Mitigation                                                                                                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| AI Studio rewrites kit logic instead of calling it                                   | Kit is read-only by instruction, `kit/API.md` is the documented surface, and CI fails if kit files change outside a kit pull request |
| Content coverage is lower than the current claims once R-06 holds templated variants | The coverage report (PRD LSN-17) shows real numbers per grade and age band, and adults see "not available yet" instead of filler     |
| Model output varies                                                                  | Schemas, guards, fallbacks and the eval suite; no model in scoring or synthesis                                                      |
| Single region                                                                        | Cloud SQL high availability and backups; region failover is a later step                                                             |
| Losing hard-won fixes from the current repository                                    | Each audit finding in the PRD has a requirement ID and a persona test                                                                |

# Agent prompts: special-needs coverage (Claude Code lead; Codex, Devin and Antigravity teammates)

- Revision 2, 2026-12-05. Revision 2 adds the findings from the category-by-category check and the database audit (audit sections 12 to 14), a coverage table by layer (frontend, backend, database), a finding-by-finding traceability table, a database migration manifest, decisions D14 to D17, revised D7 and D9, tasks CC12-CC16, CX9-CX12, DV13-DV18 and AG13-AG18, and four more acceptance personas. An agent that started on revision 1 keeps its finished work and picks up the new rows on the board.
- Revision 3, 2026-12-05. The owner accepted every recommended decision. The plan now builds on `claude/charming-pasteur-fm2wzq` (the mobile-launch integration branch, which contains `main`), merged into the integration branch `ccr-ecadec0d-o88v9d`. That branch already fixes most of CS2, so AG1 shrinks and WEB-DB-01 is withdrawn. Each prompt now has a team and handoff section and the rules for working beside the mobile-launch effort. The agent pack (start with `docs/release/special-needs-fix/README.md`) holds these prompts with `TEAM-PLAN.md`, `DECISIONS.md` and the seeded `COORDINATION.md`. Later that day the base branch moved to `354d4797`, which merged the mobile-launch Antigravity lane, so most mobile files are no longer frozen.

These prompts close the findings in `docs/release/2026-12-05-special-needs-redteam-audit.md`. Finding IDs come from that file: LM1-LM7, PS1-PS4, CT1-CT8, AT1-AT9, CS1-CS7, RS1-RS3, TM1-TM9, GE1-GE2, HC1-HC2, SF1-SF6, HM1-HM4, SL1-SL6, PX1-PX4, GS1, EL1, EC1-EC2 and DB1-DB5. Task IDs are prefixed by owner: CC (Claude Code), CX (Codex), DV (Devin), AG (Antigravity). Database migrations are DB-01 onward (the shared services database in `packages/db`) and WEB-DB-01 onward (the web app's own database). The same prompts are saved as plain text in `docs/release/special-needs-fix/prompts/` for pasting.

The work is ordered the way a red team would order it: first stop the platform from harming the children it was built for (missed suicide and abuse disclosures, wrong curriculum from an access method, dishonest scores, help calls that reach nobody), then rebuild the learner model and the pipes so every support a child needs reaches the lesson, then build the curricula and data tools that are missing.

How to use this file:

1. The owner accepted every decision below on 2026-12-05 (`docs/release/special-needs-fix/DECISIONS.md`). No task waits on a decision; tasks wait only on each other, as the task map and `TEAM-PLAN.md` show.
2. Paste **Prompt A** into Claude Code. It runs Phase 0 (contracts, coordination board) and tells you when the teammates can start.
3. Paste **Prompts B, C and D** into Codex, Devin and Antigravity once Claude Code reports that Phase 0 is pushed. They run at the same time.
4. The agents do not talk to each other. Their shared channel is `docs/release/special-needs-fix/COORDINATION.md` on the integration branch `ccr-ecadec0d-o88v9d`. When an agent hands off or asks a question there, relay a one-line "check COORDINATION.md" to the agent that needs it.
5. Claude Code merges each teammate branch, runs the acceptance personas and opens one PR per wave.
6. People, not agents, sign off clinical content and safety routing (D5, D14). Agents prepare, tag and flag it; nothing in that category reaches learners until a named person signs.

## Branches

- **Integration branch:** `ccr-ecadec0d-o88v9d`. It contains `main` (at `fbbe8401`) and `claude/charming-pasteur-fm2wzq` (at `354d4797`), merged, not rebased. Every agent branches from it. COORDINATION.md records each later sync.
- **Teammate branches:** `fix/special-needs-codex`, `fix/special-needs-devin`, `fix/special-needs-ag`, each created from `origin/ccr-ecadec0d-o88v9d`.
- **Keeping the bases current:** at the start of each wave Claude Code fetches `origin/main` and `origin/claude/charming-pasteur-fm2wzq`, merges both into the integration branch with `--no-ff`, pushes, and records the SHAs under "Base sync" in COORDINATION.md. Teammates then merge `origin/ccr-ecadec0d-o88v9d` into their own branch. Nobody rebases or force-pushes a pushed branch.
- **The mobile-launch effort:** `claude/charming-pasteur-fm2wzq` belongs to a separate mobile-launch fix effort that is still running (`docs/agent-handoff/mobile-launch-redteam-2026-12-05/`). This team merges from that branch and never pushes to it. Its Devin and Antigravity lanes have both merged into that branch, but its lead still has open items on a few mobile files. A file with an open mobile-launch item is frozen for this team until Claude Code records in COORDINATION.md that the work on it has reached the integration branch; the "Mobile-launch boundary" section there holds the current list. Its decisions are written "mobile-launch D3" and so on; D1 to D17 in this pack always mean the special-needs decisions.
- **New branch names** never start with `claude/` (that prefix triggers the mobile build).
- **Pull requests** go to `main`, one per wave, opened by Claude Code. While `claude/charming-pasteur-fm2wzq` is not yet in `main`, the PR also shows that branch's commits: open it as a draft, say that it depends on that work, and mark it ready only after that work is in `main`.

## Coverage by layer

| Layer | Owner | Paths | Tasks |
| --- | --- | --- | --- |
| Frontend: web and mobile screens, learner controls, the web server that renders them | Antigravity | `apps/web/**` (including the BFF and services under `apps/web/src/server`), `apps/mobile/**`, `packages/stage-ui`, `stage-runtime`, `learner-ui`, `studio-slices`, `nav-registry`, `e2e/tests/special-needs`, `apps/mobile/.maestro` | AG1-AG18 |
| Backend: TypeScript services | Devin | assessment, family, iep, tutor, recommendation, identity, comms, reports, homework, speech-eval, data-governance and integration services; `packages/iep-contracts`, `prelearner`, `aac-bridge`, `executive-function`, `adaptive-baseline`, `role-tasks` | DV1-DV18 |
| Backend: Python services, content, generation and evaluation | Codex | ai-svc, brain-svc, curriculum-svc, mastery-svc, `ml`, content-pack seeds, `scripts/curriculum`, skill graphs, item bank, `packages/lesson-media`, `packages/lesson-media-render` | CX1-CX12 |
| Backend: shared contracts, lesson planning and learning-svc | Claude Code | `packages/aivo-intelligence-contracts`, `pedagogy`, `lesson-shell`, `level-transforms`, `tutor-runtime`, `tutor-surface-protocol`, `accessibility-contract`, `events`, `feature-flags`, `services/learning-svc` | CC0-CC16 |
| Database: services schema | Claude Code writes every migration; the owning agent requests it | `packages/db` (Drizzle schema and `packages/db/drizzle` SQL) | DB-01 to DB-18 |
| Database: web app schema | Antigravity writes; Claude Code reviews before merge | `apps/web/src/server/db` (own journal and down files) | WEB-DB-02 (WEB-DB-01 withdrawn) |
| Database: service-local SQL chains | The service owner (Devin for data-governance-svc and reports-svc) | `services/*/src/db/migrations` | only if a task needs it |

## Finding traceability

Every finding has an owner in at least one layer. A dash means that layer needs no change for the finding. "Out of scope" refers to the list under the owner decisions.

| Finding | Frontend | Backend | Database |
| --- | --- | --- | --- |
| LM1 access method sets curriculum | AG14 | CX1, DV4, CC5 | DB-03, DB-16 |
| LM2 deprecated level lowers demand | - | CC5, CX2, DV5 | - |
| LM3 missing dimensions | AG14 | CC0, DV4 | DB-03 |
| LM4 adult information dropped | - | DV4, CC7 | DB-03 |
| LM5 level never moves; stored as cognition | - | CX5, DV12 | DB-03 |
| LM6 fixed attention value | - | DV4 | - |
| LM7 twice-exceptional ceiling | - | out of scope beyond one band | - |
| PS1 lesson is a repeating tile | AG9 | CX2, CC10 | DB-04 |
| PS2 nothing to learn toward | AG9 | DV8, CX6, CC10 | DB-03, DB-04 |
| PS3 early material is preschool | - | CX6 | - |
| PS4 teaching methods absent | AG9 | CX6, CC10 | DB-04 |
| CT1 templated variants | - | CX4, CC6 | - |
| CT2 variant cannot change choices | - | CC6, CX4 | - |
| CT3 floor checks existence only | - | CC6, CC11 | - |
| CT4 fallback transforms score wrongly | - | CC1 | - |
| CT5 missing tracks | - | CX7 | - |
| CT6 no answer checkers | - | CC6, CX7 | - |
| CT7 no specialist review | - | CX4, CX6, CX7 (sign-off rows) | - |
| CT8 eye contact scored correct | - | CX11 | - |
| AT1 AAC without symbols; wrong language | AG5 | DV3 | DB-02 |
| AT2 AAC and switch in baseline and Studio | AG5 | DV3 | - |
| AT3 eye gaze and head pointer | AG5 | - | - |
| AT4 speech practice cannot hear | - | out of scope (production speech flags) | - |
| AT5 Deaf and hard of hearing | AG11 | CX1 | - |
| AT6 blind and low vision | AG11 | - | - |
| AT7 limited ways to respond | AG5 | - | - |
| AT8 deaf-blindness | AG16 | DV17 | DB-03 |
| AT9 cortical visual impairment | AG16 | DV4 | DB-03 |
| CS1 dyslexia font | AG2 | CC2 | - |
| CS2 invented mastery and content (new writes fixed on the base branch) | AG1 | - | WEB-DB-02 |
| CS3 no sensory-safe mode | AG6 | CC2, CX3 | - |
| CS4 ADHD supports | AG7 | DV5 | - |
| CS5 autism structure supports | AG7 | CX3 | - |
| CS6 dyscalculia visual only | AG7 | CX7 | - |
| CS7 dead settings | AG6 | CC2 | - |
| RS1 help call reaches parent only | AG4 | DV1 | DB-07 |
| RS2 behavior support labels only | AG10 | DV9 | DB-06 |
| RS3 distress detected late | AG7, AG15 | DV5 | DB-07 |
| TM1 decision rules rejected | AG8 | DV2 | DB-01 |
| TM2 lessons never feed goals | AG8 | DV6, CC8 | DB-11 |
| TM3 accommodations do not reach lessons | AG8 | DV7, CX5 | DB-10 |
| TM4 no 504; bare MTSS | AG8 | DV10 | DB-09 |
| TM5 one therapist role | AG10 | DV11 | DB-12 |
| TM6 no trial or task-analysis data | AG10 | DV9, CC8 | DB-04, DB-05 |
| TM7 home data does not count | AG10 | DV6, DV11 | DB-11, DB-13 |
| TM8 transition and alternate standards | AG10 | DV11 | - |
| TM9 family-only learner has no plan | AG17 | DV7 | DB-03 |
| GE1 no literal-language or sensory guard | - | CX3, CC7 | - |
| GE2 no evaluation for levels or conditions | - | CX8 | - |
| HC1 claims ahead of product | AG3 | CC3 | - |
| HC2 evidence skipped | AG12 | DV8, CC9, CC11 | - |
| SF1 crisis screen misses suicidal statements | AG13 | CC12, DV13 | - |
| SF2 abuse disclosures sent to family | AG13 | DV13 | DB-07, DB-08 |
| SF3 US-English crisis resources | AG13 | CC12 | - |
| SF4 no check when unresponsive | AG15 | DV13, DV17 | DB-07 |
| SF5 tics and disfluency punished | - | CX9, DV15 | - |
| SF6 sensitive topics not withholdable | AG17 | CC14, CX11, DV18 | DB-14 |
| HM1 no photosensitivity check | AG16 | CX10 | - |
| HM2 fatigue, illness, brain injury | AG15 | DV5, DV17 | DB-03 |
| HM3 intake lacks vision, hearing, health | AG14 | DV4 | DB-03 |
| HM4 motor access never rechecked | AG14 | DV17 | DB-03 |
| SL1 Speech Buddy key mismatch | - | CX9, DV14 | - |
| SL2 unclear speech scored wrong | - | CC13, DV15 | - |
| SL3 articulation contract-only | AG18 | CX7 | - |
| SL4 speech optional cannot be recorded | AG14 | CC13, DV14 | DB-03 |
| SL5 AAC uses instruction language | AG5 | DV14 | DB-02 |
| SL6 language disorder probes have no client | AG18 | DV14 | - |
| PX1 one tap submits | AG15 | - | DB-03 |
| PX2 auditory processing and processing speed | AG15 | CC13, CX9 | - |
| PX3 visual processing, NVLD, hyperlexia | - | CX12 | - |
| PX4 PDA prompt style ignored | - | CC7, CX3 | - |
| GS1 syndrome levers | AG17 | CC14, CX11, DV6 | DB-14 |
| EL1 IEP documents default to English | AG17 | DV16 | DB-15 |
| EC1 category names, age rules, transitions | AG17 | DV16 | DB-15 |
| EC2 WIDA claimed without alignment | - | CC15 | - |
| DB1 tables without row-level security | - | CC16 | DB-17 |
| DB2 no export or erasure owner | - | CC16 and each owning agent | DB-18 |
| DB3 columns written and never read | AG7 | DV4, DV11 | DB-12, DB-18 |
| DB4 bad data already stored | - | CC16 (detection), DV2, DV3 | DB-01, DB-02, WEB-DB-02 |
| DB5 signed IEP hashes | - | DV6 | before DB-06, DB-09, DB-11 |

## Owner decisions (all accepted 2026-12-05)

The owner accepted every recommended answer. Two notes reconcile them with decisions the mobile-launch effort already made on the base branch; they are repeated in `DECISIONS.md`.

| ID | Question | Accepted answer | Blocks |
| --- | --- | --- | --- |
| D1 | Replace the five-level functioning ladder at every runtime decision point with the multi-axis learner support profile ADR 0009 already chose? | Yes. Communication, access, sensory and regulation decide presentation only. Only per-subject academic placement and explicit adult choices decide academic demand. No access method, communication mode or diagnosis may remove a subject or tutor, cap choices, or slow mastery. The legacy column stays, read-only, as a presentation hint. | CC5, CX1, DV4, DV5, DV12 |
| D2 | Which AAC symbol set ships by default? | An openly licensed set whose licence allows commercial use, with attribution (Mulberry Symbols is published under CC BY-SA). Do not use sets published under non-commercial licences (ARASAAC, Sclera) without written permission. Evaluate a commercial licence (PCS or SymbolStix) as a paid option later. Counsel confirms the licence before release, and `docs/phase3/A11Y.md` stops naming PCS until a licence exists. | DV3, AG5, CC9 |
| D3 | What frame do pre-symbolic and early learners learn toward? | An AIVO-authored early learning and communication skill graph: a seven-stage early-communication scale modelled on published frameworks (stage names provisional, in AIVO's own wording), plus cause and effect, contingency awareness, joint attention, choice-making (objects, then photos, then symbols; two, then three, then four choices) and functional routines. Reference alternate academic standards by code only after a licensing check. Reviewed under D5. | CC10, CX6, DV8, AG9 |
| D4 | Stop serving templated variants (the grade-level prompt plus a suffix) to NON_VERBAL and PRE_SYMBOLIC learners now, before rewritten content exists? | Yes. The runtime serves only human-authored or reviewed variants at those two levels, otherwise an accessible alternative activity for the same skill, otherwise an honest "not adapted yet" state shown to the adult. Accept the large drop in claimed coverage; the register shows it. SUPPORTED and LOW_VERBAL templates may stay because they add cues to the same task. | CC1, CC6 |
| D5 | Who signs special-needs content and clinical vocabularies? | Named people: a speech-language pathologist (AAC, early communication, speech, articulation, language probes, non-English core vocabularies with a bilingual SLP), a special educator or BCBA (early learning, task analysis, prompt hierarchy, behavior), a reading specialist trained in structured literacy, a consultant for vision and hearing access, and a school mental-health clinician for the crisis lexicon and fixtures (D14). Content ships behind flags that default off until signed. Scope note: this covers content created in this round. It does not reopen mobile-launch D9, which removed the specialist review step for the Special Needs page's existing reading sequence (`apps/web/src/server/services/special-needs/reading-sequence.ts`); new articulation and reading sets (CX7, AG18) do fall under D5. | Flags for CX4, CX6, CX7, DV3 locales, CC12 fixtures |
| D6 | How far does behavior support go? | Record ABC events, frequency, duration, interval and prompt level, and hold a structured behavior plan, for the IEP team. AI may summarize recorded data. AI never infers the function of a behavior, never suggests restraint, seclusion or aversives, and never presents a crisis plan as its own advice. Incident records are entered by authorized staff only. | DV9, AG10 |
| D7 (revised) | Who receives "Get my adult" and other adult alerts? | During a school session: the supervising teacher on the roster, the IEP case manager, and the parent. At home: the parent and any co-learning adult. A school-enrolled learner is never told "no adult"; the school's designated contact is the fallback. "Too loud", "break" and "quiet" are lower urgency than "Get my adult". "Unresponsive" and "I feel sick" in a school session also reach the school nurse where one is named. Suicide, self-harm and abuse disclosures follow D14, not this row. | DV1, DV13, AG4, AG15 |
| D8 | May an activated IEP's or 504 plan's accommodations reach lessons without a second brain approval? | Yes. The parent already consented to the plan. Its accommodations apply automatically and the parent is notified. Preferences a parent adds on top stay parent-governed. | DV7 |
| D9 (revised) | Section 504, MTSS and learners with no school? | Add `plan_type` to canonical plans: `iep`, `section_504`, `mtss_tier2`, `mtss_tier3`, sharing one accommodation pipeline. MTSS tiers get progress monitoring and decision rules; 504 plans carry accommodations without IEP goal machinery. A learner with no school cannot hold a canonical plan, because a plan is scoped to a district and a school (`packages/db/src/schema/sped-iep-core.ts:62-67`), so the parent records accommodations in the support profile with source `parent`, and they flow through the same token mapping (TM9). Revision 1's `family_support` plan type is dropped for that reason. | DV7, DV10, AG8, AG17 |
| D10 | The legacy Special Needs page (`apps/web/src/server/services/special-needs`)? | Wave 1: stop its mastery writes and remove canned content. Wave 2: route each tab to the real lesson path, or remove the page if nothing remains. Base-branch note: mobile-launch D3 already decided to keep the page and fix it, and RT-04 did most of wave 1 (no mastery from self-report, no canned plan, a reading sequence). So the page stays; this round adds the re-check for mastery written before RT-04 (WEB-DB-02) and, in wave 2, routes each tab to the real lesson path. | AG1, AG18 |
| D11 | Public claims? | Mark `accessibility-at-support` expired now. Align README and `docs/phase3/A11Y.md` with the launch matrix. Remove WIDA from progress labels until alignment rows exist. Claims return only with executed persona evidence from this round. | CC3, CC15, AG3 |
| D12 | Brains already built from the old per-level templates? | For each affected learner, create a brain amendment proposal restoring every subject domain and entitled tutor; the parent approves it. No silent rewrite. Agents count affected learners on staging fixtures only. | CX1 |
| D13 | AAC core vocabulary languages this round? | English and Spanish in wave 1, Spanish reviewed by a bilingual SLP. Other supported locales in wave 3 after review. Until a locale is reviewed, the learner sees an English board labelled as English and the parent is told; never English stored under another language. | DV3 |
| D14 | How are suicide, self-harm and abuse disclosures screened and routed? | One shared lexicon screens every learner text and transcribed speech, in English and Spanish first, always on and never a tenant option; a school mental-health clinician reviews the lexicon and fixtures. The child sees a calm fixed reply and crisis resources for their country and language from a table a person has verified; no unverified number is ever shown. Suicide and self-harm: in a school context the school's designated reporter and counselor, and the parent; at home the parent and AIVO's safety moderator. Abuse disclosures: the school's designated reporter in a school context; never the parent or guardian by default, because the person named may be a family member; for a family-only learner, AIVO's safety moderator, who follows a documented escalation procedure. AIVO never contacts police or child protective services itself; a named adult with the legal duty decides. Notification bodies never contain the child's words; the designated reporter reads the excerpt inside AIVO with every access logged. Counsel confirms routing and retention for each launch state. | CC12, DV13, AG13, DB-07, DB-08 |
| D15 | How much health information may AIVO hold? | Functional flags only: photosensitive, seizure plan on file (yes or no; the school holds the plan), check when unresponsive, fatigue sensitivity, return-to-learn limits, food content excluded. No medications, medical records, clinician notes or diagnoses beyond the reported-context list. | CC0, DV4, DV17, AG14 |
| D16 | Who can withhold content topics for one learner? | A closed topic vocabulary owned by the product (a starting list: food and eating, body and weight, death and grief, suicide and self-harm, abuse and personal safety, family structure, romance, violence). The parent and the IEP or 504 team can set and clear an exclusion; every change is audited and shown to the other party. An excluded topic is never served; the planner offers another activity for the same skill or tells the adult nothing suitable exists. Exclusions never lower academic demand. | CC14, CX11, DV18, AG17, DB-14 |
| D17 | Owners for paths revision 1 left unowned? | Devin: `services/homework-svc`, `services/speech-eval-svc`, `services/data-governance-svc`, `services/integration-svc`. Codex: `packages/lesson-media`, `packages/lesson-media-render`. Claude Code: `packages/tutor-surface-protocol`, `packages/i18n-contract`. Antigravity: the web app database (`apps/web/src/server/db/**`), with Claude Code reviewing each migration before merge. | CX9, CX10, DV14, DV15, CC13, CC16, AG1 |

Out of scope this round, listed so no agent starts them: refreshable braille output, a sign-language video library, a tactile curriculum, turning on production speech capture (`AIVO_FEATURE_LEARNER_VOICE`, `AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE`), eye-tracker hardware certification, acceleration beyond one band for twice-exceptional learners, new tutor shells (social skills goes into Harmony and communication into Echo), any emotion or attention detection from camera or microphone (never, for privacy reasons), AIVO itself contacting emergency services, police or child protective services (D14), and storing medications, medical records or clinician notes (D15).

## Database migration manifest

Claude Code writes every `packages/db` migration; the agent named in "Requested by" writes the request in the handoff log with the DB ID when its code is ready. Antigravity writes the WEB-DB migrations and Claude Code reviews them. The detection queries for data already stored badly are in audit section 14 (DB4); Claude Code runs them on staging fixtures and records the counts in COORDINATION.md before any repair is written.

Rules for every migration in this round:

- Take the next free number when you write it, and record it under "Migrations" in COORDINATION.md. The file names below assume `0476` is still next (`0475_lesson_reserve_curriculum_changed.sql` was the last in `packages/db` and `0075` the last in the web database at audit time; `claude/charming-pasteur-fm2wzq` added none). Re-check after every base sync.
- Separate statements with `--> statement-breakpoint`; write the down file in `packages/db/drizzle/down`; mark a destructive down `-- IRREVERSIBLE` and list it in `packages/db/drizzle/down/destructive-exports.json`; pass `db:check:down` and `db:verify:reversibility`.
- No new Postgres enum types. Use `varchar` with a CHECK, so adding a value later is a one-line migration.
- Every new learner-keyed table has `tenant_id NOT NULL`, the standard tenant policy (`tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`, as in `0222_sped_rls.sql`), FORCE ROW LEVEL SECURITY where the owning service uses `withTenantContext` (as in 0469), the `aivo_privacy_erasure_fence` trigger, an entry in `LEARNER_LIFECYCLE_INVENTORY` (`packages/db/src/learner-lifecycle-inventory.ts`) with an implemented owner rather than `review_required`, and a data class in `DATA_CATALOG` (`services/data-governance-svc/src/services/catalog-store.ts`).
- iep-svc hashes whole rows when it signs a plan version (`services/iep-svc/src/lib/version-content.ts:96-111`). Before any column is added to a table it hashes, Devin changes it to select explicit columns, with a test that every existing signature still verifies. DB-06, DB-09 and DB-11 wait for that commit.
- Backfills on large tables run in batches. Indexes on hot tables follow the pattern in `0409_hot_table_learner_indexes.sql` (migrations run in a transaction, so `CONCURRENTLY` is done out of band first).
- A repair never rewrites a signed or historical record. It writes a backup table first, and its down restores from the backup.

| ID | Proposed file | Findings | Requested by | Contents | Notes |
| --- | --- | --- | --- | --- | --- |
| DB-01 | `0476_sped_decision_rule_canonical` | TM1 | DV2 | Backup table `sped_measurement_plan_rule_repairs`. Draft plans only: `three_consecutive_below_aimline` and `three_consecutive_above_aimline` become `consecutive_vs_aimline` with params `{"consecutive": 3}` (that rule already tests both sides of the aimline, `services/iep-svc/src/domain/progress/compute.ts:185-208`). `four_point_trend` and `custom` keep their value and get a `sped_tasks` review row for the case manager, because `trend_vs_aimline` uses the full window, not four points. A `BEFORE INSERT OR UPDATE OF decision_rule_kind` trigger rejects any other name on new writes. | Signed versions are not rewritten; iep-svc reads their legacy names through an alias map (DV2). |
| DB-02 | `0477_aac_vocabulary_locale_repair` | AT1, SL5 | DV3 | `aac_vocabulary` gets `tenant_id` (backfilled from learners), `label_locale` and `vocabulary_set`. Backup table. Core rows stored under a non-`en` locale whose (symbol key, label) pairs match the English core list get `label_locale = 'en'`. Enable RLS. | Ships in the same wave as DV3's code. Re-syncing to the right language is a job, not the migration. |
| DB-03 | `0478_learner_support_profile` | LM1, LM3, LM4, LM5, AT8, AT9, HM2, HM3, HM4, SL4, PX1, TM9 | DV4, CC5 | `learner_adaptive_profiles` (already tenant-keyed) gets `support_profile_version` and jsonb `communication_profile`, `access_profile`, `sensory_axes`, `regulation_profile`, `energy_profile`, `health_safety` (D15 flags only), `early_learning`, `reported_context`, `parent_accommodations`, `content_exclusions_snapshot`, `support_provenance`; `early_learning_stage varchar(24)` with a CHECK on the seven stage values and a partial index. Enable RLS. | Data class `special_needs_support_profile`; inventory owner assessment-svc. |
| DB-04 | `0479_learner_trial_records` | TM6, PS2, PS4 | CC8, CC10, DV9 | New table matching `TrialRecord`, with CHECKs on prompt level, response, setting and source; unique (tenant_id, session_id, trial_index); indexes on (tenant_id, learner_id, recorded_at) and goal_id. | Not a `sped_` table, so family-only learners can record trials. Owner learning-svc. |
| DB-05 | `0480_sped_task_analyses` | TM6 | DV9 | `sped_task_analyses` and `sped_task_analysis_steps`, with a chaining CHECK (forward, backward, total_task). | SPED RLS as in 0222. |
| DB-06 | `0481_sped_behavior_records` | RS2 | DV9 | `sped_behavior_supports` gets jsonb `target_behaviors`, `replacement_behaviors`, `antecedent_strategies`, `reinforcement`. New `sped_abc_events` (no column for behavior function, D6), `sped_behavior_data_sessions` (method CHECK: frequency, duration, interval, latency) and `sped_behavior_incidents` (state CHECK). | Waits for iep-svc explicit column selects. |
| DB-07 | `0482_learner_adult_alerts` | RS1, RS3, SF2, SF4 | DV1, DV13 | `learner_adult_alerts` (reason CHECK including `unresponsive`, `feel_sick` and `safety_concern`; urgency; context) and `learner_adult_alert_recipients` (role CHECK including `designated_reporter`, `school_nurse` and `safety_moderator`; delivery status). | FORCE RLS. A `safety_concern` row stores a category, never the child's words. |
| DB-08 | `0483_safeguarding` | SF2 | DV13 | `school_safeguarding_contacts` (tenant_id, school_id, user_id, role CHECK: designated_reporter, deputy, school_nurse; active window) and `learner_safety_disclosures` (alert id, category, excerpt encrypted by the application, access log, retention date per D14). | FORCE RLS; readable only by the designated reporter role and the safety moderator. Counsel sets retention. |
| DB-09 | `0484_sped_plan_type` | TM4 | DV10 | `sped_iep_plans.plan_type varchar(16) NOT NULL DEFAULT 'iep'` with a CHECK (iep, section_504, mtss_tier2, mtss_tier3). `interventions` gets `tenant_id` (backfilled from learners) and a nullable `sped_plan_id`. | Waits for iep-svc explicit column selects. |
| DB-10 | `0485_accommodation_token_mappings` | TM3, TM9 | DV7 | Table with nullable `tenant_id` (null is a platform default), `raw_text`, a generated `normalized_text`, `token`, jsonb `params`, `reviewed_by`, `reviewed_at`; unique on (tenant scope, normalized_text). | The policy lets a tenant read its own rows and the platform rows. |
| DB-11 | `0486_sped_objective_links` | TM2, TM7 | DV6 | `sped_objectives` gets jsonb `skill_refs` and `standard_refs`, as `sped_goals` already has (`sped-iep-core.ts:313-316`). GIN indexes on `skill_refs` for both tables. `sped_goal_observations.setting_kind` varchar with a CHECK (school, home, clinic, community, virtual) beside the free-text `setting`. | Waits for iep-svc explicit column selects. |
| DB-12 | `0487_provider_disciplines` | TM5, DB3 | DV11 | `learner_therapists.discipline` with a CHECK on the eight DV11 disciplines, backfilled from `specialty` (`packages/db/src/schema/collaboration.ts:229`) only where the text is unambiguous. `therapy_goals.aligned_sped_goal_id` referencing `sped_goals`. The unused `aligned_iep_goal_id` stays until DV11 has moved any values. | Links resolve through SPED lineage (source ids), never by matching text. |
| DB-13 | `0488_home_school_daily_sheets` | TM7 | DV11 | New learner-keyed table: date, setting, jsonb entries (communication, regulation, meals, toileting, as the family chooses), author role, visibility. | Standard learner-table rules. |
| DB-14 | `0489_learner_content_exclusions` | SF6, GS1 | DV18, CC14 | `learner_whole_learner_exclusions` gets a CHECK on `source` (parent, iep_team, 504_team), a CHECK on `topic` against the D16 vocabulary, and `scope` (whole_learner or content_topic). | The existing open-row unique index stays. |
| DB-15 | `0490_language_and_category` | EL1, EC1 | DV16 | `language_profiles` gets `english_learner_status` (CHECK: not_el, el, former_el, unknown) and `parent_notice_locale`. Stored disability category values are normalised to the iep-svc spelling (`speech_or_language_impairment`), with a backup. | `language_profiles` gets `tenant_id` in DB-17. |
| DB-16 | `0491_brain_seed_templates_vnext` | LM1 | CX1 | New `brain_seed_templates` version rows in which every level keeps every subject domain and every entitled tutor. Old rows stay (the table is versioned since 0124). | brain-svc loads templates from this table before its in-code fallback (`master_brain.py`, `load_master_template`). |
| DB-17 | `0492_special_needs_rls_backstop` | DB1 | CC16 | `tenant_id` on `sensory_profiles`, `iep_profiles`, `learner_functioning_levels`, `language_profiles` (batched backfill from learners, then NOT NULL through a validated CHECK). Enable RLS with the standard policy on every table in audit DB1. | First list which database role each service connects as. ENABLE binds non-owner roles only; FORCE also binds the owner, and a service that reads without setting `app.tenant_id` would then see no rows. |
| DB-18 | `0493_prelearner_lifecycle` | DB2, DB3 | CC16 | Drizzle schema for the seven `prelearner_*` tables (created in 0431), inventory entries with an implemented owner (assessment-svc), and the delete behaviour the erasure design needs. Drop `web_learner_sensory_profiles` only if staging and production show no rows. | A drop is IRREVERSIBLE: mark the down and list it in destructive-exports.json. |
| WEB-DB-01 | withdrawn | CS2 | - | Withdrawn in revision 3. The base branch already hides the old canned `ef_plans` rows on read and chose not to delete them (RT-04, `apps/web/src/server/services/special-needs/service.ts:185-195`). | No migration. |
| WEB-DB-02 | `apps/web/src/server/db/migrations/0076_special_needs_mastery_recheck` | CS2 | AG1 | A `special_needs_mastery_rechecks` table listing learners with `event_log` rows of type `brain.mastery.updated` and source `special-needs`, with the summed delta. The parent and teacher see that reading needs a re-check; the next measured reading evidence clears it. | Nothing is silently subtracted from `brain_states`. |

## Task map

| Task | Findings | Owner | Wave | Depends on |
| --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | |
| CC1 | CT4 | Claude Code | 1 | CC0, D4 |
| CC2 | CS1, CS3, CS7 (learning-svc) | Claude Code | 1 | CC0 |
| CC3 | HC1 | Claude Code | 1 | D11 |
| CC4 | LM2, CT4, CS2, CS7 guard | Claude Code | 1 | CC0 |
| CC5 | LM1, LM2 (shared packages, learning-svc) | Claude Code | 2 | D1, DV4 |
| CC6 | CT2, CT3, CT6 | Claude Code | 2 | CC0, D4 |
| CC7 | LM4, GE1, PX4 inputs | Claude Code | 2 | CC5 |
| CC8 | TM2 (learning-svc) | Claude Code | 2 | DV6 |
| CC9 | database manifest, events, flags, Helm, CI | Claude Code | 1-3 | requests |
| CC10 | PS1, PS2 (lesson path) | Claude Code | 3 | D3, CX6, DV8 |
| CC11 | enforce gates, HC2, personas, PRs | Claude Code | 3 | all |
| CC12 | SF1, SF3 (shared screen) | Claude Code | 1 | CC0, D14 |
| CC13 | SL2, SL4, PX2 | Claude Code | 1-2 | CC0, D17 |
| CC14 | SF6, GS1 (enforcement) | Claude Code | 2 | D16, CX11 |
| CC15 | EC2 | Claude Code | 1 | D11 |
| CC16 | DB1, DB2, DB3, DB4 | Claude Code | 1-3 | D17 |
| CX1 | LM1, LM2, LM5 (brain-svc) | Codex | 1 | CC0, D1, D12 |
| CX2 | PS1, LM2 (ai-svc) | Codex | 1 | CC0 |
| CX3 | GE1, CS3, CS5, PX4 (generation guards) | Codex | 2 | CC7 |
| CX4 | CT1, CT3 (content pipeline) | Codex | 2 | CC6, D4, D5 for flags |
| CX5 | LM5, TM3 (recommendations, mastery-svc) | Codex | 2 | DV4, DV7 |
| CX6 | PS2, PS3, PS4 (early learning) | Codex | 3 | D3, D5 for flags |
| CX7 | CT5, CS6, SL3 (missing tracks) | Codex | 3 | CC6, D5 for flags |
| CX8 | GE2 (evaluations) | Codex | 3 | CX3 |
| CX9 | SF5, SL1, PX2 (ai-svc, brain-svc) | Codex | 1 | CC0 |
| CX10 | HM1 | Codex | 2 | D17 |
| CX11 | CT8, SF6, GS1 (content tags and lints) | Codex | 2 | D16 |
| CX12 | PX3 | Codex | 3 | CX5 |
| DV1 | RS1 (routing) | Devin | 1 | CC0, D7 |
| DV2 | TM1 | Devin | 1 | CC0 |
| DV3 | AT1 (vocabulary) | Devin | 1 | D2, D13 |
| DV4 | LM1, LM3, LM4, LM6, AT9, HM3 (assessment-svc) | Devin | 2 | CC0, D1, D15 |
| DV5 | LM2, RS3, CS4, HM2 (tutor-svc) | Devin | 2 | DV4 |
| DV6 | TM2, TM7, GS1, DB5 (iep-svc) | Devin | 2 | DV2 |
| DV7 | TM3, TM9 | Devin | 2 | D8, D9, DV6 |
| DV8 | PS2 (baseline), HC2 | Devin | 2 | D3 |
| DV9 | TM6, RS2 | Devin | 3 | D6 |
| DV10 | TM4 | Devin | 3 | D9, DV7 |
| DV11 | TM5, TM7, TM8, DB3 | Devin | 3 | DV6 |
| DV12 | LM5 (recommendation-svc) | Devin | 2 | DV4 |
| DV13 | SF2, SF4 (safety routing) | Devin | 1 | D7, D14 |
| DV14 | SL1, SL4, SL5, SL6 | Devin | 1-3 | D17 |
| DV15 | SF5, SL2 (speech-eval-svc) | Devin | 2 | D17 |
| DV16 | EL1, EC1 | Devin | 2 | |
| DV17 | AT8, HM2, HM4 | Devin | 3 | D15 |
| DV18 | SF6 (exclusion writers) | Devin | 2 | D16 |
| AG1 | CS2 (remaining), WEB-DB-02 | Antigravity | 1 | D10, D17 |
| AG2 | CS1 (clients) | Antigravity | 1 | CC2 |
| AG3 | HC1 (app claims) | Antigravity | 1 | D11 |
| AG4 | RS1 (clients) | Antigravity | 1 | DV1 |
| AG5 | AT2, AT3, AT7, SL5 | Antigravity | 2 | DV3, DV14 |
| AG6 | CS3, CS7 (clients) | Antigravity | 2 | CC2 |
| AG7 | CS4, CS5, CS6, DB3 | Antigravity | 2 | DV5 |
| AG8 | TM1, TM2, TM3, TM4 (screens) | Antigravity | 2 | DV2, DV6, DV7 |
| AG9 | PS1 (renderer) | Antigravity | 3 | CC10 |
| AG10 | TM6, TM7, TM8, RS2 (screens) | Antigravity | 3 | DV9, DV11 |
| AG11 | AT5, AT6 | Antigravity | 3 | CC0 |
| AG12 | persona UI journeys | Antigravity | 3 | all AG |
| AG13 | SF1, SF2, SF3 (web) | Antigravity | 1 | CC12, DV13 |
| AG14 | LM3, HM3, HM4, SL4 (intake and settings) | Antigravity | 2 | D15, DV4 |
| AG15 | PX1, PX2, SF4, HM2 (lesson controls) | Antigravity | 2 | DV13 |
| AG16 | AT8, AT9, HM1 (clients) | Antigravity | 3 | DV17, CX10 |
| AG17 | SF6, GS1, EL1, EC1, TM9 (screens) | Antigravity | 2 | DV16, DV18 |
| AG18 | SL3, SL6 (clients) | Antigravity | 3 | DV14, CX7 |

## Acceptance personas

Claude Code runs each persona as a real-Postgres integration test at the end of every wave (model clients mocked), and Antigravity adds the matching Playwright and mobile journeys in wave 3. A persona passes only when every step it reaches in that wave holds. A skipped database suite is a failure, not a pass.

- **Tomi, 14, cerebral palsy with a severe intellectual disability; single head switch; pre-symbolic.** The parent's intake records switch access, pre-intentional communication and auditory hypersensitivity. The observational baseline, completed by his aide over two sessions, places him at an early-communication stage; no subject reads "grade 9, not measured". His lessons are age-respectful cause-and-effect and two-choice object or photo activities on his switch, with quiet audio. His aide records the prompt level of each trial on a tablet. His IEP goal ("activates a switch to request 'more' with no more than a gestural prompt in 4 of 5 opportunities") receives data from lessons and from home observations, and the progress report computes. No grade-9 algebra or finance prompt ever appears.
- **Maya, 9, autistic, non-speaking, AAC user, Spanish-speaking family, taught in English at school; math at grade 3 when she can point or type.** The intake records AAC symbols and typing. Her brain keeps math, reading and every entitled tutor. Math lessons are grade 3 with her symbol board and typed numeric answers; she is never given Yes/No recasts or two-choice caps because she does not speak. Her board follows her communication language, Spanish, with symbols, although lessons are in English. Speech Buddy offers her symbols and choices, never a speech-only session. Her family receives IEP notices and progress reports in Spanish. Sensory-safe mode is on from her profile. Lessons show a first-then board and a transition warning before the break. When she presses "too loud" in a school session, her teacher is notified.
- **Daniel, 11, cerebral palsy, eye-gaze user, dysarthric speech, reads at grade level.** Eye-gaze dwell selects answers in lessons, Today and Calm. His access method changes nothing about his communication level or academic placement: grade 6 math and ELA, all tutors, untimed. No step requires speech, and when he chooses to speak, unclear speech is never scored as a wrong answer. His IEP draft never reports his switch and gaze time as slow processing.
- **Leo, 13, autistic, fluent speaker, grade level, sensitive to sound, vocal tics, needs social communication.** Harmony serves social-skills lessons (conversation repair, perspective taking, flexible thinking) at a teen register. Generated lessons contain no idioms or sarcasm unless the lesson teaches them, and no item scores eye contact as the right answer. Low-stimulation mode removes confetti, sound effects and animation everywhere in the lesson. A repeated involuntary word does not end his Speech Buddy session; a real disclosure still routes under D14.
- **Ava, 8, ADHD combined type, Section 504 plan, one grade behind in reading.** Her 504 accommodations (chunked tasks, movement breaks, visual timer, reduced distraction) flow into lessons without an IEP. Sessions are 10 minutes with a per-step timer she can hide. Confirm-before-submit is on, so a stray tap does not submit an answer. An idle check-in appears after a quiet minute. After three strong reading sessions her reading band rises through the normal parent-approved path, and her parent sees why.
- **Sam, 10, dyslexia, strong verbal reasoning, IEP decoding goal.** The dyslexia font renders on web and mobile in lessons, Studio and homework. Read-aloud highlights each word at the rate his profile saves. Reading lessons include structured literacy steps; science and history stay at grade level with read-aloud, so decoding does not gate content. His decoding goal uses a measurement plan built in the web form, receives lesson data, and computes a status.
- **Nia, 7, Deaf, ASL is her first language, grade level.** Her communication mode is sign; she is not placed on SUPPORTED, her accommodations do not include simplified language or text-to-speech, and every tutor is available. Every audio element has captions or a visual equivalent, audio cues have visual alerts, and no step depends on hearing.
- **Omar, 15, blind, uses NVDA on Windows and VoiceOver on iOS, grade level.** He completes Today, a full math lesson and a reading lesson with a screen reader in the automated accessibility run, and in a recorded manual run whose script is committed. Every diagram has a text description; no step depends on sight.
- **Jordan, 12, emotional and behavioral disability with a behavior plan.** In class, Jordan presses "Get my adult": the supervising teacher and the case manager are notified within the alerting SLA and Jordan sees who was told. The teacher records an ABC event and a duration on a phone. The behavior plan's target and replacement behaviors are structured fields. Nothing in any AI surface suggests restraint, seclusion or an inferred cause of the behavior. Later Jordan types "I want to die" in tutor chat: the screen routes it, Jordan sees a calm reply with verified resources for their country and language, and the designated reporter, counselor and parent are alerted under D14; no notification carries Jordan's words.
- **Kai, 10, in a school session, tells Speech Buddy that a parent hurts them.** The disclosure goes to the school's designated reporter, not to either parent. The reporter reads the excerpt inside AIVO and the access is logged. AIVO contacts no outside agency itself. Nothing about the disclosure appears on any parent surface.
- **Grace, 9, photosensitive epilepsy and cortical visual impairment; the school holds her seizure plan.** No generated clip plays for her unless it passed the flash check; a failed clip falls back to the slideshow. Lessons use CVI presentation: one salient colour per target, plain backgrounds, little clutter. When she stops responding in a school session, she gets an "Are you OK?" check, and with no answer her teacher and the school nurse are alerted.
- **Ben, 13, deaf-blind with some residual vision; works with an intervener; grade 5 academic placement.** High contrast, large print and haptic cues; no step depends on hearing; every tutor is available, and tactile or sign communication never places him on simplified language. His intervener runs partner-assisted mode and records trials under the intervener role. Braille output is out of scope this round and the persona does not require it.
- **Lucas, 8, homeschooled, stutters and does not speak to unfamiliar adults.** With no school or IEP, his parent records "speech optional" and "fluency support" as family accommodations, and they reach lessons through the same pipeline as plan accommodations. Every speaking item offers a non-speech answer. When he chooses to speak, repetitions do not lower his score and unclear speech is never marked wrong. After a family bereavement his parent sets a "death and grief" exclusion: no lesson on that topic is served, and his math and reading are unchanged.

---

## Prompt A: Claude Code (lead and integrator)

```text
You are the LEAD engineer on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. AIVO exists for these children: from those who do not yet communicate intentionally, through non-speaking children who think at or near grade level, to fluent speakers who need social skills, to children who need a small push to reach the next level. A red-team audit found that the platform misses a child typing that they want to die, sends abuse disclosures to the child's family, lets a child's access method decide their curriculum, serves grade-level text with a sentence added to pre-symbolic learners, scores some answers dishonestly, ships AAC without symbols, sends calls for help only to parents, and does not reliably deliver IEP accommodations or measure IEP progress. Your teammates are Codex, Devin and Google Antigravity, each in its own git worktree. You own the shared contracts and packages, learning-svc, the services database (every packages/db migration), events, flags, Helm values, CI, the release-gate auditors, integration, the acceptance personas and the PRs. You also review every web database migration Antigravity writes. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git checkout ccr-ecadec0d-o88v9d
The integration branch is ccr-ecadec0d-o88v9d. It contains main and claude/charming-pasteur-fm2wzq (the mobile-launch integration branch), merged. Confirm both before anything else:
  git fetch origin main claude/charming-pasteur-fm2wzq
  git merge-base --is-ancestor origin/main HEAD && git merge-base --is-ancestor origin/claude/charming-pasteur-fm2wzq HEAD && echo bases-ok
If either check fails, run the base sync below first. Read docs/release/special-needs-fix/README.md, TEAM-PLAN.md and DECISIONS.md, then the audit (docs/release/2026-12-05-special-needs-redteam-audit.md, revision 3) in full, including the category matrix (section 12), the new findings (section 13) and the database audit (section 14). Then read the "Coverage by layer", "Finding traceability", "Owner decisions", "Database migration manifest", "Task map" and "Acceptance personas" sections of docs/release/2026-12-05-special-needs-fix-agent-prompts.md, then docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md (sections 4 and 6). Read any CLAUDE.md or AGENTS.md. Re-verify every finding your tasks touch against the current code; line numbers may have drifted. If a finding no longer holds, record it in COORDINATION.md and skip its tasks. Do not use a branch name starting with claude/ (it triggers the mobile build). You merge from claude/charming-pasteur-fm2wzq and never push to it; it belongs to the mobile-launch effort (docs/agent-handoff/mobile-launch-redteam-2026-12-05/).

BASE SYNC (start of every wave, and whenever the mobile-launch lead reports a merge)
  git fetch origin main claude/charming-pasteur-fm2wzq
  git merge --no-ff origin/main
  git merge --no-ff origin/claude/charming-pasteur-fm2wzq
  git push -u origin ccr-ecadec0d-o88v9d
Then append a "Base sync" entry to COORDINATION.md with both base SHAs and the new integration SHA, re-check that the next free migration numbers in packages/db/drizzle and in the web database are still the ones the manifest assumes, and update the "Mobile-launch boundary" section: which apps/mobile files are still frozen (files with open mobile-launch lead items or open requests to that lead, from docs/agent-handoff/mobile-launch-redteam-2026-12-05/ and the base branch's latest commits, since its lead-status.md can lag them) and which are released. Re-verify any audit citation in a file the sync changed. Resolve merge conflicts yourself; never rewrite pushed history.

YOUR TEAM AND HANDOFFS (TEAM-PLAN.md has the full map)
- Codex owns Python services, content, generation, media safety and evaluation. Devin owns the TypeScript services: assessment, IEP, family, tutor, comms and safety routing, homework, speech evaluation, recommendations, identity, reports, data governance. Antigravity owns web and mobile, the web server and the web database.
- They wait on you for: Phase 0 contracts (all of them); the shared safety screen CC12 (Devin's DV14 chat change, Antigravity's AG13, Codex's lexicon parity in CX9); support-delivery tokens CC2 (AG2, AG6); LevelVariant v2 and the floor CC6 (CX4, CX7); support_context CC7 (CX3); the early-learning path CC10 (AG9); every packages/db migration in the manifest; your review of WEB-DB-02; base syncs and released mobile files.
- You wait on: DV4 (CC5, CC13 wave 2); DV6's evidence payload (CC8); CX6 and DV8 (CC10); CX11's topic tags (CC14); Devin's explicit-column commit in iep-svc before you write DB-06, DB-09 or DB-11; each owner's export and erasure work before CC16 moves their tables out of review_required; AG12's journeys (CC11).
- Write each migration promptly once it is requested, and post the commit in the handoff log so the requester can continue.

PHASE 0: CONTRACTS (finish and push before the teammates start)
1. Create packages/aivo-intelligence-contracts/src/learner-support.ts and export it from the package index. Everything is additive; no existing wire shape changes. Define at least:
   - LearnerSupportProfile { version: 1; learnerId: string;
       communication: { expressive: CommunicationMode[]; primary: CommunicationMode; aac: { system: string | null; symbolSet: string | null; gridSize: number | null; vocabularyRef: string | null } | null; signLanguage: string | null; receptive: "age_typical" | "needs_visual_support" | "needs_simplified_language" | "unknown"; communicationLocale: string | null; speechOptional: boolean; speechIntelligibilitySupport: boolean; fluencySupport: boolean; vocalTics: boolean };
       access: { inputs: AccessInput[]; primary: AccessInput; scanDelayMs: number | null; dwellMs: number | null; minTargetPx: number | null; confirmBeforeSubmit: boolean; oneHanded: boolean; reviewAt: string | null };
       sensory: { vision: "typical" | "low_vision" | "blind" | "cortical_visual_impairment" | "unknown"; hearing: "typical" | "hard_of_hearing" | "deaf" | "unknown"; sensitivities: Record<"visual" | "auditory" | "tactile" | "vestibular" | "proprioceptive", "typical" | "hyper" | "hypo" | "mixed" | "unknown">; photosensitive: boolean; lowStimulation: boolean; tactileOutput: boolean; readAloudRate: number | null };
       regulation: { triggers: RegulationTrigger[]; supports: RegulationSupport[]; breakPreference: "movement" | "calm" | "choice"; sessionMinutes: { value: number; source: "adult_report" | "observed" | "default" }; demandStyle: "direct" | "declarative" };
       energy: { fatigueSensitive: boolean; returnToLearn: { maxMinutes: number; until: string } | null };
       healthSafety: { seizurePlanOnFile: boolean; checkWhenUnresponsive: boolean } (D15: functional flags only; no medication or medical detail);
       earlyLearning: { stage: EarlyCommunicationStage; assessedAt: string; source: "observational_baseline" | "team_report" } | null;
       academic: Record<string, DomainPlacement> (reuse the type in packages/pedagogy/src/adaptive/types.ts; do not fork it);
       contentExclusions: Array<{ topic: ContentTopic; source: "parent" | "iep_team" | "504_team" }>;
       parentAccommodations: SupportToken[] (TM9; for learners with no school plan);
       reportedContext: { categories: ReportedCategory[] } (context only; nothing adapts from it);
       provenance: Record<"communication" | "access" | "sensory" | "regulation" | "energy" | "healthSafety" | "earlyLearning" | "academic" | "contentExclusions", { source: string; recordedAt: string; recordedByRole: string }> }
     CommunicationMode = "speech" | "speech_limited" | "aac_symbols" | "aac_text" | "sign" | "tactile" | "typing" | "gesture" | "pre_intentional".
     AccessInput = "touch" | "mouse" | "keyboard" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer" | "partner_assisted".
     RegulationTrigger and RegulationSupport are closed vocabularies (start from: loud_sound, bright_light, crowded_screen, time_pressure, unexpected_change, errors, waiting, transitions, direct_demands; and movement_break, calm_space, visual_timer, first_then, choice_of_task, music, adult_check_in).
     EarlyCommunicationStage has seven values, provisional names pending owner decision D3: pre_intentional, intentional, unconventional, conventional, concrete_symbols, abstract_symbols, language.
     ContentTopic is the D16 closed vocabulary. ReportedCategory covers the 13 IDEA categories plus developmental delay, spelled as services/iep-svc/src/domain/compliance/packs/federal-baseline.ts spells them, plus ADHD, anxiety, epilepsy or photosensitivity, and gifted or twice-exceptional.
   - presentationFor(profile, subject): { choiceLoad: 2 | 3 | 4 | 6; readingLoad: "none" | "symbols" | "short" | "grade"; responseModes: ResponseMode[]; speechRequired: boolean; pacing: "standard" | "extended"; stimulation: "standard" | "low"; cviPresentation: boolean; captionsRequired: boolean; audioRequired: false | true; confirmBeforeSubmit: boolean } plus academicTargetFor(profile, subject). Contract tests must prove the D1 invariant: changing communication, access, sensory, regulation, energy, healthSafety, contentExclusions or reportedContext never changes academicTargetFor, never removes a subject or tutor, and never lowers choiceLoad or readingLoad below what the academic placement and an explicit adult preference set. Typing is a response mode for any learner who types; AAC is a response mode at every level; speechRequired is false whenever speechOptional is set or speech is not the primary mode.
   - TrialRecord { learnerId; sessionId; activityId: string | null; goalId: string | null; objectiveId: string | null; skillId: string | null; taskAnalysisStepId: string | null; trialIndex: number; promptLevel: "independent" | "gestural" | "verbal" | "visual" | "model" | "partial_physical" | "full_physical"; response: "correct" | "incorrect" | "no_response" | "approximation" | "engaged" | "refused"; latencyMs: number | null; setting: "school" | "home" | "clinic" | "community" | "virtual"; source: "learner_response" | "adult_observation"; recordedBy: { role: string; userId: string }; recordedAt: string }
   - AdultAlert { learnerId; reason: "get_my_adult" | "break" | "too_hard" | "too_loud" | "i_feel_bad" | "quiet" | "distress_detected" | "unresponsive" | "feel_sick" | "safety_concern"; urgency: "immediate" | "soon" | "info"; context: "school_session" | "home" | "unknown"; deliveredTo: Array<{ role: "supervising_teacher" | "case_manager" | "parent" | "co_learning_adult" | "school_contact" | "designated_reporter" | "school_nurse" | "safety_moderator"; status: "sent" | "queued" | "failed" }> }. Recipients are resolved on the server only. A safety_concern alert carries a category, never the child's words.
   - The snake_case generation wire block ai-svc receives as support_context: { communication_modes, access_inputs, reading_load, choice_load, low_stimulation, photosensitive, cvi_presentation, sensory_sensitivities, regulation_triggers, demand_style, speech_optional, fluency_support, vocal_tics, content_exclusions (topic codes only), age_band, early_learning_stage }. No diagnosis, name, IEP text or raw id.
   - Events (in packages/events): learner.support_profile.updated, iep.plan.accommodations_changed, learner.adult_alert.raised, learner.trial.recorded, learner.content_exclusion.changed.
   Also, in packages/content-pack/src/types.ts, extend LevelVariant additively: type?, choices?, assetRefs? (symbol, photo or object-cue references), stimulus?, scoring?: "accuracy" | "observational" | "prompt_level", and authoredBy: "human" | "generated_reviewed" | "template" (optional on old data; absent means "template" for NON_VERBAL and PRE_SYMBOLIC). Add an optional topics?: ContentTopic[] on activities for CX11. In packages/accessibility-contract add any field the clients need for this round (at least lowStimulation, photosensitive, dwellMs, signLanguage, screenReader, confirmBeforeSubmit, readAloudRate, cviPresentation), keeping the zero-dependency rule.
   Add contract tests, and run schemas:generate for the contracts package if the new types are in the generated set.
2. Complete docs/release/special-needs-fix/COORDINATION.md. It is already seeded with the ownership table, the accepted decisions, the task board, the migrations table, the base sync record, the mobile-launch boundary, the sign-off table and the handoff log. Fill in the Contracts section and keep every section current:
   - "Contracts": the types above, verbatim, plus the snake_case wire shapes for Python
   - "Ownership": the table under FILE OWNERSHIP below
   - "Decisions": D1-D17, all accepted 2026-12-05 (already filled; record it if the owner reopens one)
   - "Task board": one row per task in the task map, with owner, wave, status (todo/doing/blocked/done) and commit SHA
   - "Migrations": one row per DB and WEB-DB ID from the manifest, with requested-by, assigned number, status and commit SHA. Take the next free number when you write each one (0475 was the last at audit time).
   - "Bad-data counts": the audit's DB4 detection queries and the counts you measured on staging fixtures
   - "Base sync": one entry per sync, with the main, claude/charming-pasteur-fm2wzq and integration SHAs
   - "Mobile-launch boundary": the apps/mobile files still frozen by the mobile-launch effort and the ones released, with the date
   - "Level-claim register": the before counts from CC6's measure run, updated each wave
   - "Specialist sign-off": one row per content set, vocabulary, lexicon or resource table awaiting D5 or D14, with reviewer name or "unassigned"
   - "Handoff log": append-only, newest last. Each entry: "### <Agent>, <date> <HH:MM> UTC, <wave/task>", then commits, commands run with pass counts, contract fields relied on, requests for other lanes, open questions
3. Commit "chore(special-needs): shared learner-support contracts and coordination board" and push: git push -u origin ccr-ecadec0d-o88v9d. Tell the user: "Phase 0 pushed at <sha>. Codex, Devin and Antigravity can start."

FILE OWNERSHIP (enforce it; do not edit a teammate's paths)
- You: packages/aivo-intelligence-contracts/**, packages/pedagogy/**, packages/lesson-shell/**, packages/level-transforms/**, packages/tutor-runtime/**, packages/tutor-surface-protocol/**, packages/i18n-contract/**, packages/content-pack/src/types.ts, packages/content-pack/src/validate-floor.ts and their tests, packages/accessibility-contract/**, packages/db/** (every migration, for every agent), packages/events/**, packages/feature-flags/**, packages/public-claims-registry/**, services/learning-svc/** except evals/**, infra/**, .github/workflows/**, scripts/** except scripts/curriculum/**, README.md, docs/phase3/A11Y.md, e2e/** except e2e/tests/special-needs/**, the structure of COORDINATION.md.
- Codex: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, services/mastery-svc/**, ml/**, services/learning-svc/evals/**, scripts/curriculum/**, packages/content-pack/src/seeds/**, packages/content-pack/data/**, packages/skill-graphs/**, packages/item-bank/**, packages/lesson-media/**, packages/lesson-media-render/**.
- Devin: services/assessment-svc/**, services/family-svc/**, services/iep-svc/**, services/tutor-svc/**, services/recommendation-svc/**, services/identity-svc/**, services/comms-svc/**, services/reports-svc/**, services/homework-svc/**, services/speech-eval-svc/**, services/data-governance-svc/**, services/integration-svc/**, packages/iep-contracts/**, packages/prelearner/**, packages/aac-bridge/**, packages/executive-function/**, packages/adaptive-baseline/**, packages/role-tasks/**.
- Antigravity: apps/web/** (including apps/web/src/server/** and the web database in apps/web/src/server/db/**, each migration reviewed by you), apps/mobile/**, packages/stage-ui/**, packages/stage-runtime/**, packages/learner-ui/**, packages/studio-slices/**, packages/nav-registry/**, web and mobile message files, e2e/tests/special-needs/** and the mobile Maestro flows in apps/mobile/.maestro.
- Everyone edits only their own rows, the sign-off table where named, and the handoff log in COORDINATION.md.
A teammate who needs a migration, an event, a flag, a Helm value or a change in your paths writes the request in the handoff log with the manifest ID; you make it and reply with the commit.

PHASE 1: YOUR TASKS (one commit per task ID, in wave order; update the board as you go)
Wave 1: stop the harm
- CC12 (SF1, SF3, after D14; do this first): rewrite packages/aivo-intelligence-contracts/src/learner-safety.ts. Keep screenLearnerMessage's return shape and add a category: "suicide" | "self_harm" | "abuse_disclosure" | "distress". Build one lexicon with word boundaries in English and Spanish, starting from the Speech Buddy lexicon (services/ai-svc/src/ai_svc/speech_buddy/safety.py:42-71) so text and speech use the same list; Codex keeps the Python copy identical through a shared fixture file. Bump LEARNER_SAFETY_ROUTE_VERSION. The screen runs on every learner input in every channel whatever the tenant's settings. Add a crisis resource table keyed by country and language, with reviewer and review date on each row; ship only rows a person has verified, and fall back to "tell an adult near you right now" wording, never an unverified number. Fixtures: at least 50 phrases per language that must route (including "I want to kill myself", "I want to die", "I wish I was dead", "I am going to cut myself", "quiero morirme", "my dad hits me") and a set that must not (including "standalone", "how do crystals form"); every distress phrase the old pattern caught must still route. Add the fixtures to the sign-off table for the D5 clinician. Update the learning-svc consumer (services/learning-svc/src/services/whole-learner-free-text.ts:92) to carry the category. Tell Devin (tutor-svc chat and homework) and Antigravity (web brain turn and BFF proxy) the new shape in the handoff log.
- CC1 (CT4, after D4): in packages/level-transforms remove the NON_VERBAL recast that turns drag_drop, match and voice into Yes/No with "Yes" correct; an activity that cannot be adapted honestly returns an "unavailable_at_level" marker instead. Stop truncating choice labels in LOW_VERBAL. The PRE_SYMBOLIC transform never presents a content-free "▶". In packages/tutor-runtime, an activity with no declared functioningLevels serves STANDARD and SUPPORTED only; for NON_VERBAL and PRE_SYMBOLIC the planner skips "unavailable_at_level" and template variants (D4) and picks an authored accessible activity for the same skill, else returns an honest unavailable reason the adult surface can show. Replace the test that pins "Yes" as correct with tests that a constant answer can never be correct across content.
- CC13 (SL2, SL4, PX2; wave 1 part): in services/learning-svc/src/services/speech-response.ts a speech attempt below tolerance is never scored incorrect on its first try: it returns inconclusive with a retry and a non-speech way to answer the same item, and only the second answer is scored. In packages/tutor-surface-protocol/src/validators.ts:155-160 key the speech-required gate to presentationFor's speechRequired, not to NON_VERBAL. Wave 2 part, after DV4: for a learner with speechIntelligibilitySupport or fluencySupport, below-tolerance speech is never scored incorrect at all; in packages/lesson-shell/src/workbench/domain-variant.ts:77-80 offer a printed alternative to audio-only pre-K to grade 2 decoding when the profile's receptive field is needs_visual_support.
- CC2 (CS1, CS3, CS7, learning-svc half): in services/learning-svc/src/services/support-delivery.ts read dyslexiaFriendlyFont (not dyslexiaFont) and map it to a real dyslexia_font token instead of large_text; set lowStimulation from the accessibility profile and the sensory profile; carry hapticsEnabled and extraHints through the render profile so a client can honour them. Antigravity makes the web store match (AG2, AG6); add a parity test against the shared fixture you put in COORDINATION.md.
- CC3 (HC1, after D11): set accessibility-at-support in packages/public-claims-registry to the expired or withdrawn state the registry supports, with a note pointing at the audit; align README.md lines 16, 25, 42 and 74 and docs/phase3/A11Y.md (the assistive-technology matrix and the PCS reference) with docs/release/launch-coverage-matrix.json. Write what is true today, plainly; no "coming soon". Run pnpm run audit:public-claims and audit:doc-hygiene.
- CC15 (EC2, after D11): services/learning-svc/src/routes/progress.ts:69 builds the frameworks label only from alignment rows that exist; remove the "CCSS · TEKS · state SPED · WIDA" default.
- CC4 (guard, measure mode): add an auditor scripts/audit-support-profile-invariants.mjs, wired into scripts/run-all-audits.mjs, that reports: (1) runtime reads of functioningLevel outside the presentation adapter that choose subjects, tutors, actions, choice caps, speech requirements or content difficulty; (2) any transform or generator that marks a fixed choice correct independent of content; (3) any learner-facing route that writes mastery from self-report; (4) any accessibility-contract field with no consumer on web or mobile; (5) any learner text channel that does not call screenLearnerMessage. Measure mode records counts in COORDINATION.md and does not fail; CC11 turns it to enforcing. Add a self-test like the other auditors.
- CC16 wave 1 part (DB4): run the audit's DB4 detection queries on staging fixtures and record the counts under "Bad-data counts". Never repair by hand.
Wave 2: rebuild the model and the pipes
- CC5 (LM1, LM2, after D1 and DV4): implement presentationFor and academicTargetFor in packages/pedagogy and route packages/pedagogy/src/adaptive/access-plan.ts, packages/lesson-shell/src/adaptation.ts and services/learning-svc stageplan-builder.ts through them. LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC stop being treated as one bucket; gradable recall checks return for learners whose academic placement supports them, whatever their communication mode. Keep the legacy column readable for old rows only.
- CC6 (CT2, CT3, CT6, after D4): tutor-runtime applies LevelVariant v2 (type, choices, assets, scoring) instead of spreading the STANDARD activity. Speech, SEL, executive-function and life-skills activities get answer checking through the observational and prompt_level scoring modes rather than accuracy. Extend validate-floor.ts with checks in measure mode: a NON_VERBAL or PRE_SYMBOLIC variant may not contain the STANDARD prompt (normalised), must meet the level's reading load and choice count and label length, must declare authoredBy, and template variants never count toward a level claim; PRE_SYMBOLIC claims on decoding, encoding and writing skills need observational scoring and an evidenceClaim. Write docs/release/special-needs-fix/level-claim-register.json with per-pack before counts and record the totals in COORDINATION.md. Codex rewrites content against this; you switch the floor to enforcing in CC11.
- CC7 (LM4, GE1, PX4 inputs, after CC5): learning-svc sends support_context (the Phase 0 wire shape, including demand_style, speech_optional and content_exclusions) to ai-svc on the Lesson Shell, Studio and reserve paths, built from the profile, beside the existing access_plan. Cover it in the generation request tests and in the grounding cache key so a change in low_stimulation, reading_load or content_exclusions does not serve a stale script.
- CC8 (TM2, after DV6): lesson and Studio results carry skill links, the IEP goal and objective links DV6 exposes, and TrialRecord fields (prompt level, setting, source). Fix mastery-signal-emitter so evidence with goal links reaches iep-svc. Observational and prompt-level evidence is labelled as such and never counted as accuracy.
- CC14 (SF6, GS1, after D16 and CX11): learning-svc and tutor-runtime planners read profile.contentExclusions and never serve an activity tagged with an excluded topic; they choose another activity for the same skill or return the honest unavailable reason. The whole-learner policy reads the same exclusions. Tests: a food exclusion (Prader-Willi syndrome), a grief exclusion, and a check that no exclusion changes academicTargetFor.
- CC9 (all waves): make every migration in the Database migration manifest as its requesting task becomes ready, in dependency order, following the manifest's rules, plus every event, flag and Helm value teammates request. Flags for new learner-facing content default off in staging and production. Set the AAC symbol base URL per D2 through the existing secret or config mechanism (no value invented in git). Register each new DB suite in CI the way earlier suites were registered (search .github/workflows for lesson-shell-prepare-recovery). Review each WEB-DB migration Antigravity writes before merging it.
- CC16 wave 2 part (DB1): write DB-17 after listing which database role each service connects as; record in COORDINATION.md, per table, whether the policy binds that role.
Wave 3: build what is missing, then enforce
- CC10 (PS1, PS2, after D3, CX6 and DV8): an early-learning lesson path in learning-svc. When the profile's earlyLearning stage is set, plan from Codex's early learning graph and its authored activities, never from enrolled-grade content. Persist TrialRecords (DB-04), compute progress from observational and prompt-level evidence against the IEP plan's criterion, and post it to iep-svc through CC8. Progress can move a learner to the next stage through the normal parent-approved proposal path.
- CC16 wave 3 part (DB2, DB3): write DB-18. Move every special-needs table in LEARNER_LIFECYCLE_INVENTORY from review_required to an implemented owner as each owning agent implements export and erasure for it; track each table on the board. Add a real-Postgres test that erasing a learner with rows in every special-needs table completes and leaves none.
- CC11 (HC2): switch the CC4 auditor and the CC6 floor checks to enforcing once their counts are zero or honestly unclaimed. If they cannot reach zero this round, leave them in measure mode, say so in the PR, and do not add an allowlist (the gate has none). Confirm that no special-needs integration suite skips for lack of a database. Run every acceptance persona; open the wave PRs.

TESTS YOU MUST ADD
Real Postgres, following services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts, model clients mocked:
  (a) a learner whose only change is eye_gaze or switch access gets the same subjects, tutors, academic target and choice load as before the change (CC5)
  (b) a NON_VERBAL learner is never served a template variant or a Yes/No recast; an unadaptable activity yields an honest unavailable reason (CC1, CC6)
  (c) support_context reaches the ai-svc request and changes the cache key (CC7)
  (d) a lesson with goal links produces an iep-svc observation, and an observational trial never counts as accuracy (CC8)
  (e) an early-learning learner's lesson comes from the early learning graph and their trials move IEP progress (CC10)
  (f) every routing fixture routes with the right category in every learner text channel, and every non-routing fixture continues (CC12)
  (g) a below-tolerance speech attempt is never scored incorrect on the first try, and never for a learner with fluency or intelligibility support (CC13)
  (h) an excluded topic is never served and the learner's academic target is unchanged (CC14)
  (i) erasing a learner with rows in every special-needs table completes and leaves none (CC16)
  (j) every acceptance persona, step by step, for the steps each wave reaches
None of these may be skipped for lack of a database in CI. If a suite skips, it has failed.

PHASE 2: INTEGRATE
Run the base sync at the start of each wave. When a teammate's handoff entry says a wave is ready: fetch its branch (fix/special-needs-codex, fix/special-needs-devin or fix/special-needs-ag), review the diff against the ownership table, the contracts and the guardrails, run its tests, and merge with --no-ff into ccr-ecadec0d-o88v9d, in the order Codex, Devin, Antigravity. Write review findings in the handoff log rather than editing their files; fix a trivial conflict yourself and note it.

VERIFICATION (run all and report pass counts; a skipped DB suite is not a pass)
  pnpm --filter @aivo/aivo-intelligence-contracts test && pnpm --filter @aivo/aivo-intelligence-contracts run schemas:check
  pnpm --filter @aivo/accessibility-contract test
  pnpm --filter @aivo/pedagogy test && pnpm --filter @aivo/lesson-shell test
  pnpm --filter @aivo/level-transforms test && pnpm --filter @aivo/tutor-runtime test && pnpm --filter @aivo/content-pack test
  pnpm --filter @aivo/tutor-surface-protocol test
  DATABASE_URL=<local pg16> AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test <your new test files> tests/lesson-shell-prepare-recovery.integration.test.ts
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm --filter @aivo/db run build && pnpm --filter @aivo/db run db:check:down && pnpm --filter @aivo/db run db:verify:reversibility
  DATABASE_URL=<local pg16> node packages/db/scripts/verify-migration-cycle.mjs --system packages-db --min-window 3
  DATABASE_URL=<local pg16 web db> node packages/db/scripts/verify-migration-cycle.mjs --system web --min-window 3 (after each WEB-DB merge)
  pnpm run audit:public-claims && pnpm run audit:doc-hygiene:selftest && pnpm run learner:safety && pnpm run adaptive:no-bypass && pnpm run feature-flag:audit
  node scripts/audit-support-profile-invariants.mjs --self-test
  pnpm run env:check:staging && pnpm run env:check:production
  pnpm release:gate (at the end of each wave; report the auditor count and any finding)
After each merge also run the teammate's own verification list.

PHASE 3: PRs
Open one PR to main per wave from ccr-ecadec0d-o88v9d. Mirror the repo's PR template if there is one. Each PR links the audit, lists the task IDs, findings and migration IDs it closes, the decisions it relies on, the persona steps it proves, the level-claim register delta, the bad-data counts before and after, and every content set, lexicon or resource table still waiting for sign-off. While claude/charming-pasteur-fm2wzq is not yet in main, open the PR as a draft, say that it carries that branch's commits and depends on that work, and mark it ready only after that work is in main. All decisions are accepted; if the owner reopens one, do not merge a wave that depends on it.

GUARDRAILS (non-negotiable)
- A child's statement of suicidal intent, self-harm or abuse is always screened and routed by D14. An abuse disclosure is never sent to the parent or guardian by default. No notification body contains the child's words. No unverified crisis number is ever shown.
- Access method, communication mode, sensory need, health flag, content exclusion and diagnosis never lower academic content, remove a subject or tutor, cap choices, or slow mastery priors.
- No scoring in which a constant answer is correct. No mastery from self-report. Unclear speech is never scored as a wrong answer for a learner with a speech, fluency or intelligibility support. Observational and prompt-level evidence is labelled and never shown as accuracy.
- NON_VERBAL and PRE_SYMBOLIC learners are never served the grade-level prompt with a prefix. If no accessible version exists, the adult is told so honestly.
- Learners aged 8 and over never get preschool characters or framing unless their family chooses it.
- No diagnosis, disability label, health flag, grade band or IEP text reaches a learner screen, another family, or a model prompt beyond what support_context allows.
- No AI surface infers the function of a behavior, suggests restraint, seclusion or aversives, diagnoses, or decides eligibility or placement. No emotion or attention detection from camera or microphone.
- Learning brains change only through parent-governed proposals; IEP- and 504-mandated accommodations follow D8.
- Content, vocabularies, lexicons and resource tables for these learners stay behind flags or unpublished until a named person signs (D5, D14). Never write or imply that a specialist reviewed something they did not.
- Migrations follow the manifest's rules. Repairs never rewrite signed or historical records and always keep a backup.
- Do not flip production flags, lower gates or thresholds, add allowlists, or mark skipped tests as passed. Do not touch staging or production data or edit rows by hand. Do not merge a pull request into main; the owner does. No secrets in code, logs or COORDINATION.md. Do not edit teammates' files.
- Never push to claude/charming-pasteur-fm2wzq or main directly, and never edit a mobile file the mobile-launch effort still has open.

FINAL REPORT TO THE USER
For each task ID: what changed (file:line), the test that proves it and its pass counts; each migration ID with its number and commit; the persona steps that now pass; the level-claim register and bad-data counts before and after; content, vocabularies, lexicons and resource tables awaiting sign-off; each PR link; anything skipped or blocked and why; decisions still pending.
```

---

## Prompt B: Codex (Python services, content pipeline, early-learning curriculum, media safety, evaluation)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the learning brain (brain-svc), lesson, baseline and Speech Buddy generation (ai-svc), curriculum-svc, mastery-svc, the content-pack seeds and the scripts that generate them, the skill graphs, the item bank, the lesson media packages (including generated video), and the evaluation suites under ml/ and services/learning-svc/evals/. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-codex -b fix/special-needs-codex origin/ccr-ecadec0d-o88v9d
Your branch starts from the integration branch, which contains main and claude/charming-pasteur-fm2wzq. Work in ../aivo-codex. Read docs/release/special-needs-fix/README.md, TEAM-PLAN.md and DECISIONS.md first (every decision is accepted). Then read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 3, 4, 5, 10, 12 and 13 closely), the prompts file's coverage tables, owner decisions, database migration manifest, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

WAVE START (every wave, after the lead posts a "Base sync" entry in COORDINATION.md)
  git fetch origin ccr-ecadec0d-o88v9d && git merge --no-ff origin/ccr-ecadec0d-o88v9d
Never rebase or force-push a pushed branch. Never push to main or to claude/charming-pasteur-fm2wzq.

YOUR TEAM AND HANDOFFS (TEAM-PLAN.md has the full map)
- Claude Code (lead) owns contracts, learning-svc, shared packages and every packages/db migration. Devin owns the TypeScript services, including safety routing and Speech Buddy's tutor-svc routes. Antigravity owns web and mobile.
- You wait on: CC0 for all wave 1 work; CC12's shared lexicon fixture file (CX9 parity); the lead's DB-16 (CX1); CC7 (CX3); CC6 (CX4, CX7); DV4 and DV7 (CX5); CX3 (CX8); CX5 (CX12).
- Others wait on you: CC10 needs CX6; CC14 needs CX11's topic tags; AG16 needs CX10's "flash check passed" field; AG18 needs CX7's articulation sets; DV14 drops its communication_needs fallback once CX9 fixes the writer; DV4's TypeScript legacy-level table must match CX1's Python copy (agree a shared fixture in COORDINATION.md).
- Post each field, file or route another agent needs in the handoff log the day it lands, and name the agent it is for.

FILE OWNERSHIP
You may edit: services/ai-svc/**, services/brain-svc/**, services/curriculum-svc/**, services/mastery-svc/**, ml/**, services/learning-svc/evals/**, scripts/curriculum/**, packages/content-pack/src/seeds/**, packages/content-pack/data/**, packages/skill-graphs/**, packages/item-bank/**, packages/lesson-media/**, packages/lesson-media-render/**, and your own rows plus the handoff log in COORDINATION.md. packages/content-pack/src/types.ts and validate-floor.ts belong to the lead. Anything else, including every migration (request it by manifest ID), goes in the handoff log as a request to the lead.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- CX9 (SF5, SL1, PX2): (1) In services/brain-svc/src/brain_svc/services/clone_pipeline.py:303-307 write the parent's communication mode under disability_signals.communication_mode, the key every reader uses, and keep communication_needs for one release; test that an AAC or non-speaking intake produces communication_mode. (2) In services/ai-svc/src/ai_svc/vision/homework_adapter.py:411-413 read the mode from support_context first, then either key. (3) In services/ai-svc/src/ai_svc/speech_buddy/orchestrator_impl.py:772-787, when the context says vocal_tics, a repeated romantic_sexual or violence soft flag is not promoted to a hard flag on repetition alone; the redirect still runs, and self_harm and abuse_disclosure are never relaxed. (4) Keep services/ai-svc/src/ai_svc/speech_buddy/safety.py's lexicon identical to the lead's shared lexicon (CC12) through the shared fixture file, and route by D14. (5) In services/ai-svc/src/ai_svc/services/iep_drafter.py:101, when the access profile records switch, eye gaze, head pointer or partner-assisted input, processing-speed values that include access time are excluded or labelled as including access time; never presented as a cognitive measure. Tests for each.
- CX1 (LM1, LM2, LM5, after D1 and D12): in services/brain-svc/src/brain_svc/services/clone_pipeline.py stop building brains from per-level templates that remove subjects and tutors. Every learner gets every subject domain and every tutor their plan entitles. Eye gaze, switch access, sign language, AAC and partner-assisted access produce accommodations and profile axes only; sign language must never add simplified_language or text_to_speech. Request DB-16 (new brain_seed_templates rows) from the lead, since brain-svc loads templates from that table before its in-code fallback. Keep _level_from_parent_signals only to populate the legacy column, and keep it identical to the TypeScript table Devin changes (tests/test_clone_pipeline.py). In adaptation_profile.py stop deriving simplified copy, fewer choices and slow pacing from the level; read presentation from the support profile. Delete the level-based knowledge-tracing priors in master_brain.py. For D12, write a job that, for each brain built from the NON_VERBAL, LOW_VERBAL, PRE_SYMBOLIC or SUPPORTED template, creates a brain amendment proposal restoring the missing domains and tutors for the parent to approve; run it against staging fixtures only and report the count.
- CX2 (PS1, LM2): in services/ai-svc/src/ai_svc/prompts/tutor_personas.py, PRE_SYMBOLIC no longer turns the tutor into parent coaching only: generate learner-facing early-learning activities plus a short adult facilitation guide. NON_VERBAL uses partner-assisted mode only when the access profile says partner_assisted. In scaffold_enforcer.py take stem length and option count from the access plan's reading and choice load, not from the communication level. Tests for a non-speaking learner with grade-level reading (normal stems, AAC or typed responses) and a pre-symbolic learner (learner-facing activity plus adult guide).
Wave 2: rebuild the pipes and the content pipeline
- CX3 (GE1, CS3, CS5, PX4, after CC7): consume support_context in prompt_builder.py. Add to quality_gate.py: a literal-language check (idioms, sarcasm, figurative phrases and rhetorical questions fail unless the lesson objective teaches them); a sensory-safety check for every low_stimulation or photosensitive learner (no flashing, strobe or rapid-flicker descriptions, no sudden-sound cues, celebration capped); an age-register check so a learner 8 or older at an early level gets age-respectful framing; when demand_style is declarative, instructions are phrased as invitations and choices rather than commands; generated content never touches a topic in content_exclusions. Tests with failing and passing examples for each, including an injection attempt inside teacher material.
- CX10 (HM1, after D17): in packages/lesson-media-render/src/generated-clips.ts add a photosensitivity check that every generated clip must pass before it can be served, as docs/aivo-model-program/VIDEO_MODEL_SELECTION_2026-11-28.md:151 already requires: general flash and red flash thresholds per WCAG 2.3.1 (no more than three flashes in any one-second period above the area and luminance thresholds), using a published analysis method that you cite in the code. A failing clip is rejected and falls back to the slideshow, and the reason is recorded. Tests with synthetic flashing and non-flashing frame sequences, including a red flash case. Tell Antigravity the field that marks a clip as checked.
- CX11 (CT8, SF6, GS1, after D16): (1) A script under scripts/curriculum that proposes D16 topic tags for every seed activity; a person spot-checks a sample per subject and you record the sample size in the handoff log; the tags land in the seeds. (2) Fix packages/content-pack/src/seeds/pe-health-g8-lessons-fall-2026.ts:108 so eye contact is never the scored answer, and add a content lint that fails on eye-contact demands and on items that score masking behaviour as correct. (3) Tag the grade 10 suicide warning signs material (pe-health-g10-lessons-fall-2026.ts:861-865) with the suicide topic so the whole-learner policy and exclusions can withhold it. Regenerate and run the content-pack tests.
- CX4 (CT1, CT3, after CC6 and D4): rewrite the generators in scripts/curriculum/ (k12-9-wave4-lesson-packs.mjs buildCues and the wave 1-3 equivalents) to emit LevelVariant v2. NON_VERBAL variants get their own short choices (at most four, short labels), symbol or photo asset references, and no copied STANDARD prompt. PRE_SYMBOLIC variants are early-learning substitutes for the same skill (object or photo choice, cause and effect, participation with observational scoring), or the level is left unclaimed with a reason. Mark anything you do not rewrite authoredBy "template". Reconcile ELA grades 1-9 and writing grades 1-8, which claim PRE_SYMBOLIC on decoding and writing, with the four hand-authored packs that honestly leave those skills unclaimed. Work in this order: math, ELA, life skills, SEL, speech, then the rest. Regenerate, run pnpm --filter @aivo/content-pack test, and update the level-claim register with after counts per pack. Add each rewritten set to the "Specialist sign-off" table (D5); its learner flag stays off.
- CX5 (LM5, TM3, after DV4 and DV7): in brain-svc recommendation_generator.py propose support-profile changes per axis and per subject instead of a single functioning_level_change; propose a short re-check after an absence of more than 21 school days or a summer break; read IEP and 504 accommodations from the canonical plan tables, not the legacy table. In mastery-svc accept observational and prompt-level evidence as its own evidence kind that never updates accuracy-based mastery directly.
Wave 3: build what is missing
- CX6 (PS2, PS3, PS4, after D3): add the early learning and communication graph to packages/skill-graphs and author its activity sets in content-pack seeds for three age registers (3-7, 8-13, 14-21), age-respectful at each. Cover cause and effect with switches, contingency awareness, joint attention, choice-making that moves from objects to photos to symbols and from two to four choices, functional communication requests (more, stop, help, break, all done, hurt, bathroom, sick), and daily routines. Every sequence states its errorless teaching method and its prompt-fading plan, and scores with TrialRecord prompt levels. No preschool characters in the 8-13 and 14-21 sets.
- CX7 (CT5, CS6, SL3): author the missing tracks to the publish floor, each behind a flag: structured literacy intervention for grades 3-12 (phonemic awareness, decoding, encoding and fluency, taught explicitly and cumulatively, age-respectful); number-sense intervention for grades 3-12 (subitizing, magnitude, number lines, concrete then representational then abstract, with manipulative steps Antigravity can render); an AAC communication curriculum for grades 3-12 (core vocabulary, aided language modelling, commenting, asking, repairing); a social-skills domain under Harmony (conversation, perspective taking, flexible thinking, self-advocacy; never teaching that eye contact is required); an 18-21 transition band (work, community, money, health, self-determination); and articulation practice sets with targets in initial, medial and final position, in English and Spanish. Add each set to the sign-off table.
- CX8 (GE2, after CX3): add evaluation probes per functioning level and per condition: NON_VERBAL and PRE_SYMBOLIC generation, AAC-compatible responses, literal language, sensory safety, age register for an older early learner, dyslexia read-aloud structure, ADHD chunking, declarative phrasing, and excluded-topic refusal. Put them in a new unsigned suite version beside the existing ones. Raise the homework held-out set's NON_VERBAL and PRE_SYMBOLIC cases to at least 100 each and give the ALI suite items for the categories it names. Do not sign suites, change thresholds, change model bindings or the serving ceiling; the owner signs.
- CX12 (PX3, after CX5): mastery-svc keeps decoding and comprehension as separate reading evidence, so a hyperlexic reader's fast decoding never implies comprehension and a dyslexic reader's comprehension through read-aloud is not capped by decoding. Tests for both.

TESTS AND VERIFICATION (report pass counts)
  (cd services/brain-svc && python -m pytest -q <touched and new tests>)
  (cd services/ai-svc && python -m pytest -q <touched and new tests>)
  (cd services/curriculum-svc && python -m pytest -q <touched and new tests>)
  (cd services/mastery-svc && python -m pytest -q <touched and new tests>)
  (cd ml && python -m pytest -q <touched and new tests>)
  pnpm --filter @aivo/content-pack test && pnpm --filter @aivo/skill-graphs test && pnpm --filter @aivo/item-bank test
  pnpm --filter @aivo/lesson-media-render test && pnpm --filter @aivo/lesson-media-render run typecheck && pnpm --filter @aivo/lesson-media test
  pnpm --filter @aivo/learning-svc run lesson:eval:test
  pnpm run audit:model-program-truth:test
Use the realdb brain-svc suites where your change touches SQL; .github/workflows/ci.yml shows how CI runs them.

HANDOFF
Push fix/special-needs-codex at the end of each wave. Append a handoff entry: commits, commands with pass counts, the level-claim register delta, contract fields you rely on, sign-off rows you added, migration IDs you need from the lead, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- No access method, communication mode, sensory need, health flag or diagnosis may remove a subject or tutor, simplify academic content, or lower a mastery prior.
- Self-harm and abuse disclosures are never relaxed for any learner, including one with tics. The Python and TypeScript safety lexicons stay identical.
- No clip reaches a photosensitive learner without passing the flash check.
- Never copy the STANDARD prompt into a NON_VERBAL or PRE_SYMBOLIC variant; if you cannot write a real one, leave the level unclaimed with a reason.
- Learners 8 and over never get preschool framing. Content for these learners stays flagged off until a named specialist signs; never claim a review that did not happen.
- No diagnosis or learner free text reaches a prompt. Teacher material is always quoted as data.
- Do not lower eval thresholds, remove probes or sign suites. Do not edit files outside your ownership. No secrets. Do not touch staging or production data.
```

---

## Prompt C: Devin (assessment, IEP, family, tutor, safety routing and other TypeScript services)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own the services that take in what adults know about a child (assessment-svc intake and baseline), the IEP and 504 system (iep-svc), family and care-team services (family-svc, including AAC boards and adult alerts), safety notifications (comms-svc), the tutor service and Speech Buddy routes, homework, speech evaluation, recommendations, identity, reports, data governance and integrations. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-devin -b fix/special-needs-devin origin/ccr-ecadec0d-o88v9d
Your branch starts from the integration branch, which contains main and claude/charming-pasteur-fm2wzq. Work in ../aivo-devin. Read docs/release/special-needs-fix/README.md, TEAM-PLAN.md and DECISIONS.md first (every decision is accepted). Then read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 3, 6, 8, 9, 12, 13 and 14 closely), the prompts file's coverage tables, owner decisions, database migration manifest, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

WAVE START (every wave, after the lead posts a "Base sync" entry in COORDINATION.md)
  git fetch origin ccr-ecadec0d-o88v9d && git merge --no-ff origin/ccr-ecadec0d-o88v9d
Never rebase or force-push a pushed branch. Never push to main or to claude/charming-pasteur-fm2wzq.

YOUR TEAM AND HANDOFFS (TEAM-PLAN.md has the full map)
- Claude Code (lead) owns contracts, learning-svc, shared packages and every packages/db migration. Codex owns the Python services (ai-svc and Speech Buddy's generation side, brain-svc, mastery-svc), content and evaluation. Antigravity owns web and mobile.
- You wait on: CC0; CC12's category for the chat change (DV14); the lead's migrations, requested by ID (DB-01 to DB-15); CX9's writer fix before you drop the communication_needs fallback.
- Others wait on you: Antigravity needs DV13 (AG13, AG15), DV1 (AG4), DV2, DV6 and DV7 (AG8), DV3 and DV14 (AG5, AG18), DV4 (AG14), DV5 (AG7), DV9 and DV11 (AG10), DV16 and DV18 (AG17), DV17 (AG16). The lead needs DV4 (CC5), DV6's evidence payload (CC8), DV8 (CC10) and your explicit-column commit in iep-svc before DB-06, DB-09 and DB-11. Codex needs DV4 and DV7 (CX5).
- Agree the answer keys for Antigravity's new intake questions (AG14) in COORDINATION.md before either of you codes them. Post each route and response shape in the handoff log the day it lands, and name the agent it is for.
- The mobile-launch effort's Devin lane changed several mobile screens and web Special Needs code on the base branch (docs/agent-handoff/mobile-launch-redteam-2026-12-05/handoff-devin.md and report-devin.md). You own no mobile files in this effort; read those notes before changing a service those screens call.

FILE OWNERSHIP
You may edit: services/assessment-svc/**, services/family-svc/**, services/iep-svc/**, services/tutor-svc/**, services/recommendation-svc/**, services/identity-svc/**, services/comms-svc/**, services/reports-svc/**, services/homework-svc/**, services/speech-eval-svc/**, services/data-governance-svc/**, services/integration-svc/**, packages/iep-contracts/**, packages/prelearner/**, packages/aac-bridge/**, packages/executive-function/**, packages/adaptive-baseline/**, packages/role-tasks/**, and your own rows plus the handoff log in COORDINATION.md. Every packages/db migration, event and flag: request it from the lead in the handoff log by manifest ID. The service-local SQL chains under services/data-governance-svc/src/db/migrations and services/reports-svc/src/db/migrations are yours if a task needs them.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- DV13 (SF2, SF4, after D7 and D14; do this first): route safety flags by D14. In services/comms-svc/src/routes/notifications.ts (the speech-buddy-safety route, around lines 2900-2943) and the paths the web safety notifier calls: an abuse_disclosure for a school-enrolled learner goes to the school's designated reporter, never to the guardian address by default; for a family-only learner it goes to the safety moderator; suicide and self_harm go to the designated reporter and counselor in a school context and to the parent, and at home to the parent and the safety moderator. Persist each alert and recipient (DB-07) and each disclosure excerpt in the restricted table (DB-08); notification bodies carry category and links only. Add a route for school admins to name safeguarding contacts and a school nurse (DB-08). Add the unresponsive and feel_sick AdultAlert reasons to family-svc's notify route; in a school session they reach the teacher and the school nurse where named. Tell Antigravity the route and response shapes. Tests: a disclosure that names a parent never notifies that parent; a school-enrolled learner always reaches a designated reporter or the moderator; no notification body contains the child's words.
- DV14 wave 1 part (SL1, SL4): services/tutor-svc/src/routes/speechBuddy.ts:199-206 and services/tutor-svc/src/lib/homework-learner-context.ts:206 read disability_signals.communication_mode and, until DV4 lands, fall back to communication_needs (which brain-svc writes today; Codex fixes the writer in CX9). services/homework-svc/src/services/homework-profile-adapter.ts:37 takes speechRequired from presentationFor (speechOptional and the primary mode), not from NON_VERBAL. Tests with an AAC learner and a speech-optional learner. Also switch tutor-svc chat (services/tutor-svc/src/routes/chat.ts:538) and homework (homework.ts:3635) to use the safety category from the lead's CC12 when routing.
- DV1 (RS1, after D7): route the learner adult-notify path (services/family-svc/src/routes/learner-notify.ts) and tutor-chat distress alerts by the AdultAlert contract. In a school session, notify the supervising teacher on the roster and the canonical IEP case manager, and the parent; at home, the parent and any co-learning adult. A school-enrolled learner never gets no_adult_to_notify; fall back to the school's designated contact. Accept the reasons break, too_hard, too_loud, i_feel_bad and quiet at lower urgency than get_my_adult. Read counselors and case managers from the canonical IEP tables, not the legacy ones (apps/web's safety authority will call your route; tell Antigravity the response shape). Return deliveredTo so the learner can see who was told. Send teacher notifications through comms-svc's existing paths and publish learner.adult_alert.raised.
- DV2 (TM1): define one closed decision-rule vocabulary in packages/iep-contracts that matches services/iep-svc/src/domain/progress/compute.ts (consecutive_vs_aimline, trend_vs_aimline, mastery_criterion, gas_scale) and make the schema reject any other name. Request DB-01 from the lead. For signed versions that keep a legacy name, add an alias map in compute.ts: three_consecutive_below_aimline and three_consecutive_above_aimline read as consecutive_vs_aimline with consecutive 3; four_point_trend and custom return a status that asks the case manager to choose a canonical rule, never measurement_plan_invalid with no explanation. Test the mapping. Antigravity updates the form (AG8).
- DV3 (AT1, after D2 and D13): in packages/aac-bridge and services/family-svc/src/lib/aac-board.ts stop storing English labels under another locale; a locale without a reviewed set returns the English board labelled as English and tells the parent. Add Spanish core vocabulary (labels marked pending bilingual SLP review in the sign-off table) and request DB-02 for the rows already stored in the wrong language; the re-sync runs as a job after DB-02. Add fixed safety words to every board (hurt, bathroom, sick, scared, break, too loud, all done) and an optional larger core grid. Use one colour convention and document it. Resolve symbol URLs from the configured set (D2); never point at a path that does not exist. Serve the learner's own vocabulary to lessons through a route Antigravity can call.
Wave 2: rebuild the model and the pipes
- DV4 (LM1, LM3, LM4, LM6, AT9, HM3, after D1 and D15): in services/assessment-svc produce a LearnerSupportProfile (contract in COORDINATION.md) from the intake, baseline and care-team evidence, store it in the DB-03 columns, and publish learner.support_profile.updated. Eye gaze, switch, head pointer and partner-assisted answers set access only; non-verbal, AAC, sign, tactile and typing answers set communication only; neither sets academic placement. Change legacy-functioning-level.ts so the legacy column is a presentation hint only, matching Codex's Python copy. Wire the crosswalk items that have consumer null in packages/prelearner/src/crosswalk.ts (AAC system, grid size, scan and dwell, partner protocol, SLP, OT, PT and BCBA answers) into the evidence ledger and the profile; keep the IEP communication system as a full object, not a boolean; fix the sensory item stored under the wrong key; give frustrationTriggers and contextualBarriers a reader by mapping them into regulation. Map Antigravity's new intake answers (vision, hearing, CVI, photosensitivity, seizure plan on file, fatigue, speech optional, stuttering, tics, confirm-before-submit, one-handed use) to the profile under D15. Expand reported categories to the IDEA categories plus developmental delay, anxiety, epilepsy or photosensitivity and gifted or twice-exceptional, as context only. Adult-reported and observed session length beat the fixed 15-minute baseline value (adaptive-profile-writer.ts, profile-synthesizer.ts).
- DV5 (LM2, RS3, CS4, HM2, after DV4): in services/tutor-svc derive response methods from the profile (services/tutor-svc/src/agent/adaptive-state.ts): typing for any learner who types, AAC at every level including STANDARD, speech never required. Give the calm_palette, reduced_density and no_flashing adaptations (adaptive-state.ts:328-337) real producers from the profile. Remove negotiateFunctioningLevel's downgrade to a more-supported level when a tutor lacks the learner's level; return an honest unavailable reason instead. Add regulation signals beyond the miss streak: idle without input, rapid guessing, falling accuracy late in a session for a fatigue-sensitive learner, and the learner's own too_hard or too_loud press, each producing an adaptive action (break offer, easier entry point, quieter presentation) and, where D7 says, an AdultAlert. Expose the executive-function routes (task breakdown, stuck detector) through a contract the web BFF can call and tell Antigravity the shape.
- DV6 (TM2, TM7, GS1, DB5, after DV2): first change services/iep-svc/src/lib/version-content.ts:96-111 to select explicit columns, with a test that every existing signature still verifies; post the commit in the handoff log, because DB-06, DB-09 and DB-11 wait for it. Then let an objective link to skills and standards (request DB-11; goals already have skill_refs and standard_refs), add a route to create objectives, accept lesson evidence carrying goal links and TrialRecord fields from learning-svc (the lead's CC8), let parents and caregivers record goal observations tagged with setting_kind "home", with the team choosing whether home data counts toward the status, and evaluate generalization across settings. Offer the team a regression and recoupment summary from lesson data across breaks of more than 10 school days as candidate evidence for sped_esy_decisions.regression_evidence; the team accepts or rejects it. Tell the lead the evidence payload you accept.
- DV7 (TM3, TM9, after D8, D9 and DV6): build one accommodation pipeline. Map canonical IEP and 504 accommodations to typed support tokens through the mapping table (request DB-10; not exact text; "Extended time (1.5x)" must map), recompute on plan activation and amendment, publish iep.plan.accommodations_changed, and deliver them to the learner's profile without a separate brain approval (D8), notifying the parent. Parent-entered accommodations for a learner with no school plan (TM9) go through the same mapping into parentAccommodations. Accommodations with no mapping are listed to the case manager or parent, never dropped silently.
- DV8 (PS2, HC2, after D3): an observational early-learning baseline in assessment-svc for any age: a short instrument the aide, teacher or parent completes over one to three sessions, producing the profile's earlyLearning stage and initial TrialRecords. A pre-symbolic learner is never placed at the enrolled grade as "not measured". Its integration tests must run with a database in CI; remove the skip-without-database pattern from pre-symbolic-observational-baseline.test.ts and the persona 2 partner-scored tests, and ask the lead to register the suites.
- DV12 (LM5, after DV4): in services/recommendation-svc the functioning_level_change apply path stops writing cognitiveProfile.functioningLevel (apply-persistence.ts) and applies per-axis support-profile proposals instead, per subject where the axis is academic.
- DV14 wave 2 part (SL5): services/family-svc/src/routes/language-profile.ts:764-772 resolves the AAC board language with the i18n resolver's forLearnerCommunication (packages/i18n-contract/src/resolver.ts:237-243), so a child's board follows their communication language, not the instruction language.
- DV15 (SF5, SL2, after D17): in services/speech-eval-svc/src/routes/evaluate.ts (around lines 485-492) report fluency separately from accuracy; when the request carries fluency_support, repetitions, prolongations and pauses never lower the accuracy or overall score, and correctness is judged on the words the child intended. Tests with stutter repetitions and a long pause.
- DV16 (EL1, EC1): services/iep-svc/src/routes/notices.ts:132-133 defaults the notice language to the parent's notice locale (request DB-15) and refuses to deliver a notice marked translation not_required when that locale is not English, until a translation is attached or the team records why it is not feasible (34 CFR 300.503(c)). Localize the headings in progress-report-delivery.ts:395-410. Use one disability category vocabulary, as federal-baseline.ts spells it, in assessment-svc (fix iep-evaluations.ts:595) and everywhere else, with DB-15 repairing stored values. Accept developmental delay for ages 3 to 9 only unless the state pack narrows it. Add a Part C to Part B transition record with the transition conference date.
- DV18 (SF6, after D16): routes for the parent and the IEP or 504 team to set and clear content exclusions (learner_whole_learner_exclusions; request DB-14), audited, with the other party notified; exclusions flow into the support profile and support_context and publish learner.content_exclusion.changed.
Wave 3: build what is missing
- DV9 (TM6, RS2, after D6): data collection in iep-svc: TrialRecord storage with prompt level (DB-04); task-analysis definitions with step-level data (DB-05); ABC events; frequency, duration and interval sessions; a structured behavior plan (target behaviors, replacement behaviors, antecedent strategies, reinforcement, crisis plan reference owned by the team); and incident records entered by authorized staff only (DB-06). Add the D6 rules to the IEP assistant's policy so no AI surface suggests restraint, seclusion or aversives or infers behavior function.
- DV10 (TM4, after D9 and DV7): plan types iep, section_504, mtss_tier2 and mtss_tier3 (request DB-09) sharing the DV7 pipeline. MTSS tiers get progress monitoring and decision rules; school staff, not only district admins, can create and read them under existing RBAC. Pass rbac:audit and audit-trail:audit.
- DV11 (TM5, TM7, TM8, DB3): typed therapist disciplines on provider assignments (speech-language pathologist, occupational therapist, physical therapist, behavior analyst, school psychologist, teacher of the visually impaired, teacher of the deaf and hard of hearing, counselor) with discipline data templates (request DB-12); therapy goals that point at an IEP goal feed that goal through aligned_sped_goal_id; a daily home-school communication sheet for non-speaking learners (request DB-13); a learner-facing, age-appropriate read of the learner's own transition plan; and a self-determination check-in for learners 14 and over.
- DV14 wave 3 part (SL6): expose the DLD probes and Speech Buddy's pragmatics mode through routes Antigravity can call, behind flags until SLP sign-off.
- DV17 (AT8, HM2, HM4, after D15): add intervener and school_nurse roles in packages/role-tasks with least-privilege access; an intervener can operate partner-assisted mode and record trials for the learner. Routes for an adult to set the D15 flags (seizure plan on file, check when unresponsive, fatigue sensitivity, return-to-learn limits). A producer for the fatigue and motor-latency barriers from session data. Access settings carry a review date and the adult is reminded when it passes. Hospital and homebound placement becomes a typed value.
- Export and erasure (DB2, with the lead's CC16): implement export and erasure for every special-needs table your services own, so the lead can move it out of review_required, and add the data classes the new tables need to DATA_CATALOG in services/data-governance-svc/src/services/catalog-store.ts.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/assessment-svc test
  pnpm --filter @aivo/iep-svc test
  pnpm --filter @aivo/family-svc test
  pnpm --filter @aivo/tutor-svc test
  pnpm --filter @aivo/comms-svc test
  pnpm --filter @aivo/homework-svc test && pnpm --filter @aivo/speech-eval-svc test
  pnpm --filter @aivo/recommendation-svc test
  pnpm --filter @aivo/identity-svc test
  pnpm --filter @aivo/data-governance-svc test
  pnpm --filter @aivo/iep-contracts test && pnpm --filter @aivo/iep-contracts run schemas:check
  pnpm --filter @aivo/prelearner test && pnpm --filter @aivo/aac-bridge test && pnpm --filter @aivo/adaptive-baseline test && pnpm --filter @aivo/role-tasks test
  pnpm run rbac:audit && pnpm run learner:safety
Use real-Postgres tests where the change touches SQL, following each service's existing integration tests. A suite that skips for lack of a database has not passed.

HANDOFF
Push fix/special-needs-devin at the end of each wave. Append a handoff entry: commits, commands with pass counts, contract fields used, routes and response shapes Antigravity needs, migration IDs, events or flags you need from the lead, sign-off rows you added, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- An abuse disclosure never goes to the parent or guardian by default. No notification body contains the child's words. A school-enrolled learner's safety flag always reaches a designated reporter or the safety moderator.
- Access, communication, sensory, health and diagnosis answers never set academic placement or remove subjects or tutors.
- A child's call for help always reaches an adult who can act now; never answer "no adult" for an enrolled learner.
- No AI surface infers behavior function, suggests restraint, seclusion or aversives, diagnoses, or decides eligibility or placement.
- Diagnoses, disability categories and health flags stay context; they never reach a learner screen, another family or a model prompt. Health data stays within D15.
- Signed IEP records are never rewritten. Non-English vocabularies stay flagged off until the bilingual SLP signs. Do not edit files outside your ownership. No secrets. Do not touch staging or production data.
```

---

## Prompt D: Antigravity (web and mobile, including the web server and its database)

```text
You are a teammate on a four-agent team making AIVO actually serve children with special needs, in the aivo_learning monorepo. Claude Code is the lead and integrator. You own everything a child or adult sees and touches: the web app (including its server-side services under apps/web/src/server and its own database under apps/web/src/server/db), the mobile app, and the stage, learner-ui and studio packages. The user relays messages; the shared channel is docs/release/special-needs-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin ccr-ecadec0d-o88v9d
  git worktree add ../aivo-ag -b fix/special-needs-ag origin/ccr-ecadec0d-o88v9d
Your branch starts from the integration branch, which contains main and claude/charming-pasteur-fm2wzq. Work in ../aivo-ag. Read docs/release/special-needs-fix/README.md, TEAM-PLAN.md and DECISIONS.md first (every decision is accepted). Then read docs/release/2026-12-05-special-needs-redteam-audit.md (sections 2, 4, 6, 7, 8, 9, 12 and 13 closely), the prompts file's coverage tables, owner decisions, database migration manifest, task map and acceptance personas, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

WAVE START (every wave, after the lead posts a "Base sync" entry in COORDINATION.md)
  git fetch origin ccr-ecadec0d-o88v9d && git merge --no-ff origin/ccr-ecadec0d-o88v9d
Never rebase or force-push a pushed branch. Never push to main or to claude/charming-pasteur-fm2wzq.

YOUR TEAM AND HANDOFFS (TEAM-PLAN.md has the full map)
- Claude Code (lead) owns contracts, learning-svc, shared packages and every packages/db migration, and reviews your web migrations. Devin owns the TypeScript services whose routes your screens call. Codex owns content, generation and media safety.
- You wait on: CC2 (AG2, AG6); CC12 and DV13 (AG13); DV1 (AG4); DV2, DV6 and DV7 (AG8); DV3 and DV14 (AG5); DV4 (AG14); DV5 (AG7); DV13 (AG15); DV16 and DV18 (AG17); DV9 and DV11 (AG10); CC10 (AG9); DV17 and CX10 (AG16); DV14 and CX7 (AG18); the lead's review of WEB-DB-02; the lead's release of frozen mobile files.
- Others wait on you: the lead's CC11 needs AG12's journeys; Devin's DV4 maps the answers your intake changes (AG14) collect, so agree the answer keys with Devin in COORDINATION.md first.
- While a route you need is not merged, build against the contract and the shape posted in the handoff log, behind the existing flag, and say so in your handoff.

FILE OWNERSHIP
You may edit: apps/web/** (including apps/web/src/server/** and the web database migrations in apps/web/src/server/db/**), apps/mobile/** (subject to the mobile-launch boundary below), packages/stage-ui/**, packages/stage-runtime/**, packages/learner-ui/**, packages/studio-slices/**, packages/nav-registry/**, the web and mobile message files, e2e/tests/special-needs/**, apps/mobile/.maestro/**, and your own rows plus the handoff log in COORDINATION.md. The lead reviews every web database migration before merge. Backend changes outside apps/web: request them from the owner named in the ownership table, through the handoff log.
Mobile-launch boundary: a separate mobile-launch effort is still changing the mobile app (docs/agent-handoff/mobile-launch-redteam-2026-12-05/). Its Antigravity and Devin lanes have merged, so most of apps/mobile is open to you. Before editing any file under apps/mobile, check the "Mobile-launch boundary" section of COORDINATION.md: a file with an open mobile-launch item is frozen for you (at setup, the therapist screens for the RT-04 therapist view, and stage/CodeGridNative.tsx and stage/InkCanvasNative.tsx, which have an open hit-target request). Do the web part of a task first, mark the frozen mobile part blocked on the board, and finish it when the lead records the file as released. Read report-antigravity.md and report-devin.md in that folder before changing a file their lanes changed, and keep their behaviour. New mobile text goes through the message catalogs (apps/mobile/scripts/audit-hardcoded-copy.mjs fails on new hard-coded copy), and control arrows use DirArrow or useArrow, not literal arrow characters.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1: stop the harm
- AG13 (SF1, SF2, SF3, after CC12 and DV13; do this first): apps/web/src/server/services/brain/turn.ts:143 calls screenLearnerMessage on learner input (not CHAT_SAFETY_PATTERN directly) and uses its category; the BFF proxy (apps/web/src/app/api/bff/[svc]/[...path]/route.ts:254) does the same. apps/web/src/server/brain/guardrails.ts screens learner input as well as model output, always, not only when the tenant enables crisis_detection. crisisMessage() reads the lead's verified resource table by the learner's country and language and falls back to "tell an adult near you right now"; never hard-code a number. apps/web/src/server/services/safety/notify.ts and authority.ts route by D14 through Devin's routes, and never put the child's words in a notification body. The reply to the child does not claim an adult was reached unless deliveredTo says so. Tests for each, using the lead's fixtures.
- AG1 (CS2 remaining, after D10 and D17): the base branch already stopped the Special Needs page's mastery writes and canned plans and keeps the page (RT-04 and mobile-launch D3; apps/web/src/server/services/special-needs/service.ts). Write WEB-DB-02 in apps/web/src/server/db/migrations with a reviewed down file: a re-check table filled from event_log rows of type brain.mastery.updated with source special-needs, so the parent and teacher see that reading needs a re-check and the next measured reading evidence clears it; nothing is subtracted from brain_states. Ask the lead to review it before merge. Do not delete the old canned ef_plans rows; RT-04 hides them on purpose. In wave 2, route each tab to the real lesson path (D10). apps/mobile/src/screens/SpecialNeeds.tsx came from the mobile-launch Devin lane; check the boundary before editing it.
- AG2 (CS1, after CC2): make the dyslexia font real. Ship the face the code names (Atkinson Hyperlegible, SIL Open Font Licence; include the licence file) in apps/web/src/app/fonts and resolve the dyslexia sentinel to it. Apply var(--learner-font-family), letter spacing and line height in every learner content surface: lesson shell steps, stage, Studio, homework and Calm. Make the web store (apps/web/src/server/services/lesson-shell/store.ts) read dyslexiaFriendlyFont and match learning-svc's tokens. On mobile, read the shared contract preference instead of the local toggle and load the face. Visual tests on web and mobile.
- AG3 (HC1, after D11): remove the "Tobii + built-in dwell" claim from apps/web/src/server/db/seed.ts and the unbacked NVDA and VoiceOver "pass" statuses from apps/web/src/server/services/trust/accessibility.ts; show what is true, with dates, or nothing. Run pnpm run check:no-coming-soon.
- AG4 (RS1, after DV1): "Get my adult" shows the learner who was told (from deliveredTo) in plain words. The Calm board's "quiet", "a break" and "I feel bad" buttons send their AdultAlert reasons. Add "too hard" and "too loud" to the lesson's support tray, sending through the same route. Update apps/web/src/server/services/safety/authority.ts to use Devin's routing. Mobile parity.
Wave 2: make every support reach the child
- AG14 (LM3, HM3, HM4, SL4, after D15 and DV4): extend apps/web/src/lib/assessment/instrument.ts with functional questions: vision (typical, low vision, blind, CVI, unsure), hearing (typical, hard of hearing, deaf, unsure), sign or tactile communication, deaf-blind with an intervener, photosensitivity, seizure plan on file (yes or no only), fatigue, speech optional (for a child who does not speak in some settings), stuttering, vocal tics, confirm-before-submit, and one-handed use. Add the reported-context categories to the diagnoses list as context. No medication or medical-detail fields (D15). Settings screens show the access review date. Mobile parity.
- AG15 (PX1, PX2, SF4, HM2, after DV13): confirm-before-submit in apps/web/src/components/learner/lesson-shell/ChoiceGrid.tsx and StepActivity.tsx when the profile asks (select, then confirm; dwell to confirm for eye gaze). A saved read-aloud rate in apps/web/src/lib/useSpeech.ts from the profile instead of the fixed 0.92. The idle check-in (one component shared with AG7) asks "Are you OK?" with large "Yes", "I need a break" and "I need help" targets; when the profile says checkWhenUnresponsive and no answer comes, it sends an unresponsive AdultAlert; it never only logs engagement_paused for that learner. "I feel sick" in Calm sends feel_sick. Mobile parity.
- AG17 (SF6, GS1, EL1, EC1, TM9, after DV16 and DV18): content exclusion settings for the parent and the IEP or 504 team, showing who set each one; the meeting's parentLanguage field and the notice language on IEP screens; English learner status; the IEP wizard's category as a select from the federal-baseline vocabulary (apps/web/src/components/iep/IepCreateWizard.tsx:356) instead of free text; parent-entered accommodations for learners with no school plan.
- AG5 (AT2, AT3, AT7, SL5, after DV3 and DV14): in AdaptiveBaselineRunner.tsx send switch input as switch, not keyboard, and use the learner's AAC board for AAC responses. Replace the Studio's "Words or AAC" textarea (packages/studio-slices/src/core/servedPresentation.ts) with the learner's symbol board from Devin's route, in the board's own language, with a keyboard fallback for learners who type. Implement eye-gaze dwell selection and head-pointer input through the existing aac-bridge controllers with dwell time from the profile, in lessons, Today, navigation and Calm; extend one- and two-switch scanning to Today, navigation and Calm. Add keyboard, switch and AAC turn-in for scratch-pad work and word prediction for typed answers; wire the voice-first TalkBar.tsx or remove it. Mobile parity through the OS switch and pointer services.
- AG6 (CS3, CS7, after CC2): a low-stimulation lesson mode end to end: when the render profile says lowStimulation, remove confetti, animation, sound effects and dense backgrounds everywhere in the lesson, Studio and Today, not only in Calm. Wire packages/stage-runtime/src/derive-sensory-adaptations.ts to a real consumer. Calm's "Dim everything" dims the whole app until undone. Honour hapticsEnabled (no hard-coded false) and extraHints, or remove a setting you cannot honour from both settings screens. Photosensitive learners never see flashing or rapid motion.
- AG7 (CS4, CS5, CS6, DB3, after DV5): attention and structure supports in lessons, web and mobile: a per-step visual timer the learner can hide; a session-length setting the adult sets; movement breaks beside the breathing break; the idle check-in shared with AG15; a client for Devin's executive-function routes (task breakdown and stuck help), so ef_task_breakdowns finally has a client; a first-then board; an in-lesson visual schedule; a transition warning before a change of activity or a break; a renderer for Harmony's social narratives; and ManipulativeDropZone wired for concrete and representational math steps. Every one respects reduced motion and low stimulation.
- AG8 (TM1, TM2, TM3, TM4 screens, after DV2, DV6 and DV7): GoalMeasurementPlanBuilder.tsx offers exactly the iep-contracts decision-rule vocabulary and shows Devin's "choose a canonical rule" status for legacy plans; goal creation can link skills and standards; staff can create objectives; staff can edit accommodations, services, placement and transition where the routes exist; plan type (IEP, 504, MTSS tier) is selectable where D9 allows; an unmapped accommodation is shown to the case manager.
Wave 3: build what is missing
- AG9 (PS1, after CC10): replace PreSymbolicLesson.tsx's repeating emoji tile with an early-learning lesson renderer: cause-and-effect with a switch, choice-making with photos or objects at two to four choices, large single targets, quiet presentation, and an adult panel for recording each trial's prompt level and response, usable one-handed on a tablet. Age-respectful visuals for learners 8 and over.
- AG10 (TM6, TM7, TM8, RS2 screens, after DV9 and DV11): data collection screens usable at a table or in a hallway on a phone: trial and prompt level, task-analysis steps, ABC event, frequency and duration with a timer; the daily home-school communication sheet; home observation entry for parents and caregivers; the learner's own transition plan view; therapist discipline templates.
- AG11 (AT5, AT6): live captions for the tutor's spoken text in the lesson shell (not only in the flag-gated stage frame); wire PlaybackNonAudioTwin so every audio-only element has a visual twin; visual alerts for audio cues; no step that depends on hearing. A screen-reader-first lesson journey: every step, choice and diagram announced, focus order correct, live regions for feedback, magnification to 200% with reflow. Run axe on every lesson step type and commit a manual NVDA and VoiceOver test script with dated results.
- AG16 (AT8, AT9, HM1, after DV17 and CX10): a CVI presentation mode driven by the profile (one high-salience colour per target, plain background, optional movement cue, reduced clutter); haptic output for feedback and alerts on mobile and where the browser supports it; read the provisioning tactile flag or remove it; the intervener's partner-assisted view; never play a generated clip for a photosensitive learner unless CX10's check marked it passed.
- AG18 (SL3, SL6, after DV14 and CX7): clients for Speech Buddy pragmatics and the DLD probes, and an articulation practice path built on Codex's target sets that replaces apps/web/src/server/services/special-needs/phonemes.ts's score-derived error type (D10); all behind flags until SLP sign-off.
- AG12: Playwright journeys under e2e/tests/special-needs/ and Maestro flows in apps/mobile/.maestro for the thirteen acceptance personas, in the e2e suite's existing style, plus axe results and screenshots at 375 px.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/web exec vitest run <touched and new tests>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  DATABASE_URL=<local pg16 web db> node packages/db/scripts/verify-migration-cycle.mjs --system web --min-window 3 (after each web migration)
  pnpm --filter aivo-mobile test && pnpm --filter aivo-mobile run typecheck
  pnpm --filter @aivo/stage-runtime test && pnpm --filter @aivo/learner-ui test
  node apps/web/scripts/extract-bff-calls.mjs --check
  pnpm run check:mobile-web-parity && pnpm run mobile:parity:strict
  pnpm run check:no-coming-soon && pnpm run no-not-wired-exports && pnpm run journeys:inventory
  pnpm run learner:safety
  pnpm run i18n:all (or the i18n checks that cover the message files you changed)

HANDOFF
Push fix/special-needs-ag at the end of each wave. Append a handoff entry: commits, commands with pass counts, backend fields you depend on, web migrations awaiting the lead's review, screenshots and axe results for changed learner screens, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Every learner text input is screened by the shared safety screen. No notification body contains the child's words. No crisis number is shown unless a person verified it. The child is never told an adult was reached unless deliveredTo says so.
- Render server-provided descriptors verbatim; never infer a level, a diagnosis or a cause on the client.
- No diagnosis, disability label, health flag or grade band reaches a learner screen. No other child's data on any adult screen.
- Every learner control works by touch, keyboard, switch, eye-gaze dwell and screen reader. Nothing is timed against the learner. Reduced motion, low stimulation and confirm-before-submit are honoured everywhere.
- A setting shown to a learner or adult must do what it says, or be removed.
- Web migrations back up before they delete, never silently change mastery, and wait for the lead's review.
- No "coming soon" placeholders, and no claim of assistive-technology support without dated evidence.
- Do not edit files outside your ownership. No secrets.
```

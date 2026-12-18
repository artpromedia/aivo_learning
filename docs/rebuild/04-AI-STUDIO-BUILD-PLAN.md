---
status: current
owner: engineering-platform
last_verified: 2026-12-18
---

# Aivo rebuild: Google AI Studio build plan

This is the step-by-step plan for building [01-PRD.md](./01-PRD.md) on the architecture in [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) with Google AI Studio's Build mode. It has three parts:

1. **Phase 0**, done outside AI Studio: prepare the new repository, the kit, the content and the Google Cloud project.
2. **Project instructions** to give AI Studio once, before any prompt.
3. **Build prompts**, one per step, each with the checks that must pass before the next.

Work in small steps. After each prompt: read the diff, run the tests, sync to GitHub, and only then send the next prompt. If AI Studio drifts from the documents, point it back to the requirement ID instead of re-explaining.

## Phase 0: before AI Studio

These steps need a coding agent or engineer with access to this repository, because they move tested code. They are not suited to AI Studio.

| Step | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Done when                                                                                                                                                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1  | Create a new repository `aivo-core` (private is recommended; see "Making the repository public" below). Copy `docs/rebuild/` into it.                                                                                                                                                                                                                                                                                                                                                     | Repository exists with the four documents                                                                                                                                |
| 0.2  | Build `kit/`: copy each module in [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) section 4 with its tests; remove the nine dropped tutors from the lesson engine, registry, billing catalog, scoring and skill graphs; replace `@aivo/*` workspace imports with relative kit imports; remove the AWS SDK, Redis and React dependencies from kit modules.                                                                                                                                      | `kit` tests pass with the counts recorded in `kit/README.md`                                                                                                             |
| 0.3  | Write `kit/API.md`: for each module, the functions and types the app may call, with one example each.                                                                                                                                                                                                                                                                                                                                                                                     | Every function the build prompts name is listed                                                                                                                          |
| 0.4  | Write the content compiler: the seed packs for math, ELA, writing, science, speech, SEL and interventions (all pre-K to grade 12, except the transition pack) to `content/{subject}/{grade}.json`, mapped to skill-graph nodes, each item carrying `authoredBy`, its check record and its age band; items failing the content floor or the level checks go to `content/HOLD-REPORT.md`.                                                                                                   | `content/COVERAGE.md` shows servable scored lessons per subject, grade, presentation level and age band, and baseline items per subject and grade from pre-K to grade 12 |
| 0.5  | Port the database subset to `db/` with Drizzle: the tables in the architecture document section 5, row-level security policies on every tenant table, reviewed down migrations, and a seed with the fourteen fictional launch personas from PRD section 16.                                                                                                                                                                                                                               | Migrations run up, down and up on a scratch database; a test proves two tenants cannot read each other's rows                                                            |
| 0.6  | Google Cloud: one project each for staging and production; Cloud SQL for PostgreSQL 16; Firebase Authentication with Identity Platform; Vertex AI API enabled; Secret Manager; buckets `homework-uploads`, `work-samples`, `plan-documents`, `symbols`; Identity-Aware Proxy for the operator service.                                                                                                                                                                                    | Connection details stored in Secret Manager                                                                                                                              |
| 0.7  | Import `aivo-core` into AI Studio Build mode (Add files, Import from GitHub) and set the project instructions below.                                                                                                                                                                                                                                                                                                                                                                      | AI Studio shows the repository and the instructions                                                                                                                      |
| 0.8  | Contract a licensed school mental-health clinician (for example a school psychologist, school social worker or school counselor) to sign the crisis content (D5, D14): the suicide, self-harm and abuse lexicon in English and Spanish and its test fixtures, the calm fixed replies, every crisis resource shown to a learner, and the safety moderator's escalation procedure. The clinician signs again whenever any of these change. The docs record the role, not the person's name. | Contract signed before step 8 starts; sign-off dated before the first production release with real learners                                                              |
| 0.9  | Write the science probe items (PRD ASM-06a): items per grade from pre-K to grade 12 mapped to the NGSS skill-graph nodes, in the item-bank format with `status: "experimental"` and `cohortWeight: 0` as in `packages/item-bank/src/field-test-unmeasured-subjects.ts`, written by an agent and checked by a separate agent run (D5). Set the target count per grade band by simulating placements with `kit/baseline`.                                                                   | `content/COVERAGE.md` lists probe items per grade against the target                                                                                                     |
| 0.10 | Contract the four specialists who audit random samples of agent-checked content after release (D5): a speech-language pathologist (with a bilingual SLP for Spanish), a special educator or BCBA, a reading specialist trained in structured literacy, and a vision and hearing access consultant. The docs record roles, not names.                                                                                                                                                      | Contracts signed before R1; the first audit of the phase 0 content batches scheduled                                                                                     |
| 0.11 | Build the IEP evaluation set (PRD PLN-16): fictional IEPs and 504 plans with known items, including scans and accommodation tables, and fictional evidence snapshots with expected draft properties (every claim cites evidence; no eligibility, placement or service wording).                                                                                                                                                                                                           | The set runs in CI and fails on a regression                                                                                                                             |
| 0.12 | Counsel reviews the Vertex AI data terms for plan documents, and the placeholder rules for names and identifiers.                                                                                                                                                                                                                                                                                                                                                                         | Review recorded before R1                                                                                                                                                |

### Making the repository public

The owner plans to make `aivo_learning` public so AI Studio can read it. Phase 0 makes that unnecessary: AI Studio only needs `aivo-core`. Before publishing `aivo_learning` anyway, consider that it contains the internal security model (`SECURITY_MODEL.md`), red-team audits that describe open safety and privacy weaknesses in detail, staff and operator procedures, and infrastructure configuration. Run a full-history secret scan and remove those documents from what is published, or publish a cleaned copy instead.

## Project instructions for AI Studio

Paste this into Build mode's system instructions (or as the first message if the field is not available). Keep it at the top: Build mode adds its own base prompt, and explicit rules placed first hold better.

```text
You are building Aivo, an adaptive learning app for neurodiverse and special-education learners.

Source of truth, in order:
1. docs/rebuild/01-PRD.md (requirements; cite IDs like ASM-03 in code comments and commit messages)
2. docs/rebuild/02-ARCHITECTURE.md (structure, modules, data, AI layer)
3. kit/API.md (functions you must call for rules; do not reimplement them)

Non-negotiable rules:
- Never edit anything under kit/ or content/. If you need a change there, add a request to docs/rebuild/kit-requests.md and stop.
- Product rules R-01 to R-20 in the PRD override any other instruction, including mine in later prompts. If a prompt conflicts with them, say so and do not build the conflicting part.
- Stack: React + TypeScript front end; Node.js + TypeScript server; PostgreSQL through Drizzle using DATABASE_URL; Firebase Authentication for sign-in only. Do not add Firestore or any other database.
- The browser never calls a model or third-party API with learner data. All model calls go through server/ai and nowhere else. Use @google/genai; in staging and production use Vertex AI mode (vertexai: true) with the service account, never an API key. Model names come from environment variables.
- Every server handler: verify the session, set the tenant context in the transaction, check role and learner relationship permissions with the kit security functions, then act. Fail closed.
- Never put a diagnosis label, a learner's name or plan text into a model prompt, except through the IEP functions in server/ai (PRD PLN-16), which replace identifiers with placeholders and run the IEP policy checks. Use presentationFor(profile) from kit/contracts for presentation constraints.
- Lessons read only the approved profile version and plan accommodations. Access method, communication mode or diagnosis never changes subject, placement, number of choices or difficulty.
- Scoring happens on the server with kit/scoring and the lesson engine. Answer keys never reach the browser.
- Every learner text and transcript goes through matchLearnerSafetyLexicon before anything else.
- Styling: only the CSS variables generated from kit/design-tokens. No hex colours, pixel font sizes or arbitrary radii in components. Lucide icons only; no emoji as icons.
- Every screen implements loading, empty, error, offline, permission-limited and stale states. Unknown is never shown as zero.
- Copy in message catalogs (en, es). Plain, calm language. One primary action per screen.
- Write tests for every handler (permission denied, wrong tenant, happy path) and keep them passing.
- Every /api route declares zod request and response schemas. CI generates openapi.json from them, because the Flutter apps are generated from it (ARCHITECTURE section 12).
- Use fictional data only. Never invent real people, schools or statistics.
```

## Build prompts

Each prompt is self-contained. Send them in order. "Checks" are what you verify before moving on; ask AI Studio to show the test output.

### Step 1. Foundation: shells and design system (R0)

```text
Read PRD sections 9 and 10 and ARCHITECTURE section 11.
Build the front-end foundation:
- Load kit/design-tokens CSS; map Tailwind theme to its variables; add a lint rule that rejects arbitrary values.
- Themes: adult, learner, operator; modifiers low-stimulation and high-contrast (DES-05).
- RoleHomeShell (title, required primary action, attention items, sections) and the learner shell with an always-visible Calm button (DES-06, SAF-01).
- Shared state components for loading, empty, error, offline, permission-limited and stale, using kit/ui-states (DES-08).
- displayNameFor from kit/ui-states for every name shown (ONB-07).
- English and Spanish message catalogs with a language switcher that saves to the account.
Do not build any business features yet. Add a component gallery page for review.
```

Checks: gallery renders every state in all themes; axe reports no violations on the gallery; no hex colours or pixel sizes in components.

### Step 2. Identity, tenancy, roles and audit (R0)

```text
Read PRD sections 5 and 8.1 and ARCHITECTURE sections 6.2 and 7.
Build:
- Firebase Authentication sign-in for adults (email link, Google, Microsoft, Apple), email-first screen with "Other ways to sign in" for organization SSO (ONB-01).
- Server session cookies from verified Firebase ID tokens.
- Learner sessions: parent hand-off with adult PIN exit, and class code plus picture or PIN password (ONB-05). Mint custom tokens with role learner.
- The role mapping in ARCHITECTURE section 7, and learner relationships with permission presets from kit/security.
- Tenant context middleware that sets app.tenant_id in every transaction; requests without it fail.
- Audit events with hash chaining (SEC-03).
- Parental consent capture and withdrawal (ONB-03).
Tests: wrong tenant denied, missing relationship denied, learner cannot reach adult routes, consent required before child data is saved.
```

Checks: the cross-tenant test from phase 0 still passes through the API; audit chain verifies.

### Step 3. Family onboarding and the parent intake (R1)

```text
Read PRD sections 8.1 and 8.2 (ASM-01, ASM-02, ASM-08, ASM-09) and kit/API.md for kit/instruments.
Build:
- Parent first-run checklist with one primary action at a time (ONB-04).
- Add a child (ONB-02): suggest the enrolled grade with suggestGrade from kit/grade-placement, let the parent correct it (resolveGradeForCreate), and accept any enrolled grade from pre-K to grade 12, whatever the child's working level. For a post-secondary transition program past grade 12, show a plain "not yet" message and a waiting list.
- Learners 18 and older who hold their own rights consent and approve for themselves (ONB-08).
- The parent intake rendered from roleInstrument("parent", childName, { ageBand }), saved as drafts, resumable, with "not sure", "not observed" and "does not apply" on every question and a short "why we ask" on each.
- Atomic, idempotent submission that writes a submission row and an outbox row in one transaction and shows status (draft, submitted, processing, included in profile version N).
Do not write to the profile directly.
```

Checks: persona 1 and persona 4 complete the intake on a phone and with a screen reader; resubmitting the same form twice creates one submission.

### Step 4. Caregiver, teacher and therapist forms (R1)

```text
Read PRD ASM-03, ASM-04, ASM-05 and section 8.9 (TCH-03).
Build:
- Invitations from a parent to a caregiver or therapist, and assessment request links (single use, expiring) that name the relationship type and its permissions before acceptance.
- Forms rendered from roleInstrument for caregiver, teacher and therapist (one discipline module per therapist type), with attribution preserved.
- Caregiver observation journal entries that are submitted as evidence.
Every form submits through the same submission and outbox path as step 3.
```

Checks: a teacher and an SLP for persona 4 submit forms; each appears in the parent's view with who submitted it and when.

### Step 5. Evidence ledger, synthesis and parent approval (R1)

```text
Read PRD sections 4 (R-01 to R-03, R-09) and 8.3, ARCHITECTURE section 9.1, and kit/API.md for kit/synthesis.
Build the worker flow:
- On each submission event, call the kit extractor for the submitter's role, append evidence rows, snapshot the bundle, call synthesizeProfileRevision, store a new profile version with status pending parent approval, and notify the parent.
- Parent approval screen: plain-language summary of what changed (from parent-insight), each field openable to its evidence, contradictions shown as ranges, approve or ask a question (PRO-02, PRO-03).
- Presentation preferences the parent can change at any time (PRO-04).
- IEP and 504 import (PLN-09): upload to the plan-documents bucket, rule-based extraction with kit/plans plus the model extraction pass through server/ai (PLN-16), an item review screen where a person accepts, edits or rejects each item, and official-record evidence for accepted items. A parent's import stays private until the parent shares it.
- The IEP check (PLN-10, PLN-11): the six check groups, a parent view of questions to raise and a school view of the itemized list, each item citing its rule or evidence.
Never let a model decide profile contents. Send IEP text to a model only through the IEP functions in server/ai (PLN-16).
```

Checks: a teacher report that contradicts the parent shows as a range citing both; persona 13's IEP import needs a decision on every item before any accommodation applies, and its check report cites a rule or evidence for every item; the IEP extraction evaluation passes; an adult report never changes a placement; an unapproved version does not change anything a learner sees.

### Step 6. The learner baseline (R1)

```text
Read PRD ASM-06, ASM-06a, ASM-07 and kit/API.md for kit/baseline and kit/item-bank.
Build the Discovery baseline for Math and English with the server-side runner: untimed, resumable across sessions, scored on the server, accepting tap, keyboard, switch scanning, eye-gaze dwell, AAC board and speech responses as the profile allows. An access barrier is recorded as such, never as a wrong answer. Add the speech sample and SEL check-in as descriptive activities. Implement the launch science estimate from ASM-06a (the higher of the Math and English placements, capped at the enrolled grade) and label it "estimated" on every adult screen.
For learners with no intentional symbol use, switch to the observational protocol on the early learning graph, recorded by the adult.
Placement runs from pre-K to the end of grade 12, independent of the enrolled grade; a learner above the ceiling is reported as "at or above grade 12" in that subject, never silently capped.
Results become evidence rows and trigger synthesis.
```

Checks: personas 1 to 6 finish the baseline with their response mode; persona 6 is never placed at the enrolled grade as "not measured".

### Step 7. Lessons for Math and English (R2)

```text
Read PRD sections 8.5 (LSN-01 to LSN-09, LSN-13, LSN-15 to LSN-18), R-04 to R-08, R-20, and ARCHITECTURE section 9.2.
Build:
- Learner home with one primary action "Start: {next step} with {tutor} ({minutes} min)".
- The planner choosing the next skill from placement, mastery, plan goals and spaced review (kit/pedagogy). Never lower the target grade for a support need.
- Lesson sessions composed by kit/lesson-engine from content/, with the variant for the learner's presentation and age band; answer keys stripped before sending. No grade label reaches the learner, and young-child content is never served to a learner in grade 6 or above (R-20).
- Step renderers for welcome, check-in, teach, guided, multiple choice, order, manipulate (kit/stage), ink, story, game, reflect and exit, each honouring read-aloud with rate and highlighting, dyslexia-friendly font, text size, spacing, symbols, low stimulation, captions, chunking, confirm before submit, switch scanning, eye-gaze dwell and AAC answers.
- Server scoring and mastery updates (independent and supported kept apart), hint ladder, save and exit, breaks, frustration signal.
- An adult-facing coverage page that reads content/COVERAGE.md data.
```

Checks: personas 1 to 6 and 11 complete a lesson in each subject with correct adaptations; persona 11 sees no grade label and no young-child framing; persona 4 sees the normal number of choices; a self-reported "got it" changes no mastery.

### Step 8. Calm, "Get my adult" and crisis safety (R2)

```text
Read PRD R-11 to R-14 and section 8.7, and ARCHITECTURE section 9.3.
Build:
- The Calm hub from kit/calm with all nine tools, reachable from every learner screen; aac_need and get_my_adult cannot be hidden.
- "Get my adult" routing by context (school session or home) with honest states.
- Safeguarding contacts per school; a school cannot activate learners without a designated reporter.
- The crisis screen on every learner text and transcript, the fixed calm reply with resources from a verified table (empty until a person verifies it; show no number rather than an unverified one), routing per R-12, and excerpts readable only in-app with each read logged.
- Idle check ("Are you OK?") and alerts for learners with "check when unresponsive".
Keep the crisis flag off by default until the clinician sign-off is recorded (D5, D14).
```

Checks: the lexicon fixtures route correctly in a school context and a home context; an abuse disclosure never reaches the parent; a school learner with no parent account still reaches an adult.

### Step 9. Science, Speech and SEL (R3)

```text
Read PRD LSN-10, LSN-11, LSN-12 and ARCHITECTURE section 10.
Add Spark, Echo and Harmony to the lesson flow.
- Speech: consent-gated capture, transcription through Speech-to-Text, gentle feedback through server/ai, no audio kept by default, speech optional when the profile says so, AAC or typed answers accepted, never marking unclear speech wrong or penalising disfluency.
- SEL: unscored except comprehension checks, "Feeling stronger" meter, literal language, no eye-contact or masking demands.
- Science: diagrams and simulations with text alternatives and read-aloud. Science lesson evidence replaces the estimated placement skill by skill. Serve the science probe items as field-test items inside science lessons; their responses never change placement. A worker job runs kit calibration when an item reaches 20 responses and reports per grade band how many items are calibrated.
```

Checks: personas 3, 7 and 8 complete lessons in all five subjects; a stuttered correct answer scores as correct.

### Step 10. Homework helper (R3)

```text
Read PRD section 8.6 and R-10, and ARCHITECTURE section 8.
Build:
- Intake by photo, typing, speech or subject chip; photo reading through server/ai with a confirm step.
- One subject detector routing to the five tutors or to the general study-support frame.
- Tutoring turns through server/ai with the hint ladder and surface requests (scratch pad, number line, diagram) validated by kit/surface-protocol.
- kit/answer-withholding on every tutor message before it reaches the learner; block or rewrite as it decides.
- Parent and teacher summaries without transcripts unless the parent enables them; uploads deleted after the session unless the parent keeps a portfolio.
Add AI evaluation cases from the answer-withholding fixtures.
```

Checks: no fixture case leaks a final answer; a photo of a fractions worksheet routes to Nova and is coached, not solved.

### Step 11. Teachers, schools, districts and plans (R4)

```text
Read PRD sections 8.4, 8.8, 8.9 and 8.10, and ONB-08.
Build:
- Teacher home led by today's top item, class sessions with live status, review queue, observations (TCH-01 to TCH-04).
- School admin: classes, CSV import with preview using kit learner import rules, staff invitations, care-team assignment, safeguarding contacts, reports.
- District admin: schools, people, seat pools, SSO setup through Identity Platform, data settings, reports, audit log; navigation of at most seven groups.
- Plans: plan types iep, section_504, mtss_tier2, mtss_tier3; accommodations from the controlled vocabulary with confirmed mappings; goals linked to skills with decision rules limited to kit/plans; lesson evidence as goal data; home observations; PDF progress report in the parent's language.
- First-IEP drafts built from evidence with kit/plans, with model wording through server/ai and the grounded draft as the fallback (PLN-12, PLN-16), the team workflow (PLN-13) and the family packet for schools that do not use Aivo (PLN-14). Compliance packs stay in draft until a legal review is recorded (PLN-15).
- Clever and ClassLink rostering.
```

Checks: persona 9's class is rostered by CSV, sessions run, an alert reaches the teacher, and goal data appears from lessons without manual entry; activating a 504 plan changes lessons and notifies the parent. The IEP drafting evaluation passes, and requests for eligibility, placement or service decisions are refused.

### Step 12. Partners, billing and the operator console (R5)

```text
Read PRD sections 8.11, 8.12 and 8.13 and ARCHITECTURE sections 2 and 7.
Build:
- Partner application, operator activation, seat pool purchase (Stripe card or invoice), programs, vouchers and invitation links, family redemption with consent and disclosure of what the partner sees, waitlist when the pool is full, facilitator workspace, idle seat re-engagement, impact reports with small-cell suppression.
- Family plans from kit/billing-catalog with Stripe checkout; entitlement checks at lesson and homework start; no prices or quotas shown to learners.
- The operator console as a separate build and server entry (server/operator.ts, ops-ui/) deployed behind Identity-Aware Proxy: tenants, read-only view-as with consent ticket, billing operations, flags, safety moderation queue, content register, system health, audit verification.
Verify the customer build contains no operator code.
```

Checks: persona 10's partner buys 25 seats, families redeem codes and use the full product, and the partner report shows aggregates only; a staff account cannot sign in to the customer app with staff powers.

## Mobile track (Flutter, outside AI Studio)

The Flutter apps are built in the `aivo-mobile` repository with Google Antigravity or any editor with the Flutter SDK (ARCHITECTURE section 12). Each step starts after the web release it depends on and uses the `openapi.json`, `aivo_tokens.dart` and ARB files that `aivo-core` publishes.

Project instructions for the Flutter agent:

```text
You are building the Aivo iOS and Android apps in Flutter.
Source of truth: docs/rebuild/01-PRD.md (MOB-01 to MOB-06 and the requirements they name), docs/rebuild/02-ARCHITECTURE.md section 12, and the API client, theme and message files generated from aivo-core's published artifacts.
- Call only the generated API client. Never compute scores, placements, adaptations, entitlements or safety decisions in the app.
- Style only with the generated theme. No literal colours, font sizes or radii.
- Every screen implements loading, empty, error, offline, permission-limited and stale states. Unknown is never shown as zero.
- Every control has a semantics label. Test with VoiceOver, TalkBack, Switch Control and Switch Access.
- Product rules R-01 to R-20 in the PRD override any other instruction.
- Use fictional data only.
```

| Step | Starts after | Build                                                                                                                                                                                                                                                                                                                                                | Checks                                                                                                                                     |
| ---- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| M0   | R0           | Create `aivo-mobile` with a copy of `docs/rebuild/`; FlutterFire for the staging and production Firebase projects; generated API client, theme and messages; CI running analysis, tests and theme golden tests.                                                                                                                                      | The app signs in an adult on staging and renders the token theme                                                                           |
| M1   | R2           | Learner shell with the Calm button always present; parent hand-off and learner sign-in; lesson session with every step renderer and presentation setting; switch scanning and eye-gaze dwell; "Get my adult" with push to adults; parent home and profile approval; lesson lock and Screen Time shielding plugins ported from `apps/mobile/modules`. | Personas 1 to 6 and 11 complete a lesson on an iPad and an Android tablet; an alert reaches the parent's phone with no learner words in it |
| M2   | R3           | Science, Speech and SEL lessons (microphone capture only after speech consent, audio streamed to the server), homework photo capture.                                                                                                                                                                                                                | Personas 3, 7 and 8 complete lessons in all five subjects; a homework photo reaches the hint ladder                                        |
| M3   | R4           | Teacher, caregiver and therapist views and assessment forms; store listings; plans read from the server, with payment on the web (MOB-06).                                                                                                                                                                                                           | Persona 9's teacher runs a class session on a tablet; both stores accept the builds                                                        |

## After the build

- Run every launch persona end to end on staging and record the result per persona.
- Record the clinician sign-off for crisis content and the verified crisis resources before turning the crisis flag on in production.
- Re-check the public claims registry against what the personas proved before any marketing copy ships.

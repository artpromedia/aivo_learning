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
| 0.2  | Build `kit/`: copy each module in [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) section 4 with its tests; remove the dropped subjects from the lesson engine, registry, billing catalog, scoring and skill graphs, and key what remains by the five subject areas in place of tutors; replace `@aivo/*` workspace imports with relative kit imports; remove the AWS SDK, Redis and React dependencies from kit modules.                                                                      | `kit` tests pass with the counts recorded in `kit/README.md`                                                                                                             |
| 0.3  | Write `kit/API.md`: for each module, the functions and types the app may call, with one example each.                                                                                                                                                                                                                                                                                                                                                                                     | Every function the build prompts name is listed                                                                                                                          |
| 0.4  | Write the content compiler: the seed packs for math, ELA, writing, science, speech, SEL and interventions (all pre-K to grade 12, except the transition pack) to `content/{subject}/{grade}.json.gz` (gzip-compressed JSON, so the repository stays within AI Studio's import limits), mapped to skill-graph nodes, each item carrying `authoredBy`, its check record and its age band; items failing the content floor or the level checks go to `content/HOLD-REPORT.md`.               | `content/COVERAGE.md` shows servable scored lessons per subject, grade, presentation level and age band, and baseline items per subject and grade from pre-K to grade 12 |
| 0.5  | Port the database subset to `db/` with Drizzle: the tables in the architecture document section 5, row-level security policies on every tenant table, reviewed down migrations, and a seed with the sixteen fictional launch personas from PRD section 16.                                                                                                                                                                                                                                | Migrations run up, down and up on a scratch database; a test proves two tenants cannot read each other's rows                                                            |
| 0.6  | Google Cloud: one project each for staging and production; Cloud SQL for PostgreSQL 16; Firebase Authentication with Identity Platform; Vertex AI API enabled; Secret Manager; buckets `homework-uploads`, `work-samples`, `plan-documents`, `symbols`; Identity-Aware Proxy for the operator service.                                                                                                                                                                                    | Connection details stored in Secret Manager                                                                                                                              |
| 0.7  | Import `aivo-core` into AI Studio Build mode (Add files, Import from GitHub) and set the project instructions below.                                                                                                                                                                                                                                                                                                                                                                      | AI Studio shows the repository and the instructions                                                                                                                      |
| 0.8  | Contract a licensed school mental-health clinician (for example a school psychologist, school social worker or school counselor) to sign the crisis content (D5, D14): the suicide, self-harm and abuse lexicon in English and Spanish and its test fixtures, the calm fixed replies, every crisis resource shown to a learner, and the safety moderator's escalation procedure. The clinician signs again whenever any of these change. The docs record the role, not the person's name. | Contract signed before step 8 starts; sign-off dated before the first production release with real learners                                                              |
| 0.9  | Write the science probe items (PRD ASM-06a): items per grade from pre-K to grade 12 mapped to the NGSS skill-graph nodes, in the item-bank format with `status: "experimental"` and `cohortWeight: 0` as in `packages/item-bank/src/field-test-unmeasured-subjects.ts`, written by an agent and checked by a separate agent run (D5). Set the target count per grade band by simulating placements with `kit/baseline`.                                                                   | `content/COVERAGE.md` lists probe items per grade against the target                                                                                                     |
| 0.10 | Contract the four specialists who audit random samples of agent-checked content after release (D5): a speech-language pathologist (with a bilingual SLP for Spanish), a special educator or BCBA, a reading specialist trained in structured literacy, and a vision and hearing access consultant. The docs record roles, not names.                                                                                                                                                      | Contracts signed before R1; the first audit of the phase 0 content batches scheduled                                                                                     |
| 0.11 | Build the IEP evaluation set (PRD PLN-16): fictional IEPs and 504 plans with known items, including scans and accommodation tables, and fictional evidence snapshots with expected draft properties (every claim cites evidence; no eligibility, placement or service wording).                                                                                                                                                                                                           | The set runs in CI and fails on a regression                                                                                                                             |
| 0.12 | Counsel reviews the Vertex AI data terms for plan documents, and the placeholder rules for names and identifiers.                                                                                                                                                                                                                                                                                                                                                                         | Review recorded before R1                                                                                                                                                |
| 0.13 | Write `scripts/export-mobile-artifacts` in `aivo-core`: `kit/design-tokens/tokens.json` to `aivo_tokens.dart`, and the `en` and `es` message catalogs to ARB files. CI runs it with the OpenAPI export and attaches all three files to each release (ARCHITECTURE section 12).                                                                                                                                                                                                            | A release carries `openapi.json`, `aivo_tokens.dart` and the ARB files                                                                                                   |

### Making the repository public

The owner plans to make `aivo_learning` public so AI Studio can read it. Phase 0 makes that unnecessary: AI Studio only needs `aivo-core`. Since 2026-12-18 the seed packs, the compiler, the last kit modules and the records these documents cite are in `aivo-core-prod` too ([03-KEEP-PORT-DROP.md](./03-KEEP-PORT-DROP.md), section 3), so building and checking the rebuild needs no access to `aivo_learning`. Before publishing `aivo_learning` anyway, consider that it contains the internal security model (`SECURITY_MODEL.md`), red-team audits that describe open safety and privacy weaknesses in detail, staff and operator procedures, and infrastructure configuration. Run a full-history secret scan and remove those documents from what is published, or publish a cleaned copy instead.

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
Read PRD sections 4 (R-01 to R-03, R-09) and 8.3, ARCHITECTURE section 9.1, and kit/API.md for kit/synthesis and kit/virtual-brain.
Build the worker flow:
- On each submission event, call the kit extractor for the submitter's role, append evidence rows, snapshot the bundle, call synthesizeProfileRevision, store a new profile version with status pending parent approval, and notify the parent.
- Parent approval screen: plain-language summary of what changed (from parent-insight), each field openable to its evidence, contradictions shown as ranges, approve or ask a question (PRO-02, PRO-03).
- Presentation preferences the parent can change at any time (PRO-04).
- Build status (ARCHITECTURE 9.1): a profile_builds row for each synthesis run, its status set only when the worker actually reaches that step, retries on failure, and GET /api/learners/{learnerId}/profile-builds/latest returning the status and the storyboard from kit/virtual-brain. Only adults with access to the learner can call it; a learner session gets no build data.
- The Virtual Brain animation that the approving adult watches before approving (PRO-09, PRO-10): one brain in the learner's hue, the explanatory stages with the evidence each one cites, "in progress" for the stage the server has reached and never a percentage, an explanatory replay once the version exists, a recovery state on failure, and pause, skip, replay and "Read as text" controls. The approve action appears only once the version exists. Draw it as SVG with CSS transitions from the storyboard data, with no video or animation files; the device's reduced-motion setting shows the still version with all the text. Use the words "Virtual Brain", never "Brain Clone", and run checkCopy over the copy in a test.
- IEP and 504 import (PLN-09): upload to the plan-documents bucket, rule-based extraction with kit/plans plus the model extraction pass through server/ai (PLN-16), an item review screen where a person accepts, edits or rejects each item, and official-record evidence for accepted items. A parent's import stays private until the parent shares it.
- The IEP check (PLN-10, PLN-11): the six check groups, a parent view of questions to raise and a school view of the itemized list, each item citing its rule or evidence.
Never let a model decide profile contents. Send IEP text to a model only through the IEP functions in server/ai (PLN-16).
```

Checks: a teacher report that contradicts the parent shows as a range citing both; persona 13's IEP import needs a decision on every item before any accommodation applies, and its check report cites a rule or evidence for every item; the IEP extraction evaluation passes; an adult report never changes a placement; an unapproved version does not change anything a learner sees; the Virtual Brain animation cites evidence for every stage and shows no percentage; a forced synthesis failure shows the failed state and retries, never success; storyboardTruthProblems and checkCopy pass on every storyboard the endpoint returns.

### Step 6. The learner baseline (R1)

```text
Read PRD ASM-06, ASM-06a, ASM-07, ONB-05, ONB-08, PRO-07, PRO-08, PRO-11 and kit/API.md for kit/baseline and kit/item-bank.
Build the Discovery baseline for Math and English with the server-side runner: untimed, resumable across sessions, scored on the server, accepting tap, keyboard, switch scanning, eye-gaze dwell, AAC board and speech responses as the profile allows. An access barrier is recorded as such, never as a wrong answer. Add the speech sample and SEL check-in as descriptive activities. Implement the launch science estimate from ASM-06a (the higher of the Math and English placements, capped at the enrolled grade) and label it "estimated" on every adult screen.
For learners with no intentional symbol use, switch to the observational protocol on the early learning graph, recorded by the adult.
Placement runs from pre-K to the end of grade 12, independent of the enrolled grade; a learner above the ceiling is reported as "at or above grade 12" in that subject, never silently capped.
Results become evidence rows and trigger synthesis.
When the learner finishes their first complete baseline (PRO-07, PRO-08, PRO-11):
- The learner's last screen says they are done and asks them to hand the device to their adult. It shows no Virtual Brain and no profile content.
- The adult confirms who they are with their PIN or a fresh sign-in. A learner session never reaches the animation or the approval screen.
- The adult watches the Virtual Brain animation from step 5 while the server builds the version, then reviews and approves it.
- In a family, the parent then sets the learner's four-digit sign-in PIN (entered twice; the device adds the learner to its PIN sign-in chooser) or skips, and the learner goes to their learning space. The parent can set the PIN later from the learner's settings. In a school, the learner goes to the class sign-in, with no PIN step.
- If the approving adult is not there, the learner sees a calm "all done" screen, the adult is notified and finds the animation and approval as the next step on their home screen, and the learner's home shows a calm waiting state until a version is approved.
- When the learner holds their own rights (ONB-08), the learner is the approver and sees the animation and approval in that role.
```

Checks: personas 1 to 6 finish the baseline with their response mode; persona 6 is never placed at the enrolled grade as "not measured". Persona 1's last baseline screen shows no Virtual Brain; the hand-back asks for the parent's PIN; the parent sees the reached stage "in progress" until the server reports the version, approves, skips the PIN, and persona 1 lands in the learning space; a parent who sets the PIN finds the learner in the device's PIN sign-in chooser; for a school-rostered learner with no linked parent, the case manager approves later from their home screen and the learner sees the waiting state until then; persona 12 approves their own profile; a forced build failure never shows success; a learner session calling the latest-build endpoint is refused.

### Step 7. Lessons for Math and English (R2)

```text
Read PRD sections 8.3 (PRO-13, PRO-14) and 8.5 (LSN-01 to LSN-09, LSN-13, LSN-15 to LSN-19), R-04 to R-08, R-20, and ARCHITECTURE section 9.2.
Build:
- Learner home with one primary action "Start: {next step} in {subject} ({minutes} min)" with the Cloud Coach beside it.
- The planner targeting the gap between the school enrolled grade and each subject's learning profile grade (PRO-13, LSN-02): aim at enrolled-grade skills, deliver at the learning profile grade, and bridge through prerequisites with kit/pedagogy (resolveGradeTargets, walkPrerequisites, resolveCurriculumTarget). Never lower the target grade for a support need.
- The Cloud Coach in every lesson with its five help actions (Read it to me, Show me again, Hint, Break, Get my adult) and no chat (LSN-19).
- Lesson sessions composed by kit/lesson-engine from content/, with the variant for the learner's presentation and age band; answer keys stripped before sending. No grade label reaches the learner, and young-child content is never served to a learner in grade 6 or above (R-20).
- Step renderers for welcome, check-in, teach, guided, multiple choice, order, manipulate (kit/stage), ink, story, game, reflect and exit, each honouring read-aloud with rate and highlighting, dyslexia-friendly font, text size, spacing, symbols, low stimulation, captions, chunking, confirm before submit, switch scanning, eye-gaze dwell and AAC answers.
- Server scoring and mastery updates (independent and supported kept apart), hint ladder, save and exit, breaks, frustration signal.
- An adult-facing coverage page that reads content/COVERAGE.md data.
```

Checks: personas 1 to 6 and 11 complete a lesson in each subject with correct adaptations; persona 11 is delivered math at grade 7 while the planner aims at grade 10 skills, and sees no grade label and no young-child framing; persona 4 sees the normal number of choices; a self-reported "got it" changes no mastery.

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
Add science, speech and SEL to the lesson flow, with the Cloud Coach as in step 7.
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
- One subject detector routing to the five subjects or to the general study-support frame.
- Cloud Coach turns through server/ai with the hint ladder and surface requests (scratch pad, number line, diagram) validated by kit/surface-protocol.
- kit/answer-withholding on every Coach message before it reaches the learner; block or rewrite as it decides.
- Parent and teacher summaries without transcripts unless the parent enables them; uploads deleted after the session unless the parent keeps a portfolio.
Add AI evaluation cases from the answer-withholding fixtures.
```

Checks: no fixture case leaks a final answer; a photo of a fractions worksheet routes to math and is coached, not solved.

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

### Step 12. Family and school connections (R4)

```text
Read PRD section 8.16 (LNK-01 to LNK-09), ONB-03, ONB-06, R-09, NTF-02, TCH-03 and ADM-02 to ADM-06, and ARCHITECTURE sections 6.2, 6.3 and 7.
Build one invitation system on the invitations table for every invitation kind, then:
- Cross-tenant access: the permission check looks for an enrollment, a guardian link or a care-team relationship before it refuses a read from another tenant.
- School to family (LNK-02): only school admins, district admins and the learner's case manager send guardian invitations for one learner or in bulk from the roster. Keep the parent email from the CSV import and the guardian contacts from Clever or ClassLink. Show the counts (to send, no contact, already linked) before sending. Deliver by email in the family's language, by SMS only to a number the family gave the school, or as a printable letter with a short code and a QR code. Single use; 14 days by email or SMS and 30 days on a letter; resending voids the earlier one. Name the school, never the child, in the email or SMS.
- Accepting (LNK-03): open the link or enter the code, sign in or create an account, confirm the child's date of birth (five wrong tries lock the invitation and tell the school), record the parent's consent (ONB-03), then move profile approval to the parent (R-09) and unlock the parent-only features (ONB-06). An existing account gets the link when it signs in.
- The same child at home (LNK-04): when the parent already has a learner with the same first name and date of birth, ask whether it is the same child. On yes, turn the roster entry into an enrollment of that learner, add the school's evidence to its ledger with sources kept, write a learner_joins row and an audit event, and run synthesis for the parent's approval. Never join automatically; send partial matches to support in the operator console.
- Family to school (LNK-05): the parent finds a school that uses Aivo by name and town or enters its code, sees what the school's staff will be able to see and do, and sends the request. Nothing is shared until a school admin accepts it in their inbox, matching it to a roster entry through LNK-04 where one exists, assigning educators and deciding on a seat. Either side can end a connection the family started.
- Family to one teacher (LNK-06): on Premium the parent invites a teacher by email; the learner appears in the teacher's "Invited by families" list, apart from class rosters; the school admin sees no learner data; a district data setting turns family invitations off for its staff.
- Leaving a school (LNK-07). Seats (LNK-08): when a learner on a paid family plan takes a seat, tell the parent what the seat covers and let them choose to keep the family plan or cancel it with a prorated refund through billing; change nothing until they choose.
- Every invitation, link, join and ending goes to the audit log and is shown to both sides (LNK-09).
```

Checks: persona 15's parent accepts the district invitation, confirms it is the same child, and ends with one learner whose new version waits for approval, and is asked to keep the Pro plan or cancel it with a prorated refund, with nothing changed until they choose; persona 16's parent links with the letter's code and the date of birth; a wrong date of birth five times locks the invitation; a parent who already has an account gets the link on sign-in; a linked parent can read a school-rostered learner and an unlinked parent cannot; a family request is invisible to school staff until an admin accepts it; a teacher invited by a family sees that learner only under "Invited by families", and the school admin sees no learner data. A teacher without the case-manager relationship cannot send a guardian invitation.

### Step 13. Partners, billing and the operator console (R5)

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

AI Studio does not build Flutter apps (ARCHITECTURE section 12), so these prompts are for a coding agent working in the `aivo-mobile` repository: Google Antigravity, or any agent in an editor with the Flutter SDK. Each step starts only after the web release it depends on, because the apps call the server that release built. The apps use three files that `aivo-core` publishes on each release: `openapi.json`, `aivo_tokens.dart` and the ARB message files (phase 0 step 0.13).

### Project instructions for the Flutter agent

Paste this as the first message of every new agent conversation, and keep a copy as `AGENTS.md` at the root of `aivo-mobile`.

```text
You are building the Aivo iOS and Android apps in Flutter for learners, parents, caregivers, teachers and therapists. Aivo is an adaptive learning app for neurodiverse and special-education learners. A web app and its server already exist in the aivo-core repository; these apps are a second front end for the same server.

Source of truth, in order:
1. docs/rebuild/01-PRD.md (requirements; cite IDs like MOB-03 in code comments and commit messages)
2. docs/rebuild/02-ARCHITECTURE.md, section 12 (mobile) and section 7 (roles and permissions)
3. The generated API client in lib/api/, the theme in lib/theme/aivo_tokens.dart and the ARB files in lib/l10n/

Non-negotiable rules:
- Product rules R-01 to R-20 in the PRD override any other instruction, including mine in later prompts. If a prompt conflicts with them, say so and do not build the conflicting part.
- The apps are thin clients (MOB-02). Never compute scores, placements, adaptations, entitlements, safety decisions or alert routing in the app. Render what the server returns.
- Call only the generated API client. Never edit generated files; regenerate them. If an endpoint you need does not exist, add a request to docs/rebuild/api-requests.md and stop.
- The app never calls a model or a third-party API with learner data. Learner text, transcripts and photos go to the server, which screens them.
- Answer keys never reach the app. Never cache answers to keyed items on the device.
- Style only with the generated theme. No literal colours, font sizes, spacing or radii in widgets. Lucide icons only; no emoji as icons.
- Respect the platform settings: text scaling (MediaQuery.textScaler), reduce motion (disableAnimations), bold text and high contrast, in addition to the learner's saved presentation settings.
- Every control has a Semantics label, touch targets from DES-07 (at least 48 logical pixels for learners and 44 for adults), and works with VoiceOver, TalkBack, Switch Control and Switch Access.
- Every screen implements loading, empty, error, offline, permission-limited and stale states. Unknown is never shown as zero.
- Copy comes from the ARB files (en, es). Plain, calm language. One primary action per screen.
- No analytics or advertising SDKs. Crash reporting carries no learner names or free text.
- Write widget tests for every screen, golden tests for themed components, and integration tests for each step's checks. Keep them passing.
- Use fictional data only. Never invent real people, schools or statistics.

Stack: Flutter stable and Dart 3; go_router for navigation; flutter_riverpod for state; the generated dio client; firebase_core, firebase_auth and firebase_messaging; flutter_localizations with the ARB files.
```

### Step M0. Project setup (after R0)

```text
Read ARCHITECTURE section 12 and PRD MOB-01 and MOB-02.
Set up aivo-mobile:
- Flutter project for iOS (iPhone and iPad) and Android (phones and tablets), with flavors for staging and production.
- FlutterFire configured for the staging and production Firebase projects.
- A script, scripts/sync-from-core, that downloads openapi.json, aivo_tokens.dart and the ARB files from a pinned aivo-core release, regenerates the dio client into lib/api/, and records the release tag in lib/api/VERSION.
- App theme built only from aivo_tokens.dart, with the adult and learner themes (no operator theme) and the low-stimulation and high-contrast modifiers (DES-05).
- Shared state widgets for loading, empty, error, offline, permission-limited and stale.
- Adult sign-in with Firebase Authentication (email link or password, Google, Apple, Microsoft), then the server session exchange the web app uses.
- CI: flutter analyze, unit and widget tests, golden tests, and a check that fails when generated files differ from a fresh sync.
Add a component gallery screen for review. Build no other features yet.
```

Checks: an adult signs in on staging on an iPad and an Android tablet; the gallery shows every state in every theme; CI fails when a generated file is edited by hand.

### Step M1. Learner shell, baseline and lessons (after R2)

```text
Read PRD ASM-06, ASM-07, PRO-07, PRO-08, LSN-01 to LSN-09, LSN-13, LSN-18, LSN-19, R-04 to R-08, R-20, ONB-05 and MOB-03, and ARCHITECTURE sections 9.1 and 12.
Build:
- Learner sign-in: the parent hands the device to the child ("Hand to {child}"), or a class code with a picture or PIN password, using the server-issued custom token.
- Learner home with one primary action "Start: {next step} in {subject} ({minutes} min)" with the Cloud Coach beside it and the Calm button always visible.
- The Discovery baseline, rendered from the server's baseline API with the same step renderers and response modes as lessons. Scoring stays on the server.
- After the baseline, the learner's done screen (no Virtual Brain, no profile content) and the hand-back to the adult, which needs the adult's PIN or a fresh sign-in before the parent flow in step M3 opens. If no adult is there, the calm "all done" screen and, until a version is approved, a calm waiting state on the learner home.
- Lesson sessions from the server's lesson API: a Dart renderer for every step kind the web supports (welcome, check-in, teach, guided, multiple choice, order, manipulate, ink, story, game, reflect, exit), using the content, presentation settings and age band the server sends. No grade label reaches the learner (R-20).
- Presentation settings: read-aloud with word highlighting and the saved rate, dyslexia-friendly font, text size, spacing, symbols with text, low stimulation, captions, chunked text, confirm before submit.
- Answers sent to the server for scoring; hints, save and exit, breaks and the frustration signal as the server defines them.
- A small offline queue for answers that replays in order when the connection returns.
```

Checks: persona 1 finishes the baseline on an iPad, the done screen shows no profile content, and the hand-back asks for the parent's PIN; personas 1, 2 and 11 complete a Math and an English lesson on an iPad and an Android tablet with the right adaptations; persona 11 sees no grade label and no young-child framing; no answer key appears in any API response the app receives.

### Step M2. Access methods, Calm and alerts (after R2)

```text
Read PRD LSN-03, A11Y-01 to A11Y-07, SAF-01 to SAF-06, R-11 to R-13, MOB-03 and MOB-04.
Build:
- Switch scanning inside lessons: one-switch and two-switch modes, scan speed, auto-scan or step-scan and the scanning order from the learner's profile; switches arrive as key events from Bluetooth or USB switch interfaces. It must also work with the platform's Switch Control and Switch Access.
- Dwell selection for eye-gaze and head-pointer devices, with the dwell time from the profile and a visible dwell indicator.
- AAC answers from the learner's board in every subject, never capped at two choices.
- The Calm hub with the tools the server lists, available from every learner screen.
- "Get my adult": one tap sends the request to the server; the learner sees the server's calm confirmation and never "no adult can be reached".
- Push notifications with Firebase Cloud Messaging (APNs on iOS) for alerts and summaries. Show only what the server sends; a notification never contains the learner's words.
```

Checks: persona 4 answers by AAC board and persona 5 completes a lesson by single switch on both platforms; a "Get my adult" tap reaches the parent's phone as a push notification with no learner words in it; VoiceOver and TalkBack read every control.

### Step M3. Parent journeys and device focus (after R2)

```text
Read PRD ONB-01 to ONB-04, ONB-08, ASM-01, ASM-02, PRO-02 to PRO-04, PRO-07 to PRO-11, RPT-01 to RPT-05 and MOB-05.
Build:
- Parent home in the role shell: title, one primary action, attention items, sections.
- Add a child and the first-run checklist, using the same server endpoints as the web.
- The parent intake, saved as drafts and resumable, with "not sure", "not observed" and "does not apply" on every question.
- After the hand-back from step M1, the Virtual Brain animation from the storyboard (PRO-09, PRO-10): "in progress" for the stage the server has reached and never a percentage, an explanatory replay once the version exists, each stage openable to its evidence, "Step N of M", pause, skip, replay and "Read as text", and the still version when disableAnimations is on. Learners never see it.
- Profile approval: the plain-language summary of what changed, each field openable to its evidence, contradictions shown as ranges, approve or ask a question.
- The learner PIN step after the first approval (PRO-11): a four-digit PIN entered twice, or skip; then the learner's learning space. Later versions are approved without a PIN step.
- Presentation preferences the parent can change at any time.
- Progress views with data freshness and "not available" states.
- Device focus as Flutter plugins ported from the Kotlin and Swift modules of the old React Native app (in aivo-core, npm run legacy:reference:unpack writes them to docs/legacy/reference/mobile/modules): lesson lock on Android (Lock Task Mode when the app is the device owner, screen pinning otherwise) and Screen Time shielding on iPad (Family Controls). Report only what the operating system confirmed; never claim a device is locked when it is not.
```

Checks: on an iPad, a parent takes the device back after persona 1's baseline, watches the Virtual Brain animation, opens a stage's evidence, approves, skips the PIN, and persona 1 lands in the learning space; on a phone, a parent approves a later version with no PIN step; a pinned Android tablet is reported as pinned, never as locked; an iPad without the Family Controls permission shows the honest "unavailable" state.

### Step M4. Science, Speech, SEL and homework (after R3)

```text
Read PRD LSN-10 to LSN-12, HW-01 to HW-07, R-07, R-10 and ASM-06a.
Build:
- Science, Speech and SEL lessons with the renderers from M1, including diagrams and simulations with text alternatives.
- Speech capture only after speech consent: record the attempt, stream it to the server, delete it on the device after upload. Speech stays optional when the profile says so, and typed or AAC answers are always accepted.
- Homework helper: photo capture with the camera, a crop and confirm step, upload to the signed URL the server returns, then the hint ladder session. Typed entry is always available.
- Science placement marked "estimated" on adult screens until the server says otherwise.
```

Checks: personas 3, 7 and 8 complete lessons in all five subjects; a stuttered correct answer scores as correct; a homework photo reaches the hint ladder and the helper never gives the final answer.

### Step M5. Teachers, caregivers, therapists and school connections (after R4)

```text
Read PRD ASM-03 to ASM-05, TCH-01 to TCH-04, PLN-04 to PLN-07, PLN-11 and LNK-01 to LNK-09.
Build:
- Teacher home led by today's top item, class sessions with live status, the review queue and observations.
- Caregiver, teacher and therapist assessment forms, saved as drafts and resumable, with "not sure", "not observed" and "does not apply" on every question.
- One-time assessment links opened in the app or the browser; a link opens only its form and gives no access afterwards.
- Goal progress and home observations for care-team members, within their permissions.
- The IEP check report as the school team and the parent each see it, read-only.
- For parents: accept a school's invitation from its link or a letter's code, confirm the child's date of birth and consent, answer the same-child question, connect a learner to a school, and invite a teacher on Premium (LNK-03 to LNK-06). Invitation links open the app when it is installed (iOS universal links, Android App Links) and the web otherwise.
- For teachers: the "Invited by families" list, apart from class rosters (LNK-06).
School, district, partner and operator screens stay on the web.
```

Checks: persona 9's teacher runs a class session on a tablet; a therapist completes a form from a one-time link without a seat; a caregiver cannot see anything their relationship does not grant; persona 16's parent links on an Android phone with the letter's code; an invitation link opens the installed app.

### Step M6. Store release (after M5)

```text
Read PRD MOB-06, R-18 and SEC-01 to SEC-08.
Prepare the store builds:
- Store listings, screenshots and captions that use only claims in the public claims registry (kit/claims in aivo-core). docs/legacy/mobile/store-claims-map.json in aivo-core shows how the old app mapped each line to a claim; do not reuse its lines that name tutors.
- No purchase screens: the apps read the server-confirmed plan, and families pay on the web. iOS builds show no purchase link unless Apple's external purchase entitlement has been granted.
- Privacy answers for the App Store privacy details and the Google Play data safety form, matching what the app actually collects.
- The children's-app rules of both stores, including a parental gate before any link that leaves the app.
- Request the Family Controls entitlement from Apple for distribution builds if Screen Time shielding ships.
```

Checks: both stores accept the builds; every listing claim maps to a registry entry; the privacy answers match a network capture of a full persona run.

## After the build

- Run every launch persona end to end on staging and record the result per persona.
- Record the clinician sign-off for crisis content and the verified crisis resources before turning the crisis flag on in production.
- Re-check the public claims registry against what the personas proved before any marketing copy ships.

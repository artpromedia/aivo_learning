# Platform red-team review and agent waves (2026-12-13)

Scope: marketing website, platform web, mobile app, admin consoles, the AI lesson pipeline and the release machinery. Base: `main` at `8771b9f1` (what production runs) and `claude/busy-goldberg-upcblj` at `5e2b44de` (PR #598). The approved design ("V2") is Aivo Studio v15, now in `design_handoff_aivo_studio_v15/`. Detailed findings with `file:line` evidence are in `evidence/`.

## 1. Answers

| Question | Answer |
| --- | --- |
| Can the platform, as built, serve special-education and neurodiverse learners with AI lessons individualised to their profiles? | **Not yet.** The profile reaches the prompt, but the safety evaluator refuses lessons for the learners who most need adaptation, lesson results never reach IEP goals, IEP accommodation changes do not propagate, and production generation runs on a hosted bridge whose window closes on 2026-12-16. |
| Can a learner solve math with a stylus, a finger or by typing? | **Typing and tapping, yes, with limits. Handwriting, no.** Ink is captured but never read or scored, while the screen tells the child the tutor reads it. There is no fraction, decimal or negative entry on the pad, and pen strokes land away from the pen tip on tablets. V2's direct-manipulation tasks (tap, drag, place) work well for finger, stylus and switch. |
| Is the V2 design user-friendly, viable and market-ready? | **Viable and strong for learners and parents; not market-ready.** It was never built into the apps, it leaves the phone lesson activity below the fold, it has no math answer-entry design, it excludes the marketing site and both admin consoles, and the backend cannot yet serve its templates. |
| Why does production still show V1? | Production deployed `8771b9f1`, but the V2 learner screens were never built: 2 of V2's 33 learner states exist on each platform, and both are the sign-in and PIN screens. The marketing site already shows a V2-style lesson demo, so visitors see V2 before signing in and V1 after. No flag can switch on screens that do not exist. |
| How do we make the next Mobile E2E run pass? | Fix, in this order: the staging served-lesson gate (today's runs 1632 and 1634 died there), the transient-learner reap, the undrivable lesson tasks, the curriculum-sources backend, and the runner's handling of stuck walks. Then run one lane at a time. Section 5 has the plan. |

## 2. Special-education and neurodiverse learners

Full report: `evidence/special-ed.md` (findings SE-01 to SE-21).

**What works.** The pipeline is designed end to end: the assessment evidence ledger feeds brain-svc's learner model (functioning level, support profile), which feeds an adaptation profile and `support_context` into lesson generation, a responsible-AI check, the lesson shell, mastery and the IEP. Dyslexia font, low-stimulation mode, switch and eye-gaze access exist; alerts reach teachers and case managers; the IEP agent's refusal rules hold.

**What blocks it (P0):**

- **SE-01.** The responsible-AI evaluator refuses lessons for learners marked low-verbal, pre-symbolic or non-verbal: any output whose JSON exceeds 600 characters is flagged `long_text_for_low_verbal`, and any use of "say", "speak" or "tell me" is flagged for non-verbal learners (`services/responsible-ai-svc/src/services/profile-adherence-evaluator.ts:20-39`). Almost every lesson is longer than 600 characters of JSON, so these learners get refusals instead of lessons.
- **SE-02.** Production generation uses a hosted test bridge with a window ending 2026-12-16 on `main` (2026-12-27 on PR #598), no owned model, and no sealed evaluation scorecard.
- **SE-03.** Lesson mastery signals carry no skill references, so results never reach IEP goals (`mastery-signal-emitter.ts:318-324`).
- **SE-05.** Changing an accommodation in the IEP does not change lessons.
- **SE-06, SE-07.** Pre-symbolic learners have no curriculum; AAC users get no symbols.

Also important: the learner's legacy level is still in the prompt and the cache key (SE-08); the level lowers demand in three places instead of changing presentation (SE-09); crisis resources are an empty list (SE-15); speech capture and the Learner Stage are off in production (SE-14, SE-16).

## 3. Math input: stylus, finger, typing

Full report: `evidence/math-input.md` (MI-01 to MI-19).

- **Handwriting is never recognised.** `StubInkAssessor` always returns "not assessed" (`packages/stage-engine/src/ink.ts:77-81`); production sets `AIVO_HANDWRITING_PROVIDER: "none"`. The scene ink box still says "Write your answer here, {tutor} reads it", then "I couldn't quite read your writing" (`apps/web/messages/en.json:7788-7789`). The child is blamed for a missing feature (MI-01).
- **Strokes land off the pen** on tablets because the ink canvases map pointer positions without the viewBox letterbox (MI-02, MI-03).
- **Typed answers work,** but several paths compare exact strings, so "0.5" and "1/2" disagree (MI-04); "process" mode marks any ink correct (MI-05).
- **The pad takes two digits and nothing else** (`packages/stage-engine/src/scene-engine.ts`): no `/`, `.` or `−` (MI-08). Scene keys shrink to about 14 px on a phone (MI-09). The tutor's math field has no label (MI-10).
- **Turn-in on math steps only prefills chat** (MI-07).
- **V2's lesson tasks are direct manipulation** (pick up a cutter, tap a cut mark, place on a line), which suits finger, stylus and switch scanning. V2 has no design for typed or handwritten answers; Codex designs one (CX1-2).

## 4. Design: V2 review and how to fix it

Full report: `evidence/v2-ux.md` (findings R01 to R27, the 33-state map, the token table and the prior audit's status).

**Why production shows V1, per surface (production config at `8771b9f1`):**

| Surface | State |
| --- | --- |
| Sign-in, PIN, profile | Built to V2 and live (`AIVO_AUTH_ENTRY_V2: "true"`); the font is DM Sans instead of Nunito |
| Marketing site | Shows a V2-style "Share a sandwich" lesson demo (`apps/web/src/components/gate3/`, V2 violet `#6331C8`) on the platform and institutions pages |
| Learner Home and Today | Not built. `TodayGate.tsx` shows the legacy screens, or an earlier redesign behind `AIVO_FEATURE_LEARNER_STAGE_V1`, which is `"false"`. No Plan entry exists |
| Studio lesson | An earlier "Unified Learning Studio" host exists, styled in slate and indigo, not V2. It is off in production web and `"false"` in the production mobile profiles (`apps/mobile/eas.json`); on in staging and preview |
| `learnerExperienceV2` | Changes only how a Studio task is projected to the learner (`packages/lesson-shell/src/answer-key.ts:273-286`). It is set in no manifest, and the CI flag guard misses it (`scripts/ci/check-web-feature-flags.mjs:139` matches `flags.` but not `enterpriseFeatureFlags.`) |
| Parent, teacher, therapist | Old design. `AIVO_FEATURE_ADULT_EXPERIENCE_V2: "false"`, and it only restyles one link |
| School and district admin | The org-admin v2 shell is live (`AIVO_FEATURE_ORG_ADMIN_V2: "true"`), closest to V2 but with hard-coded colours |
| Platform admin | Control plane v2 is built but no manifest turns it on |

Counted against V2's 33 learner states: on web 2 built to V2, 6 partial (they behave like V2 but look old: preferences, settings, recognition, Calm corner, Get my adult, Talk board), 24 old, 1 missing; on mobile 2, 6, 22 and 3 missing. None of V2's 72 adult surfaces is built in the V2 look.

**What V2 gets right.** One dominant Start on the learner Home. Honest states, with no timers, streaks or reward animation. Lessons in six visible beats using direct manipulation, with at most two selection-type tasks. 64 px learner targets. A support ladder with Calm corner, Get my adult and the Talk board always reachable. A blue focus ring. Text contrast that passes everywhere (5.6 to 13.3:1). The parent view is the strongest part: did-it-alone, prompted and shown-how bars, a data-table alternative to charts, and AI proposals that wait for a parent's decision.

**What stops it being market-ready:**

1. **Not built, and the backend cannot serve it yet.** V2 needs 29 activity templates (the 11 existing ones at new versions plus 18 new IDs, 9 with no example), an eligibility decision, and a two-selection cap that 32 of 44 stored plans exceed. The handoff's production certificate shows 28 holds and 3 of 24 passing.
2. **The art is mostly briefs.** 480 assets and 79 bindings are specified; finished art exists for about 4 worlds and 3 tutors.
3. **No math answer entry.** V2 has keypads only for the PIN, although `main` already has a number pad.
4. **Phone lesson layout.** On 390 × 844, the header, support row, six-beat path and tutor bubble take about three quarters of the height; the task starts below the fold. Five always-visible support controls add load, and switch users face long scan paths.
5. **The teen register is copy only:** the same robot, sandwich and train worlds as for young children.
6. **Accessibility gaps in the design itself:** borders at 1.3 to 1.4:1 and 7 tutor colours below 3:1 fail non-text contrast; right-to-left is undesigned (35 physical against 7 logical CSS properties); Fredoka and Nunito cover Latin only; speech is on at entry; the fixed 12-message Talk board is weaker than the learner-specific one already in the repo.
7. **Structure that will confuse:** six beats over the server's eight slots and six stages, an "Extra" beat that reads as optional, 28 parent views under a five-destination cap, Get my adult with no school routing, and a therapist "propose a change" action that family-svc does not accept today.
8. **Scope gaps.** V2 excludes the public website, the school admin console and the platform control plane, and has no design for email, PDF reports, app-store screenshots, icons, illustration or a chart palette.
9. **Four colour systems compete.** V2 (action `#6331C8`, Fredoka and Nunito), the canonical tokens (`#7C3AED`), the live warm theme on web and mobile (cream `#FFFAF1`, forest ink `#143F35`, action `#6836AA`, Manrope and DM Sans), and the Gate 1 proposal (forest action). The repo holds 1,819 hex literals in TSX files.

**How to fix it.** Codex leads. On 2026-12-12 the owner asked for a cleaner look that keeps Aivo's colours and shared a reference (`reference/clean-direction/`). Violet is the action colour in three of the four systems and drops into the reference's single accent slot, so the direction is "monochrome plus violet": neutral canvas, white cards, one accent used sparingly, one restrained type system. Learner surfaces keep V2's rules (64 px targets, 18 px text, labelled icons, no motion). Codex samples every surface, including those V2 left out, plus the art plan, the teen register, math entry and right-to-left; the owner approves at Gate A; the approved system then becomes one token source applied everywhere (`handoff-codex.md`, `DECISIONS.md` D1 and D6).

## 5. Mobile E2E: why it fails and what makes the next run pass

Full report: `evidence/mobile-e2e.md`, with today's addendum.

The last green full suite was nightly run 975 (2026-10-25); the last green run of any kind was PR run 1485 (2026-11-29). Four groups of causes:

1. **The lesson walk.** `learner-lesson-complete` walks a newly generated lesson; task kinds change every run and the Maestro helper cannot drive sketch, compose, observe or free-board tasks.
2. **Flows not updated after product changes** (IEP canonical-first save, the access-token restyle). Fixed on PR #598.
3. **Staging backend faults.** Today's runs 1632 and 1634 stopped at the served-lesson gate (HTTP 503, `ai_unreachable` and `schema_invalid`, with a reserve lesson keyed to a different request). Transient learners cannot be reaped (`42501` on `learner_intervener_assignments`) and sit at the bound of 6. A brain-svc resolver timeout breaks `parent-curriculum-sources-plans`.
4. **Harness.** A stuck walk is retried as "infrastructure" and burns a second 1,200 s; the job log prints only the last attempt's directory; three runs contended for the same fixture leases today.

**Order of work for the next green run:**

| Step | Owner | Item |
| --- | --- | --- |
| 1 | Lead | Staging logs for both 503 request ids; staging ai-svc health (L0-2) |
| 2 | Devin | Pinned certified lesson keyed to the gate's request; name the `schema_invalid` check (DV1-6) |
| 3 | Lead | family-svc fix on staging, then the authorized cleanup of the 6 learners (L0-2) |
| 4 | Lead | Merge PR #598's device-flow fixes (L0-1) |
| 5 | Antigravity | Drivers and test ids for every Studio task kind; sim test fails on undriven kinds (AG1-1) |
| 6 | Devin | brain-svc curriculum resolver retry and a preflight probe (DV1-5) |
| 7 | Antigravity and lead | Stuck walks fail final with a hierarchy; failing attempt's log printed (AG1-3, L1-1) |
| 8 | Lead | One lane at a time, PR lanes on their own fixture family (L0-3, L1-2, D5) |

Nobody can promise a green run, because the suite tests a live staging system. What this plan promises is that the next failure, if there is one, names its cause in the log instead of costing four hours for an unexplained timeout.

**Keeping it green:** a known-failure ledger with expiry dates (the run still fails), code owners for flows, a CI check that flags learner-surface flag changes without matching flows, a repaired staging deploy, and pinned versions (lead Wave 2).

## 6. DevOps and release

- **Production.** Deploy — Production #125 (2026-12-12) deployed web and backend at `8771b9f1`, then failed `smoke-host-routing`: admin health returned 302 (Cloudflare Access) and the www-to-apex redirect lost the path. Fixes are on PR #598. Runs 116 to 125 all failed or were cancelled. Mobile evidence passed through an emergency waiver (D9).
- **Dated risk.** Production hosted generation stops after 2026-12-16 unless PR #598 or an equivalent ships (D0).
- **Staging.** Deploy — Staging succeeded in 2 of the last 25 runs, and one run deployed a branch. Exact-release Mobile E2E depends on staging serving the release SHA.
- **Scale of the machinery.** 88 workflows (about 32,900 lines; `mobile-e2e.yml` alone is 5,469). 847 remote branches (288 from Devin, 260 from Claude, 20 from Codex, 18 from Copilot, 9 integration, 3 from Antigravity). 42 open pull requests, the oldest from July (D8).
- **Flag guard gap.** The web feature-flag CI guard does not see flags read through `enterpriseFeatureFlags.`, so `learnerExperienceV2` can change without the check noticing (lead L2-3).
- **Safe for agents.** No workflow triggers on a push to an integration branch (checked by parsing every workflow's `on.push`), so agent pushes there start nothing.

## 7. Waves

| Wave | Lead (Claude Code) | Codex (design) | Devin (backend, AI) | Antigravity (mobile, input, Maestro) |
| --- | --- | --- | --- | --- |
| 0 | Release before 2026-12-16; unblock staging preflight; open the integration branch; collect decisions | Read | Read | Read |
| 1 | Integrate; workflow logging and concurrency; abandon route; ship; exact-release run; Gate A preview | Token reconciliation and samples of every surface (no product code) | Evaluator fixes, false-positive suite, level out of prompt and key, answer equivalence, curriculum resolver, pinned lesson | Drivers for every task kind, runner classification, honest ink copy, ink mapping, pad size and labels |
| Gate A | Owner approves Codex's samples | | | |
| 2 | Known-failure ledger, code owners, flag-change check, staging deploy, branch clean-up proposal; Gate B | One token source, core components, carried audit fixes | Skill refs to IEP, accommodation events, presentation by level, carried support fields, crisis resources, evaluation harness, Gate B proposals for V2 and D12 | Work mode and confirm, math keypad, first-then and timer, mobile pacing, pen and palm, adaptations, input tests |
| Gate B | Owner approves V2 backend extensions | | | |
| 3 | V2 and D12 on staging, Nova pilot proof, V2 flows, certificate rerun | Web learner V2 with subjects and help actions, adult web, marketing, admin consoles, print view | Eligibility, pilot templates, selection cap, speech consent, subject-first projections, letter-formation check, printable sheets | Mobile four destinations, Studio with the guide, handwriting practice, flows |
| 4 | Production cohort, Studio in production EAS, store release, certificate | | | |

## 8. Prompts to hand each agent

Each agent's handoff file is its full prompt. Start each agent with the message below, changing only the agent name and wave.

**Claude Code (lead):**

```text
You are the lead agent on artpromedia/aivo_learning. Read docs/agent-handoff/platform-redteam-2026-12-13/LEAD-INTEGRATION.md on branch claude/laughing-ritchie-8qm4se, with README.md, SHARED-BRIEF.md and DECISIONS.md in the same folder. Start Wave 0. You are the only agent that opens pull requests, runs Actions, touches staging or deploys; production needs the owner's approval each time.
```

**Codex (design lead):**

```text
You are Codex, design lead on artpromedia/aivo_learning. Check out integration/platform-redteam-2026-12-13. Read docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md, then handoff-codex.md, then lead-status.md. Do only the wave lead-status.md opens. Push only to the integration branch. Never open a pull request or start a workflow.
```

**Devin (backend, AI and ML):**

```text
You are Devin on artpromedia/aivo_learning. Check out integration/platform-redteam-2026-12-13. Read docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md, then handoff-devin.md, then lead-status.md. Do only the wave lead-status.md opens. Push only to the integration branch. Never open a pull request or start a workflow.
```

**Antigravity (mobile, learner input, Maestro):**

```text
You are Antigravity on artpromedia/aivo_learning. Check out integration/platform-redteam-2026-12-13. Read docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md, then handoff-antigravity.md, then lead-status.md. Do only the wave lead-status.md opens. Push only to the integration branch. Never open a pull request or start a workflow.
```

## 9. Files in this folder

| File | For |
| --- | --- |
| `SHARED-BRIEF.md` | Codex, Devin, Antigravity: roles, hard rules, the integration branch, reports |
| `LEAD-INTEGRATION.md` | Claude Code: waves 0 to 4 |
| `handoff-codex.md`, `handoff-devin.md`, `handoff-antigravity.md` | Each agent's work items by wave |
| `DECISIONS.md` | Owner decisions D0 to D21 |
| `reference/clean-direction/` | The owner's visual reference, translated into Aivo's colours |
| `reference/admin-dashboards/` | The owner's admin dashboard references (D14), and what they mean for Aivo |
| `admin-dashboards/` | The admin dashboards rebuild (D14): the shared brief and one prompt for each agent |
| `one-product/` | One product (D15): sign-in, the adult workspaces, assessments, the IEP and the public site; the shared brief and one prompt for each agent |
| `aivo-focus/` | Aivo Focus (D17): the lesson lock fixed in design, function and end to end on web, iOS and Android; the shared brief and one prompt for each agent |
| `staging-1298/` | The fix for Deploy — Staging run 1298: a short brief and one prompt for each agent |
| `staff-journeys/` | Staff journeys (D18): every staff team's whole job in one console, in the current design, with one activity log; the shared brief and one prompt for each agent |
| `store-release/` | Store release (D19): Mobile E2E green on both platforms, the store release from that SHA, and new store images in the one-product design; the shared brief and one prompt for each agent |
| `integrations/` | District integrations (D20): Clever, Google Classroom and Canvas connected by districts, teachers' work steering lessons, and the unchecked learner sign-in closed first; the shared brief and one prompt for each agent |
| `cutover/` | The completion review of D0 to D20 and the cutover to the new design (D21): the lead's prompt |
| `classroom-sync/` | Classroom sync (D16): the class syllabus steering what Aivo teaches each week, across the teacher, parent, caregiver and support-role journeys; the shared brief and one prompt for each agent |
| `evidence/` | Full findings: special education, math input, Mobile E2E, V2 UX, the D13 alignment check, the admin dashboards review, the one-product review (D15), the classroom-sync review (D16), the Aivo Focus review (D17), the staff journeys review (D18), Mobile E2E run 49390751469 (D19), the district integrations review (D20) and the cutover baseline (D21) |

## 10. Product direction decided on 2026-12-13 (D12)

The owner asked whether 14 tutors add value to the learner. They do not, as presented: the 14 tutors are the 14 subjects with a character on each, learner paths are keyed by tutor, the tutor chats inside lessons, and the learner navigation has 10 items. The structure the owner described already exists underneath, in the skill map (4,691 skills; for example 19 math topic areas, 10 science branches, 16 reading areas, the five social-emotional competencies, and 26 handwriting skills from pre-K to grade 5).

Decided (details in `DECISIONS.md` D12):

- Direct learning by subject, topic area and skill; no tutor characters outside homework help.
- One guide in every lesson, with fixed help actions (Read it to me, Show me again, Hint, Break, Get my adult) instead of chat. The guide is the existing Cloud Coach mascot, the one character in lessons and homework help; it needs a pose set, a backdrop on light pages, a teen treatment and confirmed rights to the art.
- The conversational AI tutor only in homework help, as one helper that detects the subject.
- Social-emotional learning, executive function, speech and AAC, life skills and handwriting as first-class areas.
- Handwriting practice that checks letter formation against model strokes, a grip model with an adult's check, and printable sheets with a one-tap result. A tablet cannot see grip, and no handwriting recognition is needed.
- Four learner destinations (Today, Subjects, Homework help, My work) and the Calm corner; optional subjects shown only when an adult turns them on; no content deleted.
- Billing keeps the tutor keys as internal IDs, so no billing migration.

Where it lands: Codex samples it at Gate A (CX1-2 items 1, 2 and 13 to 16), Devin proposes the server side at Gate B (DV2-8) and builds it in Wave 3 (DV3-6), Antigravity builds the mobile side and handwriting practice (AG3-1, AG3-5, AG3-6), and the lead integrates it and updates the public claims.

## 11. Every functioning level, every grade, any generated lesson (D13)

Sections 10 and 11 were written on the lead's authoring branch, where these two directions were numbered D10 and D11. On the integration branch D10 is the Cloud Coach character and D11 is the adaptive exploratory learner experience (`DECISIONS.md`, `lead-status.md`), so they are D12 and D13 here.

The owner directed on 2026-12-13 that the design work for learners at every functioning level and in every grade, and adapt to whatever lesson the Aivo models generate. The platform already has the right parts for this: the server describes a learner's needs as a presentation (choice load, reading load, response modes, pacing, stimulation, CVI and more, plus access settings such as minimum target size), generated lessons come from a closed set of 11 templates drawn on 8 carriers, and the tokens define four grade registers. Three things stop it holding today:

- Lessons are refused for low-verbal, non-verbal and pre-symbolic learners by the responsible-AI check (Devin DV1-1, already P0).
- The apps are not told the presentation. They receive on-off switches, so web and mobile never read the choice-load number or the reading-load level, and the minimum target size reaches one web file and no mobile file (Devin DV2-9 projects it; Antigravity AG2-8 applies it).
- The design has no matrix for it. V2 never designed the pre-symbolic or non-verbal states, the choice and reading loads, or pre-K (Codex CX1-4 designs every carrier against the presentation dimensions and the four registers, with stress cases from generated content).

The lead adds a render matrix to CI (L2-6) so it stays true. The full check, with nine gaps and the evidence for each, is in `evidence/d13-alignment.md`.

## 12. Admin dashboards rebuild (D14)

On 2026-12-13 the owner asked for the platform admin, district admin and partner (sponsor) admin dashboards to be rebuilt, with recordings of two admin templates as the reference.

**Today.** The district and school home opens with prose and closed sections, with no chart in the first screen. No figure on any of the three dashboards shows a change over time, because no source returns an earlier period. The chart parts stop at trend, bars and donut and exist twice. The sponsor page is one English-only component with four numbers. The platform console's newer home is built and switched on nowhere. The evidence is in `evidence/admin-dashboards.md`.

**The target.** One shell, a home that shows what needs attention, four figures with their direction, one chart and one target in the first screen, and three page patterns, all without giving up honest states. It is described in `admin-dashboards/BRIEF.md`.

**Prompts.** Unlike the waves, this work has its own prompt for each agent. Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Codex | `admin-dashboards/prompt-codex.md` |
| Devin | `admin-dashboards/prompt-devin.md` |
| Antigravity | `admin-dashboards/prompt-antigravity.md` |
| Claude Code (lead) | `admin-dashboards/prompt-claude-code.md` |
| Devin, follow-up after Phase A | `admin-dashboards/followup-devin-1.md` |
| Devin, follow-up after the owner's Gate B answer | `admin-dashboards/followup-devin-2.md` |

Phase A (samples, data inventory, interaction specification) changes no product code. The owner approves the samples and answers six choices (DECISIONS D14) before anything is built.

## 13. One product: sign-in, adult workspaces, assessments, IEP and the public site (D15)

On 2026-12-14 the owner asked for the authentication interface, the parent, teacher, caregiver and therapist dashboards, the assessments those adults do, the IEP interface and the marketing site to match the current visual system, so that Aivo looks like one product everywhere.

**Today.** The colours mostly match already. What breaks "one product" is structure, honesty and language:

- A parent meets at least five home designs, a teacher up to seven.
- Five web IEP interfaces sit on two data planes, and three generations of sign-in still ship.
- Counselors, paraprofessionals and case managers are refused by the page they are sent to. Interveners and school nurses cannot sign in.
- A "With support" figure includes independent work, and failed reads show as empty.
- The legacy IEP claims to update itself in real time. One tap turns off an accommodation in the plan in force.
- The public site shows English visitors the retired warm look and still sells "14 tutors".

The evidence is in `evidence/one-product.md`, with five detailed reviews in `evidence/one-product/`.

**The target.** One visual system across six frames (access, family workspace, educator workspace, admin consoles, learner, public site), with a shared document layout for emails and PDFs. Each adult role has one home and one shell, with at most five destinations. There is one learner record and one IEP interface per role per data plane. Every figure is honest, and every string, email and PDF is in ten locales. It is described in `one-product/BRIEF.md`.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Codex | `one-product/prompt-codex.md` |
| Devin | `one-product/prompt-devin.md` |
| Antigravity | `one-product/prompt-antigravity.md` |
| Claude Code (lead) | `one-product/prompt-claude-code.md` |

Phase 0 (nine small fixes for harm) can start once the lead opens it. Phase A (samples, maps, specification) changes no product code. The owner approves the samples and answers the choices in DECISIONS D15 before anything is rebuilt. The public-claims choices were answered on 2026-12-14: tutors stay, reworded behind the Cloud Coach; the pilot figures stay with a registry record; the six parent quotes stay and are shown once each is confirmed; the photos are the owner's.

## 14. Classroom sync (D16)

On 2026-12-14 the owner asked for a check of the parent, teacher, therapist and paraprofessional journeys around the syllabus feature. Teachers or parents give Aivo the class syllabus, it feeds lesson generation, and Aivo teaches what the class teaches that week. Every screen each journey needs should exist, be coded and match the current design.

**Today.**

- The pipeline exists from upload to lesson, but an objective steers a lesson only when a teacher has confirmed its skill match, and no screen lets them do it. Units have no dates, so the resolver guesses.
- The learner, the teacher and the parent are each told it worked when it may not have.
- Parents cannot give Aivo the syllabus for a child in school, though the screens say they can.
- Paraprofessionals, case managers and counselors have no screens; therapists cannot see the class week.
- Only 4 of the teacher's 22 steps have an approved sample, and none of the other roles' steps do.

The evidence is in `evidence/classroom-sync.md`, with four detailed reviews in `evidence/classroom-sync/` (85 findings, 11 P0).

**The target.** A named adult decides each skill match, a calendar dates the plan, each week's lessons teach that week's objective at the learner's level with every accommodation in force, and every adult sees honestly what was applied. The screens live in the D15 workspaces: the teacher's Curriculum tab and Review, the parent's Home, Plan and Progress, a read-only class week for therapists, supports and exclusions for case managers, and a Today for paraprofessionals. It is described in `classroom-sync/BRIEF.md`.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Codex | `classroom-sync/prompt-codex.md` |
| Devin | `classroom-sync/prompt-devin.md` |
| Antigravity | `classroom-sync/prompt-antigravity.md` |
| Claude Code (lead) | `classroom-sync/prompt-claude-code.md` |

Phase 0 (nine fixes) follows each agent's D15 Phase 0 items. Phase A changes no product code. The owner approves the samples and answers the 20 choices in DECISIONS D16 before anything is rebuilt. Choice 1, whether parents may give Aivo the school's weekly topics, comes first, because the earlier answer O16 kept that to teachers.

## 15. Aivo Focus (D17)

On 2026-12-14 the owner said Aivo Focus, the lesson lock, has been one of the key failures when pushing code, and asked for it to be fixed in design, function and end to end on web, iOS and Android.

**Today.**

- **The lock is not what fails.** The staging Focus journeys need two fresh reviewed lessons. When the lesson reserve cannot stock them, the journeys skip and the staging run turns red, so no build reaches production. This happened in 14 of the last 29 runs. When a lesson opened, the lock passed every time.
- **Before merge,** the required Focus check passes, but one run in three only on retry, because of the test's own timing.
- **Web works.** The iOS and Android lock modules have never been compiled by CI or run on a device.
- **Some screens say things that are not true:** that the parent is alerted, that the child asked to unlock, that teachers can release, that the emergency exit needs no adult.
- **Learner safety:** switch users cannot press the leave card's buttons, and a native lock would have no way out on the device.
- **No Focus screen has an approved design.**

The evidence is in `evidence/aivo-focus.md`, with three detailed reviews in `evidence/aivo-focus/` (64 findings, 12 P0). FC-13 and item F16 were added after Deploy — Staging 1298 failed on a fixture lease held by a cancelled Mobile E2E run.

**The target.** A red run names what broke. The lock is proven before merge without retries, and on hardware before any native build ships. Every statement is true. A learner under a lock can always reach help, and an adult can always unlock. Every Focus surface matches an approved sample. It is described in `aivo-focus/BRIEF.md`.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Codex | `aivo-focus/prompt-codex.md` |
| Devin | `aivo-focus/prompt-devin.md` |
| Antigravity | `aivo-focus/prompt-antigravity.md` |
| Claude Code (integration lead) | `aivo-focus/prompt-claude-code.md` |

Phase 0 (sixteen items) follows the release blockers. Three of its items, the pinned lesson, the stable required lane and the honest red summary, are scheduled first because they shorten every later release. Focus stays out of store builds and off in production until the owner decides otherwise, platform by platform.

## 16. Run 1298: the release fix

On 2026-12-14 the owner asked for prompts to fix what failed Deploy — Staging run 1298.

**What failed.** The lesson passed. A Mobile E2E run that staging had cancelled kept starting device work, because its gates used `always()`, and one of its iOS shards held the Focus fixture data the staging run needed. The staging converge was refused that data, and certification was skipped.

**What is done.** The lead fixed it on the integration branch: cancelled runs start no device work (F16), the Focus data is leased only by a Focus flow (F10), and the summary names a refused lease as the cause. None of it is on `main`, and none is proven on a runner.

**What the prompts do.**

- **Lead:** one narrow release pull request into `main` with those five commits, the tests, a note on when it is safe to merge, the first proof on a runner, and a proposal for each remaining overlap risk.
- **Antigravity:** the iOS `learner-lesson-complete` failure in the cancelled run. Each attempt tapped through some 975 steps of a challenge lesson without reaching its end. It finds the cause before the exact-release Mobile E2E run needs the flow.
- **Devin:** the server side of that failure, if it is there; otherwise D17 F1 and F2 in their place.
- **Codex:** no work from this run; it keeps clear of the CI files while the pull request is open.

The brief is `staging-1298/BRIEF.md`. Hand each prompt over whole:

| Agent | Prompt |
| --- | --- |
| Claude Code (integration lead) | `staging-1298/prompt-claude-code.md` |
| Antigravity | `staging-1298/prompt-antigravity.md` |
| Devin | `staging-1298/prompt-devin.md` |
| Codex | `staging-1298/prompt-codex.md` |

Handing the lead its prompt approves opening that one pull request. Merging it, any staging run before the merge, and a change to the fixture family setting each need the owner's word.

## 17. Staff journeys (D18)

On 2026-12-14 the owner asked whether every staff team can do its whole job in the system when it signs in, built through to the backend: sales with pilots, outreach and a log of it; marketing with coupons; customer service; and an admin who sees what every team does.

**Today.**

- **Sales** can work a lead into a deal, quote and fulfil it, and create a pilot. It cannot see a lead's email or message, and nothing records outreach: no contact, call, meeting, email, task or reminder. "Issue to customer" sends nothing. Sales cannot open the pilots it creates, the pilots list is empty for everyone, and a pilot cannot be extended, ended or converted.
- **Customer service** has a real case queue. But in production a customer's help request is stored nowhere and reaches no one, support cannot reply to the customer or find the account, and nothing can be handed to finance, privacy or engineering.
- **Marketing** does not create coupons; finance and super do. A parent's discount code is never sent to checkout, so the parent pays full price. Marketing can read every transactional email, with parent addresses next to children's names.
- **The admin** has an audit page titled "Global audit" that reads one of six stores and cannot filter by team. The sign-in method decides which of two consoles a person gets. Security's registers exist in the backend, but the console says they do not. DevOps cannot post to the status page. Finance cannot refund, see invoices or report revenue on the default path.
- **The design:** three consoles with three looks, no staff page on the D14 parts, and ten page types the journeys need with no approved sample.

The evidence is in `evidence/staff-journeys.md`, with five detailed reviews in `evidence/staff-journeys/` (79 findings, 17 P0).

**The target.** Each of the nine roles signs in once, by either method, into one console built from the D14 parts. Each role completes its journey with every write saved and audited in one activity log that the super admin can filter by team. It is described in `staff-journeys/BRIEF.md`, with each role's journey in section 3.2.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Codex | `staff-journeys/prompt-codex.md` |
| Devin | `staff-journeys/prompt-devin.md` |
| Antigravity | `staff-journeys/prompt-antigravity.md` |
| Claude Code (integration lead) | `staff-journeys/prompt-claude-code.md` |

Phase 0 (fifteen items) follows the release blockers. Its four money and family-data items come first: discount codes reach checkout, marketing loses family email, pilot codes need a tenant admin, and coupon writes need step-up. Production settings, such as the help center's database and the Okta org, change only with the owner's approval of each line. The 14 choices are in BRIEF section 8.

## 18. Store release and store images (D19)

On 2026-12-14 the owner asked how to fix Android shards 1 and 5 in the Mobile E2E exact-release run after staging (run 49390751469), for prompts that get the run green and the app released to the stores, and for new store images in the one-product design.

**Today.**

- **Shard 1:** `teacher-curriculum-web-handoff` presses Back once to leave Chrome's Custom Tab. After Chrome's first-run screen that leaves the tab open, and the flow fails waiting for the app. The fix is to tap the tab's "Close tab" control.
- **Shard 5:** `language-family-parent` failed twice with no reason in the log, because the failure digest reads only the shard's last flow. Its cause is in the run's artifacts. Retries of three flows then used up the shard's budget, so three flows did not run.
- **Certification:** 64 of 69 Android flows, so no store release can be made from that SHA. iOS shards 1, 3, 4 and 5 passed.
- **Store images:** they predate D1 (forest and cream, Manrope), are drawn mockups rather than the app, and lead with "14 AI tutors".

The evidence is in `evidence/mobile-e2e-49390751469.md`.

**The target.** One exact-release run with both certification manifests complete. Then a Mobile Release run from that SHA, internal first, then production. The new store images are real captures of that build in D1 frames, with every caption backed by a current claims record. The plan is in `store-release/BRIEF.md`.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Claude Code (integration lead) | `store-release/prompt-claude-code.md` |
| Antigravity | `store-release/prompt-antigravity.md` |
| Devin | `store-release/prompt-devin.md` |
| Codex | `store-release/prompt-codex.md` |

No cap, budget or retry is raised to get green. The owner merges, approves `mobile-production` and uploads to the stores. The 8 choices are in BRIEF section 9.

## 19. District integrations (D20)

On 2026-12-14 the owner asked whether districts can connect Aivo to Clever, Canva and Google Classroom, so that work teachers push there steers what Aivo teaches enrolled students, and whether engineering can put the providers' credentials in the backend so districts can connect.

**Today.**

- **First, a security hole.** The learner "instant login" route opens a learner session from a tenant ID and an email or external ID without checking Clever. The web proxy exposes it without a session, and production has run this code since 12 December. Closing it is item N1, ahead of everything else.
- **Clever.** Districts cannot connect it, because the console has no button and production's Clever secrets are empty. A roster import creates nobody, because the import job sends only IDs. There is no Clever sign-in.
- **Google Classroom and Canvas.** A district admin can connect them, and the pulls are real. But no sync worker is deployed, students are not matched automatically, imported work never becomes curriculum, and the steering flag is off everywhere. The learner sees the work only as an extra item in their Work list.
- **Canva:** no code at all. Choice 1 asks whether Canva or Canvas was meant.
- **Credentials:** Google's go in Vault today; Clever's are empty in production; Canvas uses each district's own key; there is no screen to paste credentials.

The evidence is in `evidence/integrations.md` (IN-1 to IN-20).

**The target.** Engineering registers Aivo once with each provider and stores the credentials in Vault. A district admin connects from one page. The roster stays current every night, and students and teachers sign in with Clever through a verified token. A teacher's new assignment appears in the teacher's Aivo review, marked by source, and once confirmed it steers the learner's next lessons through the D16 pipeline. Families are told which system feeds Aivo. The plan is in `integrations/BRIEF.md`.

**Prompts.** Hand each file over whole:

| Agent | Prompt |
| --- | --- |
| Claude Code (integration lead) | `integrations/prompt-claude-code.md` |
| Devin | `integrations/prompt-devin.md` |
| Antigravity | `integrations/prompt-antigravity.md` |
| Codex | `integrations/prompt-codex.md` |

N1 ships before release work, with the owner's approval of the production deploy. The fix is written: commit `40b6dbaa3` on `claude/laughing-ritchie-8qm4se` (15 Dec), which applies cleanly to `main`. The 12 choices are in BRIEF section 8.

## 20. Completion review and the cutover to the new design (D21)

On 2026-12-15 the owner asked for a review that shows D0 to D20 are implemented, and for a path in which the integration branch passes its pull request, `main` and staging, and goes to production, with every existing frontend retired for the new design.

**Today** (`evidence/cutover-baseline.md`):

- **Production** runs `8771b9f1a` from 12 Dec. Its hosted-model window ends on **2026-12-16**. `main` at `7eaba0228` fixes the date and is staging-certified, but has not been deployed.
- **The instant-login hole** is still in production; its fix is on the integration branch.
- **The integration branch** is 595 commits ahead of `main`, with no pull request yet.
- **The new design** is behind switches that are off in production and nearly all off in staging, so staging has not yet tested it.
- **Open decisions:** D2, D3, D4, D7 and D8, and owner, legal and clinical choices in D14 to D20. D16 was recorded as not opened.

**The prompt.** Hand it over whole:

| Agent | Prompt |
| --- | --- |
| Claude Code (integration lead) | `cutover/prompt-claude-code.md` |

**The steps.**

- **Step 0 is today:** the owner chose Path A on 15 Dec: the N1 fix through a narrow pull request, and `main` before the cut-off if the fix is not certified in time (DECISIONS D21, choice 1).
- **Steps 1 and 2:** the lead writes the completion matrix and the surface map.
- **Steps 3 to 5:** staging with the new design on, the integration pull request, and staging certification of the merge commit.
- **Step 6:** a production plan for the owner's line-by-line approval.
- **Step 7:** deletion of the old frontend after the soak.

Choices 2 to 7 are open in DECISIONS D21.

## 21. Turning the new design on (D23)

On 2026-12-15 the owner asked how to fix what blocks turning the new design on, and for the prompt that opens the owner gates.

**Today** (`evidence/switch-blockers.md`, read on `main` at `0345ef40c`):

- **Not built or not wired.** The five D15 switches and `AIVO_PLATFORM_HOME_V3` choose screens that do not exist, so turning them on changes nothing. The admin frame reads its switch; the homes do not yet.
- **Held or never checked while on.** The learner switches, the admin frame, the control plane and the parent card are wired. The control plane is held by D14 choice 4, the learner experience by D7, and the learner stage by the default Mobile E2E flows, which assume the old frame. No check has run with any of them on.
- **Owner gates open:** the D15 gate (choices 18 to 27 are already answered "Keep as is"), four D14 questions, D7, the D17 gate, a D20 answer, and items for the clinical lead and counsel.
- **Release path:** staging cannot certify `main` until a lesson for `ccss-math.4.MD.B.4` passes review; S9 must be fixed before production applies migration `0513`; production run 126 left four owner-side gaps.

**The prompts.** Hand each over whole. The lead's comes first: its Part 1 is the message that opens the gates.

| Agent | Prompt |
| --- | --- |
| Claude Code (integration lead) | `switch-on/prompt-claude-code.md` |
| Devin | `switch-on/prompt-devin.md` |
| Codex | `switch-on/prompt-codex.md` |
| Antigravity | `switch-on/prompt-antigravity.md` |

**The gates as put to the owner** (lead, 2026-12-15): `switch-on/owner-gates.md`, with `switch-on/packet-clinical-lead.md` and `switch-on/packet-counsel.md` for the owner to send on. **Group C was answered on 2026-12-15:** `switch-on/answer-counsel-2026-12-15.md` and `switch-on/answer-clinical-lead-2026-12-15.md`.

**The order.**

1. The lead puts the gates to the owner in one message and records each answer.
2. In parallel, the release path: Devin's lesson-supply fix, #607, the lead's lease fix, one staging run on `main`, and S9 before any production deploy.
3. Each area opens when its answers are recorded: Devin's data, then Codex's screens, then Antigravity's behaviour and tests.
4. A switch gets a staging line only when its screens are built, its tests pass with it on and off, and its surface's defects are fixed. Production follows D21, line by line.
5. The old design is removed after the soak (D21).

Six choices are open in DECISIONS D23.

# Platform red-team review and agent waves (2026-12-13)

Scope: marketing website, platform web, mobile app, admin consoles, the AI lesson pipeline and the release machinery. Base: `main` at `8771b9f1` (what production runs) and `claude/busy-goldberg-upcblj` at `5e2b44de` (PR #598). The approved design ("V2") is Aivo Studio v15, now in `design_handoff_aivo_studio_v15/`. Detailed findings with `file:line` evidence are in `evidence/`.

## 1. Answers

| Question | Answer |
| --- | --- |
| Can the platform, as built, serve special-education and neurodiverse learners with AI lessons individualised to their profiles? | **Not yet.** The profile reaches the prompt, but the safety evaluator refuses lessons for the learners who most need adaptation, lesson results never reach IEP goals, IEP accommodation changes do not propagate, and production generation runs on a hosted bridge whose window closes on 2026-12-16. |
| Can a learner solve math with a stylus, a finger or by typing? | **Typing and tapping, yes, with limits. Handwriting, no.** Ink is captured but never read or scored, while the screen tells the child the tutor reads it. There is no fraction, decimal or negative entry on the pad, and pen strokes land away from the pen tip on tablets. V2's direct-manipulation tasks (tap, drag, place) work well for finger, stylus and switch. |
| Is the V2 design user-friendly, viable and market-ready? | **Viable and strong for learners and parents; not market-ready.** It was never built into the apps, it leaves the phone lesson activity below the fold, it has no math answer-entry design, it excludes the marketing site and both admin consoles, and the backend cannot yet serve its templates. |
| Why does production still show V1? | Production deployed `8771b9f1`, but V2 exists only as a design handoff: `learnerExperienceV2` defaults false, the production mobile build disables the Studio, and the adult experience flag is off. No flag can switch on screens that were never built. |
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

**Why production shows V1, per surface.** Web learner: V2 not built; `learnerExperienceV2` false. Mobile: the production EAS profiles disable the Studio (`EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`), and the Learner Stage is off (`AIVO_FEATURE_LEARNER_STAGE_V1=false`). Adult web: the adult experience flag is off in the web configmap. The V2 handoff itself says it is not wired (`design_handoff_aivo_studio_v15/Integration/Evidence.md`).

**What V2 gets right.** The learner Home has one dominant Start. Lessons show six visible beats and use direct manipulation, with at most two selection-type tasks. Learner targets are 64 px. Calm corner, Get my adult and the Talk board are always reachable. The parent view is the strongest part: did-it-alone, prompted and shown-how bars, a data-table alternative to charts, and AI proposals that wait for a parent's decision.

**What stops it being market-ready:**

1. **Not built.** Every V2 screen still has to be implemented on web and mobile; the backend needs 18 new template IDs, an eligibility decision and a selection cap that 32 of 44 stored plans exceed. The handoff's production certificate shows 28 holds and 3 of 24 passing.
2. **Phone lesson layout.** On 390 × 844, the header, support row, six-beat path and tutor bubble take about three quarters of the height; the task starts below the fold behind the sticky footer.
3. **No answer entry** for typed or handwritten math.
4. **Scope gaps.** V2 excludes the public website, the school admin console and the platform control plane.
5. **Two token systems.** V2 (violet, Fredoka, Nunito) and the Gate 1 proposal in `design/proposal.md` (forest green, Manrope, DM Sans) compete.
6. **Sample data in the prototype** ("Alex", invented lessons) has to become real data with empty, loading, error and offline states.
7. **Unverified in the prototype:** "Continue" looked enabled before the learner acted; adult review chrome has targets under 44 px.

**How to fix it.** Codex leads. On 2026-12-12 the owner asked for a cleaner look that keeps Aivo's colours and shared a reference (`reference/clean-direction/`). Aivo's violet drops into the reference's single accent slot, so the direction is "monochrome plus violet": neutral canvas, white cards, one accent used sparingly, one restrained type system. Learner surfaces keep V2's rules (64 px targets, 18 px text, labelled icons, no motion). Codex samples every surface, including the ones V2 left out; the owner approves at Gate A; then the approved system goes into one token source and is applied everywhere (`handoff-codex.md`, `DECISIONS.md` D1 and D6).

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
- **Safe for agents.** No workflow triggers on a push to an integration branch (checked by parsing every workflow's `on.push`), so agent pushes there start nothing.

## 7. Waves

| Wave | Lead (Claude Code) | Codex (design) | Devin (backend, AI) | Antigravity (mobile, input, Maestro) |
| --- | --- | --- | --- | --- |
| 0 | Release before 2026-12-16; unblock staging preflight; open the integration branch; collect decisions | Read | Read | Read |
| 1 | Integrate; workflow logging and concurrency; abandon route; ship; exact-release run; Gate A preview | Token reconciliation and samples of every surface (no product code) | Evaluator fixes, false-positive suite, level out of prompt and key, answer equivalence, curriculum resolver, pinned lesson | Drivers for every task kind, runner classification, honest ink copy, ink mapping, pad size and labels |
| Gate A | Owner approves Codex's samples | | | |
| 2 | Known-failure ledger, code owners, flag-change check, staging deploy, branch clean-up proposal; Gate B | One token source, core components, carried audit fixes | Skill refs to IEP, accommodation events, presentation by level, carried support fields, crisis resources, evaluation harness, Gate B proposal | Work mode and confirm, math keypad, first-then and timer, mobile pacing, pen and palm, adaptations, input tests |
| Gate B | Owner approves V2 backend extensions | | | |
| 3 | V2 on staging, Nova pilot proof, V2 flows, certificate rerun | Web learner V2, adult web, marketing, admin consoles | Eligibility, pilot templates, selection cap, speech consent, pre-symbolic proposal | Mobile V2 Home, Studio, eligibility mount, flows |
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
| `DECISIONS.md` | Owner decisions D0 to D9 |
| `reference/clean-direction/` | The owner's visual reference, translated into Aivo's colours |
| `evidence/` | Full findings: special education, math input, Mobile E2E, V2 UX |

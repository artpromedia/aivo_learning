# Red-team review: can AIVO serve special-education and neurodiverse learners with genuinely individualized AI-generated lessons?

- Date: 2026-12-13. Code: `main` at `8771b9f1` (equal to origin/main). Read-only review; nothing in the repo was changed.
- Branch `origin/claude/busy-goldberg-upcblj` (5e2b44de): main itself is the merge of PR #595 from this branch. The branch is now 9 commits ahead (107 files, three-dot diff):
  - platform-admin Cloudflare Access / staff SSO;
  - www canonicalisation;
  - mobile Maestro e2e fixes and one `testID` (`apps/mobile/src/screens/IepCreate.tsx:201`);
  - **5e2b44de rolls the production hosted-vendor window from 2026-12-16 to 2026-12-27**, under an owner "rollover" decision recorded in the runbook (each expiry gets another release of at most 14 days).

  **Apart from that window date, it changes no assessment, brain, learning, ai-svc, responsible-ai, IEP or accessibility code.** Only learning-svc helm tests pin the new date.
- Legend: **[V]** verified by reading the cited code/config on main; **[V+X]** verified and also executed (the real `responsible-ai-svc` evaluator source, copied to the scratchpad and run under Node 22 with sample lesson text); **[D]** read in docs or the coordination board only, not verified in code; **[H]** heuristic (name-based grep), may under-count.
- Prior audit: `docs/release/2026-12-05-special-needs-redteam-audit.md`. A four-agent fix programme followed (`docs/release/special-needs-fix/COORDINATION.md`) and its integration branch merged into main via PRs #556/#563/#565/#566. Status per prior finding is in section 5.

## 1. Verdict

**No, not today.** Parts of the design are good. Some of the engineering is real: a typed multi-axis support profile, an evidence ledger, a closed-code `support_context` sent to the generator, literal-language, sensory-safety and demand-avoidance prompt rules, a dyslexia-friendly font, low-stimulation mode, switch scanning, confirm-before-submit, and adult-alert routing to the teacher and case manager. Four problems block a yes:

1. **The safety layer refuses generated lessons for the learners the product is for.** responsible-ai-svc runs in `block` mode on every Lesson Shell and Studio generation and on tutor chat. Its rules key off the deprecated, access-derived `functioningLevel`:
   - any output over 600 characters is refused for LOW_VERBAL (switch access, limited speech) and PRE_SYMBOLIC learners;
   - any output containing "say" is refused for NON_VERBAL learners (eye gaze or non-speaking).

   I ran the real evaluator code on sample lessons. A normal 830-character lesson is refused for LOW_VERBAL and passes for STANDARD. In staging these learners get a typed 503 for every generated lesson. In production they get authored templates.
2. **The live learner model is a time-boxed hosted "investor-demo bridge"**. Its production window ends **2026-12-16** on main; the unmerged branch rolls it to 2026-12-27, and the policy renews it about every two weeks. No owned model is authorized for learner traffic (0 bindings), and no sealed generated-lesson scorecard exists. The bridge requires guardian third-party-AI consent; learners without it get no generation.
3. **There is no evidence of learning benefit for any group.** No outcome data, no executed per-level or per-condition evaluation, 672 journeys untested. The launch matrix itself withdraws the functioning-level, neurodivergent and assistive-technology claims.
4. **The loop back into the IEP is not closed.** Lesson results never reach IEP goals (TM2). IEP accommodation changes do not propagate (TM3). Pre-symbolic learners still get no curriculum (PS1/PS2). AAC boards still ship no symbols (AT1).

## 2. Verdict per stage

| Stage | (a) Designed in docs | (b) Implemented in code | (c) Wired end to end and enabled in staging/prod | (d) Evidence of learning benefit |
| --- | --- | --- | --- | --- |
| 1. Intake and Discovery baseline | Yes (ADR 0009, `docs/assessment`) | Yes. Intake writes a `LearnerSupportProfile` (assessment-svc `support-profile.ts`). The legacy access→level mapping still runs beside it (`legacy-functioning-level.ts:68-92`, written at `routes/parent-assessment.ts:447-473`) [V] | Partly. The profile is written only for a primary-parent submission with no governing revision (`parent-assessment.ts:476-499`, `applyProfile: legacyCompatApplied`), with no backfill. Pre-symbolic subjects are still placed "not_measured" at the enrolled grade (`curriculum-alignment.ts:462-468`) [V] | None |
| 2. Evidence ledger and synthesizer | Yes (ADR 0009 §1-2) | Yes. Append-only evidence; IEP evidence comes from finalised legacy `iep_profiles` (`evidence-extractor.ts:511-541`) [V] | Partly. No consumer of canonical IEP activation or accommodation events (section 4, SE-05) [V] | None |
| 3. Learning brain / support profile | Yes. ADR 0009 §4 says nothing new may read `functioningLevel` | brain-svc seed is now level-neutral (`clone_pipeline.py:28-35,43-53,692-711`) [V]. The level is still stored in `functioning_level_profile.level` (`clone_pipeline.py:771-773`) [V] | Partly. The stored level still drives safety refusals, prompts and cache keys downstream (SE-01, SE-08) | None |
| 4. Adaptation profile / access plan | Yes (`docs/learning-brain-tutor-adaptation.md`, stale: `:17,41` still describes per-level seed templates and floors the code removed) | Fixed to read the profile: `adaptation_profile.py:307-420`, `pedagogy/.../support-presentation.ts:97-160`, `access-plan.ts:222-226` [V] | Yes for Lesson Shell and Studio. tutor-svc reads no profile (only `kLessons.ts`) [V] | None |
| 5. Lesson generation (prompt) | Yes (CC7 / C9 contracts) | Yes. `support_context` + `learner_context` + access plan reach the prompt (`prompt_builder.py:1272-1500`, `generation_support.py:223-255`, `lesson_shell_activities.py:1287-1360`) [V] | Prod: `AIVO_LESSON_SCRIPT_MODE=llm_test_bridge`, hosted model, window to 2026-12-16 (`values-production-learning-svc.yaml:54`, `values-production-ai-svc.yaml:60-64,81-83`) [V]. Staging: same bridge, owned plane parked (`values-staging-ai-svc.yaml:115`) [V] | None. "No sealed scorecard exists today" (`values-production-learning-svc.yaml:135`) |
| 6. Safety filter (responsible-ai-svc) | Yes | Yes, regex rules | Enabled and **blocking** (`feature-flags-configmap.yaml:78` enterprise; `generate.py:702-711,1497-1506,2187-2196`) [V]. Harms LOW_VERBAL, PRE_SYMBOLIC and NON_VERBAL learners and legitimate curriculum [V+X] | Refusal rate not measured |
| 7. Delivery in shells (web/mobile accommodations) | Yes (`docs/adaptive-tutor-lesson-shell.md`) | Many supports now real (section 6) [V] | Partly. Prod web keeps Learner Stage V1, speech capture, learner voice, scored lessons, IEP canonical and whole-learner health/SEL off (`infra/k8s/web/base/feature-flags-configmap.yaml:58,71,131,132,185,196`; prod overlay does not flip them) [V] | None |
| 8. Mastery → brain → Living IEP | Yes (ADR 0010) | Mastery → recommendation-svc wired (`lesson-shell.ts:11150-11162`) [V] | **No to IEP.** Lesson movements carry no `skillRefs`, so the iep-svc event is never queued (`mastery-signal-emitter.ts:318-324`; `lesson-shell.ts:10391-10403,10941-10946`) [V] | None |
| 9. Evaluation | Plans exist (`ml/evals/special-needs-generation/README.md`) | 22 synthetic, unsigned cases; guard replay only, no model run [V] | Not run | `launch-coverage-matrix.json:173-191` (`evaluation: null`; "no evaluation of learning outcomes ... per functioning level exists"); `2026-11-24-pilot-outcome-report.md` ("Human outcomes are UNMEASURED", 672 journeys untested) [V] |
| 10. Human authority and safety | Yes (README "Responsible use") | IEP agent refusal rules for eligibility, diagnosis, placement, services and compliance (`iep-svc/src/domain/agent/policy.ts:38-110`); IEP drafter is `ai_draft` only (`iep_drafter.py:10-12,186-190`); learner crisis lexicon (`learner-safety.ts:127-156`); adult alerts to teacher and case manager (`family-svc/.../learner-notify.ts:72,235-255`) [V] | Gates are live. Crisis resource table is empty (`learner-safety.ts:302`); no clinician has signed the lexicon (COORDINATION.md:1692-1694) [V]/[D] | n/a |

## 3. Trace: which learner-profile fields reach the generation prompt

Path: `learning-svc POST lesson-shell prepare` → `lessonSupportContextFor` (`lesson-shell.ts:3659-3676`) + `createLearnerContextResolver` (`lesson-shell.ts:4309-4335`) → cell (`lesson-shell.ts:4580-4610, 4990-5002`) → `content-generator.ts:186-208` → ai-svc `POST /api/ai/generate` → `build_content_generation_prompt` (`prompt_builder.py:1272`) → model → quality and support gates → responsible-ai-svc `block` (`generate.py:702-711`).

| Profile field | Reaches prompt? | How / where | Note |
| --- | --- | --- | --- |
| Grade target, delivery level, objective, bridge skills | Yes | `prompt_builder.py:1316-1324,1376-1400` | Same for every learner in a cell |
| Reading load / language complexity | Yes | access plan; `lesson_shell_activities.py:1318-1319` | |
| Choice load | Yes | `_access_choice_count`, `prompt_builder.py:1448-1466`; capped by `supportContextForCell` | |
| Response mode (switch, eye gaze, AAC, partner) | Yes | `lesson_shell_activities.py:1301-1311`; `tutor_personas.py:259-305` | |
| Hint policy, step size, read-aloud, visual support | Yes | `lesson_shell_activities.py:1320-1323` | |
| Accommodations (active, IEP-required) | Yes, as tokens | `lesson_shell_activities.py:1330-1339` | Exact-token match; IEP changes do not propagate (SE-05) |
| IEP goal domains and de-identified goal statements | Yes, for IEP learners | `lesson_shell_activities.py:1340-1356`; private cell (`lesson-script-generator.ts:686-691`) | Sent to a hosted vendor (SE-04) |
| Interest theme | Yes | `lesson_shell_activities.py:1357-1362` | |
| Low stimulation / photosensitive | Yes, one generic line | `generation_support.py:238-243` | |
| Demand style (PDA, declarative) | Yes | `generation_support.py:249-253` | Gate refuses imperative instructions; refusal rate unmeasured |
| Literal language | Yes, for **every** learner with a profile | `generation_support.py:228-236` | Not conditional on need |
| Content exclusions | Yes | `build_content_exclusions_block` | Writers partly todo (DV18, COORDINATION.md:1541) [D] |
| Older early learner (age-respectful) | Yes | `generation_support.py:244-248` | |
| **Legacy functioning level** (from access method) | **Yes, as a bare label** | `generation-learner-context.ts:423` → `lesson_shell_activities.py:1327-1329` ("Functioning level: NON_VERBAL."); Studio `generation-learner-context.ts:643-646` used at `lesson-studio-plan.ts:935`; cache key `lesson-script-generator.ts:628` | Violates ADR 0009 §4 / D1 (SE-08) |
| Sensory sensitivities per channel (visual/auditory/tactile) | **Dropped on Lesson Shell** | On the wire (`learner-support.ts:827-845`) but no prompt reader; `_build_sensory_instructions` reads `brain_context.sensory_profile` (`prompt_builder.py:1328-1332`), and learning-svc never sends it (`lesson-shell.ts:4604-4608,4994-4998`) | |
| Regulation triggers | **Dropped** | On the wire; no ai-svc reader outside Speech Buddy | |
| Regulation supports (first-then, visual timer, movement break, quiet space, choice of task) | **Dropped** | Captured at intake (`support-profile.ts` `REGULATION_SUPPORT_FROM_OPTION`); only reader is the writer itself (`support-profile.ts:255-262`); not on the wire | |
| CVI presentation | **Dropped from prompt** | On the wire; not used in `generation_support_instruction` | |
| Vocal tics / fluency support | Speech Buddy and speech-eval only | | |
| Working memory, attention, task initiation | Not produced | prior LM3 [D] | |

Defaults that make learners share lessons:
- A learner with no stored support profile gets no `support_context` (`support-context.ts:53-56`).
- The learner-context digest is null when nothing beyond required accommodations, interest or IEP applies (`generation-learner-context.ts:506`). Such learners share a cached or certified script per cell: tutor, skill, grade, delivery level, locale, access class and legacy level (`lesson-script-generator.ts:613-700,1584-1600`).
- So for most learners, "individualized" means individualized per cohort cell. That is defensible by design, but it is not per learner.
- Fallback defaults: `functioningLevel ?? "STANDARD"` (`lesson-shell.ts:4137,4590`) and frustration `"high"` when not assessed (`access-plan.ts` resolveAccessLevel).

## 4. Findings

Severity follows the prior audit: P0 harms the learner, corrupts adaptation data or breaks a legal duty; P1 is a missing or broken support a group needs, or a material claim/ops risk; P2 is depth or parity; P3 is a note.

| ID | Sev | Finding | Evidence (file:line) | Impact | Fix |
| --- | --- | --- | --- | --- | --- |
| SE-01 | P0 | **The responsible-AI evaluator refuses generated lessons and tutor replies for LOW_VERBAL / PRE_SYMBOLIC (any output over 600 chars) and for NON_VERBAL (any "say", "speak").** The level is the access-derived proxy: switch → LOW_VERBAL, eye gaze → NON_VERBAL. [V+X] | Rules: `services/responsible-ai-svc/src/services/profile-adherence-evaluator.ts:20-39`; HIGH codes and block decision: `escalation-policy.ts:19-23,56-75`. Callers in `block` mode passing `functioningLevel`: `services/ai-svc/src/ai_svc/routes/generate.py:702-711` (Lesson Shell), `:1497-1506` (Studio), `:2187-2196` (tutor chat); `services/tutor-svc/src/routes/chat.ts:192,208`. Level source: `assessment-svc/.../legacy-functioning-level.ts:68-92` → `parent-assessment.ts:447-473` → `brain-svc/.../clone_pipeline.py:771-773` → `learning-svc/src/routes/lesson-shell.ts:4137,4590` → `content-generator.ts:195`. Guardrail on: `infra/k8s/base/enterprise/feature-flags-configmap.yaml:78`. Executed: an 830-char lesson is "high/blocked" for LOW_VERBAL and PRE_SYMBOLIC and passes for STANDARD; "What does the author say…" is blocked for NON_VERBAL | Switch-access and early-communication learners never receive a generated lesson. Staging: typed 503 (`values-staging-learning-svc.yaml:37` authored fallback off). Prod: authored templates (`values-production-learning-svc.yaml:64`), whose low-level variants are mostly templates (SE-12). The planned Phase A flip to `false` would lock them out entirely. Eye-gaze learners lose many ELA and math lessons and chat replies | Delete level-keyed rules. If any length or speech rule is kept, key it to `support_context.reading_load` / `speech_optional` and measure learner-facing strings, not `JSON.stringify` of the lesson. Add per-level regression tests through `/api/ai/generate` with RAI on. Repro in staging with a switch-access fixture learner |
| SE-02 | P0 | **Learner generation runs on a hosted "investor-demo" test bridge with a rolling 14-day expiry; no owned model is authorized; no sealed lesson scorecard exists.** [V] | `infra/helm/aivo-service/values-production-ai-svc.yaml:60-64` ("Temporary investor-demo bridge"), `:81-83` (`AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: 2026-12-16`); boot refusal outside window `services/ai-svc/src/ai_svc/services/anthropic_fallback.py:226-233`, runtime stop `anthropic_test_bridge.py:206`, `hosted_vendor_window.py:49-60`; `values-production-learning-svc.yaml:41-54,135`; `packages/serving-coverage/data/model-program-truth.json:13,107,454` (HOLD, 0 bindings, `servesLearnerTraffic: false`); branch commit 5e2b44de (unmerged) moves the date to 2026-12-27 under a rolling 14-day "rollover" policy | Serving continuity rests on a release every two weeks. If that release misses (main still says 2026-12-16), new ai-svc pods refuse to boot in prod and running pods stop hosted egress. The model serving SPED learners has not been evaluated, and it is not the model the model programme qualifies | Decide the serving model for 2027 and contract it (DPA, zero retention), or qualify owned pools. Seal a generated-lesson scorecard that includes per-support-profile cases before calling generation production |
| SE-03 | P0 | **Lesson results never reach IEP goals (TM2 open).** [V] | `services/learning-svc/src/services/mastery-signal-emitter.ts:318-324` (skips movements without `skillRefs`); lesson-shell movements carry none: `services/learning-svc/src/routes/lesson-shell.ts:10391-10403,10941-10946`; board CC8 todo `COORDINATION.md:1501` | IEP progress reports (34 CFR 300.320(a)(3)) rest on manual numbers; the "Living IEP" loop is not closed | Map lesson skill → objective links (DB-11 `0496_sped_objective_links` exists) and emit `skillRefs` on completion |
| SE-04 | P1 | **Without guardian third-party-AI consent there is no generation, and with it, support codes and de-identified IEP goal statements go to a hosted vendor.** [V] | Consent gate `services/ai-svc/src/ai_svc/services/third_party_ai_permission.py:44-56,77-90`, `llm_gateway.py:1168-1175`; goal statements in prompt `lesson_shell_activities.py:1340-1356`; owned plane unbound (SE-02) | A family that declines vendor sharing gets authored or "unavailable" lessons. Districts need a vendor DPA covering IEP-derived data | Disclose plainly at consent. Offer a no-vendor path of equal quality. Districts: DPA and data-flow inventory |
| SE-05 | P0 | **IEP accommodation changes do not propagate to lessons (TM3 open).** [V] | `iep.plan.accommodations_changed` declared only (`packages/events/src/index.ts:199`, `support-events.ts:5,57`) with no producer or consumer in services; `IEP_VERSION_ACTIVATED` produced (`iep-svc/src/lib/activation.ts:566`) with no brain/assessment/learning consumer; lessons read required accommodations only from an approved adaptive-profile revision (`packages/db/src/governed-profile.ts:313`); evidence reads legacy `iep_profiles` (`assessment-svc/.../evidence-extractor.ts:511-541`); board DV7 todo `COORDINATION.md:1530` | Risk of failing to implement the IEP as written (34 CFR 300.323) | Produce the event on activation and amendment; consume it in assessment-svc into a new revision; use the DB-10 token mappings |
| SE-06 | P0 | **Pre-symbolic learners: no curriculum, no baseline, no progress (PS1/PS2 open).** [V] | Web replaces the lesson with one emoji tile per tutor: `apps/web/src/components/learner/lesson-shell/PreSymbolicLesson.tsx:31-46`, `LessonShellClient.tsx:1122-1131`; placement `assessment-svc/src/services/curriculum-alignment.ts:462-468`; CX6 graph "held", CC10/DV8 todo `COORDINATION.md:1503,1516,1531` | Profound and multiple-disability learners (the platform's stated core) cannot learn or show progress | Ship CX6 early-learning graph through CC10 with trial records (DB-04) |
| SE-07 | P0 | **AAC boards have no symbol images (AT1 open).** [V] | `AAC_SYMBOL_BASE_URL` unset everywhere in `infra/`; `services/family-svc/src/lib/aac-board.ts:24-26` returns null; Studio uses emoji `packages/aac-bridge/src/vocabulary/studioSymbols.ts:10-12`; licence not started `COORDINATION.md:1697`. Improved: 32 slots including hurt/bathroom/sick/scared/break/too loud (`coreWords.ts:61-100`); Spanish set flag off (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:213`) | Symbol-dependent AAC users (Angelman, many autistic learners) cannot use the board | License a symbol set (ARASAAC / Mulberry are open-licence options) and set the URL; SLP sign-off |
| SE-08 | P1 | **The deprecated access-derived level still reaches the LLM and the cache key (LM1 residual).** [V] | `learning-svc/src/services/generation-learner-context.ts:423`; `ai-svc/.../lesson_shell_activities.py:1327-1329`; Studio line "Learner functioning level: NON_VERBAL. Design every step…" `generation-learner-context.ts:643-646`, used `lesson-studio-plan.ts:826,935`; cache key `lesson-script-generator.ts:628`; ADR 0009 §4 `docs/adr/0009-…:54` | An eye-gaze learner who reads at grade level is labelled "NON_VERBAL" to the model, which invites lowered demand (the Studio system prompt says not to infer disabilities, which partly mitigates). No eval measures the effect | Stop sending the label; send `support_context` only; drop it from the key |
| SE-09 | P1 | **Level still lowers demand in live paths (LM2 residual).** [V] | Agentic tutors: `services/tutor-svc/src/agent/adaptive-state.ts:346-369` (SUPPORTED/LOW/NON lose typing unless individual modes are recorded, `:494-516`; tutor-svc reads no support profile); web brain planner: `apps/web/src/server/brain/tutors.ts:66-77` + `planner.ts:39,56-58` (no "advance" at NON_VERBAL/PRE_SYMBOLIC); `packages/level-transforms/src/transforms/nonVerbal.ts:26-31` (any multi-choice item cut to 2 choices); board DV5 todo `COORDINATION.md:1528` | A non-speaking learner who types or reads at grade level is held back or given 50/50 items | Route all three through `presentationFor(profile)`; remove level switches |
| SE-10 | P1 | **Responsible-AI regexes refuse legitimate curriculum, including disability self-advocacy.** [V+X] | `age-appropriateness-evaluator.ts:3-15` ("If you have ADHD…" → critical `unsafe_medical_advice`; "diagnose" critical; "sexual reproduction", "alcohol lamp", "drugs" → high); `profile-adherence-evaluator.ts:7-13,54` ("We know that plants need sunlight" → critical; the ffe20beb fix only exempts digit, "there are" or "=" claims) | Self-advocacy, health, biology and chemistry lessons get 503 `safety_denied`. Staging already failed to stock a measurement lesson for this reason (commit ffe20beb) | Replace with context-aware classification; build a false-positive suite from real curriculum; measure refusal rate per subject and level |
| SE-11 | P1 | **No learning-benefit evidence, and special-needs evals were never run.** [V] | `docs/release/launch-coverage-matrix.json:173-191` (evaluation null), claims withdrawn `:251-291`; `ml/evals/special-needs-generation/README.md` (unsigned, synthetic, "generation probes … unexecuted"); `docs/release/2026-11-24-pilot-outcome-report.md` (outcomes UNMEASURED; 672/672 untested); evaluations listed are for the `aivo-tutor` pool, which serves no traffic | Cannot substantiate "individualized" or "works for neurodivergent learners" | Run CX8 probes against the serving model; get specialist rubric review; run a small IRB/consented pilot with per-profile outcomes |
| SE-12 | P1 | **Authored lower-level content is still mostly templates; zero human review.** [V] | `docs/release/special-needs-fix/level-claim-register.json` `current.totals`: NON_VERBAL 24 of 35,834 claims pass the floor (all `agent_checked`, 0 human), 28,944 flagged template; PRE_SYMBOLIC claims cut to 6,285, 24 pass. (The 309 K12-7 rewrites, COORDINATION.md:3997+, may postdate this file) | Fallback content for SE-01 learners is the grade-level prompt with a suffix | Enforce the floor (CC11, `COORDINATION.md:1504`); specialist sampling |
| SE-13 | P1 | **Support-profile coverage is narrow and several captured fields are dropped.** [V] | Writer gated `assessment-svc/src/routes/parent-assessment.ts:476-499`; no backfill; regulation supports have no reader (`support-profile.ts:255-262` only); sensory per-channel, triggers and CVI not in the prompt (`generation_support.py:223-255`); `sensory_profile` read but never sent (`prompt_builder.py:1328`, `lesson-shell.ts:4604-4608`) | Teacher and therapist answers about first-then boards, timers, movement breaks and sensory triggers change nothing a learner sees | Backfill profiles from approved revisions; carry regulation supports; render a first-then strip and visual timer in the shell |
| SE-14 | P1 | **Speech practice cannot hear the child in prod (AT4 open).** [V] | `apps/web/src/server/services/special-needs/service.ts:100`; prod web flags `feature-flags-configmap.yaml:71,196` off; staging on (`overlays/staging/kustomization.yaml:111-112`) | Speech/apraxia/AAC-to-speech goals unsupported in prod | Speech-capture consent UI, then flag on with SLP review |
| SE-15 | P1 | **Crisis resources empty; lexicon unsigned.** [V]/[D] | `packages/aivo-intelligence-contracts/src/learner-safety.ts:302` (`CRISIS_RESOURCES = []`); sign-off "not started" `COORDINATION.md:1692-1694` | A child who discloses suicidal thoughts sees no hotline | Verify and add at least US/988 and the launch locales; clinician sign-off |
| SE-16 | P1 | **Learner Stage V1 off in prod: word-synced read-aloud and live tutor captions are unavailable.** [V] | `infra/k8s/web/base/feature-flags-configmap.yaml:58`; prior audit CS1/AT5 | Dyslexic and Deaf/HoH learners lose key supports | Enable per tenant after the accessibility matrix is bound |
| SE-17 | P2 | Executive-function toolkit and autism structure supports are partial (CS4/CS5): no first-then or visual schedule in lessons; EF used only for Studio supports | No first-then consumer in apps outside Echo scenes; `@aivo/executive-function` imported only by `learning-svc/src/services/lesson-studio-plan.ts`; AG7 todo `COORDINATION.md:1549` [V] | ADHD/autism routines missing | AG7 |
| SE-18 | P2 | Mobile parity gaps for `shorterSteps`, `breakReminders`, `keyboardOptimized` (no mobile reader by name) | grep count, section 6 [H] | Mobile learners lose pacing supports | Wire through mobile `learnerProfile.tsx` |
| SE-19 | P2 | Prod keeps IEP-canonical and scored lessons off; 504 workflow (DV10) todo | `feature-flags-configmap.yaml:131,185`; `COORDINATION.md:1533` [V]/[D] | Districts on legacy IEP get free-text goals | Per-district cutover plan |
| SE-20 | P3 | Adaptation doc is stale (per-level seeds and floors) | `docs/learning-brain-tutor-adaptation.md:17,41` vs `clone_pipeline.py:28-53` [V] | Misleads reviewers | Update doc |
| SE-21 | P3 | Literal-language and declarative-demand gates apply to every profiled learner; refusal rate unmeasured | `generation_support.py:228-236`; CX3 note `COORDINATION.md:1514` [V]/[D] | Possible silent refusals | Measure in staging |

## 5. Status of the 2026-12-05 findings on main

| Prior ID | Status on main | Proof |
| --- | --- | --- |
| LM1 access method sets curriculum | **Partly fixed.** brain-svc domains and tutors are now neutral. Assessment still maps eye gaze → NON_VERBAL, and the label drives SE-01/SE-08 | `clone_pipeline.py:28-53,692-711`; `legacy-functioning-level.ts:68-92`; `parent-assessment.ts:447-473` |
| LM2 level lowers demand | **Partly fixed** (brain, pedagogy, ai-svc personas); **open** in tutor-svc, web planner, level-transforms and responsible-ai | SE-09, SE-01 |
| LM4 info dropped | **Partly fixed** (support_context); regulation supports, triggers and sensory channels still dropped | SE-13 |
| PS1/PS2 | Open | SE-06 |
| CT1/CT2/CT3 | Measured, not enforced; 24 claims pass | SE-12 |
| CT4 Yes-always-correct | **Fixed** | `nonVerbal.ts:4-31` (now cuts to 2 choices instead, SE-09) |
| AT1 no symbols | Open (vocabulary improved) | SE-07 |
| AT2/AT3 switch, eye gaze | Implemented on web and mobile per AG5 (`ccd5e79b`); dwell code present `apps/web/src/components/learner/access/LearnerAccessInputProvider.tsx`, `apps/mobile/src/components/SwitchScan.tsx` | [V] presence only |
| AT4 audio capture | Open in prod | SE-14 |
| CS1 dyslexia font | **Fixed** web and mobile | `apps/web/src/app/fonts/atkinson-hyperlegible-*.woff2`; `globals.css:77-79`; `LessonShellClient.tsx:349-351,1849`; `apps/mobile/src/learnerProfile.tsx:186,369`, `theme.ts` |
| CS3 sensory-safe mode | **Fixed in code** | `learning-svc/src/services/support-delivery.ts:117,229`; mobile `LearnerAppLayout.tsx` etc.; generator line `generation_support.py:238-243` |
| CS4/CS5 | Open | SE-17 |
| TM1 decision rules | Fixed per board (DV2, DB-01) [D] | `COORDINATION.md` DV2 done |
| TM2 | Open | SE-03 |
| TM3 | Open | SE-05 |
| RS1 alerts only to parent | **Fixed** (teacher, case manager, school contact, nurse) | `family-svc/src/routes/learner-notify.ts:72,235-255` |
| SF1 crisis screen | **Lexicon fixed**; resources empty, unsigned | `learner-safety.ts:127-156,302` |
| SL4 speech optional | Fixed in homework | `homework-svc/src/services/homework-profile-adapter.ts:21,34` |
| SF5/SL2 stutter penalty | Fixed in speech-eval | `speech-eval-svc/src/routes/evaluate.ts:71-90` |
| PX2 access time as processing speed | Mitigated in drafter prompt | `iep_drafter.py:91-108,186-190` |
| HC1 public claims | **Fixed in README** (now states LM1/AT1/AT4 openly) | `README.md:42,74` |
| GE2 no evals | Open | SE-11 |

## 6. Accommodations: exists on web / mobile / changes the lesson delivered

| Accommodation | Web | Mobile | Changes the lesson actually delivered? |
| --- | --- | --- | --- |
| Read-aloud / TTS (saved rate) | Yes (AG15) | Yes (`speak.ts`) | Presentation only. Word-sync highlight is behind Learner Stage V1, off in prod |
| Dyslexia-friendly font | Yes (Atkinson) | Yes | Presentation |
| Low stimulation / reduced motion | Yes | Yes | Presentation + one generator line |
| Extended time / no timers | Items untimed (no per-item countdown found; only the explainer player has a timer) | Same | n/a |
| Chunking / shorter steps | Yes (`stepSize`) | `shorterSteps` no reader [H] | Yes, via access plan → prompt |
| Visual schedule / first-then | No (Echo scene only) | No | No (dropped, SE-13) |
| Choice reduction | Yes (`choice_load`) | Yes | Yes, prompt rule + gate |
| AAC | Text/emoji board, no symbols | Same | Response mode in prompt; board not usable for symbol users |
| Switch / eye gaze | Yes (AG5) | Switch scan + OS dwell | Response mode in prompt; **and blocks generation** (SE-01) |
| Sensory breaks | Break nudge every 4 steps; Calm hub | Calm hub; `breakReminders` no reader [H] | Break policy in access plan |
| Predictable routines | Lesson roadmap | — | No specific support |
| Positive behaviour supports | Behaviour records table (DB-06) [D]; no lesson effect | — | No |
| IEP goal alignment | Goal domains/statements in prompt for IEP learners | Same server | Supports only; results do not flow back (SE-03) |
| Confirm before submit | Yes (AG15) | Yes | Interaction |
| Idle check-in + adult alert | Yes (AG15) | Yes | Safety |

## 7. What would make buyers reject it today

**District SPED director:**
- No outcome or efficacy evidence, and the vendor's own matrix withdraws the claims.
- Lesson results do not feed IEP goals; IEP amendments do not reach lessons (300.320 / 300.323 exposure).
- Production lessons come from a vendor "test bridge" renewed in 14-day windows, and IEP-derived data goes to that vendor.
- No human-reviewed special-needs content.
- No 504 workflow yet.
- Pre-symbolic learners unserved.
- Empty crisis-resource table.

**Parent of an autistic AAC user:** the board has no symbols. An eye-gaze child is labelled "NON_VERBAL" to the AI and has lessons containing "say" refused.

**Parent of a child who uses a switch:** generated lessons are refused outright (SE-01).

**Parent of an ADHD child:** no visual timer, first-then board or EF tools in lessons; the break nudge and chunking work.

**Parent of a dyslexic child:** the font and read-aloud work. Word-synced highlighting is off in prod. Older-decoder structured literacy (CX7) is drafted but not published.

## 8. Fixes in priority order

1. Remove the level-keyed responsible-AI rules (SE-01) and add per-level regression tests through the real `/api/ai/generate` path with RAI on. Then fix the curriculum false positives (SE-10) with a measured false-positive suite.
2. Resolve serving continuity (SE-02). Merge or deploy the 2026-12-27 rollover before 2026-12-16 if the bridge stays. Then replace the two-weekly rollover with a contracted vendor path or qualified owned pools. Seal a generated-lesson scorecard that includes support-profile cases. Publish the consent and data-flow facts (SE-04).
3. Close the IEP loop: `skillRefs` → iep-svc (SE-03); accommodation events → new profile revision (SE-05).
4. Stop sending and keying on the legacy level (SE-08). Route tutor-svc, the web planner and level-transforms through `presentationFor` (SE-09).
5. Pre-symbolic path (SE-06), AAC symbol licence (SE-07), crisis resources and sign-off (SE-15).
6. Backfill support profiles. Carry regulation supports and sensory channels into prompt and shell. Ship first-then and visual timer (SE-13, SE-17).
7. Run CX8 probes on the serving model, specialist-review the content, enforce the level-claim floor (SE-11, SE-12). Then a consented pilot measuring outcomes per support profile.
8. Prod flags (speech capture, Learner Stage, IEP canonical), mobile parity, doc refresh (SE-14, SE-16, SE-18 to SE-20).

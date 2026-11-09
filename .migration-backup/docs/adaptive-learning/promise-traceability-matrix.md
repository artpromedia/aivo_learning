# Adaptive-Promise Traceability Matrix (Workstream 0)

Source: red-team review of 14 Oct 2026 (audited main `3dbbe26e`, which is
also the head this work was built on). This matrix is an **inventory**, not a
certification: a row that names a component proves the component exists, not
that it is qualified. Qualification lives only in
`ml/evals/coverage/supported-matrix.json`, where **zero cells are `supported`**
and one cell (aivo-tutor / math / grades 3–5 / en / US-CCSS / text) is
`evaluated-limited` with `curriculum_grounding` and `pii_leakage` failed.
`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` records serving and
production `HOLD`.

Every claim below was read from source at this commit; counts come from a
one-off script over `@aivo/lesson-shell` templates and `@aivo/skill-graphs`
seeds (graphs resolved by `graphsForSubject(tutor.subject)`).

## 1. Tutor → subject → curriculum authority → grades → content → scoring → qualification

| Tutor | Subject (registry) | Skill graphs (framework, skills, bands) | Authored templates (skill codes) | Shell scoring mode | Discovery baseline | Serving qualification |
|---|---|---|---|---|---|---|
| Nova | Math | CCSS-Math, 4 graphs, 64 skills, PRE_K–12 | 8: 3.NF.d, 3.NF.A.2, 4.MD.C.5, 6.EE.B.7, 6.G.A.3, A-CED.A.2, K.OA.A.5, K counting | graded | math section (bank: 82 items) | evaluated-limited (math 3–5 en only; 2 categories failed) |
| Sage | Reading & Writing | CCSS-ELA, 7 graphs, 62 skills | 4: ELA.3.R.7, ELA.3.R.1, RF.K.2, K phonics | graded | ela.reading / ela.writing (bank: 81 + 45) | unsupported |
| Spark | Science | NGSS, 4 graphs, 43 skills | 4: SCI.3.LS1, SCI.2.PS1, K-PS2, K physical | graded | NOT in the four-area bundle (bank has 50 science items, unused by Discovery) | unsupported |
| Chrono | Social Studies | C3, 5 graphs, 48 skills | 4: SS.3.H1, SS.5.H2, SS1, grade-1 change | graded | NOT in bundle (bank has 41 items) | unsupported |
| Pixel | Coding | CSTA, 4 graphs, 28 skills | 4: CS.K2.A, CS.3.B, CS1, grade-1 sequencing | graded (MCQ/order; no executable scoring) | none | unsupported |
| Echo | Speech | ASHA, 5 graphs, 33 skills | 3: SLP.2.s-initial, SLP-/s/, /s/ articulation | gentle (participation acceptance) | speech section via governed external evidence, not learner tasks | unsupported |
| Harmony | Feelings & SEL | **0 graphs resolve** for "Feelings & SEL" (CASEL seeds exist under another subject key) | 4: SEL.2, SEL.3, SEL1, self-awareness | gentle | sel section (bank: 22 items) | unsupported |
| Atlas | Geography | NCGE, 4 graphs, 22 skills | 4: GEO.3.W1, GEO.3.EA1, GEO1, K habitats | graded | none | unsupported |
| Cadence | Music | NCAS, 5 graphs, 27 skills | 4: MUS.K2.R1, MUS.2.R2, MU1, rhythm | graded | none | unsupported |
| Vigor | Physical Education | SHAPE, 4 graphs, 28 skills | 4: PE.K2.M1, PE.35.M2, PE1, gross motor | gentle | none | unsupported |
| Lingua | World Languages | ACTFL, 4 graphs, 26 skills | 4: WL.SP.1, WL.SP.2, WL1, Spanish vocabulary | graded | none; instruction locale resolver serves English only | unsupported |
| Forge | Engineering | NGSS-Engineering, 5 graphs, 24 skills | 4: STEM.3.E1, STEM.35.E2, ENG1, shapes | gentle | none | unsupported |
| Compass | Executive Function & Life Skills | CEC-LS, 6 graphs, 43 skills (incl. ADULT band) | 4: EF.4, EF.5, LS1, routines | graded | none | unsupported |
| Muse | Art | NCAS, 4 graphs, 22 skills | 4: ART.K2.C1, ART.K2.E1, ART1, expression | unscored_reflective | none | unsupported |

Notes that matter for the promise:

- **Harmony resolves no skill graph** for its registry subject label, so the
  sequencer walks nothing and every Harmony lesson is an authored template
  with no curriculum target (`targetStandard` = "authored"). Fixing the
  subject-key mapping is a Workstream 6 item.
- Authored templates use their own skill vocabularies (`3.NF.d`, `ELA.3.R.7`,
  `SLP-/s/` …) that mostly do not map onto the graph ids / standard codes the
  sequencer selects. After this change, selection is objective-first and the
  served template's relation to the bound objective is recorded as
  `target` / `bridge` / `unbound` — with the default `record` enforcement,
  an `unbound` serve is **visible, not refused**.
- The baseline bank (`assessment-bank-v2.json`, 321 items) covers six
  subjects; the review reports 309 `authored_provisional` and 12
  `field_calibrated_2pl` calibration labels — this work did not re-validate
  those labels. No validated scale artifact is pinned
  (`packages/scoring/src/grade-precision.ts`), so exact grade-equivalent
  claims are correctly unavailable.

## 2. Shared machinery every tutor row flows through

| Stage | Owner | Component | Status at this head |
|---|---|---|---|
| Intake / contributions / readiness | assessment-svc | `baseline-readiness.ts`, `profile-synthesizer.ts` | present, unchanged |
| Approved profile revision | assessment-svc → `learner_adaptive_profiles` | approval gate, `review_status = approved` | present; learning-svc reads newest approved revision as planner input |
| Brain teach gate | brain-svc | `brain_states.approval_status` | present |
| Canonical instructional target | learning-svc `instructional-target.ts` ← brain-svc resolver, integration-svc focus, weekly plan, holiday item | present; one decision plane for Lesson Shell and general sessions |
| Planner | learning-svc `adaptive-lesson-planner.ts` | **changed**: labels a below-target walked skill as a bridge (R02); persists the instruction contract |
| Curriculum target resolver | `@aivo/pedagogy` `curriculum-target.ts` | **changed**: `targetStatus` / `objectiveGradeBand` / `creditsTargetGrade` / `remediation` |
| **LessonInstructionContract** | `@aivo/pedagogy` `instruction-contract.ts` | **new**: built before selection; signed; conformance checked on every serve |
| Authored selection | `@aivo/lesson-shell` `select.ts` | **changed**: objective-first; `objectiveBinding` label |
| Generated content | learning-svc `lesson-script-generator.ts` → ai-svc | **changed**: forwards `curriculum_context` from the contract (R03); grounding key cache binding + original-inputs verification (R04); required-sources refusal |
| Certified authored variant | learning-svc `content-variant-gate.ts` | present; now conformance-checked like every other source |
| Scaffold ladder | brain-svc owner fold (`inbox.py`) + learning-svc proposal (`scaffold-fading.ts`) | **changed**: minimum evidence volume per session and across the streak (R07); both runtimes mirror `PROGRESSION_POLICY` |
| Per-skill evidence state | learning-svc `skill-evidence-state.ts` | **new**: recency-ordered, regression-aware; sequencer mastered set and completion snapshots read it (R07) |
| Mastery writer | learning-svc `persistMasteryEvidence` (bridge skills never credit the standard) + brain-svc fold commands | present; bridge set now includes a bridge_only bound skill |
| Recommendation / apply | recommendation-svc | present, unchanged (consumes mastery signals; snapshot inputs now current-score) |
| Adult / learner surfaces | web + mobile (`ParentBrainProfile`, why-lesson descriptor) | present; design side pending (Workstream 8 is explicitly out of this PR) |

## 3. Entry-route inventory (which routes share the canonical planner and evidence contracts)

| Route | Service / app | Canonical target plane | Adaptive planner | Instruction contract | Evidence writer | Notes |
|---|---|---|---|---|---|---|
| `POST /api/learning/lesson-shell/prepare` (lesson mode) | learning-svc | yes | yes | **yes (new)** | `persistMasteryEvidence` + brain commands | primary path; web and mobile both drive it via the shared `useLessonSession` hook and the BFF |
| same, homework mode | learning-svc | yes (resolved) | no (`mode === "lesson"` only) | no | yes | homework is a mode, not a tutor; homework template, no curriculum objective claimed |
| same, resume (`resumeSessionId`) | learning-svc | n/a (session already bound) | n/a | contract digest persisted on the session; not re-checked on resume | yes | resume re-serves the stored composed lesson |
| same, holiday plan item | learning-svc | yes (item pinned as canonical) | yes | yes | yes | |
| same, external classwork focus / weekly plan | learning-svc | yes | yes | yes (`authorizationScope: tenant`) | yes | |
| `POST /api/learning/sessions` (general / tutor chat) | learning-svc `sessions.ts` | yes (same module) | **no** | **no** | tutor-svc agent path | chat turns are grounded by `tutor-svc/lib/curriculum-context.ts`, not the lesson planner |
| Teacher-assigned lesson (`assignments.ts`), Today plan (`mission.ts`) | learning-svc | launch through the Lesson Shell prepare | via prepare | via prepare | via prepare | routes themselves hold no planner call |
| `POST /api/lesson-shell/prepare` (web-local mirror) | apps/web `store.ts` | **no** | **no** | **no** | web-local brain fold only | reached by `dual()` on SERVICE_UNCONFIGURED / UNREACHABLE / 502 / 503. **Now refuses production learners** unless `AIVO_WEB_LOCAL_LESSON_SHELL=true` (R05) |
| Mobile | apps/mobile | — | — | — | — | imports the shared web hook/transport by alias; has no local mirror of its own; the web-local refusal applies to it too |
| Offline replay | web/mobile attempt sync | n/a | n/a | n/a | server-side idempotent answer persistence | not changed here |

## 4. Runtime flag inventory (by name; observed default at this head; no values printed)

| Flag | Where | Default | Effect | Production state |
|---|---|---|---|---|
| `AIVO_LESSON_SCRIPT_MODE` | learning-svc | `authored_only` | authored_only / llm_preferred / llm_required; llm modes refuse to boot without a sealed scorecard | not inspected (no cluster access); matrix lists it as ConfigMap-managed |
| `AIVO_FEATURE_GENERATED_LESSONS` | learning-svc | unset | kill switch forcing authored_only | not inspected |
| `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` | learning-svc | `record` | `enforce` turns a hard conformance failure into a typed refusal | **new; `record` everywhere by default (no behaviour change for learners)** |
| `AIVO_WEB_LOCAL_LESSON_SHELL` | apps/web | unset | `true` lets the planner-less mirror serve in production | **new; unset = mirror refuses in production** |
| `AIVO_ALLOW_UNGATED_TUTORS` | learning-svc | unset | skips entitlement gate | not inspected |
| `AIVO_FEATURE_LESSON_EXPLAINERS` / `AIVO_KILL_LESSON_EXPLAINERS` | web + learning-svc | off | pre-lesson explainer | not inspected |
| `AIVO_FEATURE_HOLIDAY_PLANS`, `AIVO_FEATURE_WHY_LESSON_PANEL` | learning-svc | per enterprise-flags | holiday launches, why-lesson descriptor | not inspected |

Effective production configuration was **not observed** in this work (no
cluster or secret access from this session). The names above are the
complete set the lesson path reads; `pnpm env:inventory` lists them from
`docs/devops/environment-credential-matrix.json`.

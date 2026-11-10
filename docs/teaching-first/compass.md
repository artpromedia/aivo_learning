# COMPASS teaching-first: coverage, delivery and backend handoff

## Scope and status

COMPASS has six deterministic teaching models, strict schemas, skill-specific worked examples, and shared web and native studios. All **504** life/executive-function catalogue rows are mapped: **502 PreK–12 and 2 adult-transition rows**, with **0 unresolved rows**. Mapping and studio support are not claims of complete objective qualification or deployed learner delivery.

The studios provide model, guided, claim, alternate reteach, fresh practice and unscored apply/reflection stages; captions, static all-steps viewing, replay/back/next/skip; neutral answer choices until a pick; theme/plain routing; and conditional adult-transition labeling. Native targets are at least 48pt and captions have a polite accessibility live region. Playback is manual and animation-free. Web supports keyboard radio navigation and reduced motion.

Every workspace reads supplied state, not a parallel scheduling, ledger or safety engine. Timeline labels distinguish time left from lateness with localized plural rules. A beat never borrows whole-plan finish/latest-start facts from another beat: summary fields are shown only when present in that beat's state. Existing prefix states can explicitly carry their own partial-plan summaries.

### Provenance and review limitations

- Source scope: `packages/skill-graphs/data/catalogue.generated.json`, subjects `life` and `executive-function`. Exact catalogue IDs, codes, grades and universe references are retained; references are checked against `data/k12-universe/{life,executive-function}.json`.
- The packet and `Canonical_Skill_Work_Order.csv` supplied scope, **not reviewed family assignments**: the supplied work-order family is `unverified` (some rows have no work-order entry). Bindings therefore record **packet-scope, label/summary-based decisions requiring curriculum review**, not ratified CSV family assignments.
- `compass-spec-policy.ts` chooses focus from label-first, then summary keywords, with documented per-family fallbacks. Stable skill-ID hashing selects among matching band-appropriate scenarios. `binding.focusBasis` and `binding.scenarioBasis` retain the evidence used.
- A bounded example is not certification of an entire broad skill, practical independence, financial advice, diagnosis or real-world safety. Safety stories are fictional rehearsals involving pausing/checking and trusted help.
- Chrome is translated in all ten locales on both platforms. Generated narratives, state labels and example captions remain authored English. This does **not** qualify multilingual curriculum content.

## Family coverage

Counts include the two adult rows; they are broken out below, not counted a second time. “Bound scenarios” counts the default worked-example scenarios selected across rows, not every fresh/reteach scenario available in a generator.

**P** = every mapped row is generated, schema-checked and copy-linted in package coverage tests. **W/N** = the shared model kind is exercised through web/native flows; these are not 504 individual end-to-end learner tests. “Ready” does not mean a server lesson exists for every objective. The last column uses the exact server-binding definition below.

| Family | Rows | Kind | Bound scenarios | Mapped | Package model | Web studio | Native studio | Tested | Delivered objectives |
|---|---:|---|---|---|---|---|---|---|---:|
| COM-E01 | 23 | `compass_routine_sequence` | 3: `art-start`, `desk-start`, `research-start` | 23/23 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-E02 | 27 | `compass_routine_sequence` | 3: `bag-bookmark`, `game-bookmark`, `recipe-memory` | 27/27 | Ready | Shared kind ready | Shared kind ready | P / W / N | 2 |
| COM-E03 | 0 | `compass_safe_choice` | No canonical scenarios bound | N/A (no rows) | Generator ready | Shared kind ready | Shared kind ready | Generator / shared kind | 0 |
| COM-E04 | 25 | `compass_sort_rules` | 3: `animal-cards`, `art-supplies`, `lunchbox` | 25/25 | Ready | Shared kind ready | Shared kind ready | P / W / N | 1 |
| COM-E05 | 25 | `compass_plan_timeline` | 3: `club-plan`, `homework-evening`, `library-time` | 25/25 | Ready | Shared kind ready | Shared kind ready | P / W / N | 4 |
| COM-E06 | 27 | `compass_sort_rules` | 3: `changing-game`, `school-papers`, `supply-trays` | 27/27 | Ready | Shared kind ready | Shared kind ready | P / W / N | 1 |
| COM-E07 | 24 | `compass_plan_timeline` | 3: `baking-clock`, `garden-plan`, `poster-plan` | 24/24 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-E08 | 19 | `compass_check_revise` | 3: `lab-report`, `poster-check`, `story-check` | 19/19 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-E09 | 13 | `compass_check_revise` | 3: `practice-evidence`, `puzzle-prediction`, `study-prediction` | 13/13 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-E10 | 7 | `compass_plan_timeline` | 3: `display-milestones`, `project-milestones`, `reading-goal` | 7/7 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-E11 | 6 | `compass_plan_timeline` | 3: `practice-break`, `puzzle-break`, `study-break` | 6/6 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L01 | 15 | `compass_routine_sequence` | 3: `coat-routine`, `room-ready`, `school-ready` | 15/15 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L02 | 15 | `compass_routine_sequence` | 3: `fruit-snack`, `meal-storage`, `sandwich` | 15/15 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L03 | 17 | `compass_sort_rules` | 3: `household-shelf`, `laundry`, `linen-cupboard` | 17/17 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L04 | 44 | `compass_money_ledger` | 5: `bus-passes`, `grocery-value`, `receipt-fee`, `saving-goal`, `snack-shop` | 44/44 | Ready | Shared kind ready | Shared kind ready | P / W / N | 2 |
| COM-L05 | 7 | `compass_check_revise` | 3: `appointment-details`, `field-trip-form`, `library-card-form` | 7/7 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L06 | 7 | `compass_safe_choice` | 3: `care-card`, `doctor-questions`, `medicine-question` | 7/7 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L07 | 40 | `compass_safe_choice` | 3: `hot-tray`, `kitchen-spill`, `stranger-ride` | 40/40 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L08 | 17 | `compass_plan_timeline` | 3: `bus-transfer`, `museum-shuttle`, `train-delay` | 17/17 | Ready | Shared kind ready | Shared kind ready | P / W / N | 1 |
| COM-L09 | 36 | `compass_safe_choice` | 3: `password-message`, `photo-request`, `prize-popup` | 36/36 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L10 | 22 | `compass_check_revise` | 3: `library-program`, `museum-program`, `rec-program` | 22/22 | Ready | Shared kind ready | Shared kind ready | P / W / N | 1 |
| COM-L11 | 46 | `compass_check_revise` | 3: `bike-plan`, `rain-plan`, `shared-tools` | 46/46 | Ready | Shared kind ready | Shared kind ready | P / W / N | 0 |
| COM-L12 | 42 | `compass_check_revise`, `compass_plan_timeline` | 7: `application-schedule`, `course-application`, `interview-checklist`, `job-application`, `pathway-visit`, `role-explore`, `work-visit` | 42/42 | Ready | Shared kind ready | Shared kind ready | P / W / N | 3 |

**E03 remains at 0 bound rows** because the canonical catalogue has no executive-function inhibition subdomain. Its safe-choice generator is ready and tested; no skills were reassigned merely to fill that family. `compassCoverageSummary()` explicitly reports this reason. Its `families_with_studio: 22` field is the historical count of generated **bound** families, not the number of distinct UI implementations (six kinds).

### Adult-transition rows (separate identity and delivery status)

| Exact objective | Family / kind | Worked scenario | Band handling | Delivery |
|---|---|---|---|---|
| `cec.ls.adult.career` — Advance a career or further education | COM-L12 / `compass_plan_timeline` | `work-visit` | `gradeBand: ADULT`, `contentBand: 912` | Not delivered in production; an exact pack candidate exists, but ADULT is scaffold/preview-only |
| `cec.ls.adult.maintain` — Maintain independent living routines | COM-L03 / `compass_sort_rules` | `household-shelf` | `gradeBand: ADULT`, `contentBand: 912` | Not delivered; no exact registered lesson/pack activity binding found |

The adult content band selects age-appropriate language without changing the ADULT catalogue identity into a K–12 grade. Adult models currently prefix their construct with an adult-transition explanation. Studios show the localized badge when the segment/model/spec explicitly carries `adultTransition`; backend projection must preserve that metadata rather than assuming that a crosswalk flag automatically reaches the client.

## Learner journey: exact server lessons, not inferred delivery

Repository inspection and deterministic composition were performed as of **2026-11-10**. “Delivered” below means an **exact canonical objective binding to repository server content exists**, either:

1. An exact `LessonTemplate.graphSkillIds` binding in the registered Compass lesson-shell templates; or
2. A date-servable, default-referenced Compass seed pack that successfully composes a complete server learning plan for **that exact objective**, using the existing `composeLearningPlan` at STANDARD response defaults, reviewed content only and no scaffold override.

No family match, display-code heuristic, neighboring objective, isolated activity, generic studio fixture or generated teaching segment counts as delivery. These are repository content-availability counts, **not live deployment, tenant entitlement/consent checks, learner outcomes, all-profile accessibility qualification, or proof that the new six-kind Compass studio is used by that server lesson**.

**Counts: 15 delivered / 504; 489 not delivered.** Of these, **1** has exact lesson-shell template bindings and **14** have complete exact tutor-svc pack plans, with no overlap. All 15 are PreK–12; **0/2 adult-transition rows are delivered in production**.

### Delivered objectives

| Canonical objective | Family | Exact registered server source | Journey status |
|---|---|---|---|
| `aivo.executive-function.10.replan-on-constraint` | COM-E04 | `executive-function-9-12-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.11.compare-two-plans` | COM-E05 | `executive-function-9-12-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.12.integrated-memory-system` | COM-E02 | `executive-function-9-12-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.3.split-into-steps` | COM-E05 | `executive-function-3-5-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.4.plan-two-day-task` | COM-E05 | `executive-function-3-5-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.5.backward-plan-week` | COM-E05 | `executive-function-3-5-fall-2026` | Delivered (exact repository binding) |
| `aivo.executive-function.9.organize-shared-work` | COM-E06 | `executive-function-9-12-fall-2026` | Delivered (exact repository binding) |
| `aivo.life.3.check-change-five` | COM-L04 | `life-skills-3-5-fall-2026` | Delivered (exact repository binding) |
| `aivo.life.4.find-aisle-directory` | COM-L10 | `life-skills-3-5-fall-2026` | Delivered (exact repository binding) |
| `aivo.life.5.verify-receipt` | COM-L04 | `life-skills-3-5-fall-2026` | Delivered (exact repository binding) |
| `cec.ls.cp.transport.11` | COM-L08 | `life-skills-9-12-fall-2026` | Delivered (exact repository binding) |
| `cec.ls.emp.workplace.12` | COM-L12 | `life-skills-9-12-fall-2026` | Delivered (exact repository binding) |
| `cec.ls.pse.research.10` | COM-L12 | `life-skills-9-12-fall-2026` | Delivered (exact repository binding) |
| `cec.ls.sd.goals.9` | COM-L12 | `life-skills-9-12-fall-2026` | Delivered (exact repository binding) |
| `prek.executive-function.follow-routine` | COM-E02 | `compass.stage-handoff.v1`, `compass.all-tutors.v1` | Delivered (exact repository binding) |

**All remaining 489 catalogue rows are not delivered under this definition.** In particular, five exact activity candidates in `life-skills-6-plus-fall-2026` fail complete-objective composition at STANDARD and are not promoted to delivered:

| Objective | Missing complete-loop content |
|---|---|
| `cec.ls.6.advocacy.request` | Guided practice |
| `cec.ls.6.community.navigate` | Instruction and transfer |
| `cec.ls.6.daily.routine` | Instruction, guided practice, transfer and reflection |
| `cec.ls.6.ef.plan` | Independent practice and reflection |
| `cec.ls.6.ef.time` | Independent practice and transfer |

Evidence and reachability:
- `packages/lesson-shell/src/templates/index.ts` registers four Compass templates. Only `prek.executive-function.follow-routine` intersects these 504 canonical IDs; its two templates are counted once. The three other distinct legacy graph IDs do not become canonical objective coverage by analogy.
- `services/learning-svc/src/routes/lesson-shell.ts` invokes `selectLesson`; `packages/lesson-shell/src/select.ts` contains the binding predicate. Grade-only/unbound fallbacks are not exact objective delivery.
- `services/tutor-svc/src/modes/lifeSkillsTutor.ts` references seven reviewed seed packs. `packages/content-pack/src/seeds/index.ts:getSeededPack` enforces publish dates. `services/tutor-svc/src/routes/learningPlan.ts:resolvePlanContentPacks` resolves those candidates, and `agent/planner.ts:composeLearningPlan` requires a complete instruction/guided/independent/transfer/reflection loop for the requested skill.
- Successful local compositions retained the requested exact skill ID and included the prerequisite, concept, context, worked-example, guided, independent, application, transfer and reflection phases. The five incomplete candidates above were explicitly tried and refused, rather than inferred from missing filenames.
- `lifeSkillsTutor.coverageMatrix.ADULT` is scaffold. `routes/tutorSession.ts` enforces the scaffold preview gate; an adult activity inside a high-school pack is not a production adult lesson.
- Audit artifacts for this handoff: `~/compass-work/compass-delivery-audit.ts` and `compass-delivery-audit.json` (all 504 decisions). The existing portable reference for complete-plan auditing is `services/tutor-svc/scripts/objective-coverage-ledger.ts`. No production database or CMS catalog was queried; externally published lessons could change these repository-only counts.

The intended journey is: exact server lesson selection, model exposure, supported guided/claim/reteach/fresh practice, voluntary unscored planning/reflection, then a **separate clean independent check**. The delivered sources above predate these studios; mapping and rendering support alone do not complete this integration.

## Backend dependencies and blockers

**Owner for every item below: Claude backend.** These are handoff requirements, not changes made to shared runtimes in this workstream.

| Dependency | Required backend work / blocker |
|---|---|
| Objective-bound lessons | Fill the remaining 489 objective gaps with reviewed exact server lessons and full loops; verify actual prepare/serve behavior, band eligibility, consent and tenant gates. A mapped family or generated demo must not stand in for a lesson. |
| Cursor / teaching-runtime v1 integration | Provide Compass-safe server persistence and resume for stage, beat, segment/content identity and supported theme. Preserve local/server precedence and emit cursor changes once per move. Validate stage/beat bounds; invalid cursors fall back safely, while the runtime supplies the typed invalid-resume outcome and copy. Verify cross-device resume, not just local maps/session storage. |
| Fractions-only contracts | Do **not** extend `teaching-program/v1` + `worked-model/v1` implicitly: the current server contract is fractions-only. Compass attachment skips steps already carrying `teachingModel`, preserves authored teaching, prefers structured Compass content, otherwise resolves graph IDs then codes, avoids scored-answer tokens, and fails closed for unknown/unresolved content. A new domain contract requires deliberate backend ownership. |
| Evidence and independent checks | Teaching events are **unscored assistance**, not mastery evidence. Wire `beatViewed`, `guidedAttempt` (including fresh studio picks), `misconceptionAnswered`, `reteachViewed` and `skipped` to the native/web provider contracts and server exposure ledger without awarding independent credit. The studio's “fresh” stage remains supported practice. |
| Durable artifacts | Plans, chosen checklist/routine options and reflections need consent-aware, versioned backend storage, ownership, retention/deletion and cross-device retrieval. Compass currently keeps them in component memory only; web cursor session storage and native cursor maps are not artifact persistence. No save/sync promise or scored adult outcome is implied. |
| Teaching-content review queues | Provide curriculum/reviewer queues with canonical skill ID, packet-scope binding evidence, scenario/focus, band/adult identity, model version and rendered script. The work-order family `unverified` means all bindings still need ratification. Include safety and multilingual-content review, not only chrome translation. |
| Pictures beyond legacy IDs | `TEACHING_VARIANT_IDS` remains `plain`, `train_cargo`, `orange`, `apple` (the existing fractions contract). Compass can realize authored theme nouns and offer plain locally, but arbitrary Compass themes need an explicit versioned backend contract. Native emits canonical cursor variants only; noncanonical theme choices stay local. Preserve adult-transition metadata as well. |
| Web in-process prepare parity | Align `apps/web/src/app/api/lesson-shell/prepare/route.ts` and its in-process preparation path with learning-svc for the starting picture, profile-interest selection, persisted cursor and `resumeOutcome`. Verify equal wire behavior and fail-closed invalid/stale resumes across both paths; do not patch one renderer to mask a mismatch. |
| Content changes and stale evidence | Pin teaching/lesson content version or digest in cursor, artifact, exposure and outcome records. On a content change, invalidate or explicitly migrate stale cursors and evidence; old exposed answers must not become “fresh” independent evidence merely because copy or a model changed. Reviewer approvals must bind the same content version. |

### Evidence wording

`packages/lesson-shell/src/teaching/evidence.ts` defines `TEACHING_EVIDENCE_KINDS` and `classifyTeachingOutcome`:
- Viewing/replaying a teach or welcome step is `instructional_exposure`.
- Reflection, check-ins, accepted/recorded rehearsal and similar actions are `participation`.
- Guided-phase work is `guided_practice`; other assisted or retried work is `supported`.
- Only a clean first-try, unhinted, unexposed `independent_check` can supply `independent` evidence. Classification must work with the server practice/exposure ledger, not bypass it. Supported ladder credit is not an independent observation.

The teaching hooks cannot establish mastery. Apply plans are freely chosen, unscored participation; there is no single “correct adult life” outcome.

## Checks, copy audit and script dump

Use Node 24: `source ~/.nvm/nvm.sh && nvm use 24`.

```sh
(cd packages/lesson-shell && pnpm build &&
  pnpm exec vitest run tests/domains/compass* tests/entry-points.test.ts &&
  pnpm exec tsc --noEmit -p .)

# Required before the full web typecheck when feature-flags dist is stale:
(cd packages/feature-flags && pnpm build)
(cd apps/web &&
  pnpm exec vitest run src/components/learner/lesson-shell/teaching &&
  pnpm exec tsc --noEmit -p .)

# Mobile is npm-standalone. Default Jest matches omit domain-folder tests.
(cd apps/mobile &&
  npm run test:components -- --runInBand \
    --testMatch '**/src/components/teaching/**/*.test.tsx' \
                '**/src/__tests__/components/*[Tt]eaching*.test.tsx' &&
  npm run typecheck && npm run audit:copy)

pnpm i18n:audit
```

The former web TS2551 for `teacherTeachingPreview` was **stale `packages/feature-flags/dist`**: source already defines the flag. Rebuilding that package fixes the typecheck; **no feature-flag source change was needed**. The existing Vite CJS Node API deprecation warning is unrelated.

Package `compass-copy.test.ts` audits all generated row scripts for internal IDs/enums, unsafe or misleading wording, answer leakage and malformed copy. `compass-topic-coverage.test.ts` checks catalogue/reference parity, schemas and spec diversity; engine tests cover deterministic facts and tampering. `npm run audit:copy` separately checks hardcoded mobile UI copy.

Regenerate the inspectable script dump from the repository root after building lesson-shell:

```sh
node --input-type=module <<'JS'
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dumpCompassScripts, compassCoverageSummary } from "./packages/lesson-shell/dist/teaching/domains/compass-dump.js";
const dir = homedir() + "/compass-work";
mkdirSync(dir, { recursive: true });
writeFileSync(dir + "/compass-scripts.txt", dumpCompassScripts());
console.log(JSON.stringify(compassCoverageSummary(), null, 2));
JS
```

English and all nine non-English Compass blocks have the same 57 keys per platform; native reflection copy also states its screen-local lifetime. ICU plural rules are exercised with the real web and native formatters. Catalogs are checked for duplicate keys, empty/English-identical translations and symbols that belong in code/state formatters instead.

The root i18n audit must show zero findings. It regenerates `docs/i18n/platform-i18n-matrix.json` and `runtime-fallback-report.json`; restore those generated reports after inspection rather than including them in this workstream's commits.

## Verification boundary

Package and component tests establish deterministic model behavior and studio interactions. Earlier isolated 390px previews checked six model and six neutral guided views on each platform; native previews used React Native Web with token-backed styles/fallback fonts, not a physical device or native simulator. This handoff does not claim authenticated learner-session, production server, all-profile, adult-production or multilingual-narrative qualification.

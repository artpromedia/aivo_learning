# LessonInstructionContract (Workstream 1)

`packages/pedagogy/src/adaptive/instruction-contract.ts` —
`buildLessonInstructionContract`, `checkLessonConformance`,
`contentAccessFingerprint`, `skillCodeMatchesSkill`.
Version `lesson-instruction-contract/1`. Pure, deterministic, digestable
(`sha256:<hex64>` over the stable-stringified body).

## What it binds

| Section | Fields | Source in the prepare route |
|---|---|---|
| `scope` | tenant, learner, tutor, subject, mode, approved profile revision id/version/status, brain state id/version/approval, `consentEffective` (null: enforced by the teach gate, not re-evaluated) | learner row, newest approved `learner_adaptive_profiles` revision, `brain_states` |
| `curriculum` | authority, source type, curriculum version id + digest, unit, objective id + text, standard codes, framework, enrolled grade, **target grade**, delivery level, `objectiveGradeBand`, **`targetStatus`** (validated / bridge_only / unresolved), `remediation`, planner target source, authorized modified path | `resolveInstructionalTarget` bundle, curriculum-svc version pin, `resolveCurriculumTarget` |
| `skills` | `targetSkill` separately from `bridgeSkills` (a bridge_only bound skill is listed as a bridge) | planner |
| `knowledge` | state (measured / provisional / legacy_uncalibrated / not_assessed / not_applicable), independent / supported / instructional bands, sufficiency, assessedAt, freshness days, bound-skill mastery estimate + observation count | `resolveSubjectInstructionalContext` over the approved revision; `skill-evidence-state` |
| `access` | reading demand, language complexity, response modes, audio/visual support, choice count, step size, examples, hint and break policy, **required accommodations** (never fadeable), active accommodations, scaffold rung, `accessPolicyFingerprint` | `resolveAccessLevel` plan; revision `accommodations[].required` |
| `language` | instruction language, requested language, fallback applied/reason, target language (null until a learner fact records it), `languagePair` | `resolveLanguageContext` |
| `sequence` | ordered objectives (bridge first, then target; only the target `creditsTarget`), independent-check policy, scoring policy (gentle / unscored modes never produce academic mastery), retention plan, progression-policy thresholds + approval status | tutor registry scoring mode, `PROGRESSION_POLICY` |
| `sources` | required?, pinned chunk ids + digests, authorization scope (global / tenant / classroom), qualification cell state | contract-time facts: nothing pinned today, nothing required; cell state `unknown` |
| `provenance` | planner version, sequencer version, selection reason codes, script mode | planner decision |

## Where it is enforced

1. **Authored selection** (`@aivo/lesson-shell` `selectLesson({ objective })`):
   target-skill template → bridge-skill template → band heuristic labelled
   `unbound`.
2. **Generation** (`resolveLeveledTemplate`): `curriculumContextFor(cell)`
   forwards the objective verbatim, standards, grade target, bridge, access
   constraints, pinned sources and the contract digest to ai-svc
   (`curriculum_context` → `prompt_builder._build_curriculum_grounding_block`).
   `sources.required` with nothing pinned → `required_sources_missing`.
3. **Cache** (`scriptGroundingKey`): the lookup binds to the curriculum /
   objective / source bundle, access fingerprint, language pair, every
   version, and the authorization scope; a cache hit is re-served only when
   its stored `generation_inputs.groundingKey` equals the current key, and
   the receipt cites the ORIGINAL inputs (`cacheProvenance`), never the
   current request's pins.
4. **Every serve** (`checkLessonConformance`): checks `objective_binding`,
   `target_grade_credit`, `instruction_language`, `objective_equivalence`,
   `required_sources`, `reading_demand`. Verdicts are `pass | fail |
   unresolved | not_applicable` — a missing measurement is `unresolved`, never
   a pass. Persisted in `lesson_sessions.quality_gate_result`
   (`instructionContract`, `contractConformance`) and
   `adaptive_lesson_plans.instruction_contract / contract_digest /
   contract_conformance` (migration 0306); evented on `lesson_started`.
5. **Enforcement**: `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT=enforce` makes a
   hard failure a typed `empty_curriculum` / `objective_unverified` refusal.
   Default `record` keeps serving and makes every unverified serve visible.

## Target vs bridge (R02)

`resolveCurriculumTarget` keeps the never-lowered target grade and ADDS the
truth about the carried objective: a grade-4 skill under a grade-6 enrolment
with no canonical objective is `targetStatus: "bridge_only"`,
`objectiveGradeBand: "4"`, `creditsTargetGrade: false`, remediation
`pin_canonical_objective_or_sequence_on_grade_skill`. The planner lists that
skill as a bridge, the plan's `masteryEvidencePlan` carries no standard for
it, the adult explanation says "warm-up on a grade-4 building block … does
not count toward the grade-6 goal", and `persistMasteryEvidence` records
`standardCode: null` for it at completion.

## What the contract does NOT claim

- `consentEffective` is null (consent is enforced upstream by the teach gate).
- `targetLanguage` is null (no learner fact records the language being taught).
- `sources.qualification.cellState` is `unknown` (learning-svc does not read
  the coverage matrix; Workstream 7).
- `objective_equivalence` is `unresolved` whenever a canonical objective is
  bound: a skill-code match is not conceptual equivalence; that needs an
  evaluator or a qualified reviewer.

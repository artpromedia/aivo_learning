# K12-7 · Open items, with owner

Everything the K12-7 work found and did not close. Nothing here is waived; each item names who decides or does
it. Release rows and their computed blockers live in `docs/release/adaptive-learning-scope-matrix.md`; this
file holds the findings behind them and the ones that are not row-shaped.

## A. Decisions only an owner can make

| # | Item | Why it is not closed here | Owner |
|---|---|---|---|
| A1 | **The agentic tutor surface is off in the committed production configuration**, and it is the only route that serves the objective-bound pack loop for every grade band. The lesson shell serves lesson-shell templates, never packs; the kindergarten lesson route serves the K planning band only. So for grades 1–12 no pack loop, old or new, is learner-reachable in production as committed (`docs/release/adaptive-runtime-policy.json`). | Enabling it needs live-agent certification: a sealed scorecard bound to the deployed image digests (`docs/quality/agent-certification.md`). | Model program owner with the release owner |
| A2 | **Pre-K observation rows cannot hold consent or protocol revision.** `prek_observation_evidence` has no column for either, and the record route checks relationship authority, not effective guardian consent. The four ladder states, observer, occasion and the three sources are preserved. | Needs a migration and a product / legal decision; the web and mobile K screens post to that route. | Assessment owner with privacy / legal |
| A3 | **No v3 item can be imported, and an import would not be served.** None of the 18,810 items has IRT parameters, a subject-specialist review or an assessment-reviewer adjudication; 18,609 are constructed responses the bank tables cannot hold; the bank validator refuses an `irt` field on a v3 item, so even the 201 multiple-choice items need a bank-schema decision first. Serving reads bank id `baseline-core` only, so a version imported as `assessment-bank-v3` is inert. | Where items state calibration, how constructed responses are stored and scored, and whether accepted v3 pools are served per subject (which needs scale linking, described in `docs/assessment/k12-7-placement-bank-selection.md` §3) are assessment decisions. | Assessment owner; subject specialists for item review |
| A4 | **A deliberately narrower bank version is held** until `AIVO_BASELINE_BANK_ACCEPT_NARROWER=baseline-core@<version>` is set. Who may set it is undefined. | Governance decision. | Assessment owner with the release owner |
| A5 | **assessment-svc does not mount the enterprise flags ConfigMap** (no `values-<env>-assessment-svc.yaml`); `AIVO_BASELINE_ITEM_MODE=reviewed_bank` reaches it only because the code default is the same. | Infrastructure decision; no Helm value was changed by K12-7. | Platform / infrastructure owner |
| A6 | **Cross-domain bridges: 0 of 4,691 catalogue skills have a reviewed decision.** The registry requires a real reviewer record for every decision and none was synthesised; no cross-domain relation is used in a progress decision. | Needs subject specialists and a construct review. | Curriculum owner (cross-domain reviewers) |
| A7 | **High-school course inventory.** 192 of 216 high-school math objectives are band standards anchored at grade 9; no approved assignment to Algebra I, Geometry, Algebra II or electives exists. A course map was not invented. | Needs the official pathway source retrieved like the other framework sources, then a curriculum decision. | Curriculum-math (high-school course owner) |
| A8 | **Graph wording that disagrees with its own evidence statements**: `c3.depth.1.Eco.1` is labelled "Tell needs from wants" while both evidence statements, the C3 indicator and all six bank items are about scarcity forcing a choice; `ccss-math.1.NBT.C.4` is titled "within 100" while its evidence is two-digit plus a multiple of ten; `ccss-math.2.OA.B.2` says "quickly" while its evidence says "at the learner's own pace". The lessons teach to the evidence statements. No graph was edited (the graphs are attested). | Graph edits need their own review. | Curriculum owner |
| A9 | **The lesson shell records the instruction contract; it does not enforce it.** `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` is unset in every committed values file, so a serve that fails a hard conformance check proceeds, labelled `unqualified_practice`, and no coverage cell is `supported`: every production lesson-shell serve is unqualified practice today. | Switching to `enforce` turns those serves into typed refusals; which grades that empties is a release decision, measured by `docs/release/coverage-matrix.json`. | Release owner with the learning-svc owner |
| A10 | **Staging does not mirror production's draft policy.** Draft concept content and draft tutor content are denied only when `NODE_ENV` is `production`; staging runs `NODE_ENV=staging`, so staging serves the draft cells bundle and layered tutor drafts, and `LEARNING_SVC_FAIL_OPEN` resolves to fail-open there (`docs/release/adaptive-runtime-policy.json`). A staging journey is therefore not evidence of production behaviour for those paths. | Setting `AIVO_DRAFT_CONCEPT_CONTENT=deny` / `AIVO_DRAFT_TUTOR_CONTENT=deny` in the staging values is a platform decision; no Helm value was changed by K12-7. | Platform / infrastructure owner with the release owner |
| A11 | **The publish floor requires every pack to carry at least three activities at each of the five functioning levels**, including a level the pack does not claim for its skills. The writing authors met it with unscored PRE_SYMBOLIC facilitator routines on instruction and reteach (participation only, stated as such in each script) while leaving the six (skill, PRE_SYMBOLIC) pairs unbound. | Whether the floor should stop requiring a level a pack declares it cannot honestly evidence is a curriculum-tooling decision; the floor was not relaxed. | Curriculum owner with the content-pack owner |
| A12 | **tutor-svc is not in the database certification.** Its 50 database-marked suites, including every kindergarten lesson route test, run in CI only in the `billing-integration-suites (tutor)` leg, whose evidence class is a job conclusion: no per-suite record of what executed or skipped. So the kindergarten lesson route — the one pack route that is on in production — has no evidence that can stand behind a practice mode, and `seq.k.kindergarten-lessons.k-route` (341 objectives) computes to authored, not provisionally usable. | Adding a service to `scripts/ci/db-certification-manifest.json` means every one of its database suites must use the strict gate and never skip, plus a new CI leg; it was not attempted blind. | Platform / CI owner with the tutor-svc owner |
| A13 | **Does composing on an AAC system, or assembling word cards, count as "dictating"?** The grade-2 opinion skill (`ccss-writing.2.W.1.reasons-closure`) and `ccss-writing.2.W.2` say "writing, typing, or dictating"; other skills in the same graph say "assembles" or "through a speech device" where they allow it. The independent review withdrew the NON_VERBAL claim for the opinion skill rather than widen a reviewed evidence statement, so a grade-2 learner who does not speak has no bound loop for it from this pack. The grade-1 opinion skill keeps NON_VERBAL because its statement names assembling. The grade-2 LOW_VERBAL composing variants now need spoken words while declaring a manipulation response. | A graph wording decision with direct consequences for non-speaking learners; restoring the level is described in `review/writing-2-fall-2026.md`. | Curriculum-writing with the AAC / accessibility owner |
| A14 | **The grade-1 connected-text skill uses patterns its graph does not require first.** The story cards for `ccss-ela.1.RF.4a` use final-e and vowel-team words (snail, hide, home, leaf, rain, kite, rope, train, lake) while the graph makes only `1.RF.3b` its prerequisite, not `1.RF.3c`. The exit sort survives without them; one check and the reteach do not. | Either the graph gains the edge or three cards are rewritten; a graph edit needs its own review. | Curriculum-reading |

## B. Defects found in content that was already reviewed (left untouched)

Existing activities are reviewed content and were not edited. Each is described in the pack's review note.

| Pack | Activity or asset | Finding |
|---|---|---|
| `math-2-fall-2026` | `math-2-inst-01`, `math-2-form-01`, `math-2-form-03`, `math-2-ind-05`, the `math-2-summ-01` rubric | Speed wording. `math-2-ind-05` is the independent item the planner binds for the fluency skill `2.OA.B.2` at three levels |
| `math-1-fall-2026` | `math-1-inst-01` | Speed wording ("fast adding trick") |
| `math-1-fall-2026` | `math-1-summ-01` with `math-1-reteach-01` | The summative (13 − 5 = 8) repeats the numbers of the reteach, so it is answerable by recall |
| `math-1-fall-2026` | `math-1-trans-01` | Measures elapsed time, outside the evidence statements of its skill |
| `math-1-fall-2026` | `math-1-ind-01` | Shares the "shells" scenario with a v3 bank item (different numbers) |
| `math-2-fall-2026` | `math-2-trans-01` | Measures tool selection, outside the evidence statements of its skill |
| `math-1-fall-2026` / `math-2-fall-2026` | several | Spoken-number LOW_VERBAL variants on keyed choice items; rubrics that score follow-up turns the prompt never asks for |
| `math-1-fall-2026` | asset `img-rods-52` | Draws six segments per rod |
| `math-2-fall-2026` | asset `img-blocks-247` | Draws a hundred flat as a 5×5 grid. The same error in three added pictures was corrected by the red-team pass, so this one now differs from them |

These items are the ones the planner binds first for a STANDARD or SUPPORTED learner in several skills, so they
shape that learner's first plan more than the added content does.

Owner: curriculum-math. A fix is a new pack version with its own review.

## C. Runtime findings recorded for the runtime owner

| # | Finding | Where |
|---|---|---|
| C1 | The general tutor surface labels each `drag_drop` zone with its first card's text and scores a `match` against its first choice only (`tutorSurfaceResponseNormalizer.ts`); sorts and matches from any pack will not render or score properly there. | Reported by the social-studies author; affects every pack using those activity types |
| C2 | The kindergarten step renderer shows choices, cards and bins in authored order with no shuffle. The new packs were authored for that (varied key positions; ordering as keyed choices), but a pack authored without that knowledge can be answered by position. | Reported by both the coding and social-studies authors |
| C3 | The kindergarten stage records any drawing as "support", and a "support" result on independent practice routes to reteach, so a drawing-led independent segment sends every learner to the reteach once. | Reported by the social-studies author |
| C4 | Three tutor pedagogy packs carry no misconception entry whose `skillAreas` prefix matches the depth-graph skills (`csta.depth.`, `c3.depth.`), so plans for those skills carry no misconception hypotheses. There is no civics entry at all. **Round 2 update:** mapped `c3.depth.{1,2}.His`, `c3.depth.{1,2}.Geo`, and `csta.depth.{1,2.AP.15,3}.AP` to existing entries whose text fits; 5 depth skills still remain uncovered because no matching pedagogy entry exists (not synthesized): `c3.depth.1.Eco.1` (economics/scarcity), `c3.depth.2.Civ.1` (civics/authority), `csta.depth.1.DA.05` (data storage), `csta.depth.2.AP.13` (attribution/credit), and `csta.depth.2.NI.04` (passwords/security). | `services/tutor-svc/src/agent/pedagogy/` |
| C5 | `delivery_levels_status` has one value, `placed`, for both a sufficient and a provisional placement and no value for deferred; the distinction lives only in the measurement record. A closed Discovery section with zero independent answers is reported `insufficient`, told apart from "some answers, too few" only by its reason and item count. | `docs/assessment/k12-7-placement-policy.md` |
| C6 | The default bank version is cached per process: a newly approved version is picked up on restart. | Pre-existing |
| C7 | The kindergarten step renderer speaks only the prompt on "hear again": choice and bin labels (up to three sentences in the grade 1–2 packs) are never read aloud, so several items partly measure reading. Bins are also derived from card values in first-appearance order, so the first card of every sort belongs in the first bin and number tags can display out of order. | Reported by the coding and social-studies red-team passes; `services/tutor-svc/src/lib/k-lesson-steps.ts` (`binsOf`), `KLessonStep.tsx`, `KLessonStepNative.tsx`. Needs per-choice audio and a seeded shuffle of choices and bins |
| C7a | On the same surface, for the reading packs: "hear again" would send an oral-blending prompt, slashes included, to the device voice (the sounds need recorded phonemes or an adult); read-aloud is held for every step of a phonics sub-domain skill, instruction and bin names included, although those prompts never contain the print target; and `scoreKAnswer` returns `isCorrect: true` for a narration step, so someone must confirm that instruction and reteach results — the PRE_SYMBOLIC routines included — never count as skill evidence. | Reported by the reading red-team pass; `services/tutor-svc/src/lib/k-lesson-steps.ts`, `KLessonStep.tsx` |
| C8 | For a skill with no prerequisite in its own pack, the planner opens the lesson with the skill's own two formative checks before any instruction; a later skill in the same pack re-serves the identical checks of its prerequisite. | Reported by the coding red-team pass; `services/tutor-svc/src/agent/planner.ts` |
| C9 | The plain plan route (`POST /api/tutors/:tutorKey/plan`, tutor-sdk `planSession`) ignores authored level variants and applies the generic level transforms: at LOW_VERBAL it truncates every choice label over 18 characters and at NON_VERBAL it recasts sort and tag tasks as yes/no taps. It is on in production and returns pack activities as a list, with no planned loop and no objective binding. | Reported by the writing author; whether that route may serve packs below SUPPORTED is a platform decision |

### C2. Decision-path defects left open by the runtime trace

Found, reproduced and pinned by tests in `docs/adaptive-learning/k12-7-decision-path-trace.md` §9, where each has
its reproduction and suggested fix. D-1 to D-4 were fixed in this work; these were not.

| Id | Finding (short) | Owner |
|---|---|---|
| D-5 | A prerequisite "teach" decision is labelled and promised on the goal card but not enacted: the served steps are the same for a learner with gaps and one without | Pedagogy policy owner with the lesson-shell owner |
| D-6 | After a failed check the support reveals the key and the re-check re-asks the same item; its pass is recorded as independent with full credit | Lesson-shell runtime with the educational-measurement owner |
| D-7 | A teacher-assigned lesson records the assignment's objective but the planner does not use it; nothing tells the caller the lesson teaches something else | learning-svc assignment entry (intent to be confirmed) |
| D-8 | A fresh item inserted because the current one was exposed is itself labelled guided, so it cannot give independent evidence | `@aivo/lesson-shell` owner |
| D-9 | An already-open session still accepts and scores an answer after consent is withdrawn | learning-svc with the privacy owner (policy decision) |
| D-10 | An adult observation on a plan segment with no mastery criterion fails the whole outcome request | tutor-svc outcome contract owner |
| D-11 | The hub cannot say that a required support is unavailable; prepare can | learning-svc readiness |
| D-12 | The hub labels a cell practice-only where the serve delivers a bound prerequisite bridge | learning-svc readiness |
| D-13 | An unbound practice goal card still carries the plan's bridge warm-up for an objective the lesson does not teach | learning-svc prepare |
| D-14 | A resume offer under a newer assignment revision does not say the session belongs to the older one | learning-svc assignment entry |
| G-K1 | No committed caller assigns an objective to a kindergarten lesson, so the service-assigned objective added in this work reaches no learner: a kindergarten learner is served kindergarten-labelled packs only | learning-svc assignment entry with tutor-svc K lessons (crosses two services and needs an authorization decision) |

## D. Evidence statements no activity covers yet

The loop binds, so the objective counts as structurally complete; these parts of its evidence are still open.

| Skill | Not covered |
|---|---|
| `ccss-math.1.OA.A.1` | Select or write an equation with an unknown; compare, put-together and take-apart stories (the one compare item was untaught and was replaced by the red-team pass) |
| `ccss-math.1.MD.B.3` | Set a clock (the activities match clocks) |
| `ccss-math.2.G.A.1` | Cube and faces; "pick every shape with…" |
| `ccss-math.2.NBT.B.5` | The learner producing a jotting; a subtraction story |
| `ccss-math.1.NBT.B.2`, `ccss-math.1.NBT.C.4`, `ccss-math.2.NBT.A.1` | Every "builds with materials" statement is met by reading a pre-built picture; `1.NBT.C.4` "tells which place changed" is not elicited |
| `ccss-math.2.MD.A.1` | The learner never places the ruler |
| `csta.depth.1.DA.05` | Copy and delete are absent from the graph's evidence statements and are not taught |
| `csta.depth.1.AP.11` | Generating the steps of a plan is taught but never scored |
| `csta.depth.1.AP.12` | Putting steps in order is never scored |
| `csta.depth.2.AP.15` | The summative scores the order of the debugging steps only |
| `csta.depth.2.NI.04` | "Uses the secret in a practice sign-in" is described, not performed |
| `c3.depth.1.Eco.1` | The acted-out choice in statement 1 is evidenced by selection |
| `c3.depth.1.His.1` | "Places cards" in statement 1 is evidenced by selection |
| `ccss-ela.2.RF.3b` | `oy` is scored only by one word in the read-aloud list; `ow` by one word card plus a sort served only after a reteach; `ou` and `au` are not taught |
| `ccss-ela.1.RF.4a` | The learner's own purpose for reading is never scored |
| `ccss-writing.2.W.1.reasons-closure` (probe of `1.W.1`) | The grade-2 probes of the composing prerequisite are recognition-only |

Owner: the subject's curriculum owner.

## F. Supports and routes the new packs depend on and do not ship

| Pack(s) | What is missing | Owner |
|---|---|---|
| `writing-1-fall-2026`, `writing-2-fall-2026` | The card kit the LOW_VERBAL and NON_VERBAL composing variants rely on (starter strips, picture-word cards, stop-mark cards) is described in `supports`, not authored as assets | Curriculum-writing with the sage renderer owner |
| `ela-1-foundations-fall-2026` | No recorded audio for the oral-blending sounds: an adult or a device voice supplies them. No braille or large-print path for the word cards and story cards | Curriculum-reading with the accessibility owner |
| `ela-1-foundations-fall-2026`, `ela-2-foundations-fall-2026` | Answer choices of the connected-text items and the grade-2 bin names are not decodable-controlled and must be heard; no surface was confirmed to speak them (C7) | sage renderer owner |
| every grade-2 pack with a prerequisite probe | A learner who misses the grade-1 probe simply continues: the grade-2 pack carries no reteach for the grade-1 skill, and nothing routes the learner to the grade-1 pack. `ccss-ela.1.RF.2a`, `ccss-ela.1.RF.3g` and the kindergarten prerequisites are not probed at all | Runtime owner (planner) with the curriculum owners |
| all K and K12-7 packs (48 packs) | **1,689 distinct `supports` strings** returned by `projectKStep` are unread/unimplemented by both K renderers (`KLessonStep.tsx` and `KLessonStepNative.tsx`), aside from per-choice/per-bin `hearLabel` and the `adultSaysSounds` phoneme note added in Round 2. Full list: [`docs/curriculum/k12-7/k-unimplemented-supports.md`](./k-unimplemented-supports.md). | Renderer owners |

## E. Not executed in this work

- No learner journey against a deployed environment, a simulator or a device; no assistive technology
  (screen reader, switch, AAC). No lesson from any new pack was rendered in the product.
- No staging or production database was read; the placement inventory is a disposable local database with the
  committed banks, and every database-backed test ran against a local PostgreSQL with synthetic rows.
- No GitHub Actions run: the CI steps added to `ci.yml`, the new job in the bank-import workflow and the five
  suites added to the database certification manifest have not executed there.
- The mobile component test extended for the typed bank refusal was not run (the mobile app's dependencies are
  not part of the workspace install).
- No human has read the new content. Both passes over it were performed by AI agents; the review of record is
  the owner attestation quoted in each pack's release notes.
- No trademark search on the invented product names in the grade-2 writing pack, and no check of the
  password advice in the grade-2 coding pack against any district's policy.
- Text-to-speech of the oral-blending items and of the practice secrets was not listened to; no recorded audio
  exists for them.
- No claim about learning gains, measurement stability or equity: those need a separately designed,
  supervised pilot.

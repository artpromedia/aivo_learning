# K12-7 · Open items, with owner

Everything the K12-7 work found and did not close. Nothing here is waived; each item names who decides or does
it. Release rows and their computed blockers live in `docs/release/adaptive-learning-scope-matrix.md`; this
file holds the findings behind them and the ones that are not row-shaped.

## A. Decisions only an owner can make

| # | Item | Why it is not closed here | Owner |
|---|---|---|---|
| A1 | **The agentic tutor surface is off in the committed production configuration**, and it is the only path that serves a content pack for an ASSIGNED objective. The lesson shell serves lesson-shell templates, never packs. So for grades 1–12 no pack loop, old or new, is learner-reachable in production as committed (`docs/release/adaptive-runtime-policy.json`). | Enabling it needs live-agent certification: a sealed scorecard bound to the deployed image digests (`docs/quality/agent-certification.md`). | Model program owner with the release owner |
| A2 | **Pre-K observation rows cannot hold consent or protocol revision.** `prek_observation_evidence` has no column for either, and the record route checks relationship authority, not effective guardian consent. The four ladder states, observer, occasion and the three sources are preserved. | Needs a migration and a product / legal decision; the web and mobile K screens post to that route. | Assessment owner with privacy / legal |
| A3 | **No v3 item can be imported, and an import would not be served.** None of the 18,810 items has IRT parameters, a subject-specialist review or an assessment-reviewer adjudication; 18,609 are constructed responses the bank tables cannot hold; the bank validator refuses an `irt` field on a v3 item, so even the 201 multiple-choice items need a bank-schema decision first. Serving reads bank id `baseline-core` only, so a version imported as `assessment-bank-v3` is inert. | Where items state calibration, how constructed responses are stored and scored, and whether accepted v3 pools are served per subject (which needs scale linking, described in `docs/assessment/k12-7-placement-bank-selection.md` §3) are assessment decisions. | Assessment owner; subject specialists for item review |
| A4 | **A deliberately narrower bank version is held** until `AIVO_BASELINE_BANK_ACCEPT_NARROWER=baseline-core@<version>` is set. Who may set it is undefined. | Governance decision. | Assessment owner with the release owner |
| A5 | **assessment-svc does not mount the enterprise flags ConfigMap** (no `values-<env>-assessment-svc.yaml`); `AIVO_BASELINE_ITEM_MODE=reviewed_bank` reaches it only because the code default is the same. | Infrastructure decision; no Helm value was changed by K12-7. | Platform / infrastructure owner |
| A6 | **Cross-domain bridges: 0 of 4,691 catalogue skills have a reviewed decision.** The registry requires a real reviewer record for every decision and none was synthesised; no cross-domain relation is used in a progress decision. | Needs subject specialists and a construct review. | Curriculum owner (cross-domain reviewers) |
| A7 | **High-school course inventory.** 192 of 216 high-school math objectives are band standards anchored at grade 9; no approved assignment to Algebra I, Geometry, Algebra II or electives exists. A course map was not invented. | Needs the official pathway source retrieved like the other framework sources, then a curriculum decision. | Curriculum-math (high-school course owner) |
| A8 | **Graph wording that disagrees with its own evidence statements**: `c3.depth.1.Eco.1` is labelled "Tell needs from wants" while both evidence statements, the C3 indicator and all six bank items are about scarcity forcing a choice; `ccss-math.1.NBT.C.4` is titled "within 100" while its evidence is two-digit plus a multiple of ten; `ccss-math.2.OA.B.2` says "quickly" while its evidence says "at the learner's own pace". The lessons teach to the evidence statements. No graph was edited (the graphs are attested). | Graph edits need their own review. | Curriculum owner |

## B. Defects found in content that was already reviewed (left untouched)

Existing activities are reviewed content and were not edited. Each is described in the pack's review note.

| Pack | Activity | Finding |
|---|---|---|
| `math-2-fall-2026` | `math-2-form-03`, `math-2-ind-05`, `math-2-form-01` | Speed wording. `math-2-ind-05` is the independent item the planner binds for the fluency skill `2.OA.B.2` at three levels |
| `math-1-fall-2026` | `math-1-trans-01` | Measures elapsed time, outside the evidence statements of its skill |
| `math-2-fall-2026` | `math-2-trans-01` | Measures tool selection, outside the evidence statements of its skill |
| `math-1-fall-2026` / `math-2-fall-2026` | several | Spoken-number LOW_VERBAL variants on keyed choice items; rubrics that score follow-up turns the prompt never asks for |
| `math-2-fall-2026` | asset `img-rods-52` | Draws six segments per rod |

Owner: curriculum-math. A fix is a new pack version with its own review.

## C. Runtime findings recorded for the runtime owner

| # | Finding | Where |
|---|---|---|
| C1 | The general tutor surface labels each `drag_drop` zone with its first card's text and scores a `match` against its first choice only (`tutorSurfaceResponseNormalizer.ts`); sorts and matches from any pack will not render or score properly there. | Reported by the social-studies author; affects every pack using those activity types |
| C2 | The kindergarten step renderer shows choices, cards and bins in authored order with no shuffle. The new packs were authored for that (varied key positions; ordering as keyed choices), but a pack authored without that knowledge can be answered by position. | Reported by both the coding and social-studies authors |
| C3 | The kindergarten stage records any drawing as "support", and a "support" result on independent practice routes to reteach, so a drawing-led independent segment sends every learner to the reteach once. | Reported by the social-studies author |
| C4 | Three tutor pedagogy packs carry no misconception entry whose `skillAreas` prefix matches the depth-graph skills (`csta.depth.`, `c3.depth.`), so plans for those skills carry no misconception hypotheses. There is no civics entry at all. | `services/tutor-svc/src/agent/pedagogy/` |
| C5 | `delivery_levels_status` has one value, `placed`, for both a sufficient and a provisional placement and no value for deferred; the distinction lives only in the measurement record. A closed Discovery section with zero independent answers is reported `insufficient`, told apart from "some answers, too few" only by its reason and item count. | `docs/assessment/k12-7-placement-policy.md` |
| C6 | The default bank version is cached per process: a newly approved version is picked up on restart. | Pre-existing |

## D. Evidence statements no activity covers yet

The loop binds, so the objective counts as structurally complete; these parts of its evidence are still open.

| Skill | Not covered |
|---|---|
| `ccss-math.1.OA.A.1` | Select or write an equation with an unknown |
| `ccss-math.1.MD.B.3` | Set a clock (the activities match clocks) |
| `ccss-math.2.G.A.1` | Cube and faces; "pick every shape with…" |
| `ccss-math.2.NBT.B.5` | The learner producing a jotting |
| `csta.depth.1.DA.05` | Copy and delete are absent from the graph's evidence statements and are not taught |

Owner: the subject's curriculum owner.

## E. Not executed in this work

- No learner journey against a deployed environment, a simulator or a device; no assistive technology.
- No staging or production database was read; the placement inventory is a disposable local database with the
  committed banks.
- The import workflow's new staged job has not run on GitHub.
- The mobile component test extended for the typed bank refusal was not run (the mobile app's dependencies are
  not part of the workspace install).
- No claim about learning gains, measurement stability or equity: those need a separately designed,
  supervised pilot.

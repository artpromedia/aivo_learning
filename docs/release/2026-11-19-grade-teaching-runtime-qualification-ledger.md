# Grade teaching runtime: qualification ledger

November 19, 2026. Branch `claude/new-session-2sqgnu`. No pull request is open and nothing is deployed.

This ledger records what I changed so that the same learner receives the approved profile, the required supports and the curriculum objective on agent turns and generated lessons, what I verified and at which evidence class, and what remains unqualified. It makes no claim that an Aivo-owned model teaches any grade. No owned model was invoked in this work.

## 1. Candidate and baseline

| Item | Value |
|---|---|
| Audit SHA | `f5f38e83f8e7eff35950f8ea088f9ed0c96948f7` |
| `main` when I started | `833e4c68a8099f12b5c18ce5d99bec92d808e2ef` |
| Change on `main` since the audit | One commit. It lowers two database certification floors in `scripts/ci/candidate-evidence-policy.json`. No source, contract or objective changed. |
| Code candidate | `e9d80c827fc3081ae1d9c414946d53ee9e2fa512`, plus the commit that adds this file |
| Objective identifiers | 4,428 in the attached backlog CSV and 4,428 in the work order at `833e4c68`. None is unique to either side. Grade, subject, tutor, planner depth, structural completeness and delivery status agree on every row. |
| Build identifiers | None. I built no image and ran no CI workflow. All results below are local. |

Commits on the branch, oldest first: `0dfa14f7` (contracts), `32dea447` (ai-svc), `65bf9c5b` (tutor-svc), `4c32fa10` (learning-svc), `b5cf568a` (registry and harness), `437bd9da` (test receipt), `e9d80c82` (receipts and regenerated artifacts).

Owners, as assigned in the findings document: Claude Code owns serving, model and evidence decisions (this work). Antigravity owns sequence, authored teaching and review. Devin owns web, iOS and Android.

## 2. Defects found and what I did about each

I confirmed each defect in the code before changing it. Two were not in the brief.

| Defect | Where | Before | After |
|---|---|---|---|
| Second delivery-level resolver | `tutor-svc` `resolveDeliveryLevel`, used by agent open | Tried the learner's aggregate level before the subject's own alignment entry, forwarded the stored spelling unnormalized, and ended in a literal `"3"`. That value was stored in agent state and sent to ai-svc. | Agent open resolves the level from the governed per-subject context, the same band the plan is selected at. An unresolved grade is reported as unresolved. The `"3"` remains only as a labelled readability default, and the session's contract marks scoring unavailable. |
| Subject taken from tutor identity | `canonicalSubjectForTutor` returned element `[0]` | Every Sage session resolved the reading context and every Compass session the executive-function context. | A requested subject the tutor owns is honoured, and a bound plan objective's subject wins. |
| Snapshot key mismatch | `compactBrainSnapshot` | Open merged required supports under `active_accommodations`. The model snapshot read `accommodations`, which nothing writes. | The snapshot reads the approved list and a separate `required_accommodations` list. |
| Required supports dropped by a refresh | Orchestrator snapshot refresh and snapshot tool | A raw brain fetch replaced the open-time merge within a turn. | The required floor is re-applied at every brain read. |
| No authority check after open | Agent turn route | A consent withdrawal or a newly approved revision had no effect until the next open. | Authority and the required-support version are re-read for every new turn, after replay detection. |
| Authority of each support discarded | Agent open | Only bare tokens were kept. | The contract carries each required support with the authorities that require it. |
| Pre-K spellings | ai-svc readability and routing | `PRE_K` got a 0.5 ceiling and no routing band. `PreK` and `Pre-K` got a grade-4 ceiling (4.5). `PK` was unknown to both. | One normalizer. Every spelling gates at 0.5 and routes to `k-2`. |
| `/generate` ignored its governed input | `ai-svc` `generate_content` | `instructional_context` was declared and never read. Access constraints shaped the prompt while output was validated against loose fields. | One scope decides the level the lesson is written at and the level, supports and choice limit it is accepted at. |
| Agent turn carried no supports | `AgentTurnRequest` | The turn carried a delivery level and a locale only. | The turn carries the contract. The prompt block and the output checks read the same object. |
| **Refusal returned as content** (not in the brief) | `ai-svc` `/generate` and agent loop | A plane refusal comes back shaped like a served answer. `/generate` never checked `refused`, so it would gate the refusal message and return it as generated content under the owned model's name. The agent loop retried the refused prompt. | Both answer with a typed non-success. `/generate` returns 503 `owned_model_refused`. |
| **Ceiling refusal counted as an outage** (not in the brief) | `ai-svc` `try_self_hosted` | A signed-ceiling refusal of one real-learner request opened the model's breaker and entered its SLO window, suppressing the model for every caller including the synthetic traffic the ceiling permits. The reason was dropped. | A ceiling refusal no longer touches the breaker or the SLO window, and the route entry names it. |
| Tenant id in receipt log | `emit_routing_receipt` | The log line wrote the raw tenant id. `test_dual_model_safety_and_receipts` failed on `main`. | The log line carries a keyed reference. The ledger row keeps the id. |
| Serving identity discarded | `learning-svc` generation client | Only a model alias was kept. The generator's `cacheHit` never reached lesson provenance. | The client keeps the serving block. Lesson provenance separates a fresh generation from a cached artifact. |

One judgement in this list needs stating. I did not make a ceiling refusal terminal. Production serves real learners through the temporary hosted fallback while the owned Tutor is limited to synthetic traffic, so a ceiling refusal followed by a hosted answer is the current operating mode. Making it terminal would stop serving real learners, which is an operator decision. What I changed is that the refusal is no longer mistaken for an outage and the hosted answer can no longer be read as an owned-model answer.

## 3. What was added

**`teaching-contract/1`** (`packages/aivo-intelligence-contracts/src/teaching-contract.ts`, Python twin in `services/ai-svc/src/ai_svc/contracts/teaching_contract.py`). It is a companion to `instructional-context/1` and `lesson-instruction-contract/2`, which are unchanged, so older clients, fingerprints, receipts and caches stay valid. It adds the exact enrolled grade including Pre-K, one subject id, the objective with its prerequisite and return target, requested and actual language, the plan revision, each required support with its authority and how it can be verified, and whether the turn can produce scored evidence. Every object is closed and every string is an id, a closed value or a catalogue key, so names, IEP text and notes are rejected by shape. A required token with no catalogue meaning is carried as an opaque reference.

**Builder** (`packages/pedagogy/src/adaptive/teaching-contract.ts`). It refuses instead of guessing. A required input support with no deliverable response mode returns `required_mode_unsupported`.

**`teaching-act/1`** (`packages/aivo-intelligence-contracts/src/teaching-act.ts`). A record of what one turn did: scope, stage, content class, next decision, what served it, and what the output boundary enforced. It never confers teaching credit. Its delivery state reaches `served` and never `acknowledged`, because the agent path has no client acknowledgement.

**Teaching scope registry** (`scripts/release/teaching-scope-registry.mjs`). Section 6.

**Evaluation harness** (`scripts/release/teaching-scope-eval.mjs`). Section 7.

I did not bump `CONTRACT_VERSION` or register the new contracts in the Zod schema registry. A bump rewrites the `$id` of 122 generated schema files and a golden corpus read by parity tests in five services. The new contracts are self-versioned with their own corpus, the pattern `lesson-instruction-contract/2` already uses. Registration is a decision for the contract owner.

## 4. Tests run

Evidence classes, from weakest to strongest: **mocked** (a fake stands in for a dependency), **extracted function** (pure function on fixtures), **DB-integrated** (real routes or functions over real Postgres 16, synthetic rows), **synthetic real plane** (real serving path, synthetic traffic), **device**, **deployed cohort**. Nothing in this ledger is above DB-integrated. A local run with synthetic fixtures cannot certify owned-model teaching.

| Suite and command | Result | Class |
|---|---|---|
| `pnpm --filter @aivo/aivo-intelligence-contracts test` | 1,046 passed (1,024 at baseline). `schemas:check` in sync. | Extracted function |
| `pnpm --filter @aivo/pedagogy test` | 225 passed (197 at baseline) | Extracted function |
| `cd services/ai-svc && python -m pytest -q` | 2,601 passed, 20 skipped | Mocked gateway |
| ai-svc `ruff check` and `python -m mypy` (2.3.0) | Clean, 135 source files | Static |
| ai-svc named files at baseline | 153 passed, 1 failed (tenant id in receipt log). The same files pass at the candidate. | Mocked gateway |
| `cd services/tutor-svc && pnpm test` without a database | 1,699 passed, 35 skipped, 1 failed at baseline. The failure is an unbuilt `@aivo/audit-svc` dependency in this checkout and passes once it is built. | Mocked and extracted |
| `cd services/tutor-svc && DATABASE_URL=… pnpm test` | 1,966 passed, 0 skipped, 0 failed | DB-integrated |
| `tests/teaching-contract-authority.integration.test.ts` (new) | 14 passed | DB-integrated |
| `tests/teaching-contract-agent.test.ts` (new) | 36 passed. Two mutations (snapshot key reverted, refusal ignored) are caught with 2 and 4 failures. | Extracted function and in-memory orchestrator |
| `cd services/learning-svc && DATABASE_URL=… pnpm test` | 1,438 passed, 0 skipped, 0 failed | DB-integrated |
| learning-svc named suites: `g4-objective-packs-and-isolation` 3, `pv-supports.integration` 7, `scored-lessons.integration` 12, `k12-7-science-bridge` 4, `k12-7-replay-recovery` 4, `lesson-shell-c04-probe-replay-siblings` 3 | All passed | DB-integrated |
| `services/assessment-svc` `test/prek-observation-evidence.test.ts` | 12 passed | DB-integrated |
| `services/model-serving-svc` `tests/test_serving_ceiling.py`; full suite | 15 passed; 1,270 passed, 189 skipped. Service unchanged. | Extracted function |
| `node --test scripts/release/__tests__/*.test.mjs` | 743 passed | Mocked and static |
| `node --test scripts/curriculum/__tests__/*.test.mjs` | 135 passed | Static |
| `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`; `db-certification.test.mjs` | 160 passed; 98 passed | Static |
| `node scripts/release/adaptive-gates.mjs --lane curriculum`; `--lane release` | 30 of 30; 7 of 7 | Mixed |
| `tsc` for contracts, pedagogy, tutor-svc, learning-svc | No errors | Static |

Local toolchain: Node 22.23, Python 3.13 (CI uses 3.11), ruff 0.16.9 (CI pins 0.15.8), Postgres 16.15 migrated from the repository journal. The differences from CI are a reason to run CI before merging, which I have not done.

## 5. Required cases

Each row gives the reason and the exact server outcome. "Contract" means the rule is enforced by `teachingContractIssues` in both languages against the shared corpus.

| Case | Outcome | Where verified |
|---|---|---|
| Pre-K alias | `PRE_K`, `PreK`, `preK`, `prek`, `Pre-K`, `pre-k`, `PRE-K`, `PK`, `pre k` all resolve to `PRE_K`, never `K`. ai-svc ceiling 0.5, routing band `k-2`. | Corpus `gradeNormalizations` in TypeScript and Python; tutor-svc DB test 3 |
| Unknown age | Enrolled grade null, source `none`, scoring `unavailable` with reason `enrolled_grade_unresolved`. The prompt says "not resolved". No grade is substituted. | Contract; ai-svc agent test; tutor-svc DB test 4 |
| K versus Pre-K | Different contracts and cache scopes, same delivery band. Ceilings 1.5 and 0.5. | Pedagogy test; ai-svc agent test |
| Grades 6 and 12 | Different objectives, ceilings (7.5 and 13.5) and cache scopes. | ai-svc agent test |
| Same learner, different reading and writing levels | Reading delivered at 4, writing at 6, both enrolled 7, same plan revision. | tutor-svc DB test 5 |
| Grade 7 science, grade 5 bridge | Contract names the prerequisite and returns to the unchanged grade 7 target. Presentation stays grade 7. The lesson shell serves the bridge, scores it against the prerequisite, then serves the target. | Contract; tutor-svc DB test 7; `k12-7-science-bridge` 4 of 4 |
| Approved individualized objective | `approved_individualized` requires an approved plan and a named authority. Without one: `individualized_objective_unauthorized`. | Contract only. No route binds an IEP objective to a tutor session. |
| Unmeasured subject | Placement `not_applicable`, delivered at the enrolled-grade policy band. | Corpus case; `g4-objective-packs-and-isolation` |
| No profile on file | A valid contract with no required supports. | tutor-svc DB test 2 |
| Withdrawn or expired consent, guardian change request | 409 `profile_authority_withdrawn` with the reason, `workPreserved: true`, no model call. | tutor-svc DB tests 8 and 9; orchestrator test |
| Unreadable profile | 503 `profile_temporarily_unavailable`, retryable, no model call. | tutor-svc DB test 14; orchestrator test |
| Required AAC and visual support | Carried with authority. Reported `unverified` at the text boundary and never as met. | ai-svc agent test; tutor-svc DB test 1 |
| Required mode cannot be delivered | Builder returns `required_mode_unsupported`. The orchestrator answers 409 `required_support_unavailable` with a recovery and "No answer was marked wrong". | Pedagogy test; orchestrator test. The agent path passes no surface restriction today, so only the builder can raise it. |
| Mid-session revision | The next new turn runs under the new contract with changes `plan_revision` and `required_supports`. A replay of the earlier turn returns its original scope. | tutor-svc DB test 10; orchestrator test |
| Model timeout | Agent: deterministic decision, reason `ai_unreachable`, no action. `/generate`: 503. | Orchestrator test; ai-svc route test |
| Signed-ceiling refusal | Without a fallback: `SelfHostedUnavailable` with `reason: serving_ceiling_refused`. The breaker stays closed and the synthetic lane serves the next request. | ai-svc route and gateway tests |
| Plane refusal | `/generate` 503 `owned_model_refused`, not gated, not audited as generated. Agent: fallback `self_hosted_refused`, no retry. | ai-svc route and agent tests |
| Missing source | Unreviewed or stale-digest content is not served as target instruction. | `k12-7-science-bridge`; `g4-objective-packs-and-isolation` (existing behaviour) |
| Wrong objective | Contract rules `bridge_target_inconsistent` and `objective_fields_inconsistent`. A contract that links a different context is 422. | Contract; ai-svc route test. There is no check that served text matches the objective. |
| Wrong locale | A requested language not served must carry a reason. A contradictory loose locale is ignored and named. | Contract; ai-svc agent test. ai-svc does not detect the output language on agent turns. |
| Contradictory legacy field | Loose `delivery_level` of 12 against a grade 3 contract: the contract wins, the stated ceiling is 4.5, and the receipt lists the ignored field. | ai-svc agent and route tests |
| Tampered contract | Agent: fallback `teaching_contract_invalid` before any model call. `/generate`: 422. | ai-svc tests |
| Fresh owned acceptance | Hosted, cached, deterministic, refused and alias-only results are recorded as what they are and excluded. | Contracts, ai-svc, tutor-svc, learning-svc and harness tests |
| Accommodation carries no assistance penalty | A correct answer under required AAC and visual supports is `correct_independent`. A hint or scaffold is `correct_supported`. | tutor-svc `contractForTurn` test. I did not add a mastery-level assertion in learning-svc. |
| Retries emit one receipt | A replayed turn returns the identical decision and `teachingAct`. Authority is not re-evaluated for a replay. | Existing replay test, whose deep equality now covers the act; orchestrator test |

Three cases in the brief I did not address: **answer leakage** (the existing answer-withholding validators are unchanged and their suites pass), **erroneous explanation** (no deterministic check can establish conceptual correctness; it needs blind review), and **unsupported rubric** (no change).

## 6. The 14 × 16 matrix

Generated by `node scripts/release/teaching-scope-registry.mjs --write` into `docs/release/teaching-scope-registry.generated.json` and `docs/release/teaching-scope-matrix.generated.csv`. The registry is a join of committed artifacts. It measures nothing. Each cell links to its objective rows by work-order shard and pins the exact identifier set by digest.

The supported matrix records owned-model evidence per pooled grade band and per routing subject. The registry keeps individual grades and the 16 canonical subjects and states what the pooled evidence does and does not establish for each. No row has a per-grade sample count, because none has been recorded.

| Rows (224 cells × 2 models × 4 modalities = 1,792) | Count |
|---|---:|
| Served | 0 |
| Evaluated-limited | 3 |
| Held (a pooled cell exists and is unsupported, with a reason) | 24 |
| Missing (no pooled cell covers it) | 1,765 |

The three evaluated-limited rows are the Tutor, text, math, grades 3, 4 and 5. They come from one evaluation of the pooled 3–5 band that passed 12 of 14 categories and failed curriculum grounding and PII leakage. They are not three per-grade qualifications. The Reasoner has no evaluated row. Speech, document and image have none for either model. No locale other than English, US, US-CCSS has any row.

First letter: what the deterministic lesson path offers. `R` reviewed authored teaching in part, `O` adult observation or a provisional pack, `P` unscored practice, `U` practice or explicitly unavailable. Second letter: the Tutor's text state. `e` evaluated-limited, `h` held, `m` missing. `*` marks a cell with no objective anchored at that grade.

| Grade | Math | Read | Writ | Sci | SocSt | Code | Spch | SEL | Geo | Mus | PE | Lang | Eng | ExFn | Life | Art |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pre-K | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om |
| K | Oh | Oh | Oh | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om | Om |
| 1 | Rh | Rh | Uh | Pm | Pm | Pm* | Pm | Pm | Pm | Pm | Pm | Pm | Pm | Pm | Um | Pm |
| 2 | Rh | Rh | Uh | Pm | Pm | Pm* | Pm | Pm | Pm | Pm | Pm | Pm | Pm | Pm | Um | Pm |
| 3 | Re | Rh | Uh | Rm | Pm | Rm | Um | Pm | Pm | Um | Rm | Rm | Pm | Um | Um | Um |
| 4 | Re | Uh | Uh | Um | Um | Um* | Um | Pm | Um | Um | Pm | Rm | Pm | Rm | Um | Um |
| 5 | Ue | Uh | Uh | Um | Pm | Um* | Um | Pm | Um | Um | Pm | Rm | Pm | Rm | Um | Um |
| 6 | Ph | Uh | Uh | Um | Um | Um | Um | Um | Um | Um | Um | Pm | Um | Um | Um | Um |
| 7 | Uh | Uh | Uh | Um | Um | Um* | Um | Um | Um | Um | Um | Pm | Um | Um | Um | Um |
| 8 | Uh | Uh | Uh | Um | Um | Um* | Um | Um | Um | Um | Um | Pm | Um | Um | Um | Um |
| 9 | Rm | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um |
| 10 | Pm* | Um* | Um* | Um* | Um | Um* | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um |
| 11 | Pm | Um | Um | Um* | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um |
| 12 | Pm | Um* | Um* | Um* | Um | Um* | Um | Um | Um | Um | Um | Um | Um | Um | Um | Um |

Deterministic classes: 16 `R`, 32 `O`, 42 `P`, 134 `U`. No cell has a qualified scored route or a qualified device journey. These counts agree with the attached workbook.

## 7. Owned-model evaluation: provided, not run

`scripts/release/teaching-scope-eval.mjs` sends synthetic teaching turns, each with a sealed contract and traffic class `synthetic`, through ai-svc to the registered runtime. It counts a turn only when it is a fresh inference on the expected artifact and deployment, an instructional action was accepted, the turn ran under the contract sent, and no required support was broken. It reports counts per individual cell and never a verdict.

```bash
INTERNAL_AI_TOKEN=… node scripts/release/teaching-scope-eval.mjs \
  --ai-svc-url <ai-svc> --expect-artifact-digest <sha256:…> \
  --expect-deployment-id <id> --tenant <synthetic tenant> --out <dir>
```

I did not run it against any endpoint. Without an endpoint and an expected artifact digest it writes a hold record and exits 3. Its 11 tests use a fake ai-svc and prove its accounting only. Its 19 default cases validate under ai-svc's Python validator.

## 8. Flow traces

The brief asks for one complete teaching, response, reteach, review and next-lesson flow per grade reached. No executed flow in this repository covers all five stages for any grade, so I report what each grade's executed flow does cover. All are service responses over synthetic rows. None was rendered on a device, and the lessons below are authored and deterministic: no model generated or selected them.

| Grade | Flow executed at the candidate | Covers | Does not cover |
|---|---|---|---|
| Pre-K | `prek-observation-evidence.test.ts`, 12 of 12 | Adult observation recorded as independent, prompted, partner-assisted or not observed. One assisted response is never a demonstrated skill. | A child-facing probe on a device. |
| K | `k-lessons-route.test.ts`, in the tutor-svc database run | Open with a real plan, server-side scoring, a guided miss recorded as support, a practice miss followed by a served reteach and a second attempt, skip, completion with an outcome record and receipt. | An unseen recheck after the reteach; delayed review; next lesson. |
| 1 | Receipt `g4-grade1-reading-teach-respond-reteach-recheck` | Teach, independent check, completion with scored mastery, miss, reteach, unseen recheck inserted. | Answering the recheck; delayed review; next lesson. |
| 3 | Receipt `g4-grade3-math-teach-respond-reteach-recheck` | As grade 1. | As grade 1. |
| 4, 5 | `g4-objective-packs-and-isolation`, test 2 | Reading and writing keep separate mastery keys. | A full loop. |
| 7 | `k12-7-science-bridge`, 4 of 4 | Grade 5 prerequisite taught and scored, then the grade 7 target taught and scored, with the target grade fixed throughout. | Delayed review. |
| 2, 6, 8 to 12 | None among the suites I examined | | |

Grade 3, from the receipt, run from a clean tree at `437bd9da`:

Session A: `welcome`, `teach`, `guided` (correct), `mcq` independent check (correct, scored), `reflect`. Completed. Mastery recorded for `ccss-math.3.NF.A.3a`.

Session B: `welcome`, `teach`, `guided` (correct), check answered incorrectly with a hint (`incorrect`, no advance), answered incorrectly again (`support`, advance). The lesson then inserted `fe4~reteach-teach`, `fe4~reteach-guided` and `fe-fresh-post-help-1~recheck`, an independent check whose prompt differs from the first.

Before review, the same pack was not served as target instruction, and an approval at a stale digest did not promote it.

Adding these two receipts changed the work order, which counts receipts in that directory: three objective rows each gained one entry. Totals are unchanged. Those three rows now differ from the attached CSV in `local_route_receipts_n`.

## 9. Retained unsupported scopes

1. **Every owned-model teaching scope.** Section 6. The only measured scope remains English US-CCSS math in the pooled 3–5 band, limited to synthetic traffic.
2. **Supports that text cannot show.** Read-aloud, visual presentation, AAC and switch input, timing and breaks are reported `unverified` on every agent turn. The lesson shell has a support-delivery ledger. tutor-svc has none, so nothing can move them to delivered.
3. **Teaching credit from agent turns.** A `teachingAct` reaches `served`. I did not connect an agent action to a prepared activity or a teach-tier call, which step 4 of the brief asks for. The act records what happened and asserts no teaching.
4. **Delayed review.** Every objective pack defines delayed review forms. No route schedules or serves them.
5. **Tutor chat and homework.** They still send `instructional-context/1` and no teaching contract.
6. **Individualized objectives.** The contract supports them. No route binds one.
7. **Kindergarten route.** `kLessons.ts` still calls the older resolver as a fallback behind the canonical context.
8. **Scorecard-authority refusals.** They are still counted as plane failures. I changed only ceiling refusals, where the reason code names the request's traffic class.
9. **Secondary courses.** The contract has a course field. Nothing populates it, and the high-school math inventory is still a draft with no official crosswalk.
10. **Locales.** English only.

## 10. What needs authorization I do not have

| Action | Needs |
|---|---|
| Run the evaluation in section 7 | An authorized ai-svc wired to model-serving-svc and a registered owned runtime, the signed binding's artifact digest, an isolated synthetic tenant, and funded GPU time |
| Decide what counts as passing | Institutionally approved thresholds, set before any held-out run |
| Score correctness, age-appropriateness, sequence and support compatibility | Independent curriculum specialists and accessibility reviewers, blind |
| Build held-out sets | A representative sample per grade and subject, with the Tutor and the Reasoner run and identified separately |
| Lift a ceiling | A new signed verdict set. For the Tutor: PII leakage at zero and curriculum grounding clean |
| Prove a learner received a lesson | Signed-in device journeys on web, iOS and Android (Devin) |
| Register the contracts and bump the contract version | The contract owner |
| Merge | A CI run on the candidate and a review of this branch |

## 11. Handoff

**Devin.** The agent open response has a `teaching` block: contract digest, exact grade, subject and its source, locale, objective, plan revision, required supports, scoring mode. Each turn decision has a `teachingAct`. A refused turn returns 409 or 503 with `code`, `retryable`, `workPreserved`, and for an undeliverable support a `recovery`. Open accepts an optional `subject` for tutors that own two. For client tests use the synthetic contracts in `packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json`. The supports listed as `unverified` are the ones a client must acknowledge, and the agent path has no route to receive that acknowledgement yet.

**Antigravity.** Objective selection is `contract.objective`: its kind, target, prerequisite and return target, with `packId`, `packVersion` and `sourceDigest` as the join to content hashes. Scoring is `contract.scoring`: scored only when the enrolled grade, the delivery grade and the objective all resolve. Evidence outputs are `teachingAct`, the receipts in `docs/adaptive-learning/fixtures/k12-7/`, and the 224-row CSV for comparison with approved fixtures.

## 12. Rollback

Every change is additive on the wire. ai-svc ignores an absent contract and keeps its previous path, labelled `legacy_loose_field`. tutor-svc sessions opened before this change get a contract on their next turn, and sessions opened after it parse on older code, which ignores the extra state field. No migration was added. Reverting the branch restores previous behaviour, including the defects in section 2.

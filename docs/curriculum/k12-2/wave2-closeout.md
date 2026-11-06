# K12-2 Wave 2 closeout

**DRAFT.** Provenance: `ai_drafted`. Human reviewer: `null`. No new graph is approved for serving.

## Result

The regenerated coverage report records **complete 2,580 of 2,604 Wave 2 universe entries at the skill layer**. The remaining 24 are the existing calculus and AP Statistics exclusion proposals. They remain unseeded, incomplete, and pending the owner’s decision. No approved-exclusion file was created or changed. Wave 1 remains **complete 1,618 of 1,618**.

This change adds **2,496 skills in 26 draft graphs**, applies permitted annotations to **105 existing records**, and rebuilds the full consumer cascade. The catalogue grows **1,957 → 4,453** and the curriculum snapshot **2,823 → 5,319**. All 26 slices received a separate adversarial content review, and all recorded blocks and notes were corrected. Those checks are independent agent reviews, not human SME approval.

The [scope audit](wave2-scope-audit.json), [source-integrity audit](wave2-source-integrity.json), [review flag register](wave2-review-flags.md), and [actual local command results](wave2-validation.json) provide the detailed accounting.

## Corrected work-order scope

The handoff’s 2,827 remainder equals the 4,445-entry universe minus Wave 1’s 1,618 entries, but it includes 199 PreK and 24 ADULT entries. The explicit authorization is K–8 for ten subjects plus grades 9–12 for all sixteen. Those slices contain **1,394 + 1,210 = 2,604 entries**. All 223 outside-grade IDs and their reasons are listed in the scope audit; none is silently treated as an approved exclusion.

The tables below report **complete X of Y universe entries** at the skill layer. A `0 of 0` cell has no universe entries pinned to that grade. Band-start placements are indexing choices, not a requirement to teach an entire high-school band in grade 9 or 11.

### Ten new subjects, K–8

| Subject | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| art | 14 of 14 | 16 of 16 | 17 of 17 | 18 of 18 | 18 of 18 | 17 of 17 | 18 of 18 | 18 of 18 | 18 of 18 | 154 of 154 |
| coding | 18 of 18 | 0 of 0 | 0 of 0 | 21 of 21 | 0 of 0 | 0 of 0 | 23 of 23 | 0 of 0 | 0 of 0 | 62 of 62 |
| engineering | 6 of 6 | 6 of 6 | 6 of 6 | 12 of 12 | 9 of 9 | 9 of 9 | 13 of 13 | 9 of 9 | 9 of 9 | 79 of 79 |
| executive-function | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 126 of 126 |
| geography | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 162 of 162 |
| life | 19 of 19 | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 | 21 of 21 | 187 of 187 |
| music | 16 of 16 | 17 of 17 | 18 of 18 | 21 of 21 | 21 of 21 | 21 of 21 | 19 of 19 | 18 of 18 | 15 of 15 | 166 of 166 |
| physical-education | 16 of 16 | 16 of 16 | 15 of 15 | 17 of 17 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 15 of 15 | 143 of 143 |
| speech | 20 of 20 | 21 of 21 | 21 of 21 | 21 of 21 | 19 of 19 | 19 of 19 | 19 of 19 | 19 of 19 | 18 of 18 | 177 of 177 |
| world-languages | 10 of 10 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 138 of 138 |

### All sixteen subjects, grades 9–12

| Subject | 9 | 10 | 11 | 12 | Total |
|---|---:|---:|---:|---:|---:|
| art | 18 of 18 | 18 of 18 | 17 of 17 | 16 of 16 | 69 of 69 |
| coding | 30 of 30 | 0 of 0 | 28 of 28 | 0 of 0 | 58 of 58 |
| engineering | 10 of 10 | 6 of 6 | 6 of 6 | 6 of 6 | 28 of 28 |
| executive-function | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 56 of 56 |
| geography | 18 of 18 | 18 of 18 | 18 of 18 | 18 of 18 | 72 of 72 |
| life | 21 of 21 | 21 of 21 | 25 of 25 | 25 of 25 | 92 of 92 |
| math | 192 of 192 | 0 of 0 | 0 of 12 | 0 of 12 | 192 of 216 |
| music | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 56 of 56 |
| physical-education | 14 of 14 | 14 of 14 | 14 of 14 | 14 of 14 | 56 of 56 |
| reading | 28 of 28 | 0 of 0 | 28 of 28 | 0 of 0 | 56 of 56 |
| science | 71 of 71 | 0 of 0 | 0 of 0 | 0 of 0 | 71 of 71 |
| social | 15 of 15 | 15 of 15 | 15 of 15 | 15 of 15 | 60 of 60 |
| social-studies | 89 of 89 | 14 of 14 | 14 of 14 | 14 of 14 | 131 of 131 |
| speech | 18 of 18 | 8 of 8 | 18 of 18 | 8 of 8 | 52 of 52 |
| world-languages | 16 of 16 | 16 of 16 | 16 of 16 | 16 of 16 | 64 of 64 |
| writing | 37 of 37 | 0 of 0 | 36 of 36 | 0 of 0 | 73 of 73 |

`social` is the universe’s SEL subject. The six existing K–8 slices remain complete; the combined K–12 skill result is 4,198 of 4,222, with the same 24 proposals outstanding.

## Deferred entries requiring an owner decision

The unchanged proposed-exclusion file supplies the reasons. Calculus is marked deferred in the subject matrix and has no CCSS calculus standards. AP Statistics is a separate College Board course marked deferred. Neither proposal is treated as accepted.

| Universe entry | Grade | Pending proposal |
|---|---:|---|
| `u.math.aivo.ap-statistics.11.compare-with-boxplots` | 11 | ap-statistics |
| `u.math.aivo.ap-statistics.11.conditional-probability` | 11 | ap-statistics |
| `u.math.aivo.ap-statistics.11.describe-distributions` | 11 | ap-statistics |
| `u.math.aivo.ap-statistics.11.design-random-samples` | 11 | ap-statistics |
| `u.math.aivo.ap-statistics.11.discrete-random-variables` | 11 | ap-statistics |
| `u.math.aivo.ap-statistics.11.fit-regression-line` | 11 | ap-statistics |
| `u.math.aivo.calculus.11.basic-derivative-rules` | 11 | calculus |
| `u.math.aivo.calculus.11.classify-discontinuities` | 11 | calculus |
| `u.math.aivo.calculus.11.derivative-as-limit` | 11 | calculus |
| `u.math.aivo.calculus.11.estimate-limits` | 11 | calculus |
| `u.math.aivo.calculus.11.product-quotient-chain` | 11 | calculus |
| `u.math.aivo.calculus.11.tangent-line-equation` | 11 | calculus |
| `u.math.aivo.ap-statistics.12.chi-square-association` | 12 | ap-statistics |
| `u.math.aivo.ap-statistics.12.construct-confidence-intervals` | 12 | ap-statistics |
| `u.math.aivo.ap-statistics.12.errors-and-power` | 12 | ap-statistics |
| `u.math.aivo.ap-statistics.12.run-significance-tests` | 12 | ap-statistics |
| `u.math.aivo.ap-statistics.12.sampling-distributions-clt` | 12 | ap-statistics |
| `u.math.aivo.ap-statistics.12.two-sample-inference` | 12 | ap-statistics |
| `u.math.aivo.calculus.12.evaluate-definite-integrals` | 12 | calculus |
| `u.math.aivo.calculus.12.first-derivative-test` | 12 | calculus |
| `u.math.aivo.calculus.12.motion-derivatives` | 12 | calculus |
| `u.math.aivo.calculus.12.riemann-sum-estimates` | 12 | calculus |
| `u.math.aivo.calculus.12.solve-optimization` | 12 | calculus |
| `u.math.aivo.calculus.12.write-antiderivatives` | 12 | calculus |

## Content and serving invariants

- All 26 new graphs remain `status: "draft"`, version `0.1.0`, with `ai_drafted` provenance and human reviewer `null`.
- The serving set is exactly the inherited 65 graphs: no addition or removal. A regression test explicitly checks all 26 Wave 2 expansions remain outside `SERVING_GRAPHS`.
- All 71 existing graphs and 1,957 existing records preserve protected semantic fields, metadata, IDs, grade placement, and order. Only `universeRefs`, `evidenceStatements`, `subDomain`, and `entryPoint` differ on 105 records.
- New raw and normalized IDs are unique against the baseline. Every new record has one to three evidence statements, sorted universe references, exact source codes or empty native references, and graph-local acyclic prerequisites.
- The three shared HS ETS remainder records retain their engineering owner sub-domains and documented secondary `engineering-in-science` references. No third full duplicate family was introduced.
- Partial matches retain narrow old evidence and a draft remainder. Code/content mismatches retain the original record unchanged and use a documented replacement. These judgments remain open to human overrule.

## Independent review and open flags

Every slice’s SME sheet records its separate content review and the corrected findings. Reviews addressed source-shaped wording, omitted parts of standards, evidence that proved planning rather than performance, arbitrary prerequisites, AAC and low-verbal access, clinical scope, factual precision, and duration/independence claims. Human reviewers and attestations remain unsigned.

The [full flag register](wave2-review-flags.md) lists **739 affected skill-table rows** with **103 `scope_conflict`**, **13 `code_match_content_mismatch`**, and **633 `sme_accuracy` occurrences**. Shared rows retain both review contexts. The [JSON index](wave2-review-flags.json) contains all 2151 flagged rows, including inherited language/proficiency decisions, consent, access adaptations, grade pins, and root rationales.

## Consumer rebuild and snapshot pin

The final build exported the catalogue without duplicate-ID warnings, then regenerated the crosswalk, all 32 manifests, Aivo-owned grounding sources, curriculum snapshot, authority golden cases, coverage matrix, fourteen lesson-probe packs, LTI activity catalogue, and K–12 coverage report. Every associated drift check passed.

The snapshot pin is derived from actual IDs: **2,823 + 2,329 new non-math IDs + 167 new HS mathematics IDs = 5,319**. The committed base snapshot and regenerated snapshot have exactly those 2,496 additions and no removals. The current CCSS import ingests eighteen K–8 sets; the seven HS source files are reference inputs, so these 167 new HS math IDs do not merge with that import. The exact assertion is updated alongside its generated data, with this arithmetic in the test comment.

## Executed validation

| Check | Actual result |
|---|---|
| Skill-graph build and tests | Passed; 14 tests |
| Universe regeneration and validator | Passed; 4,445 entries, no pending descriptors |
| Curriculum self-tests, including manifest defects | Passed; 26 tests, none skipped |
| Quality gate | Passed; 333 item stems and unchanged shrink-only baseline of 118 pre-existing findings |
| Crosswalk freshness and ratchet | Passed; 369 mapped, 227 needs review, 229 unmapped out of 825 source IDs |
| Coverage freshness and ratchet | Passed |
| Catalogue, grounding, snapshot, golden cases, coverage matrix and probe drift checks | Passed |
| Teaching-pack tests | Passed; 48 tests |
| LTI catalogue tests, after regeneration | Passed; 5 tests |
| Tutor coverage and lesson-coverage register | Passed |
| Curriculum Python tests, four required files | 72 passed; one local runtime failure described below |

The remaining local failure is the unchanged identity-resolver parity test. Its `tsx` CLI cannot create its required Unix socket in this runtime (`listen EPERM`). Automatic approval rejected running it outside the sandbox because escalations are disabled. The test, runner, dependencies, and assertion remain intact. The draft PR is needed to run this check normally in CI; a local failure is not reported as a pass.

## Human decisions and phase boundaries

- **D-24:** assign human SMEs and adjudicate each sheet’s clinical, factual, localization, sequence, and scope flags.
- **D-11:** bank-import decisions remain open.
- **Universe freeze:** the universe remains proposed; no owner approval is fabricated.
- **Calculus/AP Statistics:** the owner must accept or reject the 24 pending exclusion proposals.
- **Gate B:** a human decides whether to merge. The wave PR remains draft and is not merged by this workflow.

K12-3 item-bank authoring has not begun. The complete four-layer report still records **0 of 4,445 entries complete**, and production-qualified counts remain zero. Skill completeness does not establish assessment, lesson, or production readiness. The accepted K12-5 gap in tutor consumers that read `SEED_GRAPHS` directly is unchanged. No third-party source clearance, human review, approval, or attestation was created.


## Upstream synchronization before the wave commit

PR #383 was still unmerged at `3e377506e5b859f21324d44cb847a7477e4b296c`. Current main at `32b0c17600649506cd87619ab013cc7ffe76417b` had diverged and conflicted with it. A separate two-parent synchronization commit, `984aaa717d89f8b4e782135f9a8d9213b2e98519`, preserves both histories before the Wave 2 commit. No PR was merged. The resolution retains the union of meaningful onboarding assertions, the strict ZIP/country update contract, both CCSS fixture checks, and main’s restored learner-edit coverage. Main’s coverage-renderer newline correction was retained and its generated Markdown refreshed; the coverage ratchet and all 26 curriculum self-tests passed again. Runtime UI and fixture suites are left intact for normal CI.

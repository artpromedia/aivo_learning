# K12-7 · High-school mathematics course inventory (A7)

- **Inventory status:** `draft_pending_review`
- **Release row:** `seq.hs.math.course-spine` → **blocked** (an approved Grade 9-12 course inventory (units, objectives, entry and exit evidence, prerequisite routes) and crosswalks to local course order; then unit authoring)
- **Official source:** Common Core State Standards for Mathematics — Appendix A: Designing High School Mathematics Courses based on the Common Core State Standards
- **Retrieved from official publisher:** `false` (fixture: `LABELLED_UNRETRIEVED_SOURCE_FIXTURE`)
- **Totals:** 216 high-school math objectives (192 CCSS-HS band standards; 24 AIVO elective entries across AP Statistics & Calculus; 0 mapped draft; 192 awaiting official source retrieval)

## Official source retrieval failure record

Attempted at `2026-11-17T02:25:21Z` using `curl`. No mirror or third-party substitute was used.

| URL probed | Status | Result |
|---|---|---|
| `https://www.thecorestandards.org/Math/` | `511` | HTTP/2 511 Network Authentication Required with set-cookie pow_nc=... and retry-after: 5 (automated proof-of-work anti-bot gate; not solved per non-bypass policy) |
| `https://www.thecorestandards.org/read-the-standards/` | `511` | HTTP/2 511 Network Authentication Required with set-cookie pow_nc=... and retry-after: 5 (automated proof-of-work anti-bot gate; not solved per non-bypass policy) |
| `https://www.thecorestandards.org/assets/CCSSI_Mathematics_Appendix_A.pdf` | `301` -> https://corestandards.org/wp-content/uploads/2023/09/Math_Standards1.pdf (200) | Redirects to the main CCSS Mathematics Standards PDF (K-12 standards text), which does not contain Appendix A pathway/unit tables |
| `https://www.thecorestandards.org/wp-content/uploads/Math_Appendix_A.pdf` | `404` | HTTP/2 404 Not Found |
| `https://www.thecorestandards.org/wp-content/uploads/2023/09/CCSSI_Mathematics_Appendix_A.pdf` | `404` | HTTP/2 404 Not Found |
| `https://corestandards.org/wp-content/uploads/2023/09/Math_Appendix_A.pdf` | `404` | HTTP/2 404 Not Found |
| `https://corestandards.org/wp-content/uploads/2023/09/Mathematics_Appendix_A.pdf` | `404` | HTTP/2 404 Not Found |

## Sub-domain breakdown

| Sub-domain | Objectives |
|---|---:|
| `algebra-hs` | 34 |
| `ap-statistics` | 12 |
| `calculus` | 12 |
| `functions-hs` | 45 |
| `geometry-hs` | 45 |
| `number-quantity-hs` | 32 |
| `statistics-probability-hs` | 36 |

## Objective inventory (`draft_pending_review`)

| Universe ID | Code | Sub-domain | (+) Status | Traditional course / unit | Integrated course / unit | Split | Reference | State |
|---|---|---|---|---|---|---|---|---|
| `u.math.aivo.ap-statistics.11.compare-with-boxplots` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.11.conditional-probability` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.11.describe-distributions` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.11.design-random-samples` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.11.discrete-random-variables` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.11.fit-regression-line` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.chi-square-association` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.construct-confidence-intervals` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.errors-and-power` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.run-significance-tests` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.sampling-distributions-clt` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.ap-statistics.12.two-sample-inference` | `AIVO` | `ap-statistics` | — | AP Statistics | AP Statistics | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.basic-derivative-rules` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.classify-discontinuities` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.derivative-as-limit` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.estimate-limits` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.product-quotient-chain` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.11.tangent-line-equation` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.evaluate-definite-integrals` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.first-derivative-test` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.motion-derivatives` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.riemann-sum-estimates` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.solve-optimization` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.aivo.calculus.12.write-antiderivatives` | `AIVO` | `calculus` | — | Calculus | Calculus | — | — | `aivo_scope_units_pending_review` |
| `u.math.ccss-m.hsa-apr-a-1` | `HSA-APR.A.1` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-b-2` | `HSA-APR.B.2` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-b-3` | `HSA-APR.B.3` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-c-4` | `HSA-APR.C.4` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-c-5` | `HSA-APR.C.5` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-d-6` | `HSA-APR.D.6` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-apr-d-7` | `HSA-APR.D.7` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-ced-a-1` | `HSA-CED.A.1` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-ced-a-2` | `HSA-CED.A.2` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-ced-a-3` | `HSA-CED.A.3` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-ced-a-4` | `HSA-CED.A.4` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-a-1` | `HSA-REI.A.1` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-a-2` | `HSA-REI.A.2` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-b-3` | `HSA-REI.B.3` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-b-4` | `HSA-REI.B.4` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-b-4a` | `HSA-REI.B.4a` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-b-4b` | `HSA-REI.B.4b` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-c-5` | `HSA-REI.C.5` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-c-6` | `HSA-REI.C.6` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-c-7` | `HSA-REI.C.7` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-c-8` | `HSA-REI.C.8` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-c-9` | `HSA-REI.C.9` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-d-10` | `HSA-REI.D.10` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-d-11` | `HSA-REI.D.11` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-rei-d-12` | `HSA-REI.D.12` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-a-1` | `HSA-SSE.A.1` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-a-1a` | `HSA-SSE.A.1a` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-a-1b` | `HSA-SSE.A.1b` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-a-2` | `HSA-SSE.A.2` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-b-3` | `HSA-SSE.B.3` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-b-3a` | `HSA-SSE.B.3a` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-b-3b` | `HSA-SSE.B.3b` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-b-3c` | `HSA-SSE.B.3c` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsa-sse-b-4` | `HSA-SSE.B.4` | `algebra-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-a-1` | `HSF-BF.A.1` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-a-1a` | `HSF-BF.A.1a` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-a-1b` | `HSF-BF.A.1b` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-a-1c` | `HSF-BF.A.1c` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-a-2` | `HSF-BF.A.2` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-3` | `HSF-BF.B.3` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-4` | `HSF-BF.B.4` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-4a` | `HSF-BF.B.4a` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-4b` | `HSF-BF.B.4b` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-4c` | `HSF-BF.B.4c` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-4d` | `HSF-BF.B.4d` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-bf-b-5` | `HSF-BF.B.5` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-a-1` | `HSF-IF.A.1` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-a-2` | `HSF-IF.A.2` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-a-3` | `HSF-IF.A.3` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-b-4` | `HSF-IF.B.4` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-b-5` | `HSF-IF.B.5` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-b-6` | `HSF-IF.B.6` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7` | `HSF-IF.C.7` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7a` | `HSF-IF.C.7a` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7b` | `HSF-IF.C.7b` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7c` | `HSF-IF.C.7c` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7d` | `HSF-IF.C.7d` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-7e` | `HSF-IF.C.7e` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-8` | `HSF-IF.C.8` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-8a` | `HSF-IF.C.8a` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-8b` | `HSF-IF.C.8b` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-if-c-9` | `HSF-IF.C.9` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-1` | `HSF-LE.A.1` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-1a` | `HSF-LE.A.1a` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-1b` | `HSF-LE.A.1b` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-1c` | `HSF-LE.A.1c` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-2` | `HSF-LE.A.2` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-3` | `HSF-LE.A.3` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-a-4` | `HSF-LE.A.4` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-le-b-5` | `HSF-LE.B.5` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-a-1` | `HSF-TF.A.1` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-a-2` | `HSF-TF.A.2` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-a-3` | `HSF-TF.A.3` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-a-4` | `HSF-TF.A.4` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-b-5` | `HSF-TF.B.5` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-b-6` | `HSF-TF.B.6` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-b-7` | `HSF-TF.B.7` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-c-8` | `HSF-TF.C.8` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsf-tf-c-9` | `HSF-TF.C.9` | `functions-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-c-a-1` | `HSG-C.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-c-a-2` | `HSG-C.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-c-a-3` | `HSG-C.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-c-a-4` | `HSG-C.A.4` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-c-b-5` | `HSG-C.B.5` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-a-1` | `HSG-CO.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-a-2` | `HSG-CO.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-a-3` | `HSG-CO.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-a-4` | `HSG-CO.A.4` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-a-5` | `HSG-CO.A.5` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-b-6` | `HSG-CO.B.6` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-b-7` | `HSG-CO.B.7` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-b-8` | `HSG-CO.B.8` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-c-10` | `HSG-CO.C.10` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-c-11` | `HSG-CO.C.11` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-c-9` | `HSG-CO.C.9` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-d-12` | `HSG-CO.D.12` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-co-d-13` | `HSG-CO.D.13` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gmd-a-1` | `HSG-GMD.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gmd-a-2` | `HSG-GMD.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gmd-a-3` | `HSG-GMD.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gmd-b-4` | `HSG-GMD.B.4` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-a-1` | `HSG-GPE.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-a-2` | `HSG-GPE.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-a-3` | `HSG-GPE.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-b-4` | `HSG-GPE.B.4` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-b-5` | `HSG-GPE.B.5` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-b-6` | `HSG-GPE.B.6` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-gpe-b-7` | `HSG-GPE.B.7` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-mg-a-1` | `HSG-MG.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-mg-a-2` | `HSG-MG.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-mg-a-3` | `HSG-MG.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-a-1` | `HSG-SRT.A.1` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-a-1a` | `HSG-SRT.A.1a` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-a-1b` | `HSG-SRT.A.1b` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-a-2` | `HSG-SRT.A.2` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-a-3` | `HSG-SRT.A.3` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-b-4` | `HSG-SRT.B.4` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-b-5` | `HSG-SRT.B.5` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-c-6` | `HSG-SRT.C.6` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-c-7` | `HSG-SRT.C.7` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-c-8` | `HSG-SRT.C.8` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-d-10` | `HSG-SRT.D.10` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-d-11` | `HSG-SRT.D.11` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsg-srt-d-9` | `HSG-SRT.D.9` | `geometry-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-a-1` | `HSN-CN.A.1` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-a-2` | `HSN-CN.A.2` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-a-3` | `HSN-CN.A.3` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-b-4` | `HSN-CN.B.4` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-b-5` | `HSN-CN.B.5` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-b-6` | `HSN-CN.B.6` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-c-7` | `HSN-CN.C.7` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-c-8` | `HSN-CN.C.8` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-cn-c-9` | `HSN-CN.C.9` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-q-a-1` | `HSN-Q.A.1` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-q-a-2` | `HSN-Q.A.2` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-q-a-3` | `HSN-Q.A.3` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-rn-a-1` | `HSN-RN.A.1` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-rn-a-2` | `HSN-RN.A.2` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-rn-b-3` | `HSN-RN.B.3` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-a-1` | `HSN-VM.A.1` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-a-2` | `HSN-VM.A.2` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-a-3` | `HSN-VM.A.3` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-4` | `HSN-VM.B.4` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-4a` | `HSN-VM.B.4a` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-4b` | `HSN-VM.B.4b` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-4c` | `HSN-VM.B.4c` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-5` | `HSN-VM.B.5` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-5a` | `HSN-VM.B.5a` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-b-5b` | `HSN-VM.B.5b` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-10` | `HSN-VM.C.10` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-11` | `HSN-VM.C.11` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-12` | `HSN-VM.C.12` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-6` | `HSN-VM.C.6` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-7` | `HSN-VM.C.7` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-8` | `HSN-VM.C.8` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hsn-vm-c-9` | `HSN-VM.C.9` | `number-quantity-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-a-1` | `HSS-CP.A.1` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-a-2` | `HSS-CP.A.2` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-a-3` | `HSS-CP.A.3` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-a-4` | `HSS-CP.A.4` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-a-5` | `HSS-CP.A.5` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-b-6` | `HSS-CP.B.6` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-b-7` | `HSS-CP.B.7` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-b-8` | `HSS-CP.B.8` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-cp-b-9` | `HSS-CP.B.9` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-a-1` | `HSS-IC.A.1` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-a-2` | `HSS-IC.A.2` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-b-3` | `HSS-IC.B.3` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-b-4` | `HSS-IC.B.4` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-b-5` | `HSS-IC.B.5` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-ic-b-6` | `HSS-IC.B.6` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-a-1` | `HSS-ID.A.1` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-a-2` | `HSS-ID.A.2` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-a-3` | `HSS-ID.A.3` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-a-4` | `HSS-ID.A.4` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-b-5` | `HSS-ID.B.5` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-b-6` | `HSS-ID.B.6` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-b-6a` | `HSS-ID.B.6a` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-b-6b` | `HSS-ID.B.6b` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-b-6c` | `HSS-ID.B.6c` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-c-7` | `HSS-ID.C.7` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-c-8` | `HSS-ID.C.8` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-id-c-9` | `HSS-ID.C.9` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-a-1` | `HSS-MD.A.1` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-a-2` | `HSS-MD.A.2` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-a-3` | `HSS-MD.A.3` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-a-4` | `HSS-MD.A.4` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-b-5` | `HSS-MD.B.5` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-b-5a` | `HSS-MD.B.5a` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-b-5b` | `HSS-MD.B.5b` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-b-6` | `HSS-MD.B.6` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |
| `u.math.ccss-m.hss-md-b-7` | `HSS-MD.B.7` | `statistics-probability-hs` | — | — | — | — | — | `source_retrieval_blocked` |


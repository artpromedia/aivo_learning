# Integration Evidence & 224-Cell Reproducible Case Guide

> **Base Audit SHA**: `f5f38e83f8e7eff35950f8ea088f9ed0c96948f7`
> **Candidate Branch**: `feat/grade-curriculum-224-matrix-and-assessment`
> **Machine-Readable 224 Cases**: [`224-cell-reproducible-cases.json`](./224-cell-reproducible-cases.json)

---

## 1. What Is Reproducibly Verified Locally vs. Still Required on Real Clients/Services

Per strict epistemic honesty, local unit/contract verification inside the remote build VM is kept **strictly separate** from live deployed Web, iOS, and Android device journeys:

| Verification Surface | Status on This Branch | What Was Exercised | Remaining Requirement for Classroom-Ready Release |
| --- | --- | --- | --- |
| **Curriculum & Assessment Authoring Gate** | **Executed & Passed** | All 224 cells, 208 adjacent grade-neighbor comparisons, 4,428-objective reconciliation, anti-duplication/stem-similarity/answer-leakage detector, K-support 1,689-string classification | Qualified human educator & specialist reviews recorded against SHA-256 digests |
| **Lesson-Shell & Scored-Lesson Runtime Contracts** | **Executed & Passed** | All 6 `scored-lesson/v1` definitions, `nova-band` fixes (`ra5`, `ba2`/`ba8`, `lf4`/`lf6`/`lf8` + `courseScope`), `composeLesson`, `projectLessonForClient`, `scoreAnswer`, `selectLesson`, exposure & audio-exposure ledgers, 14 deterministic backend test vectors | Live `services/learning-svc` PostgreSQL integration run (`k12-7-science-bridge.integration.test.ts`, `scored-lessons.integration.test.ts`) in CI with Postgres |
| **Grade 7 Spark Ecosystems MS-LS2-3 Model & Rubric Contract** | **Executed & Passed** | `services/learning-svc/tests/science-ecosystems-model-rubric.test.ts` + `tsc --noEmit` + `content-review:packet --check` | Live Postgres review-gate integration test + educator/access-specialist digest sign-off |
| **Web Browser Ordinary-Route Journey (`en-US`)** | **Not Executed (`not_executed`)** | No live deployed web server + Postgres + browser session run inside this ephemeral VM | Integration owner executes Today launch → model → misconception→reteach→fresh retry → progress return on real Web client and stores signed receipts |
| **iOS Native Client Journey (`en-US`)** | **Not Executed (`not_executed`)** | Not runnable on Linux VM | iOS owner executes VoiceOver/Switch/touch journeys and stores device receipts |
| **Android Native Client Journey (`en-US`)** | **Not Executed (`not_executed`)** | Not runnable on Linux VM | Android owner executes TalkBack/keyboard/touch journeys and stores device receipts |
| **Non-`en-US` Locales (`es-US`, etc.)** | **Not Executed (`not_executed`)** | Current authored corpus is `en-US` (plus Spanish illustrative excerpts in Lingua awaiting qualified-speaker sign-off) | Qualified bilingual/target-language authoring, cultural validation, and locale-specific device receipts |
| **Real-Learner Research Outcomes** | **0 Observed** | Synthetic learner identities only | Separate post-release empirical validation; never conflated with engineering receipts or teacher calibration |

---

## 2. Structure of Each of the 224 Reproducible Integration Cases

Every single one of the **224 grade × subject cells** (`Pre-K` through `Grade 12` × 16 distinct subjects) has an entry in [`224-cell-reproducible-cases.json`](./224-cell-reproducible-cases.json) containing:
1. **`caseId`, `cellKey`, `baseAuditSha`, `candidateBranch`** — exact commit/branch provenance.
2. **`syntheticLearner`** — non-identifying fictional learner alias and context (zero real student PII or free-text disability diagnoses).
3. **`preparedObjective` & `servedContentVersion`** — exact `objectiveId`, `servingSkillId`, taught grade, course name/offering class, publishing mechanism, and `contentSha256`.
4. **`studentWorkAndResponsePaths`**:
   - Independent success turn + expected interpretation & evidence entry
   - Realistic misconception → alternative representation/prerequisite reteach → fresh unexposed retry form (`~recheck`)
   - Construct-preserving accessible equivalent path + access-barrier routing (zero misconception penalty)
   - Delayed retrieval form (minimum 7-day interval) or explicit `not_applicable` rationale for observation-only/Pre-K/private-practice pathways
5. **`siblingGradeComparison`** — linked `blindComparisonPairId` from `grade-neighbor-comparisons.json` verifying grade-level escalation.
6. **`evidenceAndProgressReturn`** — exact evidence mode, current fail-closed gate state (`draft_pending_review — practice_only`), and authorized progress view return destination.
7. **`executionMatrix`** — separate honest status fields for local contract verification, Web, iOS, Android, and locales.

---

## 3. Integration Owner Execution Protocol

To close an individual cell scope from `draft_pending_review` to verified integration receipt:
1. Confirm qualified human specialist approvals exist in `learning_content_reviews` matching the exact `contentSha256` digest.
2. Execute the case's 4 paths (`independentSuccess`, `misconceptionToReteachToFreshRetry`, `accessibleEquivalentPath`, and `delayedRetrieval` where applicable) on real Web, iOS, and Android clients against staging `services/learning-svc`.
3. Verify the stored receipt records exact `grade`, `objectiveId`, `servingSkillId`, `formId`, `contentSha256`, `supportClassification`, and `evidenceMode`, and verify that Today launch and assigned objective agree on the bound skill.
4. Keep each closed scope strictly scoped to the verified `(cell, client platform, locale, contentSha256)` tuple — one verified lesson closes one tested scope only.

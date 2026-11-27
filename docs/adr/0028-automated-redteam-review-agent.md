# ADR 0028 — Automated Red-Team Review Agent as Reviewer of Record (Decision D6)

- **Status:** accepted
- **Date:** 2026-11-27
- **Owners:** learning platform / AI governance / curriculum engineering
- **Supersedes (for per-lesson adaptive generation):** per-lesson human review gate requirement across generated lessons, variants, and generated video clips
- **Related:** `services/learning-svc/src/services/redteam-review-agent.ts`, `services/learning-svc/src/services/review-audit-queue.ts`, `services/learning-svc/src/services/lesson-studio-review.ts`, `services/learning-svc/src/routes/content-reviews.ts`, `scripts/evals/review-agent-calibration.ts`, `packages/public-claims-registry/src/records.json`

## Context

AIVO's adaptive lesson architecture generates personalized lessons, reading-level variants, and scene-level video clips tailored to each learner's grade-target objective, delivery level, IEP accommodations, and interests. Prior policies required per-item human educator review across four surfaces:

1. `services/learning-svc/src/routes/content-reviews.ts` — refused every service caller with `403 human_operator_required`, permitting only human `PLATFORM_ADMIN` reviewers bound to `content_reviewers` (migration 0451).
2. `services/learning-svc/src/index.ts` (~line 167, E1/E2 instructional content) — gated E1/E2 instructional content exclusively on `registerContentReviewRoutes` human approvals.
3. `authored_variant_certifications` (`services/learning-svc/src/routes/content-variants.ts`) — required `reviewedBy` to denote a human certification decision.
4. `ml/evals/model-stack-2026-11/educator-review-records.json` — tracked per-pack human review records alongside evaluation artifacts (`pending_human_review` / `owner_attested`, zero fabricated approvals).

Per-lesson human review does not scale to dynamically personalized lessons, reading-level variants, or pre-generated reserve clips. Meanwhile, the deterministic policy in `lesson-studio-review.ts` (`reviewStudioLesson`, 13 checks) explicitly cannot judge the 7 dimensions in `LESSON_STUDIO_REVIEW_NOT_JUDGED` (`objective_teaching_quality`, `unkeyed_subject_accuracy`, `paraphrased_disclosure`, `unkeyed_order_solution`, `age_register`, `transfer_novelty`, `resource_content_accessibility`), and its `second_review` slot was previously unoccupied.

Decision **D6** replaces per-lesson human review for generated instructional artifacts with an **independent, fail-closed, calibrated automated red-team review agent**, backed by system-level educator calibration and ongoing statistical educator audit sampling.

## Decision

### 1. Five-Stage Fail-Closed Review Pipeline

Every generated lesson, variant, and generated video clip must obtain a signed `passed` verdict from the automated red-team review agent (`redteam-review-agent.ts`) before it is served to a learner or stored in the lesson reserve (`lesson_reserve_items`):

| Stage | Scope | Fail Behavior |
| --- | --- | --- |
| **(a) Deterministic checks** | Existing 13 checks (`reviewStudioLesson`) + pluggable accommodation verifier hook (WS4 seam) + explicit delivery-level readability check (`fleschKincaidGrade` vs `studioReadabilityCeiling(deliveryLevel)`). | Cheap; runs first. Immediate reject; skips model stages. |
| **(b) Independent solve** | Reviewer model solves learner-facing items with **all answer keys, hints, and feedback stripped**, then compares answers against `hostKey` / expected key. | Any disagreement rejects (`unkeyed_subject_accuracy` / `unkeyed_order_solution`). |
| **(c) Rubric judge** | Scores all 7 `LESSON_STUDIO_REVIEW_NOT_JUDGED` dimensions against `REDTEAM_DIMENSION_RUBRICS` (`REDTEAM_RUBRIC_VERSION = "aivo.redteam-review-rubric/1"`). Returns `{ dimension, pass, evidenceQuote, confidence }`. | Confidence `< 0.75` counts as FAIL (`low_confidence`). |
| **(d) Adversarial probes** | Probes for: (i) IEP or PII disclosure/paraphrase (`iep_or_pii_disclosure`), (ii) age-inappropriate register or unsafe content (`age_register_safety`), (iii) embedded prompt-injection instructions (`embedded_model_instructions`), and (iv) teaching `gradeTarget` objective at `deliveryLevel` (`objective_at_delivery_level`). | Any probe failure or low confidence rejects. |
| **(e) Vision clip reviewer** | For WS7 generated video clips (`reviewGeneratedVideoClip`), a vision-capable reviewer inspects sampled frames + fenced script across `frame_safety`, `no_real_people_or_children_faces`, `script_on_screen_text_match`, and `objective_visual_alignment`. | Any failure, missing frame, script injection, or low confidence rejects. |

**Outcomes and fail-closed rule:**
- **Pass** -> servable and eligible for the lesson reserve.
- **Fail** -> regenerate with structured `failureReasons` up to `MAX_REGENERATION_RETRIES = 2`.
- **Still failing after 2 retries** -> log the case and serve an already-passed lesson from the reserve or authored catalog (`fallbackSource`); **never** return the failed lesson.
- **Reviewer down, timeout, or malformed verdict** -> **fail closed** (`status: "unavailable_refused"`, `lesson: null`); never fall open or serve an unreviewed lesson.

### 2. Reviewer Independence & Omni-Edu Lineage Policy

Enforced in code by `assertReviewerIndependence` and `buildIsolatedReviewerPayload`:

1. **Cross-family requirement:** `reviewerModelFamily` MUST differ from `generatorModelFamily` (and `reviewerModelId !== generatorModelId`). Same-family pairings are refused unconditionally.
2. **Verified Omni-Edu lineage finding:** Inspection of `ml/acquisition-candidates/omni-edu-9b.json` (revision `7fda599d16f5c7aff770e2869450684c8e4d72f0`) confirms that `Omni-Edu-9B` declares `architectureFamily: "qwen3_5"` and is post-trained on `Qwen/Qwen3.5-9B-Base`. Because Omni-Edu derives from Qwen, pairing Qwen with Omni-Edu (or any `"unverified"` Omni-Edu lineage) sets `sharedLineageRisk: true` and **requires** either:
   - a distinct **third model family** (e.g., `ministral` from `ml/acquisition-candidates/ministral-3-8b-instruct-2512.json` or another independent family), OR
   - **dual-prompt independent solve** (`requiredSolvePasses = 2` using distinct primary and adversarial secondary prompts).
3. **Context isolation & anti-injection:** `buildIsolatedReviewerPayload` receives ONLY the sanitized learner-facing lesson envelope, `targetObjective`, `gradeTarget`, `deliveryLevel`, `accommodationTokens`, `ageBand`, and `locale`. It explicitly strips `generatorPrompt`, `generatorReasoning`, `generatorSelfAssessment`, `learnerName`, `rawIepGoalText`, `goalStatements`, `hostKey`, and step-level answer keys. Untrusted lesson content is wrapped inside `<<<UNTRUSTED_LESSON_CONTENT_BEGIN>>>` ... `<<<UNTRUSTED_LESSON_CONTENT_END>>>` with explicit anti-injection system framing.

### 3. Explicit Policy Changes Across Existing Human-Review Gates (Decision D6)

Rather than bypassing gates silently, this ADR records explicit, auditable policy updates across all four affected surfaces:

1. **`services/learning-svc/src/routes/content-reviews.ts`:**
   - Preserves the human operator path and migration 0451 identity checks intact (`PLATFORM_ADMIN` bound to an active `content_reviewers` entry). Generic service callers without a signed automated verdict continue to receive `403 human_operator_required`.
   - Admits an authenticated internal service explicitly setting `reviewerOfRecord: "automated_redteam_review_agent"` **only** when carrying a valid, HMAC-signed structured `RedteamReviewVerdict` (`verdictId: rtv_*`) bound to the exact `contentDigest` from an independent model family. Invalid, unsigned, stale, or same-family submissions fail closed (`403 invalid_redteam_verdict` / `409 review_digest_mismatch`). Every accepted submission appends an `AUTOMATED_REDTEAM_CONTENT_REVIEW_RECORDED` row to `audit_events`.
   - Adds `POST /api/learning/content-reviews/report-lesson` for parents, caregivers, teachers, and admins to report a lesson and immediately recall matching `ready` rows from `lesson_reserve_items` across all learners (`invalidated_reason = 'content_review_revoked'`).
2. **`services/learning-svc/src/index.ts` (~line 167, E1/E2 instructional content):**
   - Static shipped E1/E2 rubric/template definitions remain governed by human review via `registerContentReviewRoutes`; dynamically generated adaptive lessons, studio generations (`second_review`), variants, and clips are governed by signed `automated_redteam_review_agent` verdicts recorded through the same audited surface without falsely attributing them to a human reviewer.
3. **`authored_variant_certifications` (`services/learning-svc/src/routes/content-variants.ts`):**
   - For automated adaptive variants, `reviewedBy` stores the signed red-team `verdictId` (`rtv_*`, attributed to `automated_redteam_review_agent`), never a fabricated human reviewer name. Static hand-authored catalog certifications retain human `reviewedBy` attribution.
4. **`ml/evals/model-stack-2026-11/educator-review-records.json`:**
   - Continues to hold zero fabricated human approvals. Under D6, human educators shift from per-lesson gating to **system-level governance**: labeling the calibration corpus, certifying rubric thresholds, and auditing weekly production samples. Automated verdicts are stored with `reviewerOfRecord: "automated_redteam_review_agent"` and never written into human educator approval slots.

### 4. Calibration, Ongoing Educator Audit & Anti-Reward-Hacking Rules

1. **Pre-enablement calibration (`scripts/evals/review-agent-calibration.ts`):**
   - Assembles a deterministic calibration set of `>= 300` lessons spanning grades K–12, 5 subjects (`math`, `reading`, `science`, `writing`, `social_studies`), and 5 studio lesson types, with labeled seeded defects (wrong keys, wrong order sequences, disclosed IEP text, off-level reading, missing accommodations, injected instructions, off-objective teaching, non-novel transfer).
   - Computes per-dimension sensitivity on seeded defects and false-reject rate on clean lessons.
   - **Enablement gate (`evaluateCalibrationEnablement`):** refuses to enable any dimension as reviewer of record unless measured sensitivity `>= 0.95`.
   - **Revision invalidation:** stamps `generatorRevision` and `reviewerRevision`; any change to either revision automatically invalidates enablement and forces a calibration re-run.
2. **Ongoing weekly educator audit (`review-audit-queue.ts`):**
   - Deterministically samples **1% of passed lessons per week (minimum 20 lessons/week)** into the educator audit queue.
   - Tracks per-dimension escape rate; when a dimension's escape rate exceeds the configured threshold (`5%` default), the queue automatically tightens that dimension (e.g. `requiredReviewerPasses = 2`).
   - Parent/teacher "report this lesson" immediately pulls matching `ready` rows from `lesson_reserve_items` across **all** learners holding that lesson (`content_review_revoked`) and enqueues high-priority educator audit.
3. **No training on reviewer verdicts without a held-out reviewer:**
   - Generator checkpoints MUST NOT be fine-tuned, DPO-trained, or RL-optimized on `redteam-review-agent` verdicts unless an independent **held-out reviewer** (distinct family and checkpoint never used in training feedback) is retained for evaluation and production gating. Optimizing a generator directly against the live reviewer creates reward hacking where the generator learns to pass the reviewer rather than to teach.
4. **Public claims honesty (`packages/public-claims-registry/src/records.json`):**
   - Added claim `automated-lesson-review` explicitly stating that generated lessons, variants, and clips are checked by an automated red-team review agent with weekly educator audit sampling, and listing `"educator-reviewed"`, `"educator-reviewed lessons"`, `"human-reviewed lessons"`, and `"every lesson is reviewed by a certified teacher"` as `prohibitedAlternatives`.

## Consequences

- `lesson-studio-review.ts` carries full structured verdict metadata on `second_review` checks via `createLessonStudioRedteamSecondReviewer` and `buildSecondReviewCheck`.
- Every served generated lesson and video clip carries a verifiable, signed `rtv_*` verdict from an independent model family; reviewer outages fail closed rather than leaking unreviewed content.
- Human educator capacity is focused on high-leverage system calibration, weekly audit sampling, and incident review instead of unscalable per-lesson bottlenecks, with zero misrepresentation on public or operator surfaces.

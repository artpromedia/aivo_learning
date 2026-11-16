# Adaptive learning release evidence packet

Candidate `4b2500e6c96e2608a5b4f586db4e49ed97e23ab3` · integration base `d4c36e9e94054ec3c614f195da79e800829a0281` · generated 2026-11-16T19:35:37.495Z

Evidence record for the adaptive learning release scope. It is not a production GO: the P11 production certificate is the only artifact that can claim one. It cannot report a qualified row without certificate journey evidence for this exact candidate.

Seal: sha256 `4a5617b898c7d9ed01c00e0ec6bbf950cb0c14972416b4db686d245e25402a90` (hash-only: tamper-evident and traceable to the candidate; not proof of who produced it).

## 1. Identity

- Build: not_built — no release manifest exists for this candidate: image and ops-image digests are produced by the Build & Publish workflow and are bound by the production certificate, not by this packet
- Deployment: not_deployed — this packet was assembled from a checkout; it records no rollout and no environment digest
- Gates: 57 passed, 0 failed, 0 not run, 0 not selected; ran on local for this exact candidate
- Seed packs: 149; draft supplements pending review: 20 (102 activities)
- Banks: placement v1 12 items, v2 321 items; v3 reviewed (owner-attested:2026-11-06), accepted for import: 0

## 2. Coverage

| Count | Value |
|---|---|
| Pre-K–12 objectives | 4428 |
| Structural curriculum coverage | 698 / 4428 |
| Reviewed planner coverage | 683 / 4428 |
| Executed qualifying journeys | 0 |
| Remaining objectives | 3745 |

Against the base: reviewed planner coverage 649 → 683; structural 664 → 698; 34 newly complete, 0 regressed.

| Sequence row | Status | Reviewed loops | Next requirement |
|---|---|---|---|
| `seq.prek.observation.adult-recorded` | authored | 206/206 | declare a practice or entry-check mode with repository evidence on this route |
| `seq.prek.play-lessons.tutor-agent` | authored | 206/206 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.k.kindergarten-lessons.k-route` | authored | 341/341 | execute this route's suites against a real database or real services with a per-suite record (for a tutor-svc route: add the service to the database certification) |
| `seq.k.coding.csta-1a` | authored | 18/18 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.k.social-studies.c3-k2` | authored | 80/80 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g1-2.math.numeracy-ladder` | authored | 7/7 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g1-2.math.measurement-geometry` | authored | 4/4 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g1-2.reading.first-unit` | authored | 7/7 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g1-2.reading.foundations` | authored | 7/7 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g1-2.writing.first-units` | authored | 6/6 | enable the route in the committed production configuration through its own certification, or name a route that is on |
| `seq.g3-5.math.ccss` | mapped | 15/114 | author and review the missing objective loops |
| `seq.g6-8.science.grade7-with-grade5-prerequisite` | blocked | 0/71 | no grade 6-8 science objective has a reviewed, planner-bound loop; the only science entry check (EC-SCI-CELLS@v1) is draft_pending_review; no reviewed Grade 5 → Grade 7 prerequisite edge with reviewed prerequisite content exists; Discovery v1 produces no science estimate |
| `seq.hs.math.course-spine` | blocked | 6/216 | an approved Grade 9-12 course inventory (units, objectives, entry and exit evidence, prerequisite routes) and crosswalks to local course order; then unit authoring |

Qualified rows: 0.

## 3. Traces

| Receipt | Evidence class | Recorded at | Clean tree | Runtime code changed since |
|---|---|---|---|---|
| `docs/adaptive-learning/fixtures/k12-7/case1-case2-cells-concept-draft-pathways.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case1-same-objective-different-evidence.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case2-grade7-science-exact-case-unavailable.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case2-grade7-science-reviewed-bridge-and-return.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case2-tutor-bridge-unavailable-refused.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case2-tutor-grade7-science-exact-case-unavailable.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case2-tutor-reviewed-science-bridge-and-return.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case3a-strong-evidence-advances.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case3b-failed-check-reteach.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case3b-fresh-form-draft-concept.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case3c-stale-mastery-retention.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case4-prek-observation-ladder.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-exact-objective-k-middle-hs.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-incomplete-objective.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-anchored-band-objectives-service-assigned.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-gap-anchored-grade1-objective.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-lessons-reach-per-tutor.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-lessons-rotation-full-cycle.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-lessons-rotation-two-sessions.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case5-k-lessons-service-assigned-objective.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case6-assignment-revision-recovery.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case6-pause-resume-content-version.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case6-permission-change-recovery.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case6-stale-retry-cannot-overwrite.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-draft-concept-denied.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-evidence-scope-bridge.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-evidence-scope-target.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-evidence-scope-unbound-bridge-only.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-evidence-scope-unbound-validated.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-hub-serve-authority-withdrawn.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-hub-serve-governed-placement.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/case7-required-support-unavailable.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/cross-path-shared-objective-side-by-side.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/observation-teacher-assigned-objective-not-steering.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |
| `docs/adaptive-learning/fixtures/k12-7/production-gate-agent-session-open.receipt.json` | ci-local-synthetic | `e90d07066` | yes | no |

Receipts are functional assertions from synthetic data on the machine that produced them. They are not learner outcomes. A receipt recorded at an earlier commit speaks for this candidate only if no runtime code (services, packages, apps) changed in between and it was recorded on a clean tree; both are read from git and the receipt, not asserted.

Device and accessibility: not_executed — no device, simulator, screen-reader, switch or AAC run exists for this candidate; the lesson coverage register records every platform journey as NOT_EXECUTED.

## 4. Operations

Runbook: `docs/release/k12-7-rollout-and-rollback.md`. Data changes: no schema migration is added by this candidate; content packs ship in code and are reverted by reverting the commit

| Row | Status | Owner | Open requirements |
|---|---|---|---|
| `seq.prek.observation.adult-recorded` | authored | early-childhood curriculum owner with the assessment owner (observation protocols) | 3 |
| `seq.prek.play-lessons.tutor-agent` | authored | early-childhood curriculum owner with the assessment owner (observation protocols) | 4 |
| `seq.k.kindergarten-lessons.k-route` | authored | kindergarten curriculum owners (per subject) with the tutor-svc K lessons owner | 4 |
| `seq.k.coding.csta-1a` | authored | curriculum-coding (subject specialist) with pixel renderer owner | 8 |
| `seq.k.social-studies.c3-k2` | authored | curriculum-social-studies (subject specialist) with chrono renderer owner | 6 |
| `seq.g1-2.math.numeracy-ladder` | authored | curriculum-math (subject specialist) with nova renderer owner | 4 |
| `seq.g1-2.math.measurement-geometry` | authored | curriculum-math (subject specialist) with nova renderer owner | 4 |
| `seq.g1-2.reading.first-unit` | authored | curriculum-reading (subject specialist) with sage renderer owner | 4 |
| `seq.g1-2.reading.foundations` | authored | curriculum-reading (subject specialist) with sage renderer owner | 4 |
| `seq.g1-2.writing.first-units` | authored | curriculum-writing (subject specialist) with sage renderer owner | 4 |
| `seq.g3-5.math.ccss` | mapped | curriculum-math (subject specialist) with nova renderer owner | 6 |
| `seq.g6-8.science.grade7-with-grade5-prerequisite` | blocked | curriculum-science (subject specialist) with spark renderer owner | 8 |
| `seq.hs.math.course-spine` | blocked | curriculum-math (high-school course owner) | 7 |

## 5. Claims

| Claim | State | Decision |
|---|---|---|
| `audience-k12` | advertised | hold: advertised over scope that is not qualified — narrow the copy and withdraw the claim, or qualify every row it names |
| `subject-count-16` | advertised | hold: advertised over scope that is not qualified — narrow the copy and withdraw the claim, or qualify every row it names |
| `functioning-levels` | withdrawn | withdrawn |
| `curriculum-you-lead` | withdrawn | withdrawn |
| `assistive-technology-tested-combos` | advertised | hold: advertised over scope that is not qualified — narrow the copy and withdraw the claim, or qualify every row it names |
| `audience-neurodivergent` | advertised | hold: advertised over scope that is not qualified — narrow the copy and withdraw the claim, or qualify every row it names |

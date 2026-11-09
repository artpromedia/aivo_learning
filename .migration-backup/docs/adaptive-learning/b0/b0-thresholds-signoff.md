# Thresholds for owner sign-off (B0)

Verified against `main` at `7714c218`. Every value below changes what the loop does for a learner, and none has a recorded approval. Mark each row **approve**, **change to …** or **retire**.

Section A is the only set formally marked `pending_owner_approval` in code. Sections B and C have no approval record. Section D is the new controller policy proposed in `loop-contract.md` §5.

## A. `PROGRESSION_POLICY`, status `pending_owner_approval`

`packages/pedagogy/src/adaptive/progression-policy.ts:66-85`. Required approvers in code: `educational_measurement_owner` and `product_owner`. The fade values are mirrored in `services/brain-svc/src/brain_svc/services/inbox.py:95-98`; any change must update both.

| Name | Value | Line | Controls | Decision |
|---|---|---|---|---|
| fadeMinCorrectRatio | 0.8 | :68 | Unaided-correct share a session needs to count toward fading a scaffold rung | |
| fadeMinQualifyingSessions | 2 | :69 | Qualifying sessions in a row to fade one rung | |
| fadeMinItemsPerSession | 4 | :70 | Minimum graded items for a session to qualify | |
| fadeMinItemsAcrossStreak | 8 | :71 | Minimum items across the streak | |
| masteryScoreThreshold | 70 | :72 | Score for a "mastered" observation | |
| masteryMinObservations | 2 | :73 | Sessions before a skill counts as mastered | |
| regressionScoreThreshold | 60 | :74 | Score that counts as a credible regression | |
| masteryFreshnessDays | 45 | :75 | Age after which mastery needs a retention check | |
| retentionCheckAfterDays | 7 | :76 | Delay before a retention check | |
| estimateModerateMinIndependentItems | 10 | :77 | Adult-facing "moderate confidence" tier | |
| estimateConfidentMinIndependentItems | 20 | :78 | Adult-facing "confident" tier | |

## B. Explicitly marked "NOT approved" in comments

| Name | Value | Location | Controls | Decision |
|---|---|---|---|---|
| PREREQUISITE_WALK_POLICY | maxDepth 6, maxNodesVisited 40, maxInLessonBridge 2, maxProbesTotal 8, maxSessionsBeforeAdultReview 6 | `packages/pedagogy/src/adaptive/prerequisite-walk.ts:96-103` | How far the skill walk drills down, and when an adult is asked to review | |
| Science entry check (EC-SCI-CELLS) | 2 items per construct; all correct = met; any incorrect = gap | `services/learning-svc/src/services/entry-check/science-cells.ts:16-20` | Science entry check | |

## C. No approval record

| Name | Value | Location | Controls | Decision |
|---|---|---|---|---|
| ADAPTIVE_ACTION_LIMITS | re-teach per item 3, per session 8, misses before re-teach 2 | `packages/pedagogy/src/adaptive/adaptive-action-policy.ts:110-114` | In-lesson re-teach bounds | |
| Mastery fold rate / max nudge | EWMA 0.25 / ±0.1 | `inbox.py:100,102`; `services/recommendation-svc/src/services/apply-persistence.ts:239` | How fast brain mastery moves; largest approved mastery nudge | |
| Raise delivery level | ≥ 3 skills, score ≥ 0.65, confidence ≥ 0.6 | `services/recommendation-svc/src/services/progression-candidates.ts:61-63` | When "raise delivery level" is proposed | |
| Stretch | score ≥ 0.85 (effectively 0.9, because `stretching` starts at 0.9) | `progression-candidates.ts:73`; `packages/scoring/src/mastery.ts:22-28` | When "one grade ahead" is proposed | |
| Re-baseline by age | 90 days | `packages/scoring/src/evidence-sufficiency.ts:46`; `progression-candidates.ts:79` | When a re-baseline is proposed | |
| Re-baseline by level shift / stall | 5 skills / 10 signals / mean change < 0.05 | `progression-candidates.ts:80-82` | Same; practically unreachable because it needs that many movements in one lesson batch | |
| Evidence sufficiency gate | ≥ 2 signals, or one baseline signal with \|v\| ≥ 0.7, or one monitor finding | `services/recommendation-svc/src/services/recommendation-policy.ts:73-86` | Whether any suggestion is generated | |
| Sufficiency labels | strong ≥ 4 (or baseline + 2), adequate ≥ 3, minimal ≥ 2 | `progression-candidates.ts:45-56` | Label shown to adults | |
| Confidence scoring | prior 0.5, prior weight 2, cap 0.95, default strength 0.6 | `services/recommendation-svc/src/services/candidate-scoring.ts:163-167` | Suggestion confidence and ranking | |
| Static rule cut-offs | scratchpad ≥ 0.7 / no-scratchpad ≤ 0.4; geometry lift ≥ 0.2; frustration ≥ 2; erasers ≥ 2; long-text abandon ≥ 0.4; baseline mastery ≥ 0.7; regression ≥ 0.15 | `services/recommendation-svc/src/services/recommendation-generator.ts:69-72,88,104-105,119,142-144` | Support and mastery suggestion triggers | |
| Problem-session emitter | scratchpad success ≥ 0.7; frustration events ≥ 2; erasers ≥ 5; hints ≥ 3 | `services/problem-session-svc/src/services/recommendation-signal-emitter.ts:79,88,97,105` | Signal emission (path currently dead) | |
| Monitor thresholds | minObservations 5, minSessions 3, minRelDrop 0.15, mastery 0.8, plateau movement 0.03, volatility sd 0.18, stale 21 days, re-baseline 90 days, barrier dominance 0.4 (overridable by `AIVO_MONITOR_THRESHOLDS`) | `services/recommendation-svc/src/services/monitor-rules.ts:56-66` | Main Brain findings | |
| Monitor window and gap rule | 45-day window; gap = ≥ 2 gap rows and p < 0.5; hourly sweep of 200 learners | `services/recommendation-svc/src/services/main-brain-monitor.ts:137,222,646,655` | Finding inputs and coverage | |
| Care-team corroboration | 14-day window, 50 observations per learner; weights therapist 0.9, teacher 0.8, parent 0.7, caregiver 0.6 | `services/recommendation-svc/src/services/observation-consumer.ts:65-66`; `observation-signal-transformer.ts:46-51` | Care-team-derived suggestions | |
| Signal age and clock skew | 45 days / 5 minutes | `services/recommendation-svc/src/routes/candidates.ts:81-83` | Rejects stale or future signals | |
| "Not now" suppression / tutor proposal cooldown | 14 days / 14 days | `services/recommendation-svc/src/services/types.ts:146`; `services/recommendation-svc/src/routes/propose.ts:52` | When a declined suggestion can return | |
| Mastery outcome cut-offs | ≥ 0.8 mastered; < 0.4 with voice fallback = access barrier; < 0.4 on a bridge = prerequisite gap; evidence confidence 0.4 + 0.1·n | `services/learning-svc/src/services/adaptive-lesson-planner.ts:1084-1090,1151` | Outcome classification fed to the monitor | |
| Mastery level bands | 0.15 / 0.4 / 0.65 / 0.9 | `packages/scoring/src/mastery.ts:22-28` | on_grade / stretching gates for upward suggestions | |
| Content variant tolerance | +1.5 Flesch-Kincaid grades | `services/learning-svc/src/services/content-variant-gate.ts:28` | When the default lesson is close enough for a below-grade reader | |

## D. New parameters proposed in B0

From `loop-contract.md` §5 and §6.3.

| Name | Proposed | Decision |
|---|---|---|
| Controller target band (independent success) | 0.70 to 0.85 | |
| Controller window / minimum evidence | 6 / 4 counted responses | |
| Minimum items between moves | 3 | |
| Moves per session | 4, at most 2 up | |
| Hysteresis | No reversal within 4 counted responses | |
| Cross-session band up / down | > 0.85 / < 0.55 over the last 3 sessions with ≥ 8 counted responses each | |
| Band cooldown | 2 sessions | |
| Suggestion expiry | 30 days | |
| Undo window | 14 days | |
| Reminder | Day 7 | |

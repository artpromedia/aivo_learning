# Learner app

Signed in by PIN (fail-closed — see `03-auth-and-security.md`). Four labelled
tabs: **Home, Stages, Homework, Calm**. Calm is a tab, not a menu item, because
regulation must be one tap away.

| Surface | Screen | Reads / writes |
| --- | --- | --- |
| Home | `LearnerHome` | `getLearner`, `listLessonRuns` |
| Tutor catalog | `Tutors` | `listTutorsForLearner`, `getLearnerUsage`, `requestParentUpgrade` |
| Lesson | `TutorStage` | `listTutorsForLearner` + the shared `@aivo/lesson-shell` |
| Homework Helper | `Homework` | `listHomework`, `uploadHomework`, `startLessonSession`, `getLearnerEngagement`, `listLessonRuns` |
| Quizzes | `Quizzes` | `listQuizzesForLearner`, `getQuizForTaking`, `submitQuiz` |
| Rewards | `Rewards` / `Badges` / `Play` | `getEngagementState`, `getLearnerRewards`, `listQuestWorlds`, `listChallenges`, `getLeaderboard`, `listShopItems`, `purchaseShopItem` |
| Calm Space | `Calm` | `logBreak` |
| Scratch pad / surfaces | `LearnerSurfaces`, `LearnerWork` | `createScratchPadSession`, `autosaveScratchPad`, `submitScratchPad`, `captureSurface`, `getScratchPadHistory` |
| Supports | `SpecialNeeds` | `getSpecialNeeds`, `getSlpDetail`, `recordSpecialNeeds` |
| Completion | `Complete` | `awardXp` |

## Lessons and evidence

`TutorStage` drives the shared lesson shell, so the mobile path produces the
same canonical evidence as the web structured lesson: the adaptive planner,
mastery evidence, scaffold fading, explainability and recommendation signals
are not bypassed. **Scoring stays server-side** — the device never decides
whether an answer is correct.

A completion whose durable write fails is queued in the idempotent outbox
(keyed on `sessionId`), so an app kill cannot lose it. Prepared lessons are put
in the lesson cache — groundwork for offline resume, not a claim of offline
play.

## Rewards

XP, streaks, badges and milestones come from `getEngagementState` /
`getLearnerRewards` and are awarded by `awardXp` server-side. Nothing is
awarded locally.

## Accessibility

Every learner surface honours the learner's approved profile: text size,
reading demand, choice count, response mode (tap / voice / text / AAC), motion,
audio, break policy and switch scanning. See `06-accessibility.md`.

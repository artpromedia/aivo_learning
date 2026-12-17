# Antigravity: the learner home, a Subjects Learn page, no tutors outside homework help

Read `design-sweep/RULES.md` first; every rule there holds. Branch `antigravity/611-sweep-learner`.
Web and mobile both.

The owner saw these in production and said: "the learner is not supposed to see any of this", "we have
switched to subject instead of tutors and this shouldnt be showing up", and "the learn landing page
shouldnt be this at all". Learning is organised by subject, and the Cloud Coach is the only
character (DECISIONS.md D12). `design-sweep/learner-glitches.md` has the findings (sections D, E, F
and G) and the prompts. Start with its "Shared rules for every prompt" paragraph above P1.

**Do, in this order:**

1. **P4**, the learner home, all of it, including `apps/web/src/server/services/adaptive-plan/composer.ts`:
   Discovery titles become message keys, and the learner gets no plan-degraded or adult-review
   wording. Also the flag stability in `useLearnerStageFlag` and the reason logging.
2. **P6**, tutor names and art leave learner surfaces outside homework help, with the guard test.
   Use subject names and the Cloud Coach (`apps/web/public/assets/cloud-coach.png`).
3. **P5**, the Subjects Learn page, client only, behind `AIVO_FEATURE_LEARNER_SUBJECTS_V1`.
   - Add the flag to `@aivo/feature-flags` and `infra/k8s/web/base/feature-flags-configmap.yaml`,
     default `"false"`, with no overlay line; the lead adds staging and production lines with the
     owner.
   - With the flag on, `/learner/stages` and mobile `Tutors.tsx` show subject, then topic area, then
     skill. Fix the leaks on the current page either way: the CORE/EXPANSION tiers, the readiness
     card repeated under every tutor, and the duplicate "Math lesson" cards.
4. **P7**, only for `/learner/portfolio`, `/learner/downloads` and the legacy home. The lead does
   projects, the project workspace and voice.

**Your files:** `components/learner/today/*`, `components/learner/stage/*`, `StagesClient.tsx`,
`adaptive-plan/composer.ts`, `hooks/useLearnerStageFlag.ts`, `lib/api/learner-stage.ts`,
`server/services/learner-stage-config.ts` (logging only), the portfolio and downloads pages and
their mobile counterparts, mobile `Tutors.tsx` and the mobile home and stage screens. Message keys
go only under `learner.today`, `learner.stages`, `learner.subjects` and `learner.portfolio`. Not
`components/learning-experience/*` or the voice pages (the lead's).

Update e2e and Maestro flows that open a tutor, and list each one you changed in your report.

export const meta = {
  name: 'verify-onboarding-invites-baseline',
  description: 'Verify parent onboarding, invitations, assessments and baseline assessments work without error on the release candidate: trace, test, challenge, hosted evidence, browser journeys',
  phases: [
    { title: 'Trace and test', detail: 'one verifier per journey area traces every step and runs its tests', model: 'opus' },
    { title: 'Challenge', detail: 'an independent reviewer per area tries to refute "works without error"', model: 'opus' },
    { title: 'Hosted evidence', detail: 'what the hosted runs on the candidate actually executed and reported', model: 'opus' },
    { title: 'Browser journeys', detail: 'the repository journeys in a real browser against real local services', model: 'opus' },
    { title: 'Report', detail: 'one consolidated, checked report', model: 'opus' },
  ],
}

const SP = '/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad'
const REPO = '/home/user/AIVO-LEARNING-ENTERPRISE-READY'
const OUT = `${SP}/journey-check`

const COMMON = `
You are verifying the AIVO learning platform (pnpm + Turborepo monorepo: Next.js 15 web app in apps/web, React Native app in apps/mobile, Fastify services in services/*, shared packages in packages/*, ai-svc in Python).

The product owner asked, verbatim: "check to ensure that parent onboarding-invitations-assessments and baseline assessments have been fixed without any error".
The release candidate is main commit f4b777749 (checked out at ${REPO}). It is being deployed to staging now and is the candidate for production. The owner wants to know, with proof, whether these journeys work end to end without error on this commit: (1) parent onboarding (sign-up or sign-in, consent, adding a learner with date of birth and grade, learner PIN, the onboarding context the parent app reads), (2) invitations (a parent inviting a co-parent, caregiver or care-team member; teacher or collaborator invitations; accepting, revoking, expiry, the invitation emails), (3) assessments as the parent meets them after onboarding, and (4) the learner's baseline assessment (Discovery / baseline run: start, chapters, completion, deferral, what it unlocks, the baseline_required gate on lessons, the parent view of the result).

Rules:
- This is verification. Do NOT change, stage or commit any tracked file in ${REPO}. Do not run pnpm install, a full turbo build, docker, or anything that pushes or calls an outside service. You may run tests and read-only commands. Test and build outputs that are git-ignored are fine. Write your own notes and scripts only under ${OUT}/ (mkdir -p first).
- Other agents are running tests in the same checkout at the same time. Run specific test files or one package's suite at a time, never the whole repository. Do not kill processes you did not start. If a command hangs for more than ten minutes, stop it and say so.
- PostgreSQL 16 is local on port 5432 (if it is down: pg_ctlcluster 16 main start; superuser access is "su postgres -c psql"). Many service suites create their own scratch databases; read the package's test setup before running.
- The machine has 4 CPUs, 16 GB of memory and about 6 GB of free disk. Do not start more than one Next.js build or dev server. Delete large outputs you create under ${OUT} when you are done.
- Report only what you observed. For every step say what proves it: a test (file and test name) that you ran and saw pass on this commit, a hosted run, or nothing. "I read the code and it looks right" is weaker evidence than a passing test and must be labelled as reading only. If you could not run something, say so and why.
- A defect is real only with a concrete failing input: the request or user action, what happens, what should happen, and the file and line. Include error paths a real parent would hit (expired or reused invitation, wrong date of birth, a learner under or over the grade bounds, network failure between the web BFF and the service, a second tab, resuming after closing the app), on web and on native.
- Writing: plain, precise English, concrete details, no filler, no hype, no em dashes.
`

const AREAS = [
  {
    key: 'onboarding',
    title: 'Parent onboarding',
    brief: `Your area: PARENT ONBOARDING, web and native. Trace the whole path a new parent takes: account creation or sign-in (identity-svc, Clerk where used, OTP), consent, creating the household, adding a learner with date of birth and grade (see e2e/tests/onboarding-dob-grade.e2e.spec.ts, e2e/tests/ui/onboarding-dob-grade.ui.spec.ts, e2e/tests/family-golden-journey.e2e.spec.ts), grade placement, the learner PIN and parent-to-learner handoff (e2e/tests/parent-pin-handoff.spec.ts), the parent BFF reads (apps/web/src/app/api/parent/onboarding-context, apps/web/src/app/api/parent/learners), family-svc and identity-svc routes behind them, and the same screens in apps/mobile. Run the unit and integration tests that cover each step (web: the parent onboarding components and BFF route tests; family-svc and identity-svc: the onboarding, learner-creation and consent suites; mobile: the jest suites for the onboarding screens). Use "git log --oneline dda9a65be8272056d264552b81fb0a70b50d6080..f4b777749 -- <paths>" to list what changed in this area since the audit pin and check that each change has a test and that the test passes.`,
  },
  {
    key: 'invitations',
    title: 'Invitations',
    brief: `Your area: INVITATIONS, web and native. Trace every invitation a parent can send or receive: co-parent, caregiver and care-team invitations (family-svc, identity-svc), collaboration and teacher invitations, team seats (e2e/tests/team-seats.spec.ts), the invitation emails (comms-svc templates and queue), the acceptance pages and deep links on web and native (e2e/tests/staging/invitation-collaboration-acceptance.spec.ts, e2e/tests/staging/invitation-identity-acceptance.spec.ts, apps/mobile/.maestro/flows/care-team-invitation-access.yaml, collaboration-invitation-acceptance.yaml), revocation (repeat and concurrent revokes were fixed in commits b93baedf9 and 32938196f; the web invitation lease in e7a22e63a), expiry, reuse of an accepted link, acceptance by a different signed-in account, and what the invited person can then see. Run the suites that cover each step in identity-svc, family-svc, comms-svc, apps/web and apps/mobile. Use "git log --oneline dda9a65be8272056d264552b81fb0a70b50d6080..f4b777749 -- <paths>" to list what changed here since the audit pin and check each change has a passing test.`,
  },
  {
    key: 'assessment',
    title: 'Assessments and the baseline',
    brief: `Your area: ASSESSMENTS AND THE BASELINE, web and native. Trace what happens after a learner exists: how the parent is led to the baseline (Discovery) assessment, who may start and answer it (baseline-run-authority, baseline-access-modes), the run itself in assessment-svc and learning-svc (start, chapters, items, adaptive selection, completion, deferral, resume after closing, a second device), what completion writes (brain, plan, mastery seeds), the baseline_required gate on lessons including kindergarten (services/tutor-svc/src/routes/kLessons.ts, services/learning-svc/src/routes/lesson-shell.ts), the parent's view of the result and any other assessment the parent or learner meets right after onboarding (quizzes, placement). Specs to read and where possible run: e2e/tests/baseline-readiness.e2e.spec.ts (pnpm e2e:baseline-readiness is its runner; read e2e/baseline-readiness/scripts/run.sh before deciding whether it can run here), e2e/tests/discovery-ui, apps/mobile/.maestro/flows/baseline-handoff.yaml. Run the assessment-svc, learning-svc (baseline, discovery and readiness tests), brain-svc and web and mobile suites that cover each step. Use "git log --oneline dda9a65be8272056d264552b81fb0a70b50d6080..f4b777749 -- <paths>" to list what changed here since the audit pin and check each change has a passing test.`,
  },
]

const STEP = { type: 'object', properties: { step: { type: 'string' }, surface: { type: 'string', description: 'web, native, service name' }, proof: { type: 'string', description: 'test file and name run and passed here, hosted run, or "reading only" or "none"' }, status: { type: 'string', enum: ['proven', 'reading-only', 'unproven', 'failing'] } }, required: ['step', 'surface', 'proof', 'status'] }
const DEFECT = { type: 'object', properties: { title: { type: 'string' }, severity: { type: 'string', enum: ['blocks-journey', 'wrong-result', 'degraded', 'cosmetic'] }, surface: { type: 'string' }, trigger: { type: 'string' }, actual: { type: 'string' }, expected: { type: 'string' }, where: { type: 'string', description: 'file:line' }, evidence: { type: 'string' } }, required: ['title', 'severity', 'trigger', 'actual', 'expected', 'where', 'evidence'] }
const AREA_SCHEMA = {
  type: 'object',
  properties: {
    notesPath: { type: 'string' },
    verdict: { type: 'string', enum: ['works-without-error', 'works-with-defects', 'broken', 'cannot-tell'] },
    summary: { type: 'string' },
    steps: { type: 'array', items: STEP },
    testsRun: { type: 'array', items: { type: 'object', properties: { command: { type: 'string' }, passed: { type: 'number' }, failed: { type: 'number' }, skipped: { type: 'number' }, note: { type: 'string' } }, required: ['command', 'passed', 'failed'] } },
    defects: { type: 'array', items: DEFECT },
    notVerified: { type: 'array', items: { type: 'string' } },
  },
  required: ['notesPath', 'verdict', 'summary', 'steps', 'testsRun', 'defects', 'notVerified'],
}
const CHALLENGE_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['works-without-error', 'works-with-defects', 'broken', 'cannot-tell'] },
    summary: { type: 'string' },
    defectsConfirmed: { type: 'array', items: DEFECT },
    defectsRejected: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, why: { type: 'string' } }, required: ['title', 'why'] } },
    newDefects: { type: 'array', items: DEFECT },
    proofDowngraded: { type: 'array', items: { type: 'object', properties: { step: { type: 'string' }, why: { type: 'string' } }, required: ['step', 'why'] } },
    stillUnproven: { type: 'array', items: { type: 'string' } },
  },
  required: ['verdict', 'summary', 'defectsConfirmed', 'defectsRejected', 'newDefects', 'proofDowngraded', 'stillUnproven'],
}

const areaResults = await pipeline(
  AREAS,
  a => agent(
    `${COMMON}
${a.brief}

Deliver: (1) notes at ${OUT}/${a.key}.md with a table of every step of the journey in order (surface, the code that implements it by path and line, the proof, the status), the commands you ran with their pass and fail counts, and each defect with its failing input; (2) the structured result. A step is "proven" only if a test you ran on this commit exercises it and passed. Aim to leave no step as "reading only" where a test exists that you could run.`,
    { label: `trace:${a.key}`, phase: 'Trace and test', schema: AREA_SCHEMA, model: 'opus' }
  ),
  (res, a) => {
    if (!res) return null
    return agent(
      `${COMMON}
You are an independent reviewer. Another engineer verified the area "${a.title}" and wrote notes at ${OUT}/${a.key}.md. Their structured result (JSON): ${JSON.stringify(res)}

Your job is to try to refute "this journey works without error". Do not trust their statuses.
1. For each reported defect: reproduce it yourself (write a small failing test or script under ${OUT}/challenge-${a.key}/, or run the existing test) and decide whether it is real. Reject it if you cannot make it fail.
2. For at least eight steps they marked "proven": open the named test and check it really exercises that step on that surface (not a mock of the thing under test, not a skipped or todo test, not a test of a different route). Downgrade any that do not.
3. Hunt for what they missed: a step with no test at all; an error path that returns 500 or shows a raw error; a mismatch between what the web BFF or the native client sends and what the service accepts (field names, required fields, status codes); a missing i18n key the screens use; a place where web and native differ; a race (double submit, two tabs); anything changed since the audit pin (git log dda9a65be8272056d264552b81fb0a70b50d6080..f4b777749 on the area's paths) whose test is missing or does not fail on the old code. Prove each new defect with a failing input.
4. Give your own verdict.
Append your findings to ${OUT}/${a.key}.md under a heading "Independent challenge" and return the structured result.`,
      { label: `challenge:${a.key}`, phase: 'Challenge', schema: CHALLENGE_SCHEMA, model: 'opus' }
    ).then(ch => ({ area: a.key, title: a.title, trace: res, challenge: ch }))
  }
)
const areas = areaResults.filter(Boolean)
log(`${areas.length} of ${AREAS.length} areas traced and challenged`)

const HOSTED_SCHEMA = {
  type: 'object',
  properties: {
    notesPath: { type: 'string' },
    runs: { type: 'array', items: { type: 'object', properties: { workflow: { type: 'string' }, runId: { type: 'string' }, commit: { type: 'string' }, conclusion: { type: 'string' }, journeysCovered: { type: 'string' }, result: { type: 'string' }, retriesOrFlakes: { type: 'string' } }, required: ['workflow', 'runId', 'commit', 'conclusion', 'journeysCovered', 'result'] } },
    notRunOnCandidate: { type: 'array', items: { type: 'string' } },
    failures: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['notesPath', 'runs', 'notRunOnCandidate', 'failures', 'summary'],
}
phase('Hosted evidence')
const hostedP = agent(
  `${COMMON}
Your task: HOSTED EVIDENCE. Find out what GitHub Actions actually executed and reported for these four journeys on the candidate, repository artpromedia/AIVO-LEARNING-ENTERPRISE-READY.
Load the GitHub tools with ToolSearch ("select:mcp__github__actions_list,mcp__github__actions_get,mcp__github__get_job_logs"). There is no gh CLI access for Actions. Rules for these tools: list_workflow_runs with resource_id set to a workflow file name and perPage 1 to 3; never call list_workflow_jobs with more than 4 per page (output is enormous); to read logs call actions_get get_workflow_run_logs_url, then curl the zip into ${OUT}/runlogs/<run id>/ and unzip and grep there (logs return 404 while a run is still in progress). Delete each zip after unzipping, and delete extracted logs over 200 MB when done.
Known runs: on f4b777749, CI 43747405357 (success), Build & Publish 43747405337 (success), Deploy — Staging 43752834961 (started 19:30 UTC, may still be running; its jobs include smoke, journey-evidence and certify; read it if it has finished, otherwise say it had not). The candidate differs from 91d1e9d7c only in apps/web/Dockerfile, and 91d1e9d7c differs from 2a18bb0b4 and ff1c02c99 by a handful of commits; on the branch claude/new-session-bghnlv at 2a18bb0b4 the workflows E2E, Security, E2E real-infra and Mobile passed. Find those runs (list each workflow's runs: e2e.yml, e2e-realinfra.yml, mobile.yml, mobile-e2e.yml, ci.yml) and the newest run of each on or nearest to f4b777749.
For each run, read the logs and report, for the specs that cover parent onboarding (onboarding-dob-grade, family-golden-journey, parent-pin-handoff), invitations (team-seats, invitation-*, care-team, collaboration), assessments and the baseline (baseline-readiness, discovery, baseline-handoff): did the spec run, how many tests passed, failed, were skipped, and did any pass only on retry (grep for "flaky", "retry #", "passed on retry"). Also read which specs the workflow files select (${REPO}/.github/workflows/e2e.yml, e2e-realinfra.yml, mobile-e2e.yml, deploy-staging.yml) so you can say which of these journeys NO hosted workflow runs on the candidate. The last certified staging deploy before this one was run 43726155967 on 4ece0717a: read its journey-evidence job for the same journeys.
Write notes at ${OUT}/hosted.md and return the structured result.`,
  { label: 'hosted-evidence', phase: 'Hosted evidence', schema: HOSTED_SCHEMA, model: 'opus' }
)

const BROWSER_SCHEMA = {
  type: 'object',
  properties: {
    notesPath: { type: 'string' },
    journeys: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, command: { type: 'string' }, ran: { type: 'boolean' }, passed: { type: 'number' }, failed: { type: 'number' }, flaky: { type: 'number' }, detail: { type: 'string' } }, required: ['name', 'command', 'ran', 'detail'] } },
    defects: { type: 'array', items: DEFECT },
    couldNotRun: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['notesPath', 'journeys', 'defects', 'couldNotRun', 'summary'],
}
phase('Browser journeys')
const browser = await agent(
  `${COMMON}
Your task: BROWSER JOURNEYS against real local services. The other verifiers have finished, so you may now use the machine's memory, but still only one Next.js server or build at a time.
Chromium and Playwright are installed (require('playwright') works from any directory; chromium.launch() needs no options; do not run "playwright install"; if the project pins another @playwright/test version, launch with executablePath /opt/pw-browsers/chromium; pass --trace off).
Read ${REPO}/e2e/README.md and the runner scripts first (e2e/golden-journey/scripts/run.sh, e2e/baseline-readiness/scripts/run.sh, e2e/discovery-ui/scripts/run.sh, e2e/fullstack/run.sh, the Playwright configs under e2e/, and how .github/workflows/e2e.yml and e2e-realinfra.yml start the stack). Then run, in this order and one at a time, the journeys that cover the owner's question, using the repository's own runners and real PostgreSQL (no mocks beyond what the runner itself does): (1) the family golden journey (pnpm e2e:golden-journey), (2) the parent onboarding date-of-birth and grade specs (onboarding-dob-grade e2e and ui), (3) parent PIN handoff, (4) baseline readiness (pnpm e2e:baseline-readiness), (5) the Discovery UI journeys (pnpm e2e:discovery-ui), (6) team seats and any invitation spec that can run locally (the specs under e2e/tests/staging need staging and its secrets: do not run them, list them as not runnable here).
For each: the exact command, whether it ran, tests passed, failed and flaky (passed on retry counts as flaky, name the test), and for a failure the error, the step and whether it is a product defect or an environment limit of this machine (say which and why; re-run a failure once to see whether it repeats). If a runner needs a service that is not available here (for example a model provider key or Redis), say exactly what was missing instead of guessing.
If time allows after the runners, drive one journey by hand with Playwright against the stack a runner started (sign up or sign in a parent, add a learner with a date of birth and grade, open the learner's baseline) and save two or three screenshots to ${OUT}/shots/ (deviceScaleFactor 1). Stop every server you started and remove .next or build caches you created outside the repository's ignored paths. Write notes at ${OUT}/browser.md and return the structured result.`,
  { label: 'browser-journeys', phase: 'Browser journeys', schema: BROWSER_SCHEMA, model: 'opus' }
)
const hosted = await hostedP

const REPORT = `${SP}/handoff/work/onboarding-invites-baseline-check.md`
const REPORT_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string' },
    answer: { type: 'string', description: 'the answer to the owner in three or four sentences' },
    perJourney: { type: 'array', items: { type: 'object', properties: { journey: { type: 'string' }, verdict: { type: 'string' }, proven: { type: 'number' }, readingOnly: { type: 'number' }, unproven: { type: 'number' }, failing: { type: 'number' } }, required: ['journey', 'verdict'] } },
    defects: { type: 'array', items: DEFECT },
    notVerified: { type: 'array', items: { type: 'string' } },
  },
  required: ['path', 'answer', 'perJourney', 'defects', 'notVerified'],
}
phase('Report')
const report = await agent(
  `${COMMON}
Write the consolidated report for the owner at ${REPORT}. Inputs: the per-area notes ${OUT}/onboarding.md, ${OUT}/invitations.md, ${OUT}/assessment.md (each with an "Independent challenge" section), ${OUT}/hosted.md, ${OUT}/browser.md, and these structured results (JSON):
AREAS: ${JSON.stringify(areas.map(a => ({ area: a.area, title: a.title, verdict: a.trace.verdict, challengeVerdict: a.challenge ? a.challenge.verdict : null, defects: a.trace.defects, challenge: a.challenge, notVerified: a.trace.notVerified })))}
HOSTED: ${JSON.stringify(hosted)}
BROWSER: ${JSON.stringify(browser)}

Rules for the report: where the tracer and the challenger disagree, the challenger's reproduction decides; a defect appears only if someone reproduced it with a failing input (re-run the reproduction yourself for every defect rated blocks-journey or wrong-result, and drop or downgrade it if it does not fail for you); never write "works without error" for a journey that has a confirmed blocks-journey or wrong-result defect or whose main path has no passing test or hosted run. Merge duplicates.
Sections: (1) The answer, in four lines: for each of the four journeys, does it work without error on f4b777749, and on what proof. (2) One table per journey: step, surface (web, native, service), proof, status. (3) Confirmed defects, most severe first, each with trigger, actual, expected, file and line, how it was reproduced, and whether it exists on main today. (4) What the hosted runs proved and what no hosted run covers. (5) What the browser journeys showed. (6) What was not verified and what would verify it (for example the staging deploy's journey evidence or a device run).
Keep it under 300 lines, then return the structured summary.`,
  { label: 'report', phase: 'Report', schema: REPORT_SCHEMA, model: 'opus' }
)
return { report, hostedSummary: hosted ? hosted.summary : null, browserSummary: browser ? browser.summary : null, verdicts: areas.map(a => ({ area: a.area, trace: a.trace.verdict, challenge: a.challenge ? a.challenge.verdict : null })) }

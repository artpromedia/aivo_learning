export const meta = {
  name: 'studio-led-lesson-design',
  description: 'Design how studios become the teaching surface of every lesson, kindergarten included: three independent designs, judged, synthesised and fact-checked',
  phases: [
    { title: 'Design', detail: 'three independent designs from different angles', model: 'opus' },
    { title: 'Judge', detail: 'three judges score the designs against the code', model: 'opus' },
    { title: 'Synthesise', detail: 'one design built from the winner and the best ideas of the others', model: 'opus' },
    { title: 'Check', detail: 'independent fact check of the final design, then corrections', model: 'opus' },
  ],
}

const SP = '/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad'
const REPO = '/home/user/AIVO-LEARNING-ENTERPRISE-READY'
const OUT = `${SP}/studio-led`

const COMMON = `
You are working on the AIVO learning platform (pnpm + Turborepo monorepo: Next.js 15 web app in apps/web, React Native app in apps/mobile, Fastify services in services/*, shared packages in packages/*).

Repository checkout: ${REPO}, on main commit 91d1e9d7c. READ ONLY. Do not edit, create, delete, stage or commit any file inside the repository. Do not run builds, installs, docker, or anything that writes into the repository tree. You may run read-only commands (grep, sed -n, node -e scripts that only read, git log/show). Write your own files only under ${OUT}/ (create it with mkdir -p).

Background you must read first (written earlier in this engagement, facts checked against the code):
- ${SP}/handoff/studio-teaching-gap.md : how far the build is from "studios replace the lesson" (counts, code paths, staged plan, decisions D1 to D9).
- ${SP}/handoff/work/s16-design.md : the design of the studio journey tests (real-service stack, lanes B to E). Skim for what tests exist and are planned.
- ${SP}/handoff/work/s16-map-1.md, s16-map-2.md, s16-map-3-backend.md : maps of the studio code on web, native and backend.

The product owner's instructions, verbatim, in order:
1. "studios are supposed to be used for teaching not just practice. the studios are supposed to replace the current lesson chat-based learning design."
2. "make the studios the teaching surface for every lesson"
3. "include kindergarten too"

What those instructions settle:
- The studio carries the teaching in every lesson (gap report decision D1 is at least option (b): the studio carries Learn, Try Together and Practice).
- Kindergarten is in scope (D6 is no longer "keep the K stage as is": kindergarten lessons get a studio teaching surface too).
- Scope is every lesson the product serves (D7 is about order only).
What they do not settle (the design must name a default and say what the owner still has to choose): D2 presentation of the non-studio steps and the "Ask {tutor}" drawer, D3 and D9 scoring and mastery evidence, D4 and D5 serving generated or unreviewed studio content, D8 teaching programs.
The engineering lead's stated default, not yet confirmed by the owner: keep one server-checked question after the studio as the scored evidence of a lesson until in-studio server checking exists.

Hard constraints on any design:
- Answer keys stay on the server; no key on the wire; verdicts come from the server. Do not weaken, skip or delete an existing test or release gate. If a test pins behaviour the design changes, the design says which test changes and why.
- Web and native parity: the repository has a strict parity gate (pnpm mobile:parity:strict). Every learner-facing change needs its native counterpart or an explicit, gated exception.
- Ten locales; learner strings go through the i18n contract. Accessibility rules of the existing studios stay.
- Human content review (educator, speech-language pathologist, subject specialist, translator) cannot be produced by an engineer or a model. A design may not assume it; it must say which increments can ship behind a flag or to staging without it and which wait for it.
- Every increment ships alone, behind a default-safe switch where it changes what a learner sees, with tests that fail on the old code. Database migrations are numbered after 0412.
- Facts must come from the code. Cite file paths with line numbers for every claim about what exists. If you could not determine something, say so; do not guess.

Writing rules for anything you write: plain, precise English; concrete details; no filler, no hype, no em dashes; lead with the answer; tables only where they help.
`

const ANGLES = [
  {
    key: 'structure',
    title: 'lesson structure first',
    brief: `Your angle: LESSON STRUCTURE FIRST. Work out the smallest set of changes that makes the studio the teaching surface of every lesson the lesson shell serves today (the 59 authored tutor lessons, the studio-practice/v1 lessons, homework mode, resumed sessions, the text fallbacks), on web and native. Decide concretely: which lesson stages the studio owns, what happens to the tutor prompt cards, warm-up multiple-choice steps and shell guided steps, what the learner sees at entry and exit, where the one server-checked question sits, how a lesson with no renderable teaching segment behaves (it must not silently fall back to the old design without anyone knowing), and how the composition code and template types change (packages/lesson-shell, services/learning-svc/src/routes/lesson-shell.ts, apps/web/src/components/learner/lesson-shell, the native equivalents). Cover kindergarten: read the kindergarten stage (KStageClient, apps/web/src/components/learner/kindergarten, services/tutor-svc/src/routes/kLessons.ts, the kindergarten lesson packs) and design how a kindergarten lesson gets a studio teaching surface without losing what the kindergarten stage does today (facilitator support, audio-first, no reading requirement).`,
  },
  {
    key: 'coverage',
    title: 'coverage first',
    brief: `Your angle: COVERAGE FIRST. "Every lesson" has to be true for every tutor, grade and skill the product serves, kindergarten included. Start from the selection path (how learning-svc picks a lesson for a learner and a skill; the gap report says 2,898 of 4,691 skills are served with a studio, 2,705 of them by a band pick whose only link to the skill is the studio, and 1,793 skills get no lesson, mostly grades 6 to 12; 75 of 182 tutor and grade cells serve no lesson). Design how each served lesson gets a studio that teaches the learner's own objective: which of the 168 studio kinds can teach which skills, how a lesson is assembled for a skill that has no authored lesson (studio teaching plus a scored check from the item bank), what must be reviewed by a person before it reaches production, how the kindergarten band (16 kindergarten lesson packs, the KStageClient path) gets studios, and how to make coverage a number the release gate checks (a ledger of tutor, grade and skill cells with "studio teaches this" proven by a test, not by a claim). Say what can ship to staging now and what waits for content review.`,
  },
  {
    key: 'evidence',
    title: 'integrity and evidence first',
    brief: `Your angle: INTEGRITY AND EVIDENCE FIRST. When the studio becomes the teaching surface, the graded steps around it shrink (the gap report: removing the shell guided steps and warm-up questions takes away 64 of 214 graded steps). Design what a lesson's evidence is afterwards: the server-checked question after the studio (where its item comes from, how it stays tied to the skill the studio taught, what the summary and the parent card say), the path to a server-scored independent stage inside the studio (server-held keys for 14 tutors' models, attempt receipts, the ADR 0008 reteach ledger, the answer-key leak tests and the studio exemption they carry today), what mastery, the reconciler and scaffold evidence do with studio and practice-only work, and what must never regress (list the existing tests and gates that guard it, with paths). Cover kindergarten evidence (what the kindergarten stage records today, what a facilitator sees) and the failure paths: studio cannot render, segment fails validation, resumed old session, offline or degraded service, pre-symbolic profile. For each, say what the learner sees and what is recorded. Also name the tests that would prove "the studio is the teaching surface" for every lesson in a browser and on a device.`,
  },
]

const DESIGN_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string', description: 'absolute path of the design file you wrote' },
    headline: { type: 'string', description: 'the design in two or three sentences' },
    increments: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, size: { type: 'string' }, needsOwnerDecision: { type: 'string' }, needsHumanReview: { type: 'string' } }, required: ['id', 'title', 'size'] } },
    ownerQuestions: { type: 'array', items: { type: 'string' } },
    couldNotDetermine: { type: 'array', items: { type: 'string' } },
  },
  required: ['path', 'headline', 'increments', 'ownerQuestions'],
}

phase('Design')
const designs = (await parallel(ANGLES.map(a => () => agent(
  `${COMMON}
${a.brief}

Deliverable: a design document at ${OUT}/design-${a.key}.md with these sections: (1) the design in ten lines; (2) what the learner sees, step by step, for a grade 4 Nova lesson, a grade 8 lesson for a tutor that has no authored lesson today, and a kindergarten lesson, on web and on native; (3) the code changes, by package and file, with the current code cited by path and line; (4) increments in ship order, each with its switch, its size (small, medium, large), the tests that fail on the old code, and what proves it on staging; (5) what each increment needs from the owner or from a human reviewer; (6) risks and what you could not determine. Keep it under 450 lines. Then return the structured summary.`,
  { label: `design:${a.key}`, phase: 'Design', schema: DESIGN_SCHEMA, model: 'opus' }
)))).filter(Boolean)
log(`${designs.length} of ${ANGLES.length} designs written`)
if (designs.length === 0) return { error: 'no design was produced' }

const JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    scores: { type: 'array', items: { type: 'object', properties: { design: { type: 'string' }, fidelity: { type: 'number' }, integrity: { type: 'number' }, shippable: { type: 'number' }, kindergarten: { type: 'number' }, parity: { type: 'number' }, factual: { type: 'number' }, total: { type: 'number' }, fatalFlaws: { type: 'array', items: { type: 'string' } }, bestIdeas: { type: 'array', items: { type: 'string' } }, wrongClaims: { type: 'array', items: { type: 'string' } } }, required: ['design', 'total', 'fatalFlaws', 'bestIdeas', 'wrongClaims'] } },
    winner: { type: 'string' },
    reason: { type: 'string' },
  },
  required: ['scores', 'winner', 'reason'],
}
const LENSES = [
  { key: 'owner', text: 'Judge as the product owner would: does a learner in every lesson, kindergarten included, actually meet a studio as the teaching, and does the chat-like prompt-card design go away? Penalise any design that keeps the old lesson with a studio inside it and calls that done.' },
  { key: 'integrity', text: 'Judge as the security and assessment-integrity reviewer: answer keys, server verdicts, mastery evidence, tests and gates. Try to find a way each design leaks a key, loses graded evidence without saying so, or needs a test or gate weakened.' },
  { key: 'delivery', text: 'Judge as the engineer who has to build it: are the increments real, ordered correctly, each shippable alone with a switch and a failing-first test, with native parity and the ten locales accounted for? Open the files each design cites and check at least ten of its code claims per design; list every wrong one.' },
]
phase('Judge')
const judgements = (await parallel(LENSES.map(l => () => agent(
  `${COMMON}
You are a judge. Three designs for making studios the teaching surface of every lesson were written independently:
${designs.map(d => `- ${d.path}`).join('\n')}
${l.text}
Score each design from 0 to 10 on: fidelity to the owner's three instructions, integrity preserved, shippable increments, kindergarten coverage, web and native parity, factual accuracy against the code. Verify claims by opening the cited files. Default to a lower score when a claim cannot be verified. Name fatal flaws, the best ideas worth keeping from each, and every wrong claim you found (with the correct fact and its path and line). Pick a winner and say why in three sentences.`,
  { label: `judge:${l.key}`, phase: 'Judge', schema: JUDGE_SCHEMA, model: 'opus' }
)))).filter(Boolean)
log(`${judgements.length} judgements; winners: ${judgements.map(j => j.winner).join(', ')}`)

const FINAL = `${SP}/handoff/work/studio-led-design.md`
const SYNTH_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string' },
    headline: { type: 'string' },
    lanes: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, size: { type: 'string' }, dependsOn: { type: 'string' }, switchName: { type: 'string' }, canStartNow: { type: 'boolean' }, waitsFor: { type: 'string' } }, required: ['id', 'title', 'size', 'canStartNow'] } },
    ownerQuestions: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, recommended: { type: 'string' }, blocksLanes: { type: 'string' } }, required: ['id', 'question', 'options', 'recommended'] } },
    humanReviews: { type: 'array', items: { type: 'string' } },
  },
  required: ['path', 'headline', 'lanes', 'ownerQuestions', 'humanReviews'],
}
phase('Synthesise')
const synth = await agent(
  `${COMMON}
Three designs and three judgements exist. Designs:
${designs.map(d => `- ${d.path}`).join('\n')}
Judgements (JSON): ${JSON.stringify(judgements)}

Write the final design at ${FINAL}. Build it from the winning design, graft the best ideas the judges named from the others, and correct every wrong claim the judges listed (re-check each against the code yourself before you write it). Remove anything a judge showed to be a fatal flaw, or redesign it.

Required sections: (1) The design in ten lines. (2) What the learner sees after each lane ships, for a grade 4 Nova lesson, a grade 8 lesson for a tutor with no authored lesson today, and a kindergarten lesson, on web and native. (3) Build lanes in ship order. For each lane: what changes (packages and files, current code cited by path and line), its switch and the switch's default, its size, what it depends on, the tests that fail on the old code, the existing tests that change and why, what proves it on staging, and whether it can start now or waits for an owner answer or a human review. (4) Owner questions: only the ones that still need the owner after the three instructions above, each with two to four options and a recommended one, and which lanes it blocks. At most six. (5) Human reviews an engineer cannot supply, and which lanes wait for them. (6) What the design leaves out and what could not be determined.
Keep it under 500 lines. Lanes that need no owner answer and no human review must come first so work can start immediately. Then return the structured summary.`,
  { label: 'synthesise', phase: 'Synthesise', schema: SYNTH_SCHEMA, model: 'opus' }
)
if (!synth) return { error: 'synthesis failed', designs, judgements }

const CHECK_SCHEMA = {
  type: 'object',
  properties: {
    claimsChecked: { type: 'number' },
    wrong: { type: 'array', items: { type: 'object', properties: { where: { type: 'string' }, claim: { type: 'string' }, fact: { type: 'string' }, evidence: { type: 'string' } }, required: ['where', 'claim', 'fact', 'evidence'] } },
    unverifiable: { type: 'array', items: { type: 'string' } },
    designProblems: { type: 'array', items: { type: 'string' }, description: 'places where a lane breaks a hard constraint, cannot ship alone, lacks a failing-first test, or contradicts an owner instruction' },
  },
  required: ['claimsChecked', 'wrong', 'unverifiable', 'designProblems'],
}
phase('Check')
const check = await agent(
  `${COMMON}
An engineer wrote the final design at ${FINAL}. You did not write it and you have not seen how it was made. Check it adversarially. Open every file it cites and verify every path, line number, count and statement about what the code does today (aim for all of them; at least forty). Then test each lane against the hard constraints and the owner's three instructions: does any lane leak a key, weaken or delete a test or gate, ship a learner-visible change without a switch or without its native counterpart, lack a test that fails on the old code, assume human content review that does not exist, or leave a lesson (kindergarten included) where the learner still meets the old prompt-card design as the teaching with nobody told? Report wrong claims with the correct fact and where you read it, claims you could not verify, and design problems. Do not edit the file.`,
  { label: 'check', phase: 'Check', schema: CHECK_SCHEMA, model: 'opus' }
)
let fixed = null
if (check && (check.wrong.length > 0 || check.designProblems.length > 0)) {
  fixed = await agent(
    `${COMMON}
The final design is at ${FINAL}. An independent checker found problems (JSON): ${JSON.stringify(check)}
For each wrong claim: re-read the code yourself, then correct the document (if the checker is the one who is wrong, leave the text and say so in your return value). For each design problem: change the lane so the problem is gone, or, if it cannot be fixed without an owner decision, add it to the owner questions (keep at most six) or to the "what the design leaves out" section. Edit ${FINAL} in place and keep it under 520 lines. Return the same structured summary as the document now stands, with the lanes and owner questions as they are after your edits.`,
    { label: 'apply-corrections', phase: 'Check', schema: SYNTH_SCHEMA, model: 'opus' }
  )
}
return { final: FINAL, summary: fixed || synth, check, judgements: judgements.map(j => ({ winner: j.winner, reason: j.reason })), designs: designs.map(d => d.path) }

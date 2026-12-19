# Devin: B6.7 service half, D7 proposal and build, the staging lesson flow

From the lead. Read `learner-switch-on/README.md` first; every rule there holds. Branch from
`claude/611-switch-on`; push to `devin/611-switch-on` only. No pull request, no Actions, no staging.

Do the items in this order. Item 1 comes first because the owner cannot approve D7 until it exists.

## 1. D7: write the proposal (DV2-7), push it, and stop on D7

Write `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-v2-eligibility.md`.
`AIVO_FEATURE_LEARNER_EXPERIENCE_V2` is read in 8 files (the web lesson-shell route, store and
answer persistence; learning-svc's lesson-shell, sessions and representation routes). DECISIONS D7
says V2 needs, before it can be on for any learner:

- an eligibility decision (which learners get V2, and what the others get);
- 18 new template IDs;
- a cap of two selection-type slots per lesson; 32 of 44 stored plans exceed it today, so say what
  happens to each of them (regenerate, trim, or serve as V1) and how a learner mid-lesson is kept;
- the "Spark" band;
- "Muse" scoring.

For each, give the files, and list **every** migration, new route, contract or schema change and
permission change as its own numbered line, because each is a Gate B line for the owner. Give the
test plan (failing first), what stays off by default, and how V2 turns off again without data
loss. Push the proposal as soon as it is written and tell the lead. **Do not build D7 until the lead
tells you the owner approved it.** Work on item 2 while you wait.

## 2. B6.7 service half (approved as written)

Build your half of `switch-on/proposal-regulation-supports-delivery.md`, sections 2.1 to 2.4 and
tests 1 to 3 of section 3.1:

- `packages/pedagogy/src/adaptive/support-requirements.ts`: `first_then` and `visual_timer` in
  `SUPPORT_KEYS` and `SUPPORT_CATALOG`, with the synonyms, `renderFlag` and `deliveryCapability`
  the proposal names. Confirmed ones move from `supports.unmappedRequired` to `supports.required`
  on `approved` and `none_on_file` contracts. Regenerate `teaching-contract.cases.json`.
- `services/brain-svc/src/brain_svc/services/adaptation_profile.py` (`support_profile_accommodations`)
  and `packages/lesson-shell/src/adaptation.ts` (`supportProfileAccommodations`): project both
  tokens, with a parity test that Python and TypeScript give the same tokens.
- `packages/lesson-shell/src/types.ts` `renderProfileSchema`: `firstThen` and `visualTimer` as
  optional booleans. No second field, no raw tokens on the wire.
- `services/learning-svc/src/services/support-delivery.ts`: a confirmed (`iep` / `parent`)
  `first_then` or `visual_timer` sets the render flag when the client advertises the capability,
  and refuses the session with `support_undeliverable` and an adult-facing reason when it does not.
  Never serve a lesson without a required confirmed support.

Antigravity builds the renderers and capability declarations against the same contract; agree any
question with them through the lead, not by changing the shape.

## 3. D7 server build (only after the owner approves item 1)

Build exactly what the approved proposal says, with its tests, behind
`AIVO_FEATURE_LEARNER_EXPERIENCE_V2`. A migration you add is the owner-approved one only.

## 4. The staging lesson flow (diagnosis only, no staging changes)

On #611's Mobile E2E run (49981263730), `learner-lesson-complete` never reached
`lesson-root-(completed|error-recoverable)` on Android (10 min) or iOS (19 min). It failed the same
way on #610's run. Find the cause from the job logs and artifacts and the code (lesson supply for
the fixture learner's objective, a stuck stage, or the flow's waits). If it is code, fix it with a
failing test first. If it is staging data, write what the lead should do and stop. Do not lower a
floor or approve a lesson by hand.

## Report

`learner-switch-on/report-devin.md`: commits, the proposal's path, every test run with counts, and
what you did not run.

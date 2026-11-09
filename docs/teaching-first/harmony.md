# Harmony teaching package — batches 1–4

The SEL `feeling_explorer`, `support_menu`, `strength_evidence` and `goal_plan`
models, plus `consent_check`, `conversation_repair`, `perspective_board`,
`negotiation_table`, `decision_board`, `request_composer`, `share_check` and
`setting_guide`, are registered at package level. The crosswalk contains all 209 catalogue
social skills: 209 authored bindings (har-01 through har-10) and zero
`pending_studio` bindings. This is semantic package
coverage, not web/native renderer qualification.

## Contract

`harmony.ts` exports the engine, schema factory, generator, topic map and feeling
specifications. Candidates cite clue ids; displayed `plausibleWords` must match
the engine. Supported, uncontradicted words form a set, so two feelings can fit
simultaneously. A clarifying question is also a workspace action. Intensity can
be omitted or skipped. Fictional practice never requires a personal disclosure
and is always skippable and unscored.

Support menus match strategy requirements against available conditions and the
person's stated need. An opt-out and a usable non-breathing tool are required.
The opt-out is separate from the guided comparison, never a wrong-answer choice.
Help is available before any tool trial, not earned by returning to work. For an
explicit immediate-danger scene, only protective adult support is a fitting
strategy and a trusted-adult support caption is required. No diagnosis or
therapy is inferred from a body clue or check-in.

Strength portfolios cite an artifact that shows the specific action claimed.
Global labels and mismatched citations are unsupported. Goal notebooks make a
finish observable, order steps before a deadline, include a review and fallback,
and preserve recovery when the fictional context requires it. Derived portfolio,
menu and plan display facts are checked against their engines in strict state
schemas. Invalid plans can appear as comparison drafts, but cannot carry invented
validity labels.

Goal schedules retain numeric indices only for engine ordering; learner copy uses
weekdays and week numbers for longer plans. Default recovery dates avoid progress
checks and work steps. Support comparisons use plausible setting mismatches and
explicitly reject making help conditional on finishing work; breathing is not a
stock distractor.

Consent distinguishes yes, no, uncertainty and silence, and routes harm or
pressure to protective adult help. A yes permits only the stated safe activity;
it never creates an obligation. Conversation repairs address a named mismatch
between intended and understood meaning, equally through text, AAC and gesture.
Perspective boards separately derive received facts, unknown information and
unverified assumptions. They never infer a diagnosis or a person's thoughts.
Negotiation requires every stated need and, for repair, a concrete action.
Threats or unequal power require protective support rather than compromise.
Forgiveness is never a condition of repair or access to help.

Decision boards separate must-have conditions from preferences and retain all
tied preferred options, rather than choosing an arbitrary winner. Guided tasks
compare a valid route with an invalid route; the engine also accepts other tied
options in the workspace. New evidence can remove or add criterion coverage,
and authored demonstrations revise their route when a requirement is lost.
Short- and long-term consequences and affected people stay in state.

Requests name a need, specific action, timing and a capable helper role. A distinct
available fallback and trusted-adult escalation route are required; unavailable
helpers do not count as capable current routes. No real contacts are requested.
Sharing uses paper-only fictional cards: harm takes priority over privacy,
refusal and missing permission. A no is respected without asking again. No
account, contact, send or posting operation exists. Curated-feed comparisons also
retain a supplied fuller account and reject treating a selected moment as a
whole life, independently of whether the privacy action is appropriate.
Setting guides distinguish
confirmed written or unwritten expectations from guesses; asking and observing
are always available, and optional customs do not become universal requirements.

All guided prompts, hints, outcomes, misconception probes, feedback and reteach
captions cite that example's people, evidence or plan. Feeling clues use natural
reports rather than a repeated negative sentence that reveals the distractor.

Strict schemas check engine labels, unique guided answers, named distractors,
claim truth, explanatory beats, fresh content and separation of demo messages
from task targets. Extra answer flags, answer marks and score/mastery fields are
rejected. Generation is deterministic and returns null when demo content
overlaps an avoided scored-answer token. Attachment preserves authored teaching
and skips steps carrying `teachingModel`, including present-but-null fields.
It fails closed for unknown content, adaptive steps or avoided answers.
Backend evidence helpers are not wired before their pending merge. Mapped package
content does not qualify a server lesson, independent evidence or a delivered
learner journey.

The neutral scene is complete without interest bridges. Optional bridges use
the profile's `trains`, `space`, `dinosaurs` slugs and the shell's apple/orange
aliases. Clients can choose a bridge or use plain; no theme is required.

## Crosswalk review decisions

Grades, subdomains and exact universe reference arrays are copied from the
catalogue. Legacy anchors without universeRefs are explicitly universe-unresolved
with a reason; no universe ids are invented. No skill is family-unresolved.

These primary-workspace choices span constructs and merit review in later batches:

- `aivo.sel.k.show-likes-dislikes`: har-03 strength/evidence, grounding a
  preference statement rather than inferring a feeling.
- `aivo.sel.5.strengths-profile-page`: har-03 strength/evidence; support requests
  are secondary, unlike transition/support profiles assigned to har-09.
- `aivo.sel.6.cool-down-group-chat`: har-07 negotiation/repair, with clarification
  as a repair move, rather than privacy/share checking.
- `aivo.sel.7.two-tone-rewrite`: har-05 conversation repair despite its
  social-awareness subdomain, because wording and interpretation are central.
- `aivo.social.9.analyze-own-conflict-role`: har-07 negotiation/repair despite its
  self-awareness subdomain; observations, actions and effects inform repair.
- `aivo.social.9.setback-debrief`: har-03 goal plan/reflection; a feasible revised
  next action rather than a global judgment of the person.
- `aivo.social.12.assess-community-need`: har-06 perspective/evidence; check the
  reported need with affected people before recommending an option.
- `casel.soa.systems.11`: har-06 perspective/evidence for structural conditions
  versus assumptions; this broad framework anchor needs future content review.

Mapped feeling skills have distinct fictional demo, guided and fresh examples.
They do not qualify later scored evidence or require the learner's private data.

## Checks

From `packages/lesson-shell`:

```sh
pnpm run build
pnpm exec vitest run tests/domains
```

`harmony-coverage.test.ts` independently enumerates catalogue social skills,
checks exact metadata and validates every mapped segment through Harmony's
schema and the shared renderability gate. The named current-pending assertion
is now zero, with all 209 rows mapped. `harmony-feeling.test.ts`
covers semantic rejection, engine truth, determinism, plain/interest routes and
avoid lists. `harmony.test.ts` keeps registration and safe attachment coverage.
The support, strength and goal test files additionally cover all newly mapped
specifications, optional regulation, immediate-danger routing, portfolio citation
truth and each plan-validity condition.
`harmony-interaction.test.ts` covers each of the four interaction kinds, all 72
new authored specifications, strict display guards, safety gates, source tracking
and equal communication modalities.
`harmony-choice.test.ts` covers all 63 final-family specs, tied decision options,
evidence revisions, helper capacity and fallback, fictional privacy/consent/harm
ordering, and verified local expectations.

`harmony-copy.test.ts` lints all visible script fields for nested quotes, lowercase
sentence starts, internal identifiers/enums, answer marks, subjectless choices,
machine-like lists and feedback that contains the guided `right` text. Feedback
and reteach explanations are limited to one or two sentences.
`harmony-dump.test.ts` generates and audits all 209 full scripts, writing the
uncommitted text to `packages/lesson-shell/node_modules/.cache/harmony/all-topics.txt`
and retaining a persistent copy at `~/harmony-dumps/all-topics.txt`. Workspace
state is omitted from this copy-review dump; all beats, tasks, choices, hints,
outcomes, misconception branches, reteach, practice, bridges and support remain.

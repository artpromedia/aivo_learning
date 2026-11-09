# Harmony teaching package — batch 1

The SEL `feeling_explorer` model is registered at package level. The crosswalk
contains all 209 catalogue social skills: 14 authored har-01 bindings and 195
`pending_studio` bindings with null specifications. This is semantic package
coverage, not web/native renderer qualification.

## Contract

`harmony.ts` exports the engine, schema factory, generator, topic map and feeling
specifications. Candidates cite clue ids; displayed `plausibleWords` must match
the engine. Supported, uncontradicted words form a set, so two feelings can fit
simultaneously. A clarifying question is also a workspace action. Intensity can
be omitted or skipped. Fictional practice never requires a personal disclosure
and is always skippable and unscored.

Strict schemas check engine labels, unique guided answers, named distractors,
claim truth, explanatory beats, fresh content and separation of demo messages
from task targets. Extra answer flags, answer marks and score/mastery fields are
rejected. Generation is deterministic and returns null when demo content
overlaps an avoided scored-answer token. Attachment preserves authored teaching
and fails closed for unknown/pending content, adaptive steps or avoided answers.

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
starts at 195 and must decrease with future kinds. `harmony-feeling.test.ts`
covers semantic rejection, engine truth, determinism, plain/interest routes and
avoid lists. `harmony.test.ts` keeps registration and safe attachment coverage.

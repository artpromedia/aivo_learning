# Harmony teaching: coverage, contracts and dependencies

Harmony has authored package content and web/native teaching studios for all
**209 catalogue social skills**, across **10 families and 12 model kinds**.
The segment domain is `sel`; the supported contract is
`teaching-segment/v1`. Harmony does not extend the fractions-only
`teaching-program/v1` or `worked-model/v1` contracts.

This is package and studio coverage, **not delivered server lessons**.
**No row is marked "learner journey delivered" by this wiring change.**
Server content does exist for some mapped objectives: `harmony.how-are-you-feeling.v1`
in `packages/lesson-shell/src/templates/harmony.ts` binds `casel.sa.feelings.3`;
the registered `packages/content-pack/src/seeds/sel-6-8-fall-2026.ts` includes
instruction, guided/independent practice and assessments for eight mapped SEL
objectives (for example `aivo.sel.6.four-part-stress-story`). These are not proof
of an end-to-end delivered journey for all 209 objectives. A mapped binding,
a passing renderer test or a completed
teaching interaction does not establish an independently assessed learner journey.

## Family-by-family implementation

Paths used below:

- Package models: `packages/lesson-shell/src/teaching/domains/harmony-model.ts`.
  The table names the exported model schemas.
- Package tests: `packages/lesson-shell/tests/domains/`.
- Web studio/test: `apps/web/src/components/learner/lesson-shell/teaching/domains/harmony/`.
- Native studio/test: `apps/mobile/src/components/teaching/domains/harmony/`.

Family labels HAR-01…HAR-10 correspond to code IDs `har-01`…`har-10`.
Both platforms use a shared Harmony player in `index.tsx` and per-kind state
views in `HarmonySceneView.tsx`. Their tests are parameterized across all 12
kinds; there are not ten separate family-specific studio files.

| Family    | Kinds                                      | Rows mapped | Package model/tests                                                                                      | Web studio/test                                                | Native studio/test                                                       |
| --------- | ------------------------------------------ | ----------: | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| HAR-01    | `feeling_explorer`                         |          14 | `feelingExplorerModelSchema`; `harmony-feeling.test.ts`                                                  | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-02    | `support_menu`                             |          27 | `supportMenuModelSchema`; `harmony-support.test.ts`                                                      | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-03    | `strength_evidence` (16), `goal_plan` (17) |          33 | `strengthEvidenceModelSchema`, `goalPlanModelSchema`; `harmony-strength.test.ts`, `harmony-goal.test.ts` | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-04    | `consent_check`                            |          11 | `consentCheckModelSchema`; `harmony-interaction.test.ts`                                                 | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-05    | `conversation_repair`                      |           9 | `conversationRepairModelSchema`; `harmony-interaction.test.ts`                                           | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-06    | `perspective_board`                        |          31 | `perspectiveBoardModelSchema`; `harmony-interaction.test.ts`                                             | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-07    | `negotiation_table`                        |          21 | `negotiationTableModelSchema`; `harmony-interaction.test.ts`                                             | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-08    | `decision_board`                           |          37 | `decisionBoardModelSchema`; `harmony-choice.test.ts`                                                     | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-09    | `request_composer`                         |          12 | `requestComposerModelSchema`; `harmony-choice.test.ts`                                                   | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| HAR-10    | `share_check` (5), `setting_guide` (9)     |          14 | `shareCheckModelSchema`, `settingGuideModelSchema`; `harmony-choice.test.ts`                             | `index.tsx` + `HarmonySceneView.tsx`; `HarmonyStudio.test.tsx` | `index.tsx` + `HarmonySceneView.tsx`; `__tests__/HarmonyStudio.test.tsx` |
| **Total** | **12 kinds**                               |     **209** | **12 strict model schemas**                                                                              | **12 registered kinds**                                        | **12 registered kinds**                                                  |

Additional package tests shared across families:

- `harmony.test.ts`: registration and safe teaching attachment.
- `harmony-coverage.test.ts`: independent catalogue enumeration, exact crosswalk
  metadata, all mapped generators, schema validity and shared renderability.
- `harmony-copy.test.ts`: learner-copy lint and mutation regressions.
- `harmony-dump.test.ts`: all 209 full scripts and their copy audit.

## Crosswalk summary

The source catalogue is
`packages/skill-graphs/data/catalogue.generated.json`, filtered to
`subject: "social"`. The crosswalk is
`packages/lesson-shell/src/teaching/domains/harmony-topic-map.ts`.

- **209/209 mapped**; **0 pending studio bindings**; **0 unresolved bindings**.
- All rows have a family, kind and authored specification.
- Grades, subdomains and exact `universeRefs` arrays are preserved from the
  catalogue; references point into
  `packages/skill-graphs/data/k12-universe/social.json`.
- **194 rows are universe-bound; 15 have empty `universeRefs`** and retain
  `universeStatus: "unresolved"`. Universe resolution is separate from the
  teaching binding: these 15 rows are still authored and mapped. No canonical
  universe IDs are invented.

Every empty-reference row carries the same explicit `universeReason`:
**Catalogue has no universeRefs; no canonical universe binding is asserted.**

| Skill ID with empty universeRefs            | Family | Reason                                                                    |
| ------------------------------------------- | ------ | ------------------------------------------------------------------------- |
| `casel.g1.social_awareness.friend_feelings` | HAR-06 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rdm.choices.5`                       | HAR-08 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rdm.civic.12`                        | HAR-08 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rdm.evaluate.9`                      | HAR-08 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rs.collab.10`                        | HAR-07 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rs.communicate.4`                    | HAR-05 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.rs.conflict.7`                       | HAR-07 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.sa.feelings.3`                       | HAR-01 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.sa.identity.9`                       | HAR-03 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.sa.strengths.6`                      | HAR-03 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.sm.stress.10`                        | HAR-02 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.soa.diversity.8`                     | HAR-06 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.soa.empathy.5`                       | HAR-06 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `casel.soa.systems.11`                      | HAR-06 | Catalogue has no universeRefs; no canonical universe binding is asserted. |
| `prek.sel.name-feeling`                     | HAR-01 | Catalogue has no universeRefs; no canonical universe binding is asserted. |

### Judgment-call family assignments

The primary workspace determines the family; a catalogue subdomain alone does
not dictate the assignment. These cross-construct decisions are explicit:

| Skill ID                                  | Assignment                     | Rationale                                                                                                                                            |
| ----------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `aivo.sel.k.show-likes-dislikes`          | HAR-03 / `strength_evidence`   | Ground a preference statement in evidence rather than infer a feeling.                                                                               |
| `aivo.sel.5.strengths-profile-page`       | HAR-03 / `strength_evidence`   | Strength evidence is primary; support requests are secondary. Transition/support profiles instead use HAR-09.                                        |
| `aivo.sel.6.cool-down-group-chat`         | HAR-07 / `negotiation_table`   | Needs and repair are primary, including clarification as a repair move, rather than a privacy/share check.                                           |
| `aivo.sel.7.two-tone-rewrite`             | HAR-05 / `conversation_repair` | Wording and interpretation are central despite the social-awareness subdomain.                                                                       |
| `aivo.social.9.analyze-own-conflict-role` | HAR-07 / `negotiation_table`   | Observed actions and effects inform repair despite the self-awareness subdomain.                                                                     |
| `aivo.social.9.setback-debrief`           | HAR-03 / `goal_plan`           | Revise a feasible next action rather than make a global judgment of the person.                                                                      |
| `aivo.social.12.assess-community-need`    | HAR-06 / `perspective_board`   | Check reported needs with affected people before recommending an option.                                                                             |
| `casel.soa.systems.11`                    | HAR-06 / `perspective_board`   | Separate structural evidence from assumptions. This broad framework anchor remains a content-review judgment call, not an unresolved family binding. |

## Safety and content contracts

### Teaching model and content integrity

- Fictional demo, guided and fresh examples are distinct. Practice is optional,
  skippable and unscored, supports choose/typed/symbols modes, and never requires
  a personal disclosure or a speech-only response.
- Strict state schemas validate engine-derived display facts and references.
  Guided comparisons have exactly one satisfying displayed choice and named
  misconceptions on distractors. This does not reduce set-valued engine results
  to a single possible feeling, action or defensible decision.
- Choice labels are unmarked engine messages. A key worked beat explains why;
  misconception truth matches the engine; fresh prompts and targets differ;
  worked demonstrations do not reuse guided/fresh target messages. Extra answer
  flags, correctness marks and score/mastery fields are rejected.
- Generation is deterministic and fails closed when an avoided scored-answer
  token overlaps demonstration content. Attachment preserves existing authored
  teaching and skips any step carrying `teachingModel`, including a
  present-but-null/undefined field. Unknown topics, unsuitable adaptive/reteach
  steps, failed validation or unsafe answer reuse do not acquire new teaching.
- Learner copy uses natural, subject-bearing sentences. Copy lint covers nested
  quotes, lowercase sentence starts, leaked IDs/enums/answer marks, feedback
  containing the full `right` text and feedback/reteach length. Explanations
  must address this example's facts rather than append its answer verbatim.

### Domain-specific safeguards

- **Feelings:** candidate words cite supporting/conflicting clues. Several
  feelings can fit together. A face or body clue does not prove a feeling,
  diagnosis or intent. Clarifying questions and omitted/skipped intensity remain
  available.
- **Support:** regulation is a choice, not compliance. An opt-out, a usable
  non-breathing option and help before any tool trial are required. Help is never
  earned by returning to work. Immediate danger routes to protective adult help.
- **Strengths and goals:** claims cite the specific observed action or artifact,
  not fixed/global labels. Plans need an observable measure, ordered steps,
  deadline, review and support/fallback; recovery is protected when required.
  Comparison drafts may be invalid, but their displayed validity cannot be
  invented. Learner-facing schedules use weekdays/week numbers, not raw indices.
- **Consent:** distinguish yes, no, unsure and no answer. Silence and uncertainty
  do not grant permission. A yes covers only the stated safe activity and never
  creates an obligation. Pressure or harm routes to a trusted adult.
- **Conversation:** repair the particular intended/understood meaning mismatch.
  Text, AAC and gesture are equally valid communication modalities.
- **Perspective:** keep known, unknown and assumed information separate. Do not
  mind-read or infer a diagnosis. A clarifying question can check missing facts.
- **Negotiation and repair:** respect every party's stated need; repair requires
  a concrete action. Threats, harm or unequal power require protective support,
  not bargaining away safety. Forgiveness is never required for repair or help.
- **Decisions:** distinguish must-haves from preferences, retain every tied
  preferred option and allow multiple defensible routes. Show short-/long-term
  effects and affected people; revise a route when supplied evidence changes.
- **Requests:** use capable, available helper roles, never real contacts. Name
  the need, specific action and timing; include a distinct available alternative
  helper and a trusted-adult escalation route if help is unavailable or declined.
- **Sharing:** use paper-only fictional cards and pretend audiences; no real
  accounts, contacts, sending or posting. Check harm, private details and each
  shown person's permission separately. Respect a refusal without asking again.
  A selected/curated moment is not a whole life; fuller supplied context remains
  distinct from the privacy/consent action.
- **Settings:** distinguish written/unwritten and verified/unverified
  expectations. Asking and observing remain available. Optional customs are not
  universal obligations; culture, eye contact or movement does not prove intent.

### Studio presentation

Both players proceed through worked beats → guided choices/hints →
misconception yes/no → reteach → fresh task → optional practice, with a support
caption. They provide replay/back/next, visible captions and a static view of all
worked steps without exposing guided outcomes. Correctness and derived answer
classifications are not marked before selection. Clients display facts supplied
in segment state and do not recompute Harmony engine semantics; package imports
in production studio code are type-only.

The web uses semantic controls, visible focus styles, wrapping layout and the
explicit/system reduced-motion preference. Native uses the existing
`useReducedMotion` hook, accessibility roles/labels/states and at least 48pt tap
targets. Both players are manually paced with no animation. UI chrome has real
translations in all ten locales: ar, de, en, es, fr, hi, ja, ko, pt and zh.
Package-authored script content remains English; chrome localization is not
translation of the teaching scripts.

## Personalization

The neutral scene is complete without an interest, theme or picture choice.
Package models may carry optional authored interest bridges, but a theme is not
required to learn the construct.

When `lesson.teaching.realization` is present, it is authoritative: **no client
interest override is offered for that lesson**. The current Harmony web and
native players expose no client interest override at all, including when
realization is absent. They display the supplied segment rather than offering a
bridge/plain switch or re-realizing content on the client.

## Evidence policy

Teaching interactions are **unscored exposure/participation, never independent
evidence**. Watching, selecting a guided option, requesting a hint, seeing a
reteach, or acknowledging optional practice does not establish mastery.
The existing completion callback acknowledges the teaching step; it does not
submit a scored response or create independent evidence. Typed/symbol practice
drafts stay local and are not submitted as evidence.

The shared teaching-runtime/v1 contract records these actions as unscored
assistance, not answer evidence. Neither platform adds unsupported stage/purpose
event fields or new scoring paths.

There is **no client path revealing a scored item's answer**. Authored
teaching-model feedback after a selection is distinct from a scored-answer
reveal. A shown scored answer must be classified by the server as
`creditBasis: "shown"`, not credited as independent evidence. The runtime
contract classifies scored-answer support separately; Harmony does
not add any scored-answer reveal.

## Open scope and backend dependencies

- **No browser/device visual verification has been performed yet.** Render and
  guided-interaction tests do not qualify screenshots, 390px browser layout,
  on-device wrapping or real assistive-technology operation.
- **Native Harmony Jest needs a scoped `testMatch`.** The default native Jest
  configuration discovers centralized component tests, not the Harmony
  component-local `__tests__` directory. The scoped command below uses the
  existing native test harness; no shared Jest configuration was changed.
## Telemetry and durable cursor wiring

All **12/12 web and 12/12 native kinds** call `useTeachingTelemetry()` through
their shared Harmony player. Each shown model/reteach beat emits `beatViewed`;
the static all-steps view reports every model beat. Reteach beat numbers are
offset by the model beat count so provider deduplication by segment/beat does
not suppress reteach exposure. Replay does not duplicate exposure events.

Each guided or fresh selection emits one `guidedAttempt` with the task ID,
one-based attempt count, correctness and number of hints shown. Attempts and
hints reset when moving stages. Each yes/no response emits
`misconceptionAnswered`; entering reteach emits `reteachViewed`; "Skip to my
turn" emits `skipped`. No provider is required: the shared hook is a no-op
outside the lesson shell. Practice drafts are never telemetry payloads.

Native implements `TeachingCursorProps`: `initialCursor` restores stage and
beat, valid local in-memory state takes precedence, unknown stages and invalid
beats fall back to the first model beat, and oversized beats are clamped.
`onCursorChange` reports subsequent moves, without echoing the initial restore.
The existing native server bridge persists these moves. Web retains its
session-storage cursor and uses the existing server cursor bridge. Shared
providers and runtime transport are unchanged.

The Harmony-only `harmony-client.ts` barrel is exported by
`@aivo/lesson-shell/client`; application Harmony files (including tests) no
longer import package source paths. It exports authored unscored teaching
content, not server-scored lesson answer keys. No new learner copy was added.

**Backend owner: Claude backend.** The merged teaching-runtime/v1 contract now
provides cursor persistence and assistance events; this change connects Harmony
to those existing frontend bridges. Remaining dependencies are:

| Dependency | Owner | Delivery status |
| --- | --- | --- |
| Picture variants beyond Nova's four (`plain`, `train_cargo`, `orange`, `apple`) | Claude backend | Open |
| Web in-process prepare parity | Claude backend | Open |
| Reviewer queues for teaching content | Claude backend | Open |
| Invalidating stale evidence when content changes | Claude backend | Open |

Server content must exist for the exact objective before a learner journey can
be marked delivered. Package/studio coverage and telemetry tests alone do not
establish delivery; no additional journey is claimed here.

## Shared file requests

The approved shared edits are one export line each in
`packages/lesson-shell/src/client.ts` and `packages/lesson-shell/src/index.ts`,
pointing to Harmony's client-safe barrel (the Echo precedent).
No shared telemetry, session, shell, runtime, types, configuration or other
tutor's files were changed.

## Verification and script dump

The completed studio checks recorded 176 passing web teaching-folder tests
(including 17 Harmony cases), 1,373 passing native Node tests and 18 passing scoped
native Harmony Jest tests. Web/native typechecks and the native copy audit passed;
the root i18n audit reported zero findings after each studio batch. These are
automated checks, not browser/device visual qualification.

With the repository's Node 24 environment loaded, run from the repo root:

```sh
(cd packages/lesson-shell && pnpm run build && pnpm exec vitest run tests/domains)
(cd apps/web && pnpm exec vitest run src/components/learner/lesson-shell/teaching && pnpm exec tsc --noEmit)
(cd apps/mobile && pnpm test && pnpm exec tsc --noEmit && pnpm audit:copy)
(cd apps/mobile && pnpm exec jest --config jest.config.cjs --runInBand --testMatch '<rootDir>/src/components/teaching/domains/harmony/**/__tests__/*.test.tsx')
pnpm i18n:audit
git diff --check
```

The i18n audit regenerates `docs/i18n/platform-i18n-matrix.json` and
`docs/i18n/runtime-fallback-report.json`; those generated report changes were
reverted after the studio checks and are not part of Harmony's changes.

For a fresh full-script dump, run from `packages/lesson-shell`:

```sh
pnpm exec vitest run tests/domains/harmony-dump.test.ts
```

The dump test writes every mapped topic's captions, prompts, choices, hints,
feedback, reteach, fresh task, optional practice, bridges and support caption,
omitting workspace state, to the ignored
`packages/lesson-shell/node_modules/.cache/harmony/all-topics.txt` and copies it
to `$HOME/harmony-dumps/all-topics.txt`. It audits all 209 scripts with
`harmonyCopyIssues`; generated dump output is not committed.

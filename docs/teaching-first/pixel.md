# PIXEL coding teaching — command-grid checkpoint

**C01, C02 and C03 implemented; eleven kinds remain pending.** All eight C01,
three C02 and six C03 rows generate schema-checked teaching on both clients.
This is not completion of the original four-kind batch. Pending topics do not
receive a generic demo, and existing authored teaching segments are retained.

## Source and mapping

The crosswalk in `pixel-topic-map.ts` contains every coding skill in
`packages/skill-graphs/data/catalogue.generated.json`: **133 total, 124 mapped,
9 unresolved**. Canonical ids, labels, grade bands, subdomains and universe refs
are retained. Tests compare every row with the catalogue and check each ref
against `packages/skill-graphs/data/k12-universe/coding.json`.

Family assignments use the C01–C14 taxonomy in the bundle's
`Tutor_Topic_Family_Matrix.csv`; the 133-row coding denominator also corresponds
to `Canonical_Skill_Work_Order.csv`. Family assignment is not content
qualification or completion of the skill's evidence statements. In particular,
classification, hardware fault diagnosis and project artifacts
need additional models beyond the four engine primitives here.

Each implemented row identifies a real focus and scenario in `pixel-grid-scenarios.ts`,
`pixel-event-scenarios.ts` or `pixel-trace-scenarios.ts`.
The other families still use prospective planning specs: their `worked-example`
scenario does not identify implemented scenario data. The three implemented kinds are
removed from `PENDING_KINDS`; other kinds generate `null`.

| Family | Kind | Mapped rows | Studio implemented (web/native) | Tested teaching cycle |
| --- | --- | ---: | --- | --- |
| C01 | command_grid | 8 | yes / yes | package invariants and web/native guided-flow tests |
| C02 | block_events | 3 | yes / yes | package invariants and web/native guided-flow tests |
| C03 | text_trace | 6 | yes / yes | package invariants and web/native guided-flow tests |
| C04 | data_structure | 8 | no / no | no |
| C05 | algorithm_trace | 7 | no / no | no |
| C06 | debug_test | 8 | no / no | no; test engine unit tests only |
| C07 | module_contract | 10 | no / no | no |
| C08 | ui_event_flow | 9 | no / no | no |
| C09 | data_query | 7 | no / no | no |
| C10 | network_path | 10 | no / no | no |
| C11 | access_control | 21 | no / no | no |
| C12 | model_eval | 6 | no / no | no |
| C13 | change_review | 18 | no / no | no |
| C14 | device_bench | 3 | no / no | no |

### Unresolved rows

Owner for all nine: **coding curriculum and assessment owners**. These remain
in the denominator. Source-grounded discussion or competing defensible positions
cannot honestly be scored as one computed studio answer.

| Skill | Reason / needed decision |
| --- | --- |
| csta.1a-ic-16 | Social-impact before/after scenes need attribution and human interpretation. |
| csta.1a.ic.18 | Open technology-benefits discussion lacks a deterministic correctness contract and evidence statements. |
| csta.1b-ic-18 | Cultural practices need an attributed case and review of differing experiences. |
| csta.2-ic-20 | Societal impacts need source-grounded reasoning and a reviewed rubric. |
| csta.3a-ic-24 | Stakeholder positions need source-grounded argument review. |
| csta.3b-ic-25 | Ethical policy evaluation needs a reviewed rubric for multiple defensible positions. |
| csta.3b-ic-26 | Global access comparisons need dated sources and contextual evaluation. |
| csta.3b-ic-27 | Future scenarios need historical evidence and review of assumptions. |
| csta.3b-ic-28 | Legal policy arguments need jurisdiction-labeled sources and argument review. |

## Engine boundaries

- `pixel-command-grid.ts`: typed move/turn/wait data; an explicit starting
  position and heading; bounded grid; collisions and no-ops visible in the trace.
  Coordinates increase rightward and downward. A blocked move consumes a step
  but leaves position unchanged.
- `pixel-text-trace.ts`: a small teaching language, **not Python or JavaScript**.
  Typed literals, named variables, fixture input, arithmetic, strict equality,
  Boolean conditions, finite repeats and print. No implicit numeric/string
  coercion. Repeat and branch bodies have stable hierarchical line pointers.
  Every trace row snapshots the variable table and output console.
- `pixel-block-events.ts`: fixture events dispatch matching hats in declaration
  order; handlers run to completion before the next handler. Shared variables
  persist; each handler's trace and outputs are retained. This is a deterministic
  sequential event model, not an implementation of concurrent Scratch actors.
  C02 fixtures map typed x/y memory updates to a bounded sprite world; concrete
  state schemas reject off-world sprites. Conflicting concurrent-handler
  teaching content remains open.
- `pixel-debug-test.ts`: the same text engine runs each fixture case separately;
  expected and actual outputs are compared without coercion. Runtime and budget
  failures remain failed cases even when the expected output is empty. Each
  case has its own bounded execution budget. Passing all fixture cases is not
  proof of all behavior.

All programs are data. There is no dynamic source-code execution. Runtime
budgets count interpreter work, including expression evaluation and empty-loop
iterations; expression/control nesting is bounded as well. Engines do not
create evidence, scores or mastery.

`pixel-schema.ts` supplies the generic strict model-schema factory. It checks
derived facts, the answer engine, claim truth, three distinct choices, feedback
only on wrong choices, key-beat explanation, distinct fresh content and answer,
unique beat ids, and themes with a unique plain variant. Each concrete model
must provide a choice-state safety predicate. Factory tests use a synthetic
fixture; **they do not qualify actual teaching content**. Each implemented kind
requires a concrete schema; C01 registers `commandGridModelSchema` and C02
registers `blockEventsModelSchema`. C03 registers `textTraceModelSchema`.

## C01 implementation and limits

Seven focuses cover the eight rows: sequence, following cards, precise steps,
planning, decomposition, improving a route and comparing routes. Nine typed
scenarios supply grid bounds, start/heading, goal, obstacles, command cards and
part boundaries. Two-card sequences serve early learners; corner routes serve
the other focuses. Scenario ids identify fixture content, not live locations.

Each segment models 3–4 beats, then gives a three-choice guided task, an
engine-checked turn-versus-move claim, before/after reteach and a fresh scenario
with a different answer. Named misconceptions include wrong turns, skipped
cards, confusing a whole route with its first part and unnecessary wait cards.
Route comparison minimizes **cards**, not distance or execution time.

Presentation data (pose, instruction pointer, parts, routes and trace) is derived
and checked against the bounded interpreter. Prediction tasks hide the goal;
route-selection tasks do not display a privileged solution command list.
Task traces stay empty until a teaching demonstration is shown. Scored-answer
avoidance normalizes notation and fails closed when safe fixtures run out.

PreK–2 and grades 3–5 use square names such as **C4 ↓** (column C, row 4) in
captions, answers, feedback, trace rows and the grid itself. Grades 6–8 and 9–12
retain coordinates. Both formats keep heading arrows. Square names are derived
and schema-checked; answer avoidance recognizes equivalent coordinate notation.

Both clients implement manual/replay/play controls, static steps, practice-only
feedback, a neutral/space-theme toggle and reduced-motion support. Web uses a
segment-scoped session-storage cursor; native resumes within the running app
session. A new segment resets the player. Controls are buttons with accessible
labels; grids retain their physical left-to-right coordinates in RTL locales.
All 20 locale catalogs contain translated PIXEL chrome; generated teaching
scripts currently remain English, as with the existing package generators.

The dump test writes every currently generated script, including complete
states, to `~/pixel-scripts.txt` (not committed). Copy lint checks the eight C01
scripts for internal identifiers, placeholders, concrete feedback and short
early-grade sentences. This lint is a starting point, not a pedagogy rubric.
Browser/device visual layout, screen-reader navigation and live lesson journeys
have not been manually verified at this checkpoint.

## C02 implementation and limits

All three rows have concrete focuses: running the whole repeat, waiting for the
matching trigger/choosing a branch, and reusing a handler without resetting its
memory. Six scenarios define typed initial memory, sprite-world dimensions,
event hats, repeat/if bodies and ordered trigger fixtures. Every model executes
start followed by two taps; both paths of the conditional are demonstrated in
the trigger focus. A trigger is recorded by the dispatch engine, not guessed
from a UI animation.

The state derives the block listing/current pointer, sprite/square labels,
memory table, cumulative output console and event/variable trace. Task states
show initial memory and the trigger list but no future trace or output. Tasks
use engine-run counterfactuals for named misconceptions: one repeat only, one
extra repeat, firing before a trigger, and resetting per event. The claim and
before/after reteach check memory at the next tap. Guided/fresh worlds, starting
memory and answers differ. Avoidance rejects exposed stars values, including
intermediate trace values, and fails closed when fixtures are exhausted.

Both clients reuse the unscored teaching player with a dedicated event-state
renderer. The C02 package checks and all three focus flows pass on web/native;
the full-script dump now contains eleven implemented topics. New event chrome
is translated in all 20 catalogs. Visual/device verification is still pending.

## Open frontend work outside the implemented kinds

### C03 implementation and limits

Six input fixtures back five concrete focuses: memory updates, branch paths,
text versus number types, nested rules and fixed repeats with conditional
choices. Programs are typed data in the bounded tiny teaching language. Model
beats show the line pointer, variable table and I/O consoles; the debugger can
inspect every already-revealed instruction snapshot, never a future task output.
Readable sequential source-line labels are derived from the AST listing rather
than exposing internal branch-path identifiers.

Distractors execute typed counterfactual programs: interpreting assignment as
comparison, skipping an update, running both branches, or replacing numeric text
with a number. The schema checks claims against those executions. Reteach shows
before/after snapshots; fresh tasks change the input and answer. All six rows
generate deterministically, honor avoidance and join coverage, copy lint and
the seventeen-topic dump. Five focus flows are tested on each client. New
debugger chrome has real translations in all 20 catalogs. The teaching-language
notation and generated teaching scripts remain English; this is not a real-code
sandbox. Manual visual/device verification remains open.

Owner: **PIXEL frontend implementation**; these are unfinished work, not external
blockers.

1. Author concrete schemas and row-specific generators for C04–C14. The original
   batch still needs C06 completed end-to-end.
2. Prefer real structured lesson content when an explicit supported contract exists;
   `structuredPixelSpec` currently returns `null`.
3. Register remaining schemas and remove a pending kind only when both clients
   render it. Add per-kind package and client flow tests alongside its content.
4. Extend copy lint, dump review and locale chrome with each new kind. Coverage
   checks all 133 rows, and requires every implemented row to generate a valid,
   renderable segment; it does not certify pending kinds as completed.

## Backend dependencies (not implemented by these engines)

Owner: **teaching backend / integration**.

- Durable server cursor keyed by learner, assignment and program version; exact
  resume across restarts and devices rather than local attestation.
- Canonical evidence and artifact APIs, exposure/hint provenance, revision
  histories and independent-task scoring; teaching participation stays unscored.
- Authorized reviewer queues with rubric versions, review receipts, source
  attribution and pending-review continuation for open-ended objectives.
- A real isolated, resource-limited, sandboxed execution service for
  learner-authored code. This AST interpreter is only for approved fixture data
  and is not that service.
- Qualified content publication, topic-specific prerequisites and safe
  exhaustion/unsupported-topic continuation.

## Verification commands

### Server-owned work still open

Owner **Claude backend** for each open item:

- Server-saved demonstration position.
- Help/assistance history events.
- Distinct refusal for invalid resume links.
- Saving the learner's picture choice.
- Recording a speaking-example reveal.
- Reviewer queues for teaching content.
- Invalidating stale evidence when content changes.

Attachment preserves any existing `teachingModel`. If a supplied teaching
segment carries non-null `realization`, both studios suppress the client picture
override and leave server-authored copy alone. Legacy segments keep the client
plain/theme choice. The current shared strict segment schema does not yet accept
that metadata; end-to-end server realization and evidence-helper integration
await the announced backend merge. Guided interactions are unscored teaching
participation, never independent evidence. No scored-answer reveal path is added.

### Commands

Use Node 24 via `source ~/.nvm/nvm.sh && nvm use 24` in every shell.

```sh
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/pixel
# apps/web
pnpm exec vitest run src/components/learner/lesson-shell/teaching
pnpm exec tsc --noEmit
# apps/mobile (the default Jest glob omits domain tests)
npx jest --runInBand --testMatch '**/components/teaching/domains/pixel/**/*.test.tsx'
npx tsc --noEmit
npm run audit:copy
npm run audit:design
# repo root
node scripts/ci/check-design-system.mjs
pnpm i18n:audit
git diff --check
```

Package checks cover catalogue integrity, pending fallback, interpreter behavior,
schema invariants and C01/C02/C03 generation/avoidance/copy. Component tests cover
all three kinds and their full unscored cycles for fifteen focuses. No app-root, browser,
iOS/Android visual, service journey or live-content qualification is claimed.

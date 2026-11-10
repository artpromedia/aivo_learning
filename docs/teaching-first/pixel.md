# PIXEL coding teaching — foundation checkpoint

**Partial / not ready.** This checkpoint defines the catalogue denominator and
four deterministic engine primitives. It does not deliver the requested batch-1
studios or teaching scripts. No kind is runtime-selectable. Existing authored
lesson content remains unchanged; pending topics do not receive a generic demo.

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
classification, decomposition, hardware fault diagnosis and project artifacts
need additional models beyond the four engine primitives here.

Each mapped row has a prospective focus, scenario and teaching grade band.
These are planning specs, **not authored worked examples**. The current
`worked-example` scenario name does not identify implemented scenario data.
All fourteen kinds remain in `PENDING_KINDS`, and `generatePixelSegment` returns
`null`. There is no full-script dump because there are no generated scripts.

| Family | Kind | Mapped rows | Studio implemented (web/native) | Tested teaching cycle |
| --- | --- | ---: | --- | --- |
| C01 | command_grid | 8 | no / no | no; grid engine unit tests only |
| C02 | block_events | 3 | no / no | no; event engine unit tests only |
| C03 | text_trace | 6 | no / no | no; text engine unit tests only |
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
  Sprite-world actions and conflicting-handler teaching content remain open.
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
fixture; **they do not qualify actual teaching content**. No concrete model
schema is registered yet.

## Open batch-1 frontend work

Owner: **PIXEL frontend implementation**; these are unfinished work, not external
blockers.

1. Author concrete state schemas and engine-derived presentation data for C01,
   C02, C03 and C06, with all row-specific focus/scenario combinations.
2. Implement grade-appropriate worked/guided/claim/reteach/fresh generators,
   named in-domain misconceptions and scored-answer avoidance. Prefer real
   structured lesson content when an explicit supported contract exists;
   `structuredPixelSpec` currently returns `null`.
3. Register those schemas and remove kinds from `PENDING_KINDS` only when both
   clients can render them. The attach scaffold currently cannot attach content.
4. Implement web/native studios, accessible state views, player/static controls,
   reduced motion, resume, neutral theme toggle, and four guided-flow tests on
   each client. Neither client has been changed or visually verified here.
5. Add real translations to the PIXEL block in all ten locales on both clients.
   No locale keys have been added at this checkpoint.
6. Add per-kind generated-model/tamper/avoid/fresh tests, actual teaching-copy
   lint, and a full-script dump; read and review every emitted topic script.
   The coverage test explicitly accepts pending kinds and therefore is not a
   studio-completion gate yet.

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

Use Node 24 via `source ~/.nvm/nvm.sh && nvm use 24` in every shell.

```sh
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/pixel.test.ts tests/domains/pixel-engines.test.ts tests/domains/pixel-schema.test.ts tests/domains/pixel-coverage.test.ts
```

Coverage is catalogue integrity, pending fallback, interpreter unit behavior,
and synthetic schema-factory invariants only. No app-root, browser, iOS,
Android, service journey, full-script, pedagogical or live-content qualification
is claimed. The requested batch remains **incomplete**.

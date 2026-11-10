# PIXEL coding teaching — implemented studios and open scope

**All 14 PIXEL families have web/native studios.** All **116 mapped rows are
implemented** with typed deterministic fixtures, schema checks and client cycles.
The catalogue contains **133 rows: 116 mapped and 17 unresolved**. This is studio
readiness, not blanket delivery of server lessons, physical experiments or
independent evidence. See the learner-journey audit below.

## Source and mapping

The crosswalk in `pixel-topic-map.ts` contains every coding skill in
`packages/skill-graphs/data/catalogue.generated.json`: **133 total, 116 mapped,
17 unresolved**. Canonical ids, labels, grade bands, subdomains and universe refs
are retained. Tests compare every row with the catalogue and check each ref
against `packages/skill-graphs/data/k12-universe/coding.json`.

Family assignments use the C01–C14 taxonomy in the bundle's
`Tutor_Topic_Family_Matrix.csv`; the 133-row coding denominator also corresponds
to `Canonical_Skill_Work_Order.csv`. Family assignment is not content
qualification or completion of the skill's evidence statements. In particular,
classification, hardware fault diagnosis and project artifacts
need additional models beyond these teaching engines.

Each implemented row identifies a real focus and scenario in `pixel-grid-scenarios.ts`,
`pixel-event-scenarios.ts`, `pixel-trace-scenarios.ts`, `pixel-debug-scenarios.ts`,
`pixel-structure-scenarios.ts`, `pixel-algorithm-scenarios.ts`, `pixel-module-scenarios.ts`, `pixel-ui-scenarios.ts`, `pixel-query-scenarios.ts`, `pixel-network-scenarios.ts`, `pixel-access-scenarios.ts`, `pixel-eval-scenarios.ts`, `pixel-change-scenarios.ts` or `pixel-device-scenarios.ts`.
All fourteen kinds are removed from `PENDING_KINDS` (now empty).
Unknown or unresolved objectives still fail closed instead of receiving an
unrelated demonstration. Both client domain registries contain exactly 14 kinds.

| Family | Kind | Mapped rows | Studio implemented (web/native) | Tested teaching cycle |
| --- | --- | ---: | --- | --- |
| C01 | command_grid | 8 | yes / yes | package invariants and web/native guided-flow tests |
| C02 | block_events | 3 | yes / yes | package invariants and web/native guided-flow tests |
| C03 | text_trace | 6 | yes / yes | package invariants and web/native guided-flow tests |
| C04 | data_structure | 8 | yes / yes | package invariants and web/native guided-flow tests |
| C05 | algorithm_trace | 7 | yes / yes | package invariants and web/native guided-flow tests |
| C06 | debug_test | 8 | yes / yes | package invariants and web/native guided-flow tests |
| C07 | module_contract | 10 | yes / yes | package invariants and web/native guided-flow tests |
| C08 | ui_event_flow | 9 | yes / yes | package invariants and web/native guided-flow tests |
| C09 | data_query | 7 | yes / yes | package invariants and web/native guided-flow telemetry tests |
| C10 | network_path | 10 | yes / yes | bounded package invariants and web/native guided-flow telemetry tests |
| C11 | access_control | 16 (5 unresolved) | yes / yes for mapped rows | package invariants and every-focus web/native telemetry cycles |
| C12 | model_eval | 6 | yes / yes | split/version/metric invariants and every-focus web/native telemetry cycles |
| C13 | change_review | 15 (3 unresolved) | yes / yes for mapped rows | artifact/diff/review invariants and every-focus web/native telemetry cycles |
| C14 | device_bench | 3 | yes / yes | sensor/frame/clamp invariants and every-focus web/native telemetry cycles |

### Unresolved rows

All seventeen remain in the denominator. Human review, attributed sources or
competing defensible positions cannot honestly become one computed studio answer.

| Skill | Reason / needed decision | Owner |
| --- | --- | --- |
| `csta.1a-ic-16` | Before-and-after social impacts need attributed scenes and human interpretation, not a program-output answer. | coding curriculum and assessment owners |
| `csta.1a-ic-17` | Kind and respectful participation requires a contextual classroom discussion and human review, not a computed kindness verdict. | coding curriculum and assessment owners |
| `csta.1a.ic.18` | Open discussion of technology benefits has no deterministic correctness contract or evidence statements. | coding curriculum and assessment owners |
| `csta.1b-ap-16` | Trying different team roles requires actual participation, reflection and contextual human review; a task assignment alone cannot demonstrate this learning. | coding curriculum and assessment owners |
| `csta.1b-ic-18` | Community practices require an attributed cultural case and review of competing experiences. | coding curriculum and assessment owners |
| `csta.1b-ic-20` | Inviting an unheard perspective requires authentic inclusion and human interpretation of whose views are missing, not a computed participation verdict. | coding curriculum and assessment owners |
| `csta.2-ic-20` | Societal-impact discussion needs source-grounded reasoning and a reviewed rubric. | coding curriculum and assessment owners |
| `csta.3a-ic-24` | Weighing stakeholder positions requires source-grounded argument review, not a single computed answer. | coding curriculum and assessment owners |
| `csta.3a-ic-27` | Making collaboration workable across contexts requires stakeholder perspectives, accessibility and cultural review; a task-board trace cannot judge that process. | coding curriculum and assessment owners |
| `csta.3a-ic-28` | How ownership rules affect ideas requires attributed cases, competing perspectives and human interpretation, not a toy licence verdict. | coding curriculum and assessment owners |
| `csta.3a-ic-30` | Public privacy decisions require contextual consent, competing interests and human judgment; a policy evaluator cannot settle that trade-off. | coding curriculum and assessment owners |
| `csta.3a-ni-07` | Security and user experience trade-offs need contextual accessibility and usability evidence with human evaluation, not a fixed preference. | coding curriculum and assessment owners |
| `csta.3a-ni-08` | Consequences of a security change require a contextual impact and stakeholder review; a bounded access trace cannot judge the full plan. | coding curriculum and assessment owners |
| `csta.3b-ic-25` | Ethical policy evaluation requires a reviewed rubric and multiple defensible positions. | coding curriculum and assessment owners |
| `csta.3b-ic-26` | Global access comparison requires dated sources and contextual evaluation beyond a deterministic studio. | coding curriculum and assessment owners |
| `csta.3b-ic-27` | Future scenarios require historical sources and review of assumptions, not a uniquely computed prediction. | coding curriculum and assessment owners |
| `csta.3b-ic-28` | Competing legal policy arguments require jurisdiction-labeled sources and argument review. | coding curriculum and assessment owners |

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

## C03 implementation and limits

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

## C06 implementation and limits

All eight rows use concrete focuses for finding a mismatching case, making a
minimal repair, choosing the next checks and isolating one cause. Six fixtures
include toy lamp/sensor simulations, explicitly not real hardware diagnoses.
The requirement uses whole-number inputs and an inclusive boundary. Expected
outputs come from an engine-run reference rule; actual outputs come from the
buggy typed program. The bench rejects expectations inconsistent with that rule.

Typed edit operations change a condition limit or an output expression. The
repair engine reruns every case, counts edits and checks that every originally
matching case stays matching. A symptom-line edit fixes the boundary example
but breaks old behavior; a two-place edit works but is not minimal. The next
check must cover both the repaired boundary and the earlier matching inputs.
One matching test does not establish correctness for the other shown inputs,
much less all possible behavior.

Task states never select a repair or expose candidate results/minimal indexes.
They show expected/actual comparisons without explicit correctness flags; next
check tasks show only fixtures. Model/reteach states show interpreter-derived
test outcomes, totals and preserved-old-test counts. Fresh fixtures change
inputs and answers. All four focus flows are tested on both clients, with
package tamper/avoidance/regression checks and a reviewed 25-topic script dump.
New chrome is translated in all 20 catalogs. Visual/device checks remain open.

## C04 implementation and limits

The eight mapped rows use list indexing/updating, dictionary storage and lookup,
value-copy/clear, unsigned binary place values, two-key encoding and a concrete
stack/queue comparison. Six fixtures also support standalone stack and queue
focuses. The typed interpreter snapshots every operation's logical contents,
zero-based indices, dictionary entries and explicit memory references. Value
copies allocate independent storage; reference copies share one location.
Duplicate initial keys and invalid indices are rejected. Putting an existing
key replaces its value; empty removals and missing lookups return ∅.

Bit tables derive place weights and contributions; encoding keys explicitly map
symbols to fixed-width codes. The same symbol is encoded under both keys.
Task states contain only initial storage/input tables, with no future outputs
or traces. Distractors cover first-item stack pops, newest-item queue removals,
one-based indexing, lookup by value, aliasing and equal bit weights. Schema
checks cover storage, pointers, indices, bit places, codebooks and trace output.
All eight focus flows have web/native tests; coverage/copy lint/dump now include
33 topics. New chrome is translated in all 20 catalogs.

These are bounded in-memory teaching files and structures, not durable file I/O
or a general storage-system comparison. Linked structures, trees, graphs and
full structure-selection tradeoffs remain outside this implemented scope.
Manual browser/device and 390px visual verification remain open.

## C05 implementation and limits

All seven mapped rows have concrete record-card examples: linear search,
guarded binary search, record sorting, recursion, search comparison and a
one-turn game strategy. Six fixtures vary keys, labels, lengths and targets.
The fixed-pass adjacent-pair sort keeps each label with its key and is stable
on ties. Binary search uses the lower middle index. An explicit input-order
check rejects unordered keys; deliberately disabling it produces a reproducible
miss while linear search finds the target, for every counterexample fixture.

Interpreter snapshots derive record order, active indices, candidate windows,
call/return frames and all counters. Key comparisons, preflight order checks
and swaps have separate counters. Operations count comparisons, order checks,
swaps, calls and returns; finishing/stopping annotations add no operation.
Counters accumulate across typed operations and completed-run summaries expose
each search separately. These are defined instrumented counts, not CPU timing
or an asymptotic proof.

Recursive sum has an explicit empty-suffix base case, visible stack growth and
unwinding. Without it the bounded engine stops without returning an answer,
not an invented zero. The card game's greedy strategy maximizes immediate
reward; a separate two-turn run provides a counterexample to general optimality.
This is not adversarial game search or a full game-playing service.

Task states expose input records, algorithm data and counting rules, but no
future trace, output, run summary or nonzero counters. Schema checks reject
tampered counts, windows, frames, indices and results. All eight focus flows
have web/native tests; coverage/copy lint/reviewed dump now cover 40 topics.
New chrome is translated in all 20 catalogs. Graph algorithms, dynamic
programming, general minimax and formal complexity/correctness arguments remain
outside this implementation. Manual browser/device verification remains open.

## C07 implementation and limits

Ten mapped rows have concrete procedure, reusable-call, component-chain,
interface-check and object-method examples across six datasets. Eight focus
flows include print versus return, numeric pass-by-value, argument counts and
definition order. The code panel shows procedure catalogue data and the main
instruction sequence; in this teaching language, an explicit define instruction
makes a catalogue entry callable. This is not a claim about every language's
declaration or hoisting rules.

The typed interpreter binds arguments to fresh local environments, traces
nested calls and returns, validates declared number/void return contracts,
and changes object fields only through explicit writes. Interface rows show
signatures, current availability and caller/component dependency edges.
A repeated call reuses code with a new argument; explicit object methods read
the current field rather than a fixture-specific cached total. Procedures and
arguments are numeric, copied by value. Object fields are explicitly shared;
this does not model general reference-parameter semantics.

All facts and notation are derived in package state and checked by superRefine.
Task states contain code, initial data and interfaces, but no call ledger,
return values, console output, future trace or refusal outcome. Fresh tasks
change data and answer. Avoidance includes teaching returns, printed values
and task choice labels and fails closed on exhaustion. Web/native tests cover
every focus and the complete unscored cycle; copy lint and the reviewed dump
now cover 50 topics. Chrome additions have real translations in all 20 catalogs.

General classes, inheritance, polymorphism, resource cleanup, arbitrary user
code and learner-authored refactoring/design critique remain open. These
bounded examples do not qualify all evidence statements of the mapped skills.
Manual browser/device and integrated backend verification remain open.

## C08 implementation and limits

Nine mapped topics use concrete tool-selection, two-input, event/state,
request/retry and accessibility fixtures. The interpreter executes typed
handler operations and emits action, handler, state-change and render phases.
Rendering reads state rather than predicting feedback in the clients.
Request fixtures demonstrate loading, success, error and recovery through
a later keyboard-triggered retry. Responses are data, not live network calls;
the preview and initial note explicitly identify simulation.

Control records contain labels, keyboard support, focus positions and handler
bindings. Audit operations derive missing-label, missing-keyboard, unexpected
focus-order and colour/symbol-only feedback findings. These are narrow,
deterministic design checks, not screen-reader or WCAG certification.
The simulated colour-only mark intentionally omits outcome words; the studio
itself supplies the explanatory audit and trace.

Clients display only checked derived state, controls, feedback and revealed
trace prefixes. Tasks do not expose future events, audits or computed focus
paths. Configured fixture response strings remain visible as input data;
no response is selected for the learner until the action sequence runs.
All nine focus flows have package and web/native unscored-cycle coverage,
including actual feedback changes and hidden task outcomes. All three named
misconceptions are reachable through mapped catalogue topics.
Chrome is translated in all 20 catalogs; dump/copy coverage now spans 59 topics.

This is recorded program execution, not a learner-authored browser sandbox.
General HTML/CSS authoring, responsive application construction, routing,
persistence, races/stale-response arbitration and real service integration
remain open, along with manual browser/device and assistive-technology checks.

## C09 data tables, queries and computational charts

All seven mapped rows use concrete focuses: collection counts, sorted tables,
chart counts, cleaning, filtering, grouped means and measurement validation.
Four versioned synthetic datasets supply distinct demonstrations, guided tasks
and fresh data/answers. Data collection examples are fixtures, not claims about
a real population or completed field measurements.

`pixel-data-query.ts` interprets typed bounded rows and operations for cleaning
missing/duplicate records, filtering, stable sorting, projection, inner joins,
count/total/mean grouping, validation and charts bound to computed groups.
Null is distinct from zero. Duplicate join matches are retained; unmatched rows
are omitted. Ties use item identity; null sorts last. Inputs are never mutated.
At most 12 input rows, 8 operations, 8 join lookup rows and 24 joined rows are
allowed. A 512-unit default work budget counts row scans and join comparisons.
There is no SQL parsing, dynamic execution, file/network access or persistence.

Schema refinement recomputes every revealed snapshot and trace. Task cursors
are zero: neither future query results, validation findings nor chart counts
are exposed. Distractors execute typed counterfactuals for null-as-zero,
duplicate observations, unsupported charts, wrong sorting/filtering and hidden
validation problems. Scored-answer exclusions cover exposed results and all
task choices; exhausted datasets fail closed.

Web and native render the input table, source/version, typed query, computed
result, chart counts and trace. All seven focus flows test the complete unscored
cycle and telemetry. Chrome is translated in all 20 catalogs; the script dump
now covers 66 topics. General databases, transactions, schema migrations,
learner-authored queries and real-world sampling validity remain open.

## C10 simulated systems and network paths

All ten mapped rows have concrete focuses in `pixel-network-scenarios.ts`:
part jobs, computing devices, device flow, app/hardware, packet messages,
protocol rules, software layers, recovering routes, OS jobs, and capacity/delay.
Four labelled simulation datasets change the data and answers for fresh tasks.
These are bounded teaching projections, not closure of the packet's wider
systems scope or guarantees about real systems.

`pixel-network-path.ts` interprets typed component roles and directed live/broken
links. Breadth-first search computes shortest live paths with lexical tie-breaking;
cycles terminate. Examples connect input, processing, saved storage and output,
or an app, kernel, driver and screen. RAM and saved disk have separate roles.
OS-job classification covers scheduling, file management and permission checks;
it does not execute host processes or change permissions.

The packet simulator splits character tokens into bounded pieces, processes
explicit arrivals/losses, deduplicates indices, and reconstructs by index.
Incomplete messages report missing indices instead of inventing content.
A bounded protocol requires matching formats and an optional required hello.
The timing model uses ceiling(traffic/capacity) transmission ticks plus fixed
propagation, with zero elapsed time for no traffic. It assumes a single transfer,
no competing traffic and fixed packet service; it is not an Internet latency model.

Limits: 16 nodes, 24 directed links, 12 message characters, piece sizes 1–4,
24 arrivals, 12 loss indices, capacity 1–12 packets/tick, traffic 0–24 packets,
and propagation 0–12 ticks. Work is bounded by a default 512-unit budget.
There are no real device/network calls, dynamic programs or host configuration.
Task snapshots contain no future path, message, missing-index findings or timing
result. Schema refinement recomputes snapshots/traces; named counterfactual
executions supply distractors. Scored-answer avoidance fails closed on exhaustion.

Both clients render the labelled simulation, component/link graph as an accessible
adjacency list, computed path, indexed packet pieces, missing pieces, elapsed ticks
and trace. All ten focuses have complete unscored-cycle and telemetry tests.
All 20 catalogs translate the simulation chrome. The script dump covers 76 topics.

No mapped row is left without a bounded teaching task. Important qualifications:
the network-design row evaluates a proposed added endpoint and alternate
routing after marked failures, **not** general scalable-network design; OS jobs
teaches responsibilities, **not** full scheduling or access-control behavior.
Deadlock, races, synchronization, competing-flow queues, routing convergence,
real transport protocols, physical-device behavior and integrated assessment
evidence remain explicitly open. A representative simulation does not close
those broader packet requirements.

## C11 defensive access, privacy and responsible use

Sixteen of the twenty-one original C11 rows now have concrete focus/scenario
pairs in `pixel-access-scenarios.ts`. Four synthetic sandbox cases provide
different demonstration, guided and fresh fixtures and answers. This increases
the implemented dump to 92 topics at the C11 milestone. Five former prospective
mappings became explicitly unresolved, bringing that milestone to 119 mapped and 14
unresolved rows out of 133; canonical metadata and universe references remain
unchanged.

| Human-judged row | Why no computed answer |
| --- | --- |
| `csta.1a-ic-17` — share kindly | Respectful participation requires classroom context and human interpretation. |
| `csta.3a-ic-28` — ownership and ideas | Impacts of ownership need attributed cases and competing perspectives, not a toy licence result. |
| `csta.3a-ic-30` — public privacy decision | Consent, public interests and contextual trade-offs require human judgment. |
| `csta.3a-ni-07` — security and user experience | Accessibility and usability evidence cannot be reduced to a fixed preferred control. |
| `csta.3a-ni-08` — consequences of a security change | Full stakeholder impacts exceed a bounded policy trace. |

Owner for those five: **coding curriculum and assessment owners**. Each row
retains its explicit reason and generates no fallback; authored teaching is
preserved. These rows remain open, not counted as deterministic studio coverage.

The bounded interpreter in `pixel-access-control.ts` evaluates principals,
roles, resources and requests with default denial, explicit-deny precedence
and a separate authentication gate. The least-privilege focus grants a stated
read task without widening it to write or visitor access. Sharing computes
private/class/public audiences and withholds a proposed picture share without
recorded permission. Pretend sign-in demonstrates that identity is not authority.

Read-only password examples must start with DEMO- and are checked for the stated
length/digit/symbol rules; meeting toy rules is not a real strength guarantee.
Caesar and XOR results are computed from character codes and explicitly are not
secure cryptography. The byte-sum checksum exposes both changed encrypted data
and collisions; matching checksums do not prove integrity. The threat board
assumes a separate confidential channel, not security from the toy ciphers;
it distinguishes confidentiality, tamper checks, backups and authorization.

Phishing fixtures use only reserved .invalid domains, with mismatch, urgency
and secret-request signals computed as review clues, not certainty verdicts.
Input validation checks types, ranges, names and unexpected fields without
executing strings. Provenance distinguishes entered, device and inferred
synthetic fields without treating origin as consent. Attribution and licence
tasks check creator/source and **stipulated toy terms**, not real legal rights,
ethical judgments or permission inferred from credit.

Limits: 6 principals, 4 resources, 12 rules, 6 requests, 6 audience members,
4 bounded input fields, 8 cipher letters/bytes, 6 provenance fields and 4
threats/controls. The default budget is 256 work units. No credentials are
solicited; there are no editable secret fields, real targets, network calls,
credential collection, attack execution or host configuration. All fixtures
are non-sensitive and all client boards carry a translated sandbox warning.

Schema refinement recomputes all snapshots, checks and traces. Task cursor zero
exposes no future decisions, computed checks or results. Typed named
counterfactual executions produce distractors; answer avoidance fails closed
on fixture exhaustion. Web/native tests cover every implemented focus through
the full unscored cycle and one-call-per-action telemetry, plus empty/rejected
states and provider-free use. Seven chrome strings are translated in all 20
catalogs. Manual device/browser and assistive-technology checks remain open,
along with real authentication, production policy integration, cryptographic
security, legal review and the five human-judged rows above.

## C12 bounded model experiments and independent checks

All six C12 rows use concrete `lab-workbench` scenarios, with four different
fixture datasets available for demonstration, guided and fresh tasks.

| Row | Focus |
| --- | --- |
| `csta.1a-da-07` | `chart-guess` — observed mean and numeric prediction error |
| `csta.1b-da-07` | `next-trial` — fitted line and a next-trial prediction |
| `csta.2-da-09` | `validation-adjust` — compare candidates, adjust using validation, then test |
| `csta.3a-da-12` | `observed-line` — coefficients from an observed relationship, not a causal conclusion |
| `csta.3b-ap-08` | `learned-decision` — declared learned stage versus sensor and fixed action |
| `csta.3b-da-07` | `heldout-evidence` — challenge a model using complete class counts |

No additional rows were marked unresolved at the C12 milestone: each has a
computable bounded scope, not a verdict about real AI reliability or human
intentions. That milestone retained fourteen human-judged unresolved rows and
**98 / 119** implemented mapped topics, out of 133 total rows.

`pixel-model-eval.ts` fits observed means, ordinary least-squares lines,
error-minimizing binary thresholds, one-nearest-neighbour and majority-class
models. Constant predictors are explicit counterfactual baselines. Threshold
ties prefer the earliest ordered boundary and direction; nearest-neighbour
ties use stable row identities. Zero-variance line fits fall back to the mean.
Metrics/predictions are displayed to three decimal places; validation ties
at that precision keep candidate order.

Training, validation and test identities must be disjoint. Only training rows
fit parameters; validation comparisons select candidates; test observations
never choose a candidate. All three metric partitions are recorded, including
accuracy and TP/TN/FP/FN for classification or mean absolute error for numeric
prediction. Data/model versions, fitted rules and prediction/observation
comparisons travel in state. The imbalanced case exposes rare-class misses
despite high aggregate accuracy; the nearest-neighbour case exposes perfect
training matches with held-out failures.

The test-reuse counterfactual actually adds test rows to training, recomputes
the model and records how many test identities leaked. Its improved matches
cannot support the independent-evidence claim. Other counterfactuals report
training instead of test, omit the minority class, skip validation, fit a
different predictor or misidentify a fixed stage as learned. Original fixture
partitions never overlap even in a contaminated experiment.

The sole supported verification claim is that predictions match stipulated
held-out fixture labels. It is recomputed and qualified **on those rows only**;
training/filtered reports and contaminated checks cannot establish it.
Arbitrary generated statements, anthropomorphic claims, causal conclusions and
outside-world facts have no verification contract and are not graded as true.
Models calculate; they do not understand, think or want outcomes. Dataset
identity checks are not a claim to detect semantic or real-world provenance
leaks: the engine has only declared synthetic row identities.

Bounds: 8 rows per partition, 3 candidate models, 6 pipeline stages, one
numeric feature, binary class labels, bounded finite numeric fixtures and
4096 default work units. No learner/private data, uploads, stochastic training,
external model services, network requests or dynamic code execution.
General bias, generative-model verification, responsible-application decisions,
uncertainty calibration and production certification remain human-reviewed
scope beyond these representative experiments.

Schema refinement recomputes fitted facts, metrics, predictions, selections,
claims and traces. Initial task states hide every derived result. Fresh tasks
change observations and answers; exclusions fail closed. Web/native boards
separate the three splits and display versions and revealed evidence. Tests
cover all six complete unscored telemetry cycles, empty states and missing
providers. Eleven chrome keys have real translations in all 20 catalogs.
Manual browser/device and assistive-technology checks remain open.

## C13 isolated change, review and delivery

Fifteen rows use concrete `lab-project` scenarios in
`pixel-change-scenarios.ts`. Four synthetic projects change the numerical
artifact, acceptance criteria, identifiers and fresh answers. At the C13 milestone,
the dump contained 113 implemented topics out of 116 mapped rows, out of 133
catalogue rows with 17 explicit unresolved entries. C14 below completes the
remaining three mapped rows, bringing the implemented count to 116.

| Implemented row | Focus |
| --- | --- |
| `csta.1b-ap-13` | `user-plan` |
| `csta.1b-ap-17` | `linked-history` |
| `csta.2-ap-15` | `checked-feedback` |
| `csta.2-ap-18` | `task-board` |
| `csta.2-ap-19` | `change-trail` |
| `csta.2-ic-22` | `merge-contributions` |
| `csta.3a-ap-13` | `prototype-check` |
| `csta.3a-ap-22` | `dependency-build` |
| `csta.3a-ap-23` | `decision-record` |
| `csta.3b-ap-17` | `release-recovery` |
| `csta.3b-ap-20` | `meaningful-history` |
| `csta.3b-ap-21` | `criteria-coverage` |
| `csta.3b-ap-22` | `regression-review` |
| `csta.3b-ap-23` | `review-evidence` |
| `csta.depth.2.ap.15` | `build-story` |

Three collaboration rows remain unresolved, owned by **coding curriculum and
assessment owners**:

| Row | Why no computed verdict |
| --- | --- |
| `csta.1b-ap-16` — try a different team job | Actual role participation and reflection require human review; assigning a task is insufficient. |
| `csta.1b-ic-20` — invite an unheard view | Authentic inclusion and missing perspectives require contextual human interpretation. |
| `csta.3a-ic-27` — collaboration across contexts | Accessibility, culture and stakeholder perspectives cannot be judged from task transitions. |

The implemented collaboration-adjacent rows are narrower: merging checks
synthetic contributions, ownership records show task state, and history links
typed reasons to requirements. They do not certify inclusive collaboration,
quality of rationale, communication skill or individual learning from team
activity. Explaining a build is supported by a computed visible trail, not a
machine judgment of a child's prose.

`pixel-change-review.ts` interprets a bounded numerical artifact, typed field
patches and linear commit ancestry. Actual before/after differences determine
substantive edits and last-change provenance. Empty commits do not move blame.
Typed reason/requirement links explain recorded intent without judging whether
a design argument is good. Three-way merging preserves independent changes,
reports divergent same-field edits, and accepts explicit side resolutions.
Unresolved fields retain their base values; merged field origins are recorded.

Requirements carry independent input/expected-output criteria. The engine
compiles the artifact's behavior to typed C06 instructions and reuses
`runDebugTests`; it does not compare prewritten artifact answers. Strict review
requires all criteria to match, complete declared criterion/test links, valid
dependency versions, no conflict and no synthetic secret findings. The
regression fixture adds a feature while breaking an old, previously satisfied
criterion. A prototype's acceptance covers only its advertised toy contract,
not product completion or certification.

A deliberately unsafe selected-tests-only counterfactual illustrates superficial
review; missing tests remain visible, and accepting that preview is not an
authorized release path. Dependency mismatches are computed without installing
anything. DEMO- tokens are the only permitted token inputs; scanning includes
base/commit history and branch contributions. Removing a token in a later
commit does not erase the finding. Derived diff records redact token values.

Plan revision changes a criterion, reopens affected completed work and its
completed dependants, records reassignment, and blocks premature completion.
The release simulator uses the same strict gates. Rollback restores the exact
previous version **and artifact**, not just a display label; candidate artifacts
under review remain distinct from deployed simulation state.

Bounds: 4 requirements with up to 2 criteria each, 4 commits with up to 3 typed
patches each, 4 dependencies, 4 acyclic tasks, 6 plan changes, 4 fields per
merge branch and 4 release/rollback operations. Default budget: 1024 work
units, including a bounded reserve for C06 checks (40 interpreter steps per
fixture maximum). No real repository, filesystem writes, package installs,
external accounts, publishing, deployments, credentials or network calls occur.
All code-like inputs are typed data, never dynamically executed.

Schema refinement recomputes artifacts, history, origins, checks, findings,
conflicts, task states, delivery and traces. Initial tasks expose no future
derived results. Named typed counterfactuals produce choices, fresh tasks change
project data/answers, and exclusions fail closed. Both clients render visible
criteria, diffs and review evidence with full unscored telemetry cycles tested
for every focus. Fourteen chrome keys are translated across all 20 catalogs.
Manual device/browser and assistive-technology verification, authentic
collaboration review, real version-control/build tools and operational
monitoring remain open beyond these isolated representative simulations.

## C14 simulated device bench

All three rows use concrete `lab-device` fixtures:
`csta.2-cs-02` → `sensor-control`,
`csta.3a-cs-01` → `everyday-controller`,
`csta.3b-cs-02` → `bit-actuator`.
Four scenario versions change targets, actuator limits and starting coordinates,
so fresh tasks change real inputs and computed answers.

`pixel-device-bench.ts` decodes analog or four-bit samples, adds calibration
offset, computes sample age, and applies a proportional controller with a
deadband and safe-stop state for old readings. Requested output is clamped to
the actuator limit, converted through an explicit axis/sign frame, and added to
a virtual marker's coordinates once per control tick. Exact-age limits remain
fresh; future timestamps and inconsistent reused samples are rejected.
The sensor timeline is supplied fixture data, not a physical plant or a
velocity/inertia simulation. The bit model is an unsigned register, not an
electrical circuit or general CPU emulator.

Web renders the virtual media scene and trajectory; native renders corresponding
marker coordinates. Both show raw/calibrated values, timestamps, age, requested
and actual outputs, state and saturation. Every run, trace and snapshot is
explicitly simulated; a virtual run never becomes physical experiment evidence.
No device adapter, connection, camera, actuator command, physical action or
measurement is invoked. Creative-media support here is a controlled virtual
marker, not a general scene/game editor.

Bounds: 6 control ticks, 4 input bits, raw readings 0–15, calibration ±5,
gain 1–3, actuator limit 1–8, maximum sample age 0–5 and bounded integer
timestamps/coordinates/settings. Default 256 work units; maximum 96 units for
six ticks. No dynamic code, network calls or real hardware actions occur.
Schema refinement recomputes every tick and final result. Initial task states
contain no future trace or output. Named stale-data, calibration, frame,
bit-order and saturation counterfactuals execute typed alternatives. Generation
respects answer avoidance and fails closed on exhaustion.

## Telemetry and native cursor resume

Both `PixelStudio.tsx` and `PixelStudioNative.tsx` use
`useTeachingTelemetry` for model/reteach beat views, skip, guided/fresh choices,
misconception responses and reteach entry. Events are unscored teaching
participation; they do not establish independent mastery. Provider-free usage
is safe and covered by client tests.

Native honours `TeachingCursorProps`: an explicit `initialCursor` takes
precedence over the in-memory map, validates stage and clamps beat, and maps a
plain variant to the plain view. `onCursorChange` reports stage/beat/variant
changes. This is client resume support, not a claim of durable cross-device
server storage. Existing cursor restoration tests remain part of the final gates.

**Shared-file request — not fixed here:** both shared TeachingTelemetry providers
deduplicate `beatViewed` using only `segmentId + beat`, without stage
(`apps/web/src/components/learner/lesson-shell/teaching/TeachingTelemetry.tsx:56`
and `apps/mobile/src/components/teaching/TeachingTelemetry.tsx:60`).
PIXEL calls the hook for reteach beats, but a previously viewed model beat with
the same index can suppress dispatch. Shared telemetry maintainers should add
stage to that key and update provider tests. No shared provider/runtime file was
edited in this work.

## Learner journeys — server-content audit

“Delivered” below means **an objective-specific server lesson template exists in
the checked-out repository**, not that a production learner journey was executed.
The registered catalogue was queried through `getTemplatesForTutor("pixel")`
and returned exactly four templates. `src/templates/index.ts` registers
`PIXEL_TEMPLATES`, `handoffFor("pixel")` and `allTutorsFor("pixel")`;
the learning-service lesson-shell route imports that catalogue. Generated lesson
availability, feature flags and production publication were not verified.

| Journey objective | Server lesson | Status |
| --- | --- | --- |
| Arrange code blocks so the cat does a trick | `pixel.putting-steps-in-order.v1`; `templates/pixel.ts`; graph refs `csta.1A.AP.8`, `prek.coding.sequence` | Delivered — server lesson exists |
| Read program output, find the square bug and fix the repeat count | `pixel.fix-the-bug-square.v1`; `templates/pixel.ts`; `csta.depth.3.AP.15` | Delivered — server lesson exists |
| Build and debug a step-by-step robot plan | `pixel.stage-handoff.v1`; `templates/handoff.ts`; `csta.1A.AP.8`, `prek.coding.sequence` | Delivered — server lesson exists |
| Build a step-by-step plan that moves Robo to the star | `pixel.all-tutors.v1`; `templates/all-tutors.ts`; `csta.1A.AP.10`, `prek.coding.sequence` | Delivered — server lesson exists |
| Every other implemented PIXEL objective, including all three C14 device objectives | No matching objective-specific lesson-shell template found | **Studio ready, no server lesson — not delivered** |
| The seventeen unresolved human-judged objectives | No computed studio; some have discussion material | Unresolved — not delivered as a deterministic studio |

Content packs were also checked, rather than equating scene availability with a
server lesson. `services/tutor-svc/src/content-packs/pixel.pack.ts` supplies
K–2 instruction/practice for `csta.1A.AP.8`, `csta.1A.AP.10`,
`csta.1A.AP.14`, `csta.1A.CS.1`, and `csta.1A.IC.18`.
`services/tutor-svc/src/modes/codingTutor.ts` references six coding fall-2026
packs registered in `packages/content-pack/src/seeds/index.ts`:
K–2/grade-1/grade-2 contain sequencing, loops/debugging, computing-device and
technology-impact activities; 3–5 adds route revision, events/conditions and
decomposition; 6–8 adds algorithms, variables, flowcharts, procedures, nested
control, repair, handoff and data cleaning; 9–12 adds composite-data algorithms,
module contracts, structures and efficiency. Some seals explicitly say candidate
or self-asserted pending curriculum-owner approval. These are real server-side
activity resources, **not additional registered lesson-shell journey templates**.
The draft Pixel supplement is likewise not a delivered lesson. The P7 program
and algorithm scenes in `packages/content-pack/src/scenes/p7.ts` are fixtures,
not evidence that an objective-specific lesson was served.
No C14 sensor/control/bit-actuator server lesson was found in those sources.

## Open frontend/integration work

Owner: **PIXEL frontend implementation**.

- Prefer real structured lesson content when an explicit supported contract
  exists; `structuredPixelSpec` still returns `null`.
- Qualify browser/device layouts, screen readers and production learner journeys;
  package and component cycles do not establish those.
- Physical adapters, capability/safety limits and evidence separation require
  their own reviewed integration; these studios remain virtual alternatives.
- Keep all seventeen human-judged rows explicit until curriculum owners provide
  honest source/rubric and review contracts.

## Still open on the backend (owner: Claude backend)

- Picture variants beyond Nova's four.
- Web in-process prepare parity.
- Reviewer queues for teaching content, with authorized rubrics, source
  attribution, review receipts and pending-review continuation.
- Invalidating stale evidence when content changes.
- Durable server cursor keyed by learner, assignment and program version;
  server-saved demonstration position across restarts and devices.
- Help/assistance history events.
- Distinct refusal for invalid resume links.
- Saving the learner's picture choice.
- Recording a speaking-example reveal.
- Canonical evidence and artifact APIs, exposure/hint provenance, revision
  histories and independent-task scoring; teaching participation stays unscored.
- A real isolated, resource-limited execution service for learner-authored code;
  these fixture interpreters are not that service.
- Qualified content publication, topic-specific prerequisites and safe
  exhaustion/unsupported-topic continuation.

Attachment preserves any existing `teachingModel`. For a supplied non-null
`realization`, both studios suppress client picture overrides and retain
server-authored copy. Legacy segments keep client plain/theme choices. The shared
strict schema still needs server-realization/evidence integration; this document
does not claim that backend delivery is closed.

## Verification commands

Use Node 24 via `source ~/.nvm/nvm.sh && nvm use 24` in every shell.

```sh
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/lesson-shell test
# apps/web
pnpm exec vitest run src/components/learner/lesson-shell/teaching
pnpm exec tsc --noEmit
# apps/mobile (outside the pnpm workspace)
npx jest --runInBand --testMatch '**/components/teaching/domains/pixel/**/*.test.tsx'
npx jest --runInBand src/__tests__/components/TeachingTelemetry.test.tsx src/__tests__/components/TeachingStudioNative.test.tsx
npx tsc --noEmit
npm run audit:copy
# repo root
pnpm i18n:audit
git diff --check
```

Package checks cover all 133 catalogue rows, every mapped row's generation,
fourteen bounded interpreters, schemas, avoidance and copy. Both domain registries
contain fourteen kinds and each kind has client teaching-cycle tests. No manual
browser/native visual, assistive-technology, live service journey or physical
hardware qualification is claimed.

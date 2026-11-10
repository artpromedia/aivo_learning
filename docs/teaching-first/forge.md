# FORGE (engineering) teaching-first packet

Branch `devin/teaching-forge`, built on `devin/1794198658-teaching-first-studio`. Curriculum pin: bundle source `96894810696f2a34e34b0f313d42f9a16fffb808`.

## Coverage

| Measure | Count |
| --- | --- |
| Engineering catalogue skills (`subject = "engineering"`) | 124 |
| Mapped to a family, studio kind and default spec | 123 |
| Explicitly unresolved | 1 (`aivo.engineering.5.wind-electromagnet`) |
| Engineering universe entries | 116 (107 referenced by catalogue rows, 9 mapped as universe-only rows) |
| Families in the packet | 12 (E01–E12) |
| Families with a studio | 4 (E01–E04) |

Crosswalk: `packages/lesson-shell/src/teaching/domains/forge-topic-map.ts`. Each row keeps the canonical `skillId`, its `universeIds`, grade and sub-domain, plus `family`, `kind`, `spec` (`focus`, `scenario`, `gradeBand`) and `status`. Four catalogue rows have no universe refs (`ngss.eng.3-5.notebook`, `ngss.hs-ets1-2.stem`, `ngss.stem.capstone`, `prek.stem-engineering.build-test`); two rows reference science universe ids (`u.science.ngss.hs-ets1-2`, `u.science.ngss.hs-ets1-3`). These are kept as-is, not rewritten.

`tests/domains/forge-coverage.test.ts` enumerates the catalogue and fails on any unmapped row, a changed universe ref, or a mapped row whose generated segment is not schema-valid and renderable.

## Family status

| Family | Kind | Focuses | Mapped | Studio (web + native) | Tested |
| --- | --- | --- | --- | --- | --- |
| E01 Engineering design process | `forge_design_cycle` | define, compare, fair_test, iterate, tradeoff, plan_check | yes | yes | package, web, native |
| E02 Structures and forces | `forge_structure` | stability, shapes, beam, truss, stress, sag, ratio | yes | yes | package, web, native |
| E03 Simple machines and mechanisms | `forge_mechanism` | lever, ramp, efficiency, pulley, gears, compound, machine_type | yes | yes | package, web, native |
| E04 Circuits and electronics | `forge_circuit` | closed_loop, series_parallel, ohms_law, led_resistor, fault, logic, rc_charge, scope | yes (1 row unresolved) | yes | package, web, native |
| E05 Materials and manufacturing | — | — | no catalogue rows | no | — |
| E06 Mechatronics and robotics | — | — | no catalogue rows | no | — |
| E07 Energy systems and transportation | — | — | no catalogue rows | no | — |
| E08 Environmental and civil systems | — | — | no catalogue rows | no | — |
| E09 Biomedical and human-centred design | — | — | no catalogue rows | no | — |
| E10 CAD, drawing and modelling | — | — | no catalogue rows | no | — |
| E11 Systems, reliability and testing | — | — | no catalogue rows | no | — |
| E12 Engineering ethics, safety and professional practice | — | — | no catalogue rows | no | — |

E05–E12 are documented proposals: they have no rows in the pinned catalogue, so nothing routes to them. Engines are not built ahead of content to avoid guessed bindings.

The unresolved row is a real catalogue skill: `aivo.engineering.5.wind-electromagnet` (grade 5, circuits, universe ref `u.engineering.aivo.circuits.5.wind-electromagnet`). Its evidence requires comparing coil turns on matching iron cores at the same current and counting lifted clips. None of the existing circuit engines models magnetic pickup or coil turns. It therefore remains explicitly unresolved, owned by FORGE frontend, until a deterministic virtual coil-turns board and reviewed teaching content exist; routing it to an unrelated circuit focus would misrepresent the objective. No new skill is invented.

## Runtime integration and delivery

All four studio kinds call `useTeachingTelemetry()` on web and native: model/reteach beats (including the all-steps view), guided/fresh checks with attempt count, correctness and hints, misconception answers, reteach entry and skip. Events are unscored assistance only, never independent evidence or mastery. Model and reteach beat indices occupy separate ranges so the provider's per-segment beat deduplication does not swallow reteach views.

Native accepts `TeachingCursorProps` through `TeachingStudioNativeProps`, restores validated stage and bounded beat from the server (or the current device's in-memory cursor), and reports subsequent moves via `onCursorChange`. Web keeps sessionStorage compatibility with the server cursor bridge. Teaching examples still pass the existing scored-answer avoidance guard; telemetry adds no answer-reveal path.

These are implemented studio surfaces, not a claim that all 123 mapped objectives have delivered learner journeys. The server content pack contains the FORGE “Strongest shape” lesson (`forge-strongest-shape`, objective: test shapes and pick one strong enough to hold a bridge). Other mapped objectives require an actual server lesson before their journeys may be marked delivered.

The client and root entry points only add the FORGE-owned barrel; no telemetry, session, shell, runtime contract, shared types or other tutor files are changed.

shared_file_requests (gate blockers outside FORGE scope):
- Shared lesson-shell owner: export `teachingVariantSourceLabelKey` from the root entry point as well as client; the existing entry-points parity test fails on this pre-existing client-only export.
- Nova owner: the existing `6.RP.A.3a` topic uses `roundTo: 1000` and produces `0.667`, failing the package coverage test's two-decimal maximum.
- Shared mobile owners: lint errors in `lessonShell.tsx` (unused `TeachingVariantSource`) and `teaching-scenes/index.tsx` (missing component display name).

## How a segment is built

- `forge-schema.ts`: shared strict zod schema. Each kind's schema re-derives every row, verdict and figure from the inputs with the engine and rejects any mismatch, a wrong correct index, a flipped claim, a fresh task equal to the guided one, extra keys such as `score`, or a task state that shows results or pass/fail marks.
- Engines (`forge-design.ts`, `forge-structures.ts`, `forge-mechanisms.ts`, `forge-circuits.ts`) are pure functions of fixed scenario inputs. Every simulation is deterministic. Circuits are low-voltage (9 V or less) and virtual; no step asks a learner to build, cut, heat or power anything.
- Segment: worked beats (captions, `why` on the key beat) → guided task (three choices, two distractors each with feedback from a named misconception, two hints) → misconception claim with yes/no feedback and a specific reteach → fresh task with a different scenario.
- `attachForgeTeachingSegments` fills the first plain learn/teach step. It prefers the step's own `forge.teaching-spec/v1` structured content, then `graphSkillIds`, then `skillCode`. It skips adaptive (`~a1`) and reteach steps, keeps existing teaching, and drops scenarios whose answers match the scored task's answers. Unresolved or unknown ids attach nothing.
- Personalisation: themes only swap nouns (e.g. a lever becomes a seesaw) so the numbers and construct stay the same. A plain version is always first and one tap away.

## Quality checks

- `tests/domains/forge.test.ts`: per kind — schema validity in all grade bands, determinism, engine-consistency tampering, no-leak, unscored; attach behaviour.
- `tests/domains/forge-copy-lint.test.ts`: no ids/enums/`undefined`/`NaN` in learner copy, plural agreement, distinct example-specific distractor feedback, honest claims, plain prek-2 vocabulary.
- `tests/domains/forge-dump.test.ts`: `FORGE_DUMP=/path/out.txt npx vitest run tests/domains/forge-dump.test.ts` writes every topic's full script for review.
- Web: `apps/web/src/components/learner/lesson-shell/teaching/domains/forge/ForgeStudio.test.tsx`. Native: `apps/mobile/src/components/teaching/domains/forge/__tests__/ForgeStudioNative.test.tsx`.

## Open scope

| Item | Owner |
| --- | --- |
| E05–E12 studios: need canonical catalogue rows first | Curriculum / skill-graph owners, then FORGE frontend |
| `aivo.engineering.5.wind-electromagnet`: needs an electromagnet coil-turns test board | FORGE frontend |
| prek-2 mechanism copy still states forces in newtons; a counting-only variant is pending | FORGE frontend |
| The native test sits under `domains/forge/__tests__`, which the mobile `jest.config.cjs` `testMatch` does not include; run it with `npx jest --testMatch '**/teaching/domains/forge/__tests__/*.test.tsx'` | Shared mobile config owner |
| `TeachingSegment.model` in `teaching-segment.ts` only types Nova models; FORGE casts through `unknown` | Shared teaching-engine owner |

## Backend dependencies (FORGE backend packet)

- Server cursor and assistance ledger: wired to teaching-runtime/v1 through the existing provider and native cursor callback. Teaching only acknowledges the teach step through `onDone`; assistance events never write scores or mastery.
- Artifacts: no learner design notebooks, measurements or photos are stored. Learner-entered data needs the backend artifact store.
- Review queues: no teacher review of design work exists yet; capstone and notebook skills need the review queue before learner artifacts can be assessed.
- Still open (owner: Claude backend): picture variants beyond Nova's four, web in-process prepare parity, reviewer queues for teaching content, and invalidating stale evidence when content changes.

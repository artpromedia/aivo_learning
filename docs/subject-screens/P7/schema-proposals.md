# P7 additive schema contracts

Implemented in `packages/content-pack/src/p7-activities.ts` and `scene-spec.ts`. These are additive SceneSpec band activities, not changes to the existing domain-task versions.

| kind | Stimulus (no correctness key) | Bounds / cross-field validation |
|---|---|---|
| timeline | mode then-now/sequence/span; events; labelled slots; optional zoom slotIds and links | 2–10 events/slots; unique IDs; then-now has 2 slots; sequence matches event count; zoom references slots |
| casefile | 1–5 dated source/scenario/document/perspective/case/article cards; 1–5 questions | bodies <=600 characters; choice options required; dates required for source/document/case/article; bounded unique IDs |
| classify | glyph items and patterned bins | 2–10 items, 2–4 bins; unique IDs |
| mapgrid | cells, terrain, markers, labels, legend/compass, optional axes/numeric layers/flows, questions | 3–10 columns × 3–8 rows <=80 cells; lengths/indices/coordinates checked; <=5 layers, <=40 flows |
| datachart | bar/line; axis names/unit; patterned series and categories; questions | 1–3 series, 2–12 categories/points; equal lengths |
| flow | chain/tree/network/flowchart; shaped nodes and directed/undirected edges; task/start | 2–12 nodes, <=60 edges; unique IDs and referenced endpoints/start |
| program | cards/blocks/text; palette; optional seed/world/input names/visible tests; maxSteps; trace/questions | world <=20×20; bounded walls and coordinates; 1–2000 interpreter budget; <=20 inputs/tests; AST depth and array bounds |
| algoviz | bubble/selection/insertion/linear/binary; values/target; questions at frames | 3–10 values; <=5 questions; valid trace frame references; binary input sorted |

All objects are strict. Labels/IDs/numbers are bounded. Refer to the executable schemas for each field's exact maximum; this table is not a second validator.

## New server answer kinds

- `assign: {kind:"assign", accepted: Record<string,(string|number)[]>}`: accepted keys reference activity event/item/question IDs (or pick/link keys). Response `{assigned: Record<string,string|number>}`; every accepted key must be present as an own property and include its submitted value. Extra keys do not improve or invalidate correctness. Multi-card sets are sorted comma-joined IDs.
- `path: {kind:"path", from, to, mustVisit?, maxSteps?}`: response `{path:string[]}`. Existing nodes, exact endpoints, ordered mustVisit, valid consecutive edges, reverse only for non-directed edges; at most maxSteps edges (default 2000). Answer-key helper chooses deterministic shortest BFS path, visiting waypoints in listing order, and throws if unavailable.
- `program: {kind:"program", solution?:PixelProgram, hiddenTests?:PixelTestCase[]}`: response `{program:PixelProgram}`. The optional TypeScript/schema field is **required by scene superRefine** and must pass all visible + hidden tests and any world goal. The answer-key helper clones solution; it does not submit a debugging seed. No-world/no-test program answers are invalid. Tracing may use assign instead.

Pixel expressions support finite numeric literals, variables, arithmetic/comparison/boolean operations and world senses. Statements support move/turn/repeat/while/if/set/change/say/on. AST arrays <=100 per block, statement nesting 8 and expression nesting 12. The budget counts statements, expressions and loop iterations. Division truncates toward zero. Server tests compare ordered outputs exactly; errors, budget exhaustion and unmet world goals fail. Start handlers run once; tap handlers are not dispatched by the start evaluator.

## Projection and existing domain schemas

Server-held correctness fields live **only in scene.answer**, never bandActivity. `projectSceneForClient` strips accepted, from/to/mustVisit/maxSteps path rules, solution and hiddenTests via the registered answer-field table. Shared projected types expose stimulus and answer kind, not keys. Visible test inputs/expected output and debugging seeds intentionally remain stimulus.

CHR-SEQ@v1, CHR-SRC@v1, ATL-MAP@v1 and PIXEL-CODE@v1 remain valid existing domain schemas/routes. P7 respectively supplies timeline, casefile, mapgrid and program/algoviz band surfaces; it neither aliases nor silently upgrades those domain payloads. PRE_SYMBOLIC can continue using existing picture-choice/domain alternatives. No domain schema version, generator prompt or dependency was changed.

# Cross-subject learning-pattern library (draft for Gate A)

"Patterns, not pages": each pattern is one reusable interaction with a deterministic answer contract, a `describeState()` screen-reader text, keyboard/switch operation, and four densities (Pre-K to 2, 3 to 5, 6 to 8, 9 to 12) chosen from the learner's **age** band, with content from the **instructional** level (`band-model.md`). Each must also render the five functioning levels (`STANDARD`, `SUPPORTED`, `LOW_VERBAL`, `NON_VERBAL`, `PRE_SYMBOLIC`, `packages/level-transforms/src/types.ts:22`) and exist on web and native (or carry a dated entry in `docs/mobile-parity-design/03-exception-matrix.md`).

Pattern IDs are used in `coverage-matrix.csv` (`pattern ID`). "Reuse" names existing code on the base tree; "new" means nothing reusable was found.

| ID | Pattern | Subjects / sub-domains served | Bands | Existing code to reuse |
|---|---|---|---|---|
| P-NUMLINE | Number line (whole, fraction, decimal, integer; open number line) | Math: fractions and decimals, number system, OA (jumps), measurement (rulers); Science: scales | PK-2 to 9-12 | `apps/web/src/components/learner/stage/band/FractionLine.tsx`, `apps/mobile/src/components/stage/band/FractionLineNative.tsx`; SceneSpec `fracline` (`packages/content-pack/src/scene-spec.ts:301`) |
| P-TRAY | Manipulative tray (counters, ten-frames, base-ten blocks, coins, algebra tiles, fraction bars) | Math: counting, OA, place value, money, EE (tiles); Science: sorting materials | PK-2, 3-5, 6-8 | Stage `manipulate` primitives `ring/bin/tile` (`scene-spec.ts:63`), `StageScene.tsx`, `StageSceneNative.tsx`; tap-tap/drag from `@aivo/stage-engine` |
| P-SORT | Sort bins (classify into 2-4 labelled bins) | Math geometry; Science matter, living/non-living; Reading vocabulary; PE nutrition; Music dynamics; Art color; Geography places | all | Stage `bin` primitive, scenes `nova-sort-by-shape`, `spark-sink-or-float`, `muse-warm-or-cool-colors` |
| P-SEQ | Sequencer (order steps/events/cycles) | Reading story order; Science life cycles; EF routines; Engineering process; Life skills daily living; WL sentence assembly | all | lesson-shell `order` step kind (`packages/lesson-shell/src/types.ts:87`); Stage `tile` primitive; `CHR-SEQ@v1`, `COMP-SEQ@v1`, `FRG-PROC@v1` surfaces |
| P-GRAPH | Graph canvas (plot points, lines, curves; linked equation) | Math functions, coordinate geometry, Algebra I/II, precalc/trig; Physics motion graphs | 6-8, 9-12 | `CoordinatePlane.tsx`/`CoordinatePlaneNative.tsx`, `FunctionGrapher.tsx`/`FunctionGrapherNative.tsx` (linear only, `funcgraph` = 2 points) |
| P-DATA | Data table with linked chart (bar, dot, line, scatter, box) | Math measurement and data, ratios, statistics; Science practices, earth systems; Geography climate; Engineering testing; Economics | 3-5 to 9-12 (picture graphs PK-2) | `NOVA-RATIO@v1` table surface (`apps/web/src/components/learner/lesson-shell/domain/surfaces.tsx`); `SPARK-POE@v1` observation rows; new chart base (P1 kit) |
| P-MEASURE | Measurement tools (protractor, ruler, clock, scale, thermometer) | Math measurement, angles; Science measurement | PK-2 to 6-8 | `AngleTool.tsx`/`AngleToolNative.tsx` (`angle`) |
| P-EQN | Equation workbench (balance, step-by-step transforms, word-problem staging) | Math OA word problems, EE, Algebra I/II | 3-5 to 9-12 | `BalanceAlgebra.tsx`/`BalanceAlgebraNative.tsx` (`balance`); `NOVA-WP@v1` staged workspace (`domain/comprehension.tsx:356`, web only) |
| P-NOTATE | Notation editor (math expressions, chemical formulas/equations) | Math EE/Algebra; Chemistry | 6-8, 9-12 | new; domain capability lists `accessible-math-notation` (`packages/content-pack/src/domain-capabilities.ts`) but no editor exists |
| P-PROOF | Proof builder (statement-reason cards, flow proof) | Math Geometry (HSG.CO) | 9-12 | new; can extend P-SEQ ordering + P-DIAGRAM marks |
| P-TIME | Timeline (place events on a scaled line; spans) | Social studies history; EF time awareness; Science earth history | all | `CHR-SEQ@v1` surface; scratch-pad `timeline` template (`packages/scratch-pad/src/coverage-matrix.ts`); scenes `chrono-*` |
| P-MAP | Map (locate, layer, route, region) | Geography all; Social studies; Environmental science | all | `ATL-MAP@v1` surface; scratch-pad `map` template; scene `atlas-land-or-water` |
| P-SIM | Simulation with variable controls (learner-stepped, play/pause/step/reset, step-only under reduced motion) | Science all; Engineering structures/machines/testing; Math probability; PE | 3-5 to 9-12 (PK-2 as cause/effect taps) | `SPARK-POE@v1` (predict-observe-explain); mocks `spark68`, `spark912`, `forge912` (`docs/stage-implementation/BAND-INTERFACES-BACKLOG.md`); no engine yet |
| P-DIAGRAM | Diagram builder (label, connect, assemble: cells, circuits, free-body, shapes) | Science life/physics; Engineering circuits/systems; Math geometry; Coding systems | 3-5 to 9-12 | scratch-pad `flowchart` template; mock `forge68` (circuits); Stage `zone` primitive for label targets |
| P-TEXT | Text annotator / evidence highlighter (select spans, tag claim/evidence, source cards) | Reading literature/informational/argument; Social studies sources; WL interpretive reading; Art critique | 3-5 to 9-12 | `EvidenceHighlighter.tsx` (web only), `SAGE-COMP@v1`, `CHR-SRC@v1`, `LING-R@v1` surfaces |
| P-WRITE | Structured writing composer (frames, sentence builder, plan → draft → revise) | Writing all; Engineering defining problems; WL presentational writing | all | `SAGE-WRI@v1`, `LANG-SENT@v1`/`LANG-TENSE@v1` (web only, `domain/comprehension.tsx:648`), `FRG-OUT@v1`, `LING-W@v1`; scratch-pad `sage-essay-plan` |
| P-CODE | Code editor (grid robot → blocks → text with tests) | Coding all | all | `CodeGrid.tsx`/`CodeGridNative.tsx`; `PIXEL-CODE@v1`; mocks `pixel68`, `pixel912` |
| P-REC | Recorder (speak, read aloud, rehearse; never scored on speed) | Reading fluency; Speech; WL presentational speaking | all | lesson-shell `speak` step kind; `SAGE-FLU@v1`, `ECHO-COMM@v1`, `LING-S@v1`; mocks `echo68`, `echo912` |
| P-CANVAS | Canvas (ink/draw/trace; InkAssessor non-blocking) | Writing handwriting; Art; WL scripts; Math sketch | all | `InkLayer.tsx`, `InkPanel.tsx`, `InkCanvasNative.tsx` (`ink` step kind); scratch-pad `blank`; `MUSE-PROC@v1` |
| P-BRANCH | Branching scenario (choices with consequences, no shaming) | SEL; Life skills safety; Civics; WL interpersonal; Coding impacts | all | scene `harmony-kind-or-try-again`; mocks `harmony68`, `lingua912` |
| P-MUSIC | Rhythm pads and music notation | Music rhythm, notation, harmony | all | `RhythmPads.tsx`/`RhythmPadsNative.tsx` (`pads`), `CAD-BEAT@v1`, `CAD-NOTE@v1`; mocks `cadence68`, `cadence912` |
| P-CHECKIN | Check-in and reflection (feelings, confidence; never scored) | SEL self-awareness; all subjects' reflect steps | all | lesson-shell `checkin`/`reflect` step kinds; `HAR-ID@v1` |
| P-PLAN | Planner / allocator (budget, schedule, training plan) | Life skills money; EF planning; PE fitness; Economics | 6-8, 9-12 (simple PK-5 versions) | `COMP-SEQ@v1`; mocks `compass68`, `compass912`, `vigor68`, `vigor912` |
| P-MOVE | Movement counter (learner-paced, never a timer) | PE motor skills | PK-2, 3-5 | `move` step kind; scene `vigor-5-frog-jumps` |
| P-CHOICE | Audio-first picture/word choice (Pre-K to 2 pre-reader default) | Reading print/phonics/phonological; Speech AAC; WL vocabulary; Music listening | PK-2 primarily, all | Stage `choice` answers; `mcq` step kind; `SAGE-DEC@v1` (needs tap-to-hear tiles, P1 D), `ECHO-COMM@v1`, `LING-L@v1` |
| P-LIT-COMPOSE | Structured writing composer | Writing: sentence construction; World languages: presentational writing | Pre-K to 2, 6 to 8, 9 to 12 | P6 Compose band activity |
| P-LIT-ORGANIZER | Writing organizer | Writing: planning; World languages: language structures | Pre-K to 2, 6 to 8, 9 to 12 | P6 Organizer band activity |
| P-LIT-TRACE | Trace and stroke-order practice | Writing: handwriting; World languages: scripts and writing systems | Pre-K to 2, 6 to 8, 9 to 12 | P6 Trace band activity; tracing is unscored |
| P-LIT-SOUNDBOX | Soundbox phonological practice | Reading: phonological awareness | Pre-K to 2 | P6 Soundbox band activity |
| P-LIT-READER | Reader with accessible settings | Reading: print, fluency, pacing, culture; World languages: interpretive reading | Pre-K to 2, 6 to 8, 9 to 12 | P6 Reader band activity with non-timed pacing |
| P-LIT-ANNOTATE | Passage annotation | Reading: comprehension and evidence | Pre-K to 2, 6 to 8, 9 to 12 | P6 Annotate band activity |
| P-LIT-LISTEN | Listen and respond | Reading and world languages: interpretive listening | Pre-K to 2, 6 to 8, 9 to 12 | P6 Listen band activity |
| P-LIT-REHEARSE-MIRROR | Speech mirror practice | Speech: modeling | Pre-K to 2 | P6 Rehearse component; model playback uses Stage speech |
| P-LIT-REHEARSE-RETELL | Speech retell rehearsal | Speech: narrative retell | Pre-K to 2 | P6 Rehearse picture-sequence activity |
| P-LIT-REHEARSE-PRESENT | Presentation rehearsal | Speech: presentational speaking | 9 to 12 | P6 Rehearse component; participation is not scored |
| P-LIT-REHEARSE-INTERVIEW | Interview rehearsal | Speech: interview practice | 9 to 12 | P6 Rehearse component; participation is not scored |
| P-LIT-CONVERSE-TURNS | Conversation turns | Speech: pragmatics and social communication | 6 to 8 | P6 Converse transcript, turn cues, and assignments |
| P-LIT-CONVERSE-CONVERSATION | World-language conversation | World languages: interpersonal communication | 6 to 8 | P6 Converse with French politeness goal |
| P-LIT-LISTEN-MATCH-WL | Spanish listening match | World languages: interpretive listening | Pre-K to 2 | P6 Listen match (`es-ES`) |
| P-LIT-ORGANIZER-TIMELINE-WL | Spanish tense timeline | World languages: language structures | 6 to 8 | P6 Organizer timeline (`es-ES`) |
| P-LIT-COMPOSE-WL | Spanish sentence composition | World languages: presentational writing | 9 to 12 | P6 Compose sentence (`es-ES`) |

## Notes
- The six flagship band interfaces are instances of P-NUMLINE, P-MEASURE, P-EQN, P-GRAPH (two) and P-TEXT; P1 should lift their shared parts (support rail `BandSupportRail.tsx`, support ladder `useSupportLadder.ts`) into the workbench kit rather than copy them.
- Patterns P-NOTATE, P-PROOF, P-SIM (engine), P-DIAGRAM and the chart half of P-DATA have no reusable code; they carry most of the remaining effort (see `gap-report.md`).
- Statistics, probability, trigonometry, geometric proof, chemistry, physics and earth/space science (finding 9) all depend on P-DATA, P-SIM, P-GRAPH (non-linear), P-PROOF, P-NOTATE and P-DIAGRAM.
- Gate A: per owner decision 5, each pattern prototype is a real component in the internal design-system gallery (`apps/web/src/app/design-system`), judged by screenshots of all four densities and five levels.

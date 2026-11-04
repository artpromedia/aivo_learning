# P1b domain task patterns

Every row below is a schema-backed card rendered through the existing
`DomainTaskPanel` registry. The fixture is synthetic and is not lesson content.
The client still submits the existing `{ schema, value }` response and does
not evaluate correctness. Refer to each schema's current renderer and server
scorer for the exact `value` contract; P1b introduces no response-shape changes.

| Schema | Purpose / sub-domain | Bands and phases | Response / state model |
| --- | --- | --- | --- |
| NOVA-RATIO@v1 | Ratio tables and proportional reasoning | prek2, g35, g68, g912; represent → solve | Existing table-cell response; each selection/edit is state; server scores. |
| SAGE-DEC@v1 | Word decoding | All four registers; hear/inspect → respond | Existing word response; prompt and target remain authored content. |
| SAGE-FLU@v1 | Oral reading fluency | All registers; read → reflect | Existing passage response; any fluency measure remains server-side. |
| SAGE-COMP@v1 | Reading comprehension | All registers; read → answer | Existing question/choice response; server scores authored answers. |
| SAGE-WRI@v1 | Written expression | All registers; plan → write → review | Existing text response; no client rubric or grading. |
| ECHO-COMM@v1 | Functional communication | All registers; express → confirm | Existing choice/AAC response; unscored participation remains unscored. |
| PIXEL-CODE@v1 | Programming and sequencing | All registers; build → run → inspect | Existing code/run response; execution is isolated by existing runtime. |
| MUSE-PROC@v1 | Creative process | All registers; plan → create → reflect | Existing process response; reflection/participation follows registry mode. |
| SPARK-POE@v1 | Predict, observe, explain | All registers; predict → observe → explain | Existing response object; evidence and explanation are not inferred by client. |
| CHR-SEQ@v1 | Historical/event sequencing | All registers; inspect → order → explain | Existing ordered-item response; server decides correctness. |
| CHR-SRC@v1 | Source and evidence analysis | All registers; inspect → select → explain | Existing source-selection response; evidence claims remain server-side. |
| ATL-MAP@v1 | Maps and route reasoning | All registers; locate → route → describe | Existing route response; each step is retained as authored. |
| CAD-BEAT@v1 | Rhythm and beat | All registers; listen → perform → repeat | Existing beat response; no scoring rule added in presentation. |
| CAD-NOTE@v1 | Musical notation | All registers; inspect → identify → respond | Existing notation response; content glyphs are retained. |
| VIG-HLTH@v1 | Health and wellbeing | All registers; notice → choose → reflect | Existing response; participation is never client-graded. |
| LING-L@v1 | Target-language listening | All registers; listen → interpret → respond | Existing listening response; audio-first only if read-aloud is available. |
| LING-R@v1 | Target-language reading | All registers; read → interpret → respond | Existing reading response; never automatically read aloud. |
| LING-S@v1 | Target-language speaking | All registers; plan → speak → confirm | Existing speech/choice response; speech capture remains optional. |
| LING-W@v1 | Target-language writing | All registers; plan → write → review | Existing text response; keyboard/handwriting alternatives unchanged. |
| FRG-OUT@v1 | Design/product output | All registers; plan → create → share | Existing output response; camera is not required. |
| FRG-PROC@v1 | Design process | All registers; imagine → plan → make → reflect | Existing process response; process evidence remains authored. |
| COMP-SEQ@v1 | Everyday/task sequencing | All registers; inspect → order → confirm | Existing ordered-item response; selection order is preserved. |
| HAR-ID@v1 | Feelings and self-identification | All registers; notice → identify → optionally share | Existing multi-answer response; sharing remains skippable. |
| NOVA-WP@v1 | Word problems | All registers; understand → facts → represent → solve → check | `task-support@v1` response; server scorer owns dimension evidence. |
| LANG-SENT@v1 | Sentence formulation | All registers; idea/model → compose → review | `task-support@v1` composition response; no client grammar scoring. |
| LANG-TENSE@v1 | Tense and time reference | All registers; meaning → form → use | `task-support@v1` response; scorer remains authoritative. |

## Shared access and presentation contract

`domainSurfaceVariant(schema, register, level, opts?)` supplies register, level,
audio-first, typing visibility, chunking, switch scanning, partner-note, and
prompt-length flags. Modes map to STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL,
or PRE_SYMBOLIC; `safe_unknown` maps conservatively to SUPPORTED. All levels
retain the same schema and response contract. STANDARD keeps the authored
layout; SUPPORTED reduces load; LOW_VERBAL prioritizes pictures/audio;
NON_VERBAL adds switch and partner supports; PRE_SYMBOLIC uses the separate
production route and a single large causal target. No diagnosis or level label
is shown to learners. The `safeUnknown` variant option preserves the SUPPORTED
supports while leaving multi-part activities unchunked until an explicit
presentation mode is known; explicit `supported` continues to chunk.

Controls remain native HTML/RN controls with keyboard, mouse, touch, screen
reader and switch semantics. Existing AAC, voice, handwriting and camera
alternatives are not removed or claimed where not implemented. Audio-first
requires both an allowlisted schema and a supplied `readAloud` callback. LING-R
is intentionally excluded. Screen-reader descriptions use the authored
prompt/labels; no hidden answer is announced. Register-aware sizing uses the
learner-surface tokens. P1b does not change scoring mode or server behavior.

## Per-schema response and accessibility contracts

All bands are usable in `prek2`, `g35`, `g68`, and `g912`. Each row describes
the current presentation and answer value only; correctness, scoring evidence,
and receipts stay with the server.

| Schema | Value contract and scorer | States, response mode, screen-reader model, audio |
| --- | --- | --- |
| `NOVA-RATIO@v1` | `{ cells: Record<row:col, string> }`; Nova, graded. | Given / editable / submitted table; locale decimal input. Row/column labels name blanks; no audio-first control. |
| `SAGE-DEC@v1` | `{ construct, answers: { text } }`; Sage, graded. | Hear / choose or type / submit. At `prek2`, a listed target is hidden and “Listen, then tap the word you hear” is shown; word tiles, Hear target, and Type instead appear only with `readAloud`. Readers see static word chips and textarea. Prompt and tile labels are spoken; no answer leaks into prompt. |
| `SAGE-FLU@v1` | `{ construct, answers: { text } }`; Sage, graded. | Passage / response / submit; labelled passage and field. Hear is available only with callback. |
| `SAGE-COMP@v1` | `{ construct, answers: { qN: choice } }`; Sage, graded. | Passage and one question at a time when explicitly chunked; Back/Next retains drafts. Choices use radio semantics; question, choices, and part are announced. Hear only with callback. |
| `SAGE-WRI@v1` | `{ construct, answers: { text } }`; Sage, graded. | Prompt / text entry / submit; labelled textarea. No audio-first control. |
| `ECHO-COMM@v1` | `{ message: string }`; Echo, gentle. | AAC board / appended message / submit. Tile labels are spoken, scan status is polite; Hear message requires callback. |
| `PIXEL-CODE@v1` | `{ program: string }`; Pixel, graded. | Build / run / inspect / submit; labelled code field and output status. Keyboard text entry is the alternative to direct manipulation; no audio-first control. |
| `MUSE-PROC@v1` | `{ work, reflection }`; Muse, unscored-reflective. | Plan / make / reflect / submit; labelled work and reflection fields. No client grading or audio-first control. |
| `SPARK-POE@v1` | `{ prediction, observations, explanation }`; Spark, graded. | Predict / observation rows / explain / submit; DataTableChart headers and field labels define the table. No audio-first control. |
| `CHR-SEQ@v1` | `{ order: string[] }`; Chrono, graded. | Inspect / reorder / submit; Sequencer labels items and move actions, with tap-tap and keyboard reorder. Hear only with callback. |
| `CHR-SRC@v1` | `{ comparison, sourceIds }`; Chrono, graded. | Read source / select / compare / submit; source title and snippet are labelled; no audio-first control. |
| `ATL-MAP@v1` | `{ route: string[] }`; Atlas, graded. | Locate / order route / submit; Sequencer names route nodes and movement actions. No audio-first control. |
| `CAD-BEAT@v1` | `{ tapOffsetsMs: number[] }`; Cadence, graded. | Hear or observe / tap beat / submit; large pad and beat count are labelled; reduced-motion mode needs no animation. Hear only with callback. |
| `CAD-NOTE@v1` | `{ notes: string[] }`; Cadence, graded. | Inspect / select notes / submit; note choices are named controls. Hear only with callback. |
| `VIG-HLTH@v1` | `{ choice, note, participation: true }`; Vigor, gentle. | Notice / choose / reflect / submit; labelled choices and optional note, never client-graded. Hear only with callback. |
| `LING-L@v1` | `{ text: string }`; Lingua, graded. | Listen / interpret / type / submit; named answer field. Hear only with callback. |
| `LING-R@v1` | `{ text: string }`; Lingua, graded. | Read / interpret / type / submit; passage and input are labelled. Hear is never rendered, even if callback exists. |
| `LING-S@v1` | `{ text: string }`; Lingua, graded. | Plan / speak or type / submit; speech capture is optional and labelled text fallback remains. No default Hear. |
| `LING-W@v1` | `{ text: string }`; Lingua, graded. | Prompt / write / submit; labelled text field. OS dictation may be an input alternative; no audio-first control. |
| `FRG-OUT@v1` | `{ build, testNote, revise }`; Forge, gentle. | Plan / make / test / revise / submit; explicit chunked modes show one stage with persistent drafts. Stage title and pager status are announced. |
| `FRG-PROC@v1` | `{ build, testNote, revise }`; Forge, gentle. | Imagine / plan / make / reflect / submit; same staged draft contract and accessible stage navigation. |
| `COMP-SEQ@v1` | `{ order: string[] }`; Compass, graded. | Inspect / reorder / submit; Sequencer exposes tap-tap, move buttons, keyboard order, and spoken item names. Hear only with callback. |
| `HAR-ID@v1` | `{ selected: string[] }`; Harmony, gentle. Optional share uses `{ shareRequested: true, selected }`. | Notice / multi-select / optionally share / submit; labelled checkboxes; share is skippable to `/learner/calm?from=harmony`. Hear only with callback. |
| `NOVA-WP@v1` | Strict task-support word-problem response; Nova, graded. | Understand / facts / represent / strategy / solve / check drafts; labelled choices and fields, progress status; server binding and scorer own evidence. Audio is callback-gated. |
| `LANG-SENT@v1` | Strict task-support sentence-composition response; Lingua, graded. | Model / compose / review; labelled choice and text controls with retained drafts and polite receipt status. Audio only when permitted and callback exists. |
| `LANG-TENSE@v1` | Strict task-support tense/time response; Lingua, graded. | Meaning / form / use; labelled choices and text entry, with phase and receipt announced. No automatic Hear. |

## Level, register, and response-mode matrix

| Setting | Presentation contract |
| --- | --- |
| `STANDARD` | Full authored prompt, no forced chunking or scan. |
| Explicit `SUPPORTED` | Chunkable tasks show one stage/question at a time; parent-owned drafts persist through Back/Next. |
| `safe_unknown` | Uses `SUPPORTED` support flags but `chunked: false`; unknown context never assumes chunking helps. |
| `LOW_VERBAL` | Short prompt, choice-first where supported, typing behind a disclosure where configured. |
| `NON_VERBAL` | Short prompt, partner note, tile/sequence scan with Next choice/Select and polite current-choice status. |
| `PRE_SYMBOLIC` | Production route stays authoritative; domain flags do not replace it. When rendered, the surface offers large targets and partner note. |
| `prek2` | 72px target; prompt/body/label 28/20/18px; gap/padding 24/24px; max choices 4. |
| `g35` | 64px target; prompt/body/label 24/18/16px; gap/padding 20/20px; max choices 6. |
| `g68` | 48px target; prompt/body/label 20/16/14px; gap/padding 16/16px; max choices 8. |
| `g912` | 44px target; prompt/body/label 18/16/14px; gap/padding 12/16px; max choices 10. |

Touch and mouse use native controls. Keyboard users can tab and activate
choices; radio tiles support arrow keys and sequences have move actions.
Screen readers receive prompt/legend/field labels, radio or checkbox state,
and polite scan/chunk status. Switch activation uses scan controls where
present. AAC can use tiles and the OS text-entry bridge; eye gaze can use
platform focus, dwell, or partner activation. Voice may use OS dictation for
editable text. Handwriting and camera are not built into these renderers;
text, tiles, and partner-assisted selection remain alternatives. Partner
notes are cues, not an integrated partner-device claim.

## Backend and generator dependencies

No generator, scorer, task-support validator, dependency, or response schema
changed for P1b. Future authoring may want an optional server-authored audio
asset/target reference for SAGE-DEC; it must not move correct-answer content or
scoring rules to the client. The existing `readAloud` callback is the current
control gate. No dependency proposal is required.

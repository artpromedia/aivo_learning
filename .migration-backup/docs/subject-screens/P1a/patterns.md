# P1a implemented learning patterns

This is the Gate A inventory for the nine reusable web kit patterns, six
`BandActivity` kinds, and the learner-register stage demo. The gallery fixtures
are synthetic and do not claim to be shipped curriculum. Planned P-* records
remain in the registry but are not rendered as implemented cards.

## Shared interaction and register contract

Each card uses the normal semantic HTML controls exposed by its component:
keyboard focus and activation are supported; screen readers receive labelled
controls plus a polite status where the component exposes changing state;
OS switch access can traverse and activate those controls. No bespoke AAC,
eye-gaze, in-app voice-recognition, handwriting-recognition, or camera
integration is claimed. AAC may use the operating system's text-entry and
activation bridge; eye-gaze users may use the platform's standard focus/dwell
activation or a partner-operated control; voice may use OS dictation for
editable text and otherwise a partner-operated semantic control. Handwriting
and camera input are not required for these patterns: use the pattern's
keyboard, choice, or partner-assisted alternative. The `NON_VERBAL` sort card
also exposes its own single-switch scan interaction.

The exact generated register values used by the cards are:

| Register | Prompt / body / label (px) | Target (px) | Gap / padding (px) | Coach (px) | Motion budget | Celebration cap | Max choices |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: |
| `prek2` | 28 / 20 / 18 | 72 | 24 / 24 | 96 | full | 26 | 4 |
| `g35` | 24 / 18 / 16 | 64 | 20 / 20 | 96 | full | 26 | 6 |
| `g68` | 20 / 16 / 14 | 48 | 16 / 16 | 96 | structured | 26 | 8 |
| `g912` | 18 / 16 / 14 | 44 | 12 / 16 | 58 | quiet | 10 | 10 |

Source: `packages/design-tokens/src/generated/tokens.ts` (`NATIVE_TOKENS.register`); web components consume the matching `--register-<band>-*` CSS variables. Every card lists the register values relevant to its layout; the full token tuple above records all values, including coach and motion settings.

## Workbench kit

### `kit-frame` — composed equation workbench

- **Purpose / P-* served:** compose prompt, tool rail, response zone and support rail; P-EQN (P-TRAY is the parallel manipulative-tray pattern).
- **Subdomains / bands:** Math word problems and operations; fixture `ccss-math.3.OA.A.1`, grade 3–5; the reusable frame is register-aware across all four bands.
- **Phases / states:** prompt → grouped-apples counter and stepper → numeric response → check; empty, edited, incorrect/correct feedback, and hint 1 / hint 2.
- **Functioning-level variants:** STANDARD uses the full frame. The level note is shown for the other levels; the fixture has no level-specific choice-reduction prop.
- **Response modes:** keyboard, screen reader, switch, AAC, eye gaze, partner-assisted, voice, handwriting, and camera follow the shared alternatives above; direct response is a labelled numeric input and semantic hint/check buttons.
- **Scoring / answer contract:** exact accepted numeric answer `12`; `numericAnswerCorrect` from `packages/lesson-shell/src/workbench/answer-rules.ts`.
- **Screen-reader `describeState`:** labelled prompt, stepper output, numeric input, and polite answer/hint status.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px respectively); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-canvas` — grid canvas

- **Purpose / P-* served:** keyboard-operable coordinate grid with a selected cell; P-CANVAS.
- **Subdomains / bands:** Math geometry and drawing/tracing; fixture `ccss-math.5.G.A.1`, grade 3–5; reusable across all bands.
- **Phases / states:** prompt → grid navigation → selected target; state announces row and column; unscored.
- **Functioning-level variants:** STANDARD 5×5; SUPPORTED 3×3; PRE_SYMBOLIC 1×1; the remaining levels retain the standard grid and show guidance.
- **Response modes:** all nine modes use the shared alternatives; direct interaction is arrow-key/Home/End navigation plus activation, with partner/OS switch alternatives.
- **Scoring / answer contract:** exploratory selection is unscored; no answer-rules function is invoked.
- **Screen-reader `describeState`:** the gallery supplies `describeState(row, column)`; selected-cell changes are announced in a polite status.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-slider` — scan slider

- **Purpose / P-* served:** stepwise numeric estimate with a live value; P-MEASURE.
- **Subdomains / bands:** measurement, including an illustrative temperature estimate; no directly matching temperature skill is seeded.
- **Phases / states:** prompt → scan from 0–100 by 5 → current value; no scored state in this gallery fixture.
- **Functioning-level variants:** STANDARD slider; no distinct level prop is exposed, so other levels display the common guidance note only.
- **Response modes:** all nine modes use the shared alternatives; direct interaction is a labelled range input with keyboard and OS switch support.
- **Scoring / answer contract:** unscored estimate; no answer-rules function is invoked.
- **Screen-reader `describeState`:** accessible label and polite localized numeric output.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-stepper` — bounded counter

- **Purpose / P-* served:** increment/decrement a bounded value; P-TRAY and the stepper part of P-EQN.
- **Subdomains / bands:** counting and operations; fixture `ccss-math.K.CC.A.1`, Pre-K–2, with reuse at later registers.
- **Phases / states:** prompt → increment/decrement within 0–10 → live value; unscored standalone counter.
- **Functioning-level variants:** all levels retain the bounded counter; no functioning-level prop is exposed by this component.
- **Response modes:** all nine modes use the shared alternatives; direct interaction is labelled increment/decrement buttons and keyboard activation.
- **Scoring / answer contract:** unscored standalone control; no answer-rules function is invoked.
- **Screen-reader `describeState`:** polite output reports the current count.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-number` — locale-aware number input

- **Purpose / P-* served:** parse and display a numeric response across locale conventions; P-EQN and P-NUMLINE.
- **Subdomains / bands:** fractions and decimals; fixture `ccss-math.3.NF.A.1`, grade 3–5.
- **Phases / states:** edit localized input → parse → check; parsed value, invalid input, correct, or retry.
- **Functioning-level variants:** all levels use the same input; no functioning-level prop is exposed.
- **Response modes:** all nine modes use the shared alternatives; keyboard, SR, AAC and OS dictation can enter text; partner-assisted entry is the documented alternative.
- **Scoring / answer contract:** exact numeric equality to 0.5; `numericAnswerCorrect` from `answer-rules.ts`.
- **Screen-reader `describeState`:** labelled locale-aware field, `role=status` parse error, and polite checked feedback.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-data` — linked table and chart

- **Purpose / P-* served:** expose one data set as both table rows and a linked chart; P-DATA.
- **Subdomains / bands:** data representation and statistics; fixture `ccss-math.6.SP.B.5`, grade 6–8.
- **Phases / states:** inspect table → inspect derived chart; chart description is the changing state; no scored response.
- **Functioning-level variants:** table/chart are unchanged across levels; no level prop is exposed.
- **Response modes:** all nine modes use the shared alternatives; semantic table/chart labels and partner-assisted reading provide non-visual access.
- **Scoring / answer contract:** unscored data exploration; `dataTableToSeries` is a deterministic projection, not a grading function.
- **Screen-reader `describeState`:** semantic table plus polite chart description from `describeChart`.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-sim` — stepped simulation

- **Purpose / P-* served:** manipulate a four-step cause/effect sequence; P-SIM.
- **Subdomains / bands:** physical science states of matter; fixture `ngss.2-PS1-4`, K–2.
- **Phases / states:** choose step, play/pause, reset; state names Ice, Slush, Water, Warm water; reduced motion disables play and explains step-only operation.
- **Functioning-level variants:** reduced motion changes playback; functioning level otherwise uses the common guidance note.
- **Response modes:** all nine modes use the shared alternatives; controls are semantic buttons and may be operated by OS switch or partner.
- **Scoring / answer contract:** exploratory simulation, unscored; `simControlsReducer` updates state, no answer-rules function is invoked.
- **Screen-reader `describeState`:** `describeSimState` is announced through a polite status.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-sort` — sort bins

- **Purpose / P-* served:** assign animal tiles to land, water, and air bins; P-SORT.
- **Subdomains / bands:** classification and vocabulary; exact animal-habitat exemplar is absent from the current catalogue.
- **Phases / states:** choose item → assign to bin → check; unplaced count, selected/highlighted item, completion feedback.
- **Functioning-level variants:** SUPPORTED reduces the item/bin set; LOW_VERBAL adds shape content glyphs beside words; NON_VERBAL uses one-switch scanning and a partner note; PRE_SYMBOLIC uses one item and one bin.
- **Response modes:** all nine modes use the shared alternatives; in NON_VERBAL the direct path is a single-switch scan with the current item announced and explicit Select/Check controls.
- **Scoring / answer contract:** assignment map must exactly match an accepted map; `sortBinsAnswerCorrect` in `workbench/sort-bins.ts` (not `answer-rules.ts`).
- **Screen-reader `describeState`:** item/bin names and polite placed-count/feedback status; scan focus announces the highlighted item.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `kit-sequence` — sequencer

- **Purpose / P-* served:** order the plant life-cycle tiles; P-SEQ.
- **Subdomains / bands:** science life cycles and event order; fixture `ngss.3-LS1-1`, grade 3–5.
- **Phases / states:** inspect shuffled order → select/move or reorder → check; current order and correct/retry status.
- **Functioning-level variants:** SUPPORTED shows three tiles; PRE_SYMBOLIC shows two; other levels use the full four-tile sequence.
- **Response modes:** all nine modes use the shared alternatives; keyboard and OS switch can select and move tiles; partner-assisted ordering is supported through labelled controls.
- **Scoring / answer contract:** submitted order must equal an accepted order; `sequenceAnswerCorrect` in `workbench/sequencer.ts` (not `answer-rules.ts`).
- **Screen-reader `describeState`:** ordered item labels are exposed and a polite status announces check feedback.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

## Band activities

Band fixtures use the real `BandActivity` dispatcher and server-held answer contract. Their gallery scenes are synthetic K–5 host scenes; the skill chips identify catalogue exemplars, not a claim that each fixture is a production lesson.

### `band-fracline` — fraction line

- **Purpose / P-* served:** locate a fraction on an authored number line; P-NUMLINE.
- **Subdomains / bands:** fractions and decimals; `ccss-math.3.NF.A.1`, grade 3–5.
- **Phases / states:** prompt → adjust numerator/position → submit → host verdict/support ladder; untouched, adjusted, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; the band renderer does not accept a functioning-level prop.
- **Response modes:** all nine modes use the shared alternatives; direct access is labelled keyboard-operable controls, with partner-assisted selection as fallback.
- **Scoring / answer contract:** host grades the authored rational target and tolerance; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** labelled controls and the shared polite support/verdict rail.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `band-angle` — angle tool

- **Purpose / P-* served:** manipulate and submit an angle; P-MEASURE.
- **Subdomains / bands:** measurement and geometry; exemplar `ccss-math.8.G.B.7`, grade 6–8.
- **Phases / states:** prompt → adjust angle → submit → host verdict/support; current angle, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; no functioning-level prop is passed to the band renderer.
- **Response modes:** all nine modes use the shared alternatives; labelled controls and partner-assisted adjustment are available.
- **Scoring / answer contract:** host checks the authored angle range; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** current angle and support/verdict messages use polite status output.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `band-balance` — algebra balance

- **Purpose / P-* served:** balance an equation by changing both sides; P-EQN.
- **Subdomains / bands:** expressions and equations; `ccss-math.6.EE.B.5`, grade 6–8.
- **Phases / states:** prompt → operate on balance → submit → host verdict/support; balanced/unbalanced, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; no functioning-level prop is passed to the band renderer.
- **Response modes:** all nine modes use the shared alternatives; semantic stepper/button operations are switch and partner operable.
- **Scoring / answer contract:** host evaluates the scene response; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** labelled balance values and polite status/verdict output.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `band-coordplot` — coordinate plot

- **Purpose / P-* served:** plot and complete a coordinate figure; P-GRAPH.
- **Subdomains / bands:** coordinate geometry; `ccss-math.5.G.A.1`, grade 3–5.
- **Phases / states:** inspect givens → place missing point → submit → host verdict/support; plotted point, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; no functioning-level prop is passed to the band renderer.
- **Response modes:** all nine modes use the shared alternatives; keyboard grid navigation, OS switch activation, and partner-assisted plotting are the alternatives.
- **Scoring / answer contract:** host evaluates the submitted coordinates/derived area; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** coordinate labels, point values and polite status describe the current plot.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `band-evidence` — evidence highlighter

- **Purpose / P-* served:** select the sentence that supports a claim; P-TEXT.
- **Subdomains / bands:** informational reading and evidence; `ccss-ela.4.RI.2`, grade 3–5.
- **Phases / states:** read claim/passage → select sentence → submit → host verdict/support; selected index, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; no functioning-level prop is passed to the band renderer.
- **Response modes:** all nine modes use the shared alternatives; labelled sentence buttons work with keyboard, SR, switch, AAC activation or partner-assisted pointing; no handwriting/camera input is needed.
- **Scoring / answer contract:** host grades the selected sentence index; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** claim and sentence text are labelled; selection and verdict are announced politely.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

### `band-funcgraph` — function grapher

- **Purpose / P-* served:** graph a linear function from authored points; P-GRAPH.
- **Subdomains / bands:** functions and linear relationships; `ccss-math.8.F.A.1`, grade 6–8.
- **Phases / states:** inspect points → adjust graph → submit → host verdict/support; slope/intercept state, pending, correct/retry.
- **Functioning-level variants:** the common gallery note changes; no functioning-level prop is passed to the band renderer.
- **Response modes:** all nine modes use the shared alternatives; keyboard numeric controls, OS switch operation and partner-assisted graph adjustment are available.
- **Scoring / answer contract:** host checks the submitted slope/intercept; no helper in `answer-rules.ts`.
- **Screen-reader `describeState`:** current slope/intercept and support/verdict are exposed in polite status text.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); target/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet.

## Stage register

### `stage-register` — register-aware K–5 StageScene

- **Purpose / P-* served:** show one synthetic counting/choice scene under the selected learner register; P-TRAY and P-CHOICE.
- **Subdomains / bands:** counting/cardinality and authored choice; skill `ccss-math.K.CC.B.5`, content band K–5; learner registers `prek2`, `g35`, `g68`, and `g912`.
- **Phases / states:** instruction → working board → select 2/3/4 → submit → host verdict; nudge/strategy/show-me hints remain available.
- **Functioning-level variants:** non-standard levels request reduced choices; the selected age register independently controls density and motion.
- **Response modes:** keyboard, SR, switch, AAC and partner-assisted choice use semantic answer buttons; eye-gaze may use platform dwell activation; voice, handwriting and camera have the shared OS/partner/manual alternatives.
- **Scoring / answer contract:** server grades choice `3` against the scene's authored options; `numericAnswerCorrect` is not used.
- **Screen-reader `describeState`:** prompt and answer choices are named; the coach and host-verdict region provides the learner-facing status.
- **Register differences:** prompt/body/label values (`prek2` 28/20/18, `g35` 24/18/16, `g68` 20/16/14, `g912` 18/16/14); targets/gap/padding (72/24/24, 64/20/20, 48/16/16, 44/12/16 px); coach 96/96/96/58 px; motion full/full/structured/quiet; celebration cap 26/26/26/10; max choices 4/6/8/10.

## Low-stimulation parity note

No exception row is added to `docs/mobile-parity-design/03-exception-matrix.md`.
The gallery toggle calls the web-wide `applySensory("calm")`, but neither the
stage, band, nor kit component accepts a low-stimulation prop. The generated
styles define `data-sensory="standard"` and `data-sensory="focus"` selectors,
not a calm-mode component rule; the native counterparts also expose no
low-stimulation prop. The RNTL approximation's `ls` label is metadata, not a
claim of native calm rendering.

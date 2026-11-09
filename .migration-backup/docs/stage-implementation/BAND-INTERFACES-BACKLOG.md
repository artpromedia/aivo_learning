# Band interfaces backlog — the 25 operable specs

Source: `design_handoff_learner_stage/designs/AivoStageCurriculum.dc.html`
(`SPECS()`); each entry below is an **operable single-loop mock** in that
file — open it in a browser, pick the tutor/band cell, and play the loop.
Production versions belong in `content-pack` as authored activities
(Session 3 §4). Each item is traceable to its mock by the `SPECS()` key.

The six flagship interfaces (fraction line, angle tool, balance algebra,
coordinate plane, evidence highlighter, function grapher) are already
implemented as SceneSpec-driven components in
`apps/web/src/components/learner/stage/band/` and seeded in
`packages/content-pack/src/scenes/band.ts`; they are not in this backlog.

---

## 1. Grow lab — variable sliders — Spark (6–8)
Skill: Scientific method · Grade 6 · Primitive: Simulation · variable sliders
Mock: `SPECS()` key `spark68`
Steps: 1. Predict: set the sliders, watch the forecast move. 2. Run 7 days — the sprout grows to match the model. 3. Change one variable, run again, compare both curves.
A11y notes: Zones use pattern + color, never color alone · Sliders step with arrow keys and switch scanning · Every run mirrors into a lab-notebook data table
Label: content-pack authoring

## 2. Timeline spans — Chrono (6–8)
Skill: Chronology & duration · Grade 7 · Primitive: Timeline · spans & scale
Mock: `SPECS()` key `chrono68`
Steps: 1. Read an event card, place it on the right decade. 2. The span stretches to its true length on the line. 3. Zoom in: a "moment" becomes months. Scale is the lesson.
A11y notes: Screen reader says "1861 to 1865 — four years" · Pinch or +/− keys zoom the scale · Wrong placements slide, never snap-reject
Label: content-pack authoring

## 3. Loop blocks — Pixel (6–8)
Skill: CS — loops & conditionals · Grade 7 · Primitive: Block code · loops
Mock: `SPECS()` key `pixel68`
Steps: 1. Solve it flat first — it works, but it is long. 2. Rebuild with a repeat block around the pattern. 3. Run: the loop body glows on every pass.
A11y notes: Step-through mode runs one block per tap · Block count readout rewards compression, no timer · Loop depth capped at one until mastered
Label: content-pack authoring

## 4. Fluency pacing bar — Echo (6–8)
Skill: Fluency & prosody · Primitive: Speech · pacing
Mock: `SPECS()` key `echo68`
Steps: 1. Watch the ball bounce word to word at model pace. 2. Record while the ball guides your reading. 3. Review: your pace curve overlaid on the model's.
A11y notes: The metronome is visual — never audio-only · Takes are private; retry is unlimited · Pace zones described in words, not numbers
Label: content-pack authoring

## 5. Scenario branches — Harmony (6–8)
Skill: Perspective-taking · Primitive: Branching scenario
Mock: `SPECS()` key `harmony68`
Steps: 1. Read the scenario — someone is on the edge of it. 2. Choose a response. There is no scored "right." 3. Watch the ripple, then walk a different path and compare.
A11y notes: Every branch shows honest consequences, no shame copy · Choices and reflections stay private · Reflection chip after each path, skippable
Label: content-pack authoring

## 6. Climate graphs — Atlas (6–8)
Skill: Data reading · Grade 6 · Primitive: Chart reading
Mock: `SPECS()` key `atlas68`
Steps: 1. Sweep the 12-month temperature bars — hear them rise and fall. 2. Match the pattern to one of three city cards. 3. Flip the card: check your reasoning, not just your answer.
A11y notes: Bars pair color with position — readable in grayscale · °C/°F toggle; the graph reads aloud as a rising-falling sweep · Wrong matches explain the mismatch ("tropics never dip")
Label: content-pack authoring

## 7. Notation builder — Cadence (6–8)
Skill: Rhythm notation · Primitive: Notation builder
Mock: `SPECS()` key `cadence68`
Steps: 1. Fill the measure to exactly 4 beats with note chips. 2. Playback highlights each note as it sounds. 3. Trade a ♩ for two ♪ — hear syncopation appear.
A11y notes: Live beat counter blocks overflow gently · Every note sounds the moment it is placed · Note names + values always shown together
Label: content-pack authoring

## 8. Heart-rate zones — Vigor (6–8)
Skill: Fitness literacy · Primitive: Zones meter + self-report
Mock: `SPECS()` key `vigor68`
Steps: 1. Predict the zone each activity lands in. 2. Do one real minute — the Stage waits, no timer pressure. 3. Mark where you actually landed. Surprises are the lesson.
A11y notes: Zones described by feel ("can talk, can't sing"), not bpm · No leaderboards, no streaks, no body metrics · Movement breaks integrate with Harmony's check-ins
Label: content-pack authoring

## 9. Sentence assembly — Lingua (6–8)
Skill: Syntax · Spanish 1A · Primitive: Sequence · sentence builder
Mock: `SPECS()` key `lingua68`
Steps: 1. Hear the full sentence at natural speed. 2. Order the chips — each one speaks as you place it. 3. Playback word-by-word, then record your own reading.
A11y notes: Article–noun pairs share a color link · Audio at two speeds on every chip · Word bank shrinks as you place — no hunting
Label: content-pack authoring

## 10. Circuit builder — Forge (6–8)
Skill: Electricity · Grade 6 · Primitive: Diagram completion
Mock: `SPECS()` key `forge68`
Steps: 1. Place the missing part in the dashed slot. 2. Close the switch — current dots start to flow. 3. Break it on purpose: open circuits are puzzles, not errors.
A11y notes: Current animates as moving dots along the wire · Short circuits warn kindly and explain why · Every part is labeled on hover / long-press
Label: content-pack authoring

## 11. Making change — Compass (6–8)
Skill: Money math · Primitive: Money composer
Mock: `SPECS()` key `compass68`
Steps: 1. Read the till: what is owed back? 2. Build the change from the coin tray. 3. The till accepts ANY correct combination.
A11y notes: Coins carry printed value labels · Multiple right answers — efficiency is a bonus, not a gate · Contexts are real receipts, not word problems
Label: content-pack authoring

## 12. Composition grid — Muse (6–8)
Skill: Design — rule of thirds · Primitive: Composition overlay
Mock: `SPECS()` key `muse68`
Steps: 1. Drag the subject anywhere in the frame. 2. Snap previews compare center vs thirds side-by-side. 3. Pick your favorite — then learn what the pros pick, and why.
A11y notes: No wrong placement — comparison trains the eye · Grid overlay toggles off for a clean look · Works on the learner's own photos
Label: content-pack authoring

## 13. Claim & counterclaim — Sage (9–12)
Skill: Argument · Grades 9–10 · Primitive: Argument sorter
Mock: `SPECS()` key `sage912`
Steps: 1. Sort each statement: does it support or counter? 2. Star the strongest counterclaim — defend your star. 3. Build a rebuttal from academic sentence stems.
A11y notes: Strength is argued, never auto-scored · Every card carries its citation · Stems scaffold tone without writing it for you
Label: content-pack authoring

## 14. Variable ID lab — Spark (9–12)
Skill: Experimental design · Biology · Primitive: Classification bins · method
Mock: `SPECS()` key `spark912`
Steps: 1. Read the setup. What is being changed on purpose? 2. Classify every element into its bin. 3. Design your own run — the Stage checks for exactly one independent variable.
A11y notes: Definitions on long-press, in plain words · Misconception traps get targeted hints, not "wrong" · Design carries into a real runnable sim (Grow lab, grown up)
Label: content-pack authoring

## 15. Source analysis — Chrono (9–12)
Skill: Historical thinking · US History · Primitive: Source cards + reliability meter
Mock: `SPECS()` key `chrono912`
Steps: 1. Tag each source: primary or secondary? 2. Rate reliability — the meter unlocks only with reasons. 3. Corroborate: where do the sources agree, and where not?
A11y notes: Labels alone never advance — reasoning is the answer · Contradictions are celebrated as findings · Full-text sources one tap away, with reading supports
Label: content-pack authoring

## 16. Code & test cases — Pixel (9–12)
Skill: CS Principles · Primitive: Text code + test runner
Mock: `SPECS()` key `pixel912`
Steps: 1. Choose the line that completes the function. 2. Run the suite — watch cases go green. 3. A failing case shows actual vs expected. Fix, rerun.
A11y notes: Failing tests are information, never penalties · Hints reference only the failing case · No timers anywhere in the editor
Label: content-pack authoring

## 17. Presentation rehearsal — Echo (9–12)
Skill: Public speaking · Primitive: Rehearsal studio
Mock: `SPECS()` key `echo912`
Steps: 1. Outline on cards — the teleprompter follows you. 2. Rehearse a take with live pace and volume meters. 3. Review takes side-by-side; keep only your best.
A11y notes: Recordings private by default, sharing is opt-in · Self-rating rubric comes before any peer feedback · Captions auto-draft for every take
Label: content-pack authoring

## 18. Goals & reflection — Harmony (9–12)
Skill: Self-management · Primitive: Goal builder + check-ins
Mock: `SPECS()` key `harmony912`
Steps: 1. Assemble a SMART goal from real chips, not a form. 2. Check in weekly — dots, never chains. 3. Reflect: keep, adjust, or retire the goal with dignity.
A11y notes: Missing a week breaks nothing — streak-free by design · Goals are private to the learner · Retiring a goal is framed as data, not failure
Label: content-pack authoring

## 19. GIS layers — Atlas (9–12)
Skill: Human geography · Primitive: Layered map (GIS-lite)
Mock: `SPECS()` key `atlas912`
Steps: 1. Toggle data layers over the region. 2. Find where need and access overlap. 3. Drop your pin — and justify it from the legend.
A11y notes: Layers pair patterns with color, legend always on · Several pins can be right — evidence decides · Zoom + pan fully keyboard operable
Label: content-pack authoring

## 20. Chord progression lab — Cadence (9–12)
Skill: Harmony · Music theory · Primitive: Progression builder
Mock: `SPECS()` key `cadence912`
Steps: 1. Audition chords on the pads — feel their pull. 2. Fill four bars, then loop the progression. 3. Swap one chord (IV → vi) and hear the mood turn.
A11y notes: Roman numerals and note names shown together · Loop never cuts off mid-bar; tempo is yours · Voice-leading lines visualize between bars
Label: content-pack authoring

## 21. Training plan — Vigor (9–12)
Skill: Exercise science · Primitive: Constraint scheduler
Mock: `SPECS()` key `vigor912`
Steps: 1. Place workout types across your real week. 2. The plan checks recovery rules as you build. 3. Report soreness — the week adapts, and says why.
A11y notes: Rest is framed as training, not absence · No calorie counting anywhere · Plans respect reported pain immediately
Label: content-pack authoring

## 22. Conversation sim — Lingua (9–12)
Skill: Register & pragmatics · Spanish 3 · Primitive: Dialogue branches + register meter
Mock: `SPECS()` key `lingua912`
Steps: 1. Hear the waiter at natural speed. 2. Choose a reply — the register meter reads the room. 3. The conversation branches; replay any turn.
A11y notes: Informal picks are explained, not penalized · Audio at two speeds, always captioned · Cultural notes appear after the scene, not mid-flow
Label: content-pack authoring

## 23. Constraint sketch — Forge (9–12)
Skill: Statics · Engineering · Primitive: Structural sandbox
Mock: `SPECS()` key `forge912`
Steps: 1. Add diagonal members where the truss looks weak. 2. Run the load test — watch deflection in slow motion. 3. Iterate to rigid. Fewer members, same strength = elegance.
A11y notes: Failure sags softly — informative, never a crash · Triangle counter ties back to the Grade-1 strongest-shape scene · Member count rewards efficient design
Label: content-pack authoring

## 24. Budget planner — Compass (9–12)
Skill: Financial literacy · Primitive: Allocation planner
Mock: `SPECS()` key `compass912`
Steps: 1. Allocate $500 across categories with steppers. 2. Cover essentials and hit 10% savings. 3. Draw a stress card — rebalance without touching rent.
A11y notes: Overspend copy is factual, never shaming · Dollars and percentages always shown together · Scenarios use realistic local prices
Label: content-pack authoring

## 25. Portfolio critique — Muse (9–12)
Skill: Visual arts · critique · Primitive: Critique sorter + stems
Mock: `SPECS()` key `muse912`
Steps: 1. Sort critique statements: describe, analyze, or judge? 2. Write one of each, using the sentence stems. 3. Attach them to the piece — judgment always comes last.
A11y notes: Stems keep peer critique kind and specific · Describe → analyze → judge order is enforced gently · Critiques attach to the learner's real portfolio
Label: content-pack authoring

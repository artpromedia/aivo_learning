# P8 whole-learner pattern cards

## Implementation and certification boundary

23 new schema families are implemented on web and native; existing CAD-BEAT is
enhanced. Frontend `domain-task` coverage is not server-scoring readiness or
Gate B certification. Browser and RN Web screenshots are recorded in
~/p8/VISUAL-EVIDENCE.md; real device/assistive-technology verification remains
unperformed. See backend-notes.md and skill-gaps.md.

Web dispatcher: `apps/web/src/components/learner/lesson-shell/domain/wholeLearner/index.tsx`.
Native dispatcher: `apps/mobile/src/components/lessonShellWholeLearner.tsx`.
Subject modules reuse CheckIn, Scenario, Allocator, Sequencer, SortBins and
InteractiveCanvas. Values go to `ctx.onRespond(value)`; the host sends
`domainResponse: {schema, value}`. Client surfaces never decide scored verdicts.
Server `not_yet` integration is still proposed, so retained local work/hints
must not be confused with end-to-end production recovery.

## Shared card conventions

**Phases:** prepare/read-or-listen → explore/manipulate → review/send →
server-owned feedback. Activities can appear in authored lesson phases; no
phase-specific curriculum coverage is inferred from synthetic exemplars.

**Registers (R):** prek2 audio-first when read-aloud is supplied, authored
picture/glyph or numbered choices, at most four choices per page; g35 short
reader-friendly labels and six per page; g68 structured tools and eight per
page; g912 denser studio layout/adult-respectful language and eight per page.
Targets come from existing register tokens (64px lower bands, 44px upper).
Age register is separate from instructional content level. 18–21 transition
uses g912, not an invented adult band.

**Functioning variants (F):** STANDARD follows R; SUPPORTED uses two-choice
pages and stepwise support; LOW_VERBAL/NON_VERBAL use two-choice pages,
optional typing disclosure, partner/AAC participation and existing switch
controls; PRE_SYMBOLIC uses one choice and observation/description as
participation. The shared safe_unknown mode resolves to supported. These
are presentation changes, never changed correctness criteria or diagnoses.
Only declared bands in each card have exemplar coverage.

**Response access (A):** tap buttons/tap-then-place, web keyboard controls,
native accessibility activation, and existing switch scanning. No drag-only
action. Native Move/Select cycles visible enabled actions; sequence kits also
provide move controls. Read-aloud is available when supplied/permitted.
No speech recognition or motor precision is required. Fields accept text or
partner-assisted expression; this does not claim new voice capture or AAC
storage.

**States (S):** local work survives hints and pending submission. Selected/
checked/disabled states have labels and words, not color alone. State summaries
use polite live text (native accessibilityLiveRegion). Shared neutral hint
ladder rereads directions → one small change → trusted-adult/partner support.
No red X, countdown, timed mastery, streak or leaderboard. All visuals are
static; reduced motion never animates. Low-stimulation hides decorative glyphs
and suppresses haptics. Native beat feedback additionally requires explicit
opt-in, standard mode, iOS/Android and resolved OS reduced-motion=false;
missing/throwing vibration APIs fail safely.

**Safety/privacy:** Harmony and Muse reject scored:true and stay unscored.
Sharing defaults false; consent is not proof of adult notification delivery.
Movement defaults seated and requires an authored seated alternative. Pain stop
works during pending submission, latches until this task unmounts, disables
further movement/version changes and offers rest/trusted-adult copy; it does
not persist health state to storage. Sensitive VIG-LIT is unavailable without
district approval, including prompt/read-aloud suppression and no submission.
No sensitive exemplars, body metrics, calorie/portion targets or camera tracking.

**Native host:** TutorStage now passes resolved age register, latched shell mode
and renderProfile.reducedMotion in its DomainTaskPanel call (three prop lines).
RenderProfile has no separate low-stimulation field; explicit lowStimulation
is supported by the panel/context, not falsely inferred from unrelated flags.
OS motion is independently checked. Missing age uses the existing k5→g35
fallback. The bespoke pre-symbolic host route remains separate.

**Localization:** all 178 domain.wholeLearner leaves are translated in de/es/fr/
hi/ja/ko/pt/zh/ar in web and mobile; en is the source. ICU arguments match.
Authored item text/synthetic exemplars are not translated by UI catalogs.
Identical mobile P8 values need no separate fragments. RTL uses logical web
layout and native layout helpers. Linguistic/native-AT review is not claimed.

## P-WHOLEHARCHECK — CheckIn (HAR-CHECK@v1)

- **Purpose:** Feelings vocabulary and self-monitoring.
- **Sub-domains & bands:** SEL: self-awareness, self-monitoring; prek2, g35, g68, g912.
- **Lesson phases:** select feeling → optional intensity/note → private share choice → send.
- **States:** empty; selected; optional note; sharing off/on; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{optionId, intensity?, note?, shareWithAdult=false}` inside `{schema: "HAR-CHECK@v1", value}`. Private unscored check-in; every feeling is accepted.
- **SR description model:** Selected feeling and optional intensity in words; private/share state. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEHARCALM — CalmGuide (HAR-CALM@v1)

- **Purpose:** Breathing guide and stress toolkit without pacing pressure.
- **Sub-domains & bands:** SEL: self-management; prek2, g35, g68, g912.
- **Lesson phases:** choose tool → learner advances one authored step → pause/stop or send.
- **States:** tool not chosen/chosen; step progress; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{toolId, stepsCompleted}` inside `{schema: "HAR-CALM@v1", value}`. Learner advances steps; unscored and untimed.
- **SR description model:** Tool name and completed-step count; static visual cue, no countdown. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEHARSCEN — Scenario (HAR-SCEN@v1)

- **Purpose:** Kind choices, social stories, perspective, conflict resolution and self-advocacy scripts.
- **Sub-domains & bands:** SEL: social awareness, relationship skills, responsible decision-making; prek2, g35, g68, g912.
- **Lesson phases:** read/listen → choose authored branch → consequence → backtrack/reflect → send.
- **States:** start; branch; terminal; backtracked path; reflection; pending; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{path: nodeIds[], reflection?}` inside `{schema: "HAR-SCEN@v1", value}`. Only authored path validity is checked; never right/wrong.
- **SR description model:** Current node, perspective and traversed path; consequences never right/wrong. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEHARGOAL — GoalPlanner (HAR-GOAL@v1)

- **Purpose:** Personal goals, if-then plans and reflective check-back.
- **Sub-domains & bands:** SEL: self-management, self-advocacy; g912.
- **Lesson phases:** goal → possible steps → obstacle/if-then → check-back → private share choice → send.
- **States:** blank/partial reflection; edited; sharing off/on; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{goal, steps[], obstacle, ifThenPlan, checkBack, shareWithAdult=false}` inside `{schema: "HAR-GOAL@v1", value}`. Structured private reflection, never graded.
- **SR description model:** Labelled goal fields and share state; check-back is authored text, not a scheduled reminder. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPROUT — RoutineBuilder (Sequencer) (COMP-ROUT@v1)

- **Purpose:** Visual schedules, first-then, checklists, chunks, hygiene, recipes and daily-living sequences.
- **Sub-domains & bands:** Life skills: daily living, task initiation, working memory; prek2, g35, g68, g912.
- **Lesson phases:** select step → tap destination or move up/down → review → send.
- **States:** selected step; reordered; checklist inclusion; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending); checklist/chunk unscored.
- **Answer contract:** `{order: stepIds[]}` inside `{schema: "COMP-ROUT@v1", value}`. Complete permutation satisfies precedence OR any accepted order; checklist/chunk unscored.
- **SR description model:** Ordered step labels, active step and move state; checklist labels say included. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPTIME — TimeBar (COMP-TIME@v1)

- **Purpose:** Learner-controlled visual time planning.
- **Sub-domains & bands:** Executive function: time awareness; prek2, g35, g68, g912.
- **Lesson phases:** add/remove authored blocks → review capacity → send.
- **States:** empty; planned totals; over-capacity work retained; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{planned: Record<blockId, count>}` inside `{schema: "COMP-TIME@v1", value}`. Learner-controlled blocks total no more than available; no countdown.
- **SR description model:** Planned and available totals plus each block count; not elapsed time. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPPLAN — Allocator (COMP-PLAN@v1)

- **Purpose:** Budget, planner/calendar-style allocation and material organization.
- **Sub-domains & bands:** Life skills: money, planning, organization; prek2, g35, g68, g912.
- **Lesson phases:** review requirements → select items → review total → send.
- **States:** no selection; selected items; constraint preview; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{selectedIds: itemIds[]}` inside `{schema: "COMP-PLAN@v1", value}`. Required items and categories, minimum and limit; integer minor units.
- **SR description model:** Selected item labels, required/categories and formatted total against limit. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPCHANGE — ChangeTray (COMP-CHANGE@v1)

- **Purpose:** Making change with multiple valid combinations.
- **Sub-domains & bands:** Life skills: money; prek2, g35, g68, g912.
- **Lesson phases:** review price/paid → tap coins/bills → remove if needed → send.
- **States:** empty tray; populated; removed item; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{selected: minorUnitDenominations[]}` inside `{schema: "COMP-CHANGE@v1", value}`. Any denomination combination summing to paid minus price.
- **SR description model:** Tray total and denomination count; remove action names amount and item index. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPSAFE — Scenario (shared with Harmony) (COMP-SAFE@v1)

- **Purpose:** Personal/online safety, plan B, community navigation, vocational practice and transition.
- **Sub-domains & bands:** Life skills: safety, digital life, community access, vocational skills, transition, flexible thinking; prek2, g35, g68, g912.
- **Lesson phases:** explore authored branch → read outcome → backtrack if needed → send.
- **States:** start; choice; safe/other terminal; path retained; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{path: nodeIds[], reflection?}` inside `{schema: "COMP-SAFE@v1", value}`. Authored path ends in any accepted safe outcome; keep work and offer hints otherwise.
- **SR description model:** Current situation and path; neutral consequences; accepted endpoints are server-owned. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECOMPSORT — SortBins (COMP-SORT@v1)

- **Purpose:** Organization through classification.
- **Sub-domains & bands:** Executive function: organization; prek2, g35, g68, g912.
- **Lesson phases:** select item → select labelled bin → revise → send.
- **States:** unplaced; item selected; placed/reassigned; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{assignments: Record<itemId, binId>}` inside `{schema: "COMP-SORT@v1", value}`. Complete assignment equals any accepted map.
- **SR description model:** Every item’s placement or unplaced state, independent of color. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGMOVE — MoveCounter (VIG-MOVE@v1)

- **Purpose:** Comfortable seated/standing participation and observation.
- **Sub-domains & bands:** PE and health: motor skills, movement concepts, personal and social responsibility; prek2, g35, g68, g912.
- **Lesson phases:** choose seated/default or standing → learner taps a comfortable repetition → stop or send.
- **States:** seated default; movement selected; count; pain latched; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{movementId, variant: seated|standing, reps, stoppedForPain}` inside `{schema: "VIG-MOVE@v1", value}`. Participation only; pain latches stop and rest/tell trusted adult.
- **SR description model:** Movement/version, count and persistent stopped/rest/trusted-adult message; pain control always available. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGBODY — BodyMap (VIG-BODY@v1)

- **Purpose:** Identify labelled body regions without body measurements.
- **Sub-domains & bands:** PE and health: movement concepts; prek2, g35.
- **Lesson phases:** inspect abstract schematic → choose labelled region → send.
- **States:** none; region selected; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{regionId}` inside `{schema: "VIG-BODY@v1", value}`. Accept any authored region; abstract labelled figure only.
- **SR description model:** Abstract figure description plus named selected region; labelled buttons accompany figure. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGSORT — SortBins (healthy choices) (VIG-SORT@v1)

- **Purpose:** Discuss everyday/sometimes healthy choices without shame.
- **Sub-domains & bands:** PE and health: nutrition, safety; prek2, g35.
- **Lesson phases:** select described item → place in labelled bin → revise → send.
- **States:** unplaced; selected; assigned; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{assignments: Record<itemId, binId>}` inside `{schema: "VIG-SORT@v1", value}`. Complete healthy-choice map equals any accepted map.
- **SR description model:** Placement descriptions name the item and bin, not only a color. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGPLAN — VigorPlan / Allocator (VIG-PLAN@v1)

- **Purpose:** Plate-group allocation and training with rest and variety, never body metrics.
- **Sub-domains & bands:** PE and health: fitness, nutrition; g68, g912.
- **Lesson phases:** choose items or day → choose rest/activity/effort → review plan → send.
- **States:** empty; selected day/items; rest/easy/hard; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `plate: {selectedIds[]}; training: {days: {activityType?, intensity: rest|easy|hard}[]}` inside `{schema: "VIG-PLAN@v1", value}`. Plate uses allocation constraints; training requires rest, activity variety and no consecutive hard days.
- **SR description model:** Plate item totals or each day’s activity/effort plus authored rest and variety requirements. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGFEEL — CheckIn (shared with Harmony) (VIG-FEEL@v1)

- **Purpose:** Talk-test effort, sleep/stress and feelings without heart-rate numbers.
- **Sub-domains & bands:** PE and health: mental and emotional health, fitness; g68, g912.
- **Lesson phases:** choose comfortable feeling → optional note/intensity → send.
- **States:** none; selected; private share choice; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{optionId, intensity?, note?, shareWithAdult=false}` inside `{schema: "VIG-FEEL@v1", value}`. Feelings and talk test unscored; no body metrics.
- **SR description model:** Feeling/effort label, optional intensity and privacy state; never diagnosis. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEVIGLIT — InfoCardQuiz / UnavailableCard (VIG-LIT@v1)

- **Purpose:** General nutrition and mental-health literacy with district-controlled sensitive gate.
- **Sub-domains & bands:** PE and health: nutrition, mental and emotional health; g912.
- **Lesson phases:** approval gate → read general information → choose response → send.
- **States:** unavailable; approved/general; selected; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{answerId}` inside `{schema: "VIG-LIT@v1", value}`. Any accepted answer; sensitive material unavailable without district approval.
- **SR description model:** Approved information and selected option; blocked state exposes no prompt, content, options or submission. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECADSORT — SortBins (described sounds) (CAD-SORT@v1)

- **Purpose:** Loud/quiet, high/low and instrument-family classification.
- **Sub-domains & bands:** Music: dynamics and expression, pitch and melody, listening; prek2, g35.
- **Lesson phases:** read/listen to description → select item → select bin → send.
- **States:** unplaced; selected; assigned; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{assignments: Record<itemId, binId>}` inside `{schema: "CAD-SORT@v1", value}`. Any authored map, each item described without audio.
- **SR description model:** Nonaudio item descriptions and named placements; no audio-only construct. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECADSTAFF — StaffGrid (CAD-STAFF@v1)

- **Purpose:** Notation and melody composition with duration and optional tonic/range constraints.
- **Sub-domains & bands:** Music: notation, composition, rhythm and meter, pitch and melody; g68, g912.
- **Lesson phases:** choose measure/pitch/duration/beat → place or replace → undo/review → send.
- **States:** empty measure; note selected; placed/replaced; undone; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending); unconstrained compose unscored.
- **Answer contract:** `{measures: {description, notes: {pitch, duration}[]}[]}` inside `{schema: "CAD-STAFF@v1", value}`. Quarter-note durations sum to meter per measure; unconstrained composition is unscored.
- **SR description model:** Each measure’s textual description, pitch, duration and beat position; native uses beat then pitch buttons. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECADCHORD — ChordLab (CAD-CHORD@v1)

- **Purpose:** Diatonic progression and cadence planning.
- **Sub-domains & bands:** Music: harmony, composition; g912.
- **Lesson phases:** choose bar → choose authored chord → review progression → send.
- **States:** empty bars; bar selected; chord assigned/replaced; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{chords: romanNumeralIds[]}` inside `{schema: "CAD-CHORD@v1", value}`. Authored diatonic chords, bar count, ending and cadence constraints.
- **SR description model:** Bar position, chord and full progression with ending/cadence requirements. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLECADLISTEN — ListeningMap (CAD-LISTEN@v1)

- **Purpose:** Compare musical form, styles and history with nonaudio alternatives.
- **Sub-domains & bands:** Music: listening, art history and culture; g68, g912.
- **Lesson phases:** choose segment → inspect transcript/visual/haptic text → choose form tag → tag → send.
- **States:** segment selected; untagged/tagged; revised; pending; server recovery; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** deterministic server-owned constraint check (registration pending).
- **Answer contract:** `{form: formLabels[]}` inside `{schema: "CAD-LISTEN@v1", value}`. Any accepted segment form; visual, transcript and haptic alternatives required.
- **SR description model:** Segment transcript and visual/haptic alternatives, then current form map; tags are authored form labels. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEMUSESTUDIO — StudioCanvas (InteractiveCanvas) (MUSE-STUDIO@v1)

- **Purpose:** Line, shape, collage, composition, perspective and nonvisual expression.
- **Sub-domains & bands:** Art: elements and principles, media and making, composition; prek2, g35, g68, g912.
- **Lesson phases:** choose tool → tap/keyboard-place grid element or describe instead → remove/review → send.
- **States:** empty; tool selected; cell focused; placed/removed; description-only; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; description-only is a full response.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{elements: {kind: shape|line|collage, x, y, description}[], description?}` inside `{schema: "MUSE-STUDIO@v1", value}`. Nonvisual description and empty participation accepted; unscored.
- **SR description model:** Row/column and element kind/description for every occupied cell; description-only and empty participation accepted. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEMUSECOLOR — ColorWheel (MUSE-COLOR@v1)

- **Purpose:** Personal color grouping and warm/cool connections.
- **Sub-domains & bands:** Art: color; prek2, g35, g68, g912.
- **Lesson phases:** select named patterned swatch → create/select group → place → reflect → send.
- **States:** no group; named group; swatch selected; assigned; reflection; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{groups: Record<groupName, swatchIds[]>, reflection?}` inside `{schema: "MUSE-COLOR@v1", value}`. Personal grouping accepted; conventional grouping is information, not a grade.
- **SR description model:** Swatch name/pattern and group assignments; color is never the sole label and conventional categories are not grades. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-WHOLEMUSECRIT — CritiqueCompare (MUSE-CRIT@v1)

- **Purpose:** Portfolio critique, art-history comparison and provenance.
- **Sub-domains & bands:** Art: critique, portfolio, art history and culture; g68, g912.
- **Lesson phases:** inspect two described synthetic works → describe/analyze/interpret/judge → order provenance → share choice → send.
- **States:** blank/partial reflection; selected provenance; ordered; sharing off/on; pending; recorded; shared S applies.
- **Functioning-level variants:** F applies in each declared band; same value construct, partner/observation participation supported.
- **Response modes:** A applies; tap selection and labelled controls remain primary.
- **Scoring mode:** unscored participation/reflection.
- **Answer contract:** `{describe, analyze, interpret, judge, provenance[], shareWithAdult=false}` inside `{schema: "MUSE-CRIT@v1", value}`. Private reflective comparison and provenance; never graded.
- **SR description model:** Work descriptions, labelled reflection fields and selected ordered making-history steps; private by default. Shared polite S announcements apply.
- **Register differences:** R applies across the declared bands; labels/paging/layout differ without changing the answer contract.

## P-DOMAINCADBEAT — existing CAD-BEAT@v1 enhancement

- **Purpose:** learner-paced echo pads/steady beat; Music rhythm and meter, all four registers.
- **Lesson phases:** inspect authored beat pattern → tap at own pace → review/send.
- **States:** untouched; numbered visual pulse per tap; optional haptic opt-in; pending/server receipt.
- **Functioning variants:** F, plus standard-only haptic permission; visual pulse remains in every mode.
- **Response modes:** A; guarded optional vibration is redundant, never required.
- **Scoring mode:** existing server rhythm rule, not a new P8 rule or local verdict.
- **Answer contract:** existing `{tapOffsetsMs: number[], latencyMs?}`; no schema change.
- **SR model:** numbered current beat and tap count in polite state text; no audio-only cue.
- **Registers:** R; lower-band larger pads, upper-band studio framing; no animated/countdown pulse.

## Parity adaptations, not exceptions

Native staff uses a beat selector followed by pitch-at-beat buttons to keep
touch targets usable. Both art surfaces use shape/line/collage grids and a
description-only path; neither requires freehand ink. No new runtime dependency
or real platform-only capability gap was found, so no exception-matrix row was
added. Playback and automatic haptic performance of listening examples are not
implemented on either platform; transcript, visual and learner-followed haptic
descriptions are always available.

## Evidence

Rule tests: lesson-shell/tests/whole-learner.test.ts. Exemplar/catalogue tests:
content-pack/src/__tests__/whole-learner.test.ts. Web interaction/axe tests:
wholeLearner/WholeLearner.test.tsx. Native matrix/safety tests:
lessonShellWholeLearner.test.tsx. Host-prop integration:
lessonShellHostWiring.test.tsx. Message parity/ICU formatting:
wholeLearner/P8Messages.test.ts. These are automated evidence, not screenshots
or real screen-reader/device certification.

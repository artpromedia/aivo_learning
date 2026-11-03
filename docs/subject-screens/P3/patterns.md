# P3 — Nova math workbenches

Status: reusable component foundation, **not complete P3 curriculum coverage**.
Calculus/AP Statistics are deferred. Vectors/matrices are not added. All fixtures
are synthetic, not new serving seeds or invented skill-graph standards.

## Shared card contract

Every card uses strict `mathlab` configuration and the P1 tokenized kit. Production
dispatch is through web BandActivity and native BandActivityNative. The hidden
gallery `/design-system/learning-patterns?pattern=p3` reuses those components;
the existing production route guard is unchanged.

Registers: prek2/g35 use their larger target/spacing tokens; g68 is structured;
g912 is studio-density. The instructional model is independent of age. Advanced
content in a prek2 visual-density fixture is not a pre-reader curriculum claim.

Phases: gallery-only preview tabs show worked, guided, independent, check and
reflection views. Production does not let learners pick assessment phase. The
host owns isCheck/noHintPenalty, support charging, progress, completion and its
loading/saving/saved/offline/reconnecting/unavailable/denied state machine.
Pending/resolved inputs lock. Mistakes retain work. Local pause/resume retains
inputs, notes and proof order, but is not durable intermediate-work persistence.

Functioning levels: STANDARD has full tools; SUPPORTED uses worked examples and
the hint ladder; LOW_VERBAL uses mathematical text/table alternatives. NON_VERBAL
proof selection adds next/select controls and native buttons use ScanTarget.
PRE_SYMBOLIC advanced mathematics must use an appropriate foundational P2
tray/number-line task selected by the content team, with the same age register.
The gallery chip is not evidence of five complete specialist adaptations.

Response modes: touch/mouse, keyboard, screen-reader numeric entry and native
scan controls share the same raw response. There is no drag-only operation.
Partner assistance can use the controls. No new camera, voice-math, physical
eye-gaze, AAC vocabulary or handwriting-recognition integration is claimed.
See `../notation.md` for the non-blocking handwriting approach.

## Pattern cards

| Pattern | Current bands/sub-domains | Controls, response, scoring | Text alternative |
| --- | --- | --- | --- |
| P3-RATIO | 6–8 proportional reasoning | Factor stepper, paired lines/table, numeric values.value | All paired values |
| P3-RATIONAL | 6–8 signed addition | Directed steps, zero-pair count, numeric values.value | Start/change/end and zero pairs |
| P3-EQUATION | 6–12 variables both sides | x stepper updates both sides, values.x | Full equation and side values |
| P3-FUNCTION | 6–12 linear/quadratic and family transforms | a/b/h/k, target points, table/graph/equation; named parameter values | Formula, parameters, plotting window, targets, table |
| P3-GEOMETRY | 6–12 measurement | Prism/cylinder/circle/triangle models, dimensions, numeric values.value | Dimensions and model data; native text adaptation |
| P3-DISTRIBUTION | 6–12 descriptive statistics | Dot/histogram/box model, mean/median/MAD, numeric values.value | Raw data and five-number summary |
| P3-PROBABILITY | 6–12 finite uniform outcomes | One trial per press, reset, bounded seeded stream, numeric probability | Favourable/sample-space counts and frequencies |
| P3-TRIG | 9–12 unit circle | Degree stepper, sine/cosine coordinates, numeric answer | Angle and coordinate table |
| P3-PROOF | 9–12 congruence | Card selection/order/undo, proofSteps validated against private DAG | Every statement/reason and ordered proof |

Both bands have synthetic transport fixtures for each model. That does not mean
every fixture is appropriate curriculum in both bands; see `skill-gaps.md`.

## Explicit unfinished interactions

Percent-bar manipulation; rational multiply/divide; algebra tiles/like terms/
distributivity; inequalities and systems/elimination; factored/vertex-form editing
and factoring area models; sequences/series; polynomial zeros/multiplicity/end
behaviour; inverse/complex-number tools; nets/cross-sections/transformations/
scale drawings/transversal relationships/compass constructions/coordinate proofs;
scatter-fit-residual and two-way-table editing; conditional trees/Venn diagrams;
normal/z-score and sampling-inference simulations; scored scientific notation
and irrational-number-line manipulation. These are not represented as complete.

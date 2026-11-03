# Accessible mathematical notation — P3 decision for P5 reuse

## Decision

Use structured notation atoms and existing register-aware controls, not a new
equation-editor runtime. Web provides selectable mathematical text and a localized
spoken label; native provides the same text and accessibility label. P3 covers
fraction, power, square root and subscript atoms. Equations/functions expose named
numeric controls, never evaluate learner strings as executable expressions.

P5 can reuse `Notation`, `notationSchema` and `notationText` in
`packages/content-pack/src/math-workbench.ts`. These are two-number atoms, not a
complete chemistry formula editor, nested-expression parser or LaTeX renderer.

| Approach | Keyboard/switch and AT | Licence / bundle cost | Decision |
| --- | --- | --- | --- |
| Structured atoms + existing input kit | Tab/enter/space, native ScanTarget, localized spoken phrase, text equivalent | Repository code; no new third-party package or licence | Implemented baseline |
| MathML-only display | Does not provide input; browser/AT combinations vary; no native parity assumed | Platform feature; no library | Not the only representation |
| Third-party editor | Richer nesting possible, but switch/RTL/IME/native require assessment | No package selected; licence/size/a11y review required | Not needed for baseline; do not install |
| Existing scratch-pad / InkAssessor | Optional handwriting, confidence candidate and structured-entry fallback | Existing system; no new runtime | Keep non-blocking host path; no recognizer added |

## Reuse rules

- Register follows age, not equation difficulty. Targets, typography and spacing
  use register tokens. Numeric input uses `parseLocaleNumber`; display uses Intl.
- Use full spoken phrases in all ten locale fragments, not punctuation spoken
  literally. Mathematical runs are LTR-isolated inside RTL page layout.
- Every diagram needs a complete text alternative and underlying data. Never use
  colour or spatial placement as the only distinction. Native tables are text
  adaptations, not claims of a native mathematical layout engine.
- No timers, no animation-derived evidence, no arbitrary string evaluation.
- Draft notation and ink are not correctness claims. Only the engine scores.
- Pause retains mounted component state; it is not a durable save receipt.

## Limitations

Nested fractions, indexed radicals, full chemical notation, matrices/vectors,
algebraic equivalence, handwriting-to-editor import and voice-math entry are not
implemented. Physical switch/eye-gaze and TalkBack/VoiceOver/NVDA/JAWS certification
still need a device/AT matrix. Automated DOM/RN tests are not that certification.
No new runtime dependency is needed or proposed for this baseline.

## P5 science notation and quantities

### Chemical and physical notation

Chemical formulae and equations are parsed into structured tokens (elements,
counts, grouping, charges, coefficients, separators, arrows, and states) rather
than treated as HTML. Web renders counts with `<sub>` and charge exponents with
`<sup>` inside an LTR span. Each formula also has a plain-text accessible name so
a screen reader does not have to infer meaning from visual positioning. Native
renders LTR text and exposes the same accessible label.

P5 extends the P3 notation atoms; it does not replace them. P3's fraction, power,
square-root, and subscript atoms remain the general mathematical notation
baseline. Chemistry formulas and physical units use their own bounded
`ChemFormula` and unit-notation helpers because they need element counts,
charges, canonical dimensions, and spoken chemistry names that are not two-number
math atoms.

MathML is not used in this phase: the supported notation set is deliberately
bounded, the same structured tokens work in web and native, and the plain-language
accessible name is available on both platforms. The token parser supports
subscripts/counts, grouping and charges, state markers, reaction arrows, and
coefficient/equation separators. Atom counts are computed from the parsed
structure, not from rendered markup. Spoken fallback uses localized element/unit
words where available and preserves a readable sequence for counts and charge.

### Units, canonicalization, and locale

Each unit belongs to an explicit physical dimension. Convert to canonical units
before comparing or submitting quantities: pressure to Pa; volume to m³;
temperature to K; amount to mol; mass to kg; length to m; time to s; energy to J;
concentration to mol/L; current to A; resistance to Ω; voltage to V; force to N;
velocity to m/s; frequency to Hz; wavelength to m. Unknown or dimensionally
incompatible units are rejected; rounding is for display only, not for the
stored answer.

Learner entry accepts locale decimal separators through the shared
locale-number input/parser, then submits a finite numeric value in the scene's
canonical target unit. The scene remains the authority for permitted range and
tolerance. A future server `quantity` answer kind should canonicalize
independently on the server; see `P5/backend-notes.md`.

Stoichiometry cancellation is calculated by the shared unit engine from the
selected factor fractions. Equivalent numerator/denominator units are matched by
canonical dimension and unit; the chain strikes the matched terms and announces
the localized cancellation labels. The display does not derive or submit a
calculated answer.

### Right-to-left science layouts

Localized UI follows logical layout direction. Formulae, signed numbers, unit
symbols, and coordinate tuples use explicit LTR isolation so punctuation and
charge order remain legible in RTL locales. Their spoken labels follow the
localized reading order; no semantic meaning is conveyed by colour or alignment
alone.

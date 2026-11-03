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

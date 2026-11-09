# ADR-001 — Registry tokens are tutor identity everywhere

**Status:** Accepted

## Question

Two palettes exist in the Learner Stage design handoff. The Lesson Shell
design follows `packages/lesson-shell/src/registry.ts`; the two Stage files
predate the audit and use the marketing-guide palette (Chrono `#EA580C`,
Pixel `#6366F1`, Forge `#64748B`, Compass `#B45309`, …). Which palette does
the implementation use?

## Decision

**Registry tokens are tutor identity everywhere.** Any surface that says
"this is Chrono" — chips, meters, roadmap pills, coach accents, focus rings,
room tint/border, celebration accents — uses `registry.ts`
`color`/`tint`/`border` (mirrored by `packages/brand` `TUTORS`).

The Stage files' palette survives only as **world/theme art**: the world
gradients, ground layers, theme accent dots, ink colors and particle sets in
`AivoStageAllTutors.dc.html` / `AivoStageCurriculum.dc.html` are theme-pack
data (see the theme-pack format in `@aivo/stage-engine`) and are ported
unchanged. A dark-amber History world is fine; a `#EA580C` Chrono chip is
not.

## Consequences

- The parity audit (`REGISTRY-PARITY.md`) records the eight drifted tutors;
  implementers porting Stage scenes must re-key tutor identity to the
  registry while keeping world art.
- No component may introduce its own tutor hex values; the existing brand
  contrast guard (`tutor-themes.ts`) remains the only derivation layer.

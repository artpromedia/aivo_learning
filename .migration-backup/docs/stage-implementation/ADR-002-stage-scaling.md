# ADR-002 — Stage scaling: 1280×800 design space, scaled to fit

**Status:** Accepted (v1 scope)

## Question

The Stage prototypes are authored in a fixed 1280×800 coordinate space with
manipulative and drop-zone positions expressed as percentages of that space,
scaled uniformly to the viewport (`fitStage()`:
`scale = min(innerWidth/1280, innerHeight/800)`). Do we keep that model or
re-lay-out responsively for v1?

## Decision

**Keep the prototypes' fixed design space for v1.** The Stage renders into a
1280×800 logical canvas, centered, uniformly scaled to fit the viewport.
Scene geometry (zone centers, manipulative home positions, panel rects) is
authored/computed in that space as percentages, exactly as the prototypes do.

Rationale: scene layouts are spatial pedagogy — zone spacing, target size
(≥ 64 px effective at scale ≥ 1) and reachability were designed and play-
tested in that space. Uniform scaling preserves them on every aspect ratio
without per-scene responsive authoring.

## Consequences

- `@aivo/stage-engine` owns the `fitStage` math; pointer coordinates are
  converted through the stage rect, never `window`.
- Effective touch-target size shrinks with the scale factor on small
  viewports; the shell may impose a minimum scale / scroll fallback rather
  than re-flowing the scene.
- True responsive re-layout (re-flowing scenes for portrait phones, split
  screens) is **out of scope for v1** and requires its own ADR when the
  mobile/Expo port is designed.

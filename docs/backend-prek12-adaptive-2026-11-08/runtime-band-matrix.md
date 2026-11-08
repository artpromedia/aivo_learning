# Runtime band binding matrix (tutor-svc)

Layer: tutor `coverageMatrix` status + the content pack the band-tier resolver (exact → band group → starter) serves for that exact grade. This is ONE layer of the coverage record (runtime content binding). It says nothing about item banks, scoring, renderers, next-step planning or qualification — those layers are reported separately (see README). Generated from the registry at this PR's head.

Cell = coverage/binding. Coverage: A = authored, s = scaffold (never served in production), – = not declared. Binding: E = exact-band authored pack, G = band-group authored pack, S = starter only, – = none.

| Tutor (subjects) | PRE_K | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| nova (math) | s/G | A/E | A/E | A/E | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| sage (ela, writing) | s/G | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| spark (science) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| chrono (social_studies) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| pixel (coding) | s/G | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| echo (speech) | s/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| harmony (sel) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| atlas (geography) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| cadence (music) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| vigor (pe_health) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| lingua (world_languages) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| forge (stem_engineering) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| compass (life_skills, executive_function) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| muse (creative_arts) | s/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |

## Exact-grade packs vs band-group packs

| Tutor | exact-band packs | band-group only | starter only | none |
|---|---|---|---|---|
| nova | K 1 2 3 4 5 6 9 | PRE_K 7 8 10 11 12 | – | – |
| sage | K 1 2 3 6 9 | PRE_K 4 5 7 8 10 11 12 | – | – |
| spark | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| chrono | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| pixel | K 1 2 3 6 9 | PRE_K 4 5 7 8 10 11 12 | – | – |
| echo | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| harmony | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| atlas | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| cadence | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| vigor | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| lingua | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| forge | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| compass | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |
| muse | K 3 6 9 | PRE_K 1 2 4 5 7 8 10 11 12 | – | – |

## Honest readings

- PRE_K is `scaffold` for every tutor: no authored PreK content pack exists in the registry. The band-group resolver would hand a PreK learner a K pack only in a scaffold-preview environment (`AIVO_ALLOW_SCAFFOLD_CONTENT=true`), never in production. PreK teaching, observation and evidence contracts (B07/B09) remain open.
- Compass `executive_function`: the 6–8 band resolves through `life-skills-6-plus` (subject life_skills), not an executive-function pack. Tutor-level coverage conceals the missing EF 6–8 pack (B08).
- A `G` cell means a grade-4 learner is served the 3–5 pack: acceptable by design (packs are authored per band group), but exact-grade OBJECTIVE coverage must be read from the K12 universe report, not from this matrix.
- Band binding ≠ instruction quality or assessment: an `E`/`G` pack may still lack a full teach → example → guided → independent → check loop for a given objective; the agent planner refuses (`no_usable_content`) rather than pad, and the open response now reports that honestly (`planReadiness`).

# Runtime band binding matrix (tutor-svc)

Layer: tutor `coverageMatrix` status + the content pack the band-tier resolver (exact → band group → starter) serves for that exact grade. This is ONE layer of the coverage record (runtime content binding). It says nothing about item banks, scoring, renderers, next-step planning or qualification — those layers are reported separately (see README). Generated from the registry by `services/tutor-svc/scripts/runtime-band-matrix.ts`; do not hand-edit.

Cell = coverage/binding. Coverage: A = authored, s = scaffold (never served in production), – = not declared. Binding: E = exact-band authored pack, G = band-group authored pack, S = starter only, – = none.

| Tutor (subjects) | PRE_K | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| nova (math) | A/E | A/E | A/E | A/E | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| sage (ela, writing) | A/E | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| spark (science) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| chrono (social_studies) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| pixel (coding) | A/E | A/E | A/E | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| echo (speech) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| harmony (sel) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| atlas (geography) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| cadence (music) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| vigor (pe_health) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| lingua (world_languages) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| forge (stem_engineering) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| compass (life_skills, executive_function) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |
| muse (creative_arts) | A/E | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/E | A/G | A/G | A/G |

## Exact-grade packs vs band-group packs

| Tutor | exact-band packs | band-group only | starter only | none |
|---|---|---|---|---|
| nova | PRE_K K 1 2 3 4 5 6 9 | 7 8 10 11 12 | – | – |
| sage | PRE_K K 1 2 3 6 9 | 4 5 7 8 10 11 12 | – | – |
| spark | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| chrono | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| pixel | PRE_K K 1 2 3 6 9 | 4 5 7 8 10 11 12 | – | – |
| echo | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| harmony | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| atlas | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| cadence | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| vigor | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| lingua | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| forge | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| compass | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |
| muse | PRE_K K 3 6 9 | 1 2 4 5 7 8 10 11 12 | – | – |

## Honest readings

- PRE_K is `scaffold` for every tutor and stays so. Every tutor now binds an exact PRE_K-labelled pack (K12-5 B09: 13 new `*-prek-fall-2026` packs beside Nova's `math-prek-fall-2026` and Echo's `speech-early-fall-2026`), but the `k12w5-prek-*` graphs are draft (not servable), the bank has no PreK items and no PreK observation protocol exists. The agent planner refuses PRE_K with `band_not_authored`, and the legacy plan route skips scaffold-band packs when no planning band is known; both plan PreK content only in a scaffold-preview environment (`AIVO_ALLOW_SCAFFOLD_CONTENT=true`), never in production. A PreK learner is no longer handed a K pack by band-group fallback in preview, and in production is refused honestly rather than served K content as PreK.
- Compass `executive_function`: the 6–8 band resolves through `life-skills-6-plus` (subject life_skills) ahead of `executive-function-6-8-fall-2026`; tutor-level coverage still conceals which subject's pack leads (B08). At PRE_K Compass binds `life-skills-prek-fall-2026` first and `executive-function-prek-fall-2026` second, one per PreK graph subject.
- A `G` cell means a grade-4 learner is served the 3–5 pack: acceptable by design (packs are authored per band group), but exact-grade OBJECTIVE coverage must be read from the K12 universe report, not from this matrix.
- Band binding ≠ instruction quality or assessment: an `E`/`G` pack may still lack a full teach → example → guided → independent → check loop for a given objective; the agent planner refuses (`no_usable_content`) rather than pad, and the open response reports that honestly (`planReadiness`). For the PRE_K packs the loop is bound for three skills per pack (`docs/curriculum/k12-5/objective-depth-ledger.md`: 42 PreK entries `loop_bound`), never for the whole graph.

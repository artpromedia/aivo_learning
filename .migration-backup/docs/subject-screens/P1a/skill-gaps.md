# P1a skill exemplar gaps

Exemplars use exact skill IDs present in `@aivo/skill-graphs`. An empty exemplar
list means the current catalogue has no directly matching standard; it does not
mean the pattern is unsupported.

| Pattern | Catalogue gap |
| --- | --- |
| P-NUMLINE | No directly matching science scale exemplar; the fraction-line exemplar is CCSS-Math grade 3. |
| P-TRAY | No directly matching science manipulative-tray exemplar. |
| P-SORT | No reading-classification exemplar; the math and materials-classification IDs are exact catalogue matches. |
| P-SEQ | No matching reading standard for the shuffled plant-life sequence; science and executive-function matches are included. |
| P-DATA | No grade 3–5 data-display exemplar is present; the math exemplars are grades 6 and 11. |
| P-MEASURE | The catalogue lacks the suggested CCSS 4.MD angle-measure standard; current measurement and right-triangle exemplars are used instead. |
| P-NOTATE | No suitable symbolic-notation or chemical-formula skill is available. |
| P-PROOF | No suitable geometry proof-builder skill is available. |
| P-TIME | No matching science timeline exemplar is available. |
| P-MAP | No directly matching geography map/route skill is available; the included C3 skills address spatial geography. |
| P-DIAGRAM | No directly matching systems/circuits diagram-builder skill is available. |
| P-TEXT | No directly matching world-language evidence-analysis skill is available. |
| P-WRITE | No world-language drafting skill is available. |
| P-REC | No reading, speech, or world-language recording skill is available. |
| P-CANVAS | No art-specific drawing/tracing skill is available. |
| P-BRANCH | No world-language branching-scenario skill is available. |
| P-CHECKIN | SEL exemplars beyond the current pre-K and grade-5 entries are not present. |
| kit-slider / P-MEASURE | No catalogue skill directly covers estimating temperature with a slider; the former length-measurement exemplar was removed rather than treated as equivalent. |
| kit-sort / P-SORT | The catalogue has material-classification and geometry-sorting exemplars, but no direct K–2 animal-habitat classification skill for this synthetic card. |
| band-angle / P-MEASURE | No directly matching grade-4 angle-measurement skill is seeded; the card retains the real grade-8 angle-relationship skill `ccss-math.8.G.B.7`. |
| kit-data / P-DATA | No direct grade-2 picture-graph skill (`2.MD.D.10`) is seeded; the gallery uses the real distribution-description skill `ccss-math.6.SP.B.5` for its table/chart example. |

The six gallery band cards and ten workbench cards use exact skill IDs from the
catalogue when a direct match exists. Empty fixture arrays intentionally render
no skill chip; the content-pack test validates every non-empty fixture ID
against the same catalogue.

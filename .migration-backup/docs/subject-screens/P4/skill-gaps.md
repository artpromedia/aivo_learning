# P4 skill gaps

P4 adds no skill-graph nodes. Each scene uses an existing graph identifier when a matching seed is present; otherwise its `skill` is the real NGSS framework code. K–2 engineering standards map to `ngss.engineering.K.ETS1`, `ngss.engineering.1.ETS1`, and `ngss.engineering.2.ETS1`; grade 3–5, middle-school, and high-school ETS1 scenes use their seeded graph IDs.

The graph IDs `ngss.MS-PS2-2.g7`, `ngss.MS-ESS1-1.g8`, `ngss.MS-LS1-1.g6`, and `ngss.MS-LS2-4.g7` have grade suffixes that violate the learner-facing copy rule. The corresponding Spark scenes expose `MS-PS2-2`, `MS-ESS1-1`, `MS-LS1-1`, and `MS-LS2-4` as their `skill` codes; the graph mappings remain documented here.

No exact graph mapping was found for `1-PS4-1`, `1-ESS1-2`, `4-PS3-2`, `4-PS3-3`, `4-PS4-1`, `3-LS3-2`, `5-LS2-1`, `K-LS1-1`, `1-LS1-1`, `MS-PS1-4`, `MS-PS1-5`, `MS-PS3-4`, `MS-LS1-3`, `MS-LS3-2`, `MS-LS4-4`, and `MS-ESS2-1`. No matching seeded skill was found for observation labels, fair-test protocols, particle-state models, atom accounting, waves, circuits, levers, or Punnett grids. Keep these framework codes until graph owners add exact mappings; do not add skills in P4.

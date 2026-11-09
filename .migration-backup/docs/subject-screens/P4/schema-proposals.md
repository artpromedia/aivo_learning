# P4 schema proposals

Implemented schemas are in `packages/content-pack/src/scene-spec.ts`; derivations live in `science-engine.ts`.

| Kind | Config contract | Derived answer |
|---|---|---|
| fairtest | variables, trials, test-variable id, claim | fair flag and claim index |
| particles | temperature and particle settings | state |
| atoms | molecules and coefficients | balanced flag, element counts, total atoms |
| forces | opposing force magnitudes | net, direction, balance, acceleration |
| wave | amplitude and wavelength | amplitude and wavelength |
| circuit | parts, edges, switch and branches | closed, lit, sound |
| linkdiagram | drawn links | per-link flags and count |
| labeldiagram | part-to-label indices | per-part indices |
| design | options, metrics, criteria, constraints, tests | score/feasibility/improvement/best option |
| lever | force positions and weights | signed torque and balance |
| orbit | orbital position | phase, season, eclipse |
| punnett | parent alleles and offspring cells | normalized cells and dominant count |
| observe | labels and zoom setting | part-label indices only |

`SceneResponse.bandConfig` is optional and unknown at the wire boundary; each kind validates its own config before derivation. P4 `values` answers compare only server-derived values.

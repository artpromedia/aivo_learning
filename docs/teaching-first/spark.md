# SPARK science teaching

`spark-schema.ts` owns the data-only contract. State facts, task answers and claim truth are rechecked against the deterministic engine. Wrong options require example-specific feedback; correct options have none. Participation never creates score or mastery evidence.

S01 (`fair_test`) provides notebook observations/inferences, controlled two-setup comparisons, repeated trials, one-decimal means, ranges, conservative conclusions, claim evidence, and threshold-based design comparisons. Overlapping trial spread remains inconclusive. Authored data are simulated, never observations attributed to the learner. Physical scenarios are virtual. Questions focus uses a measurable-question task; age bands control narration and chrome. Choice positions hash the segment and task identifiers, and feedback explains each misconception separately.

S02 (`measurement_lab`) provides virtual rulers (including equal cubes and millimeters), cylinders, thermometers, balances, spring scales and stopwatches. Tick values, display precision, ruler offsets, means, ranges, median-absolute-deviation outliers and dimensional metric conversions are engine checked. Missing readings are not zero; unusual readings are flagged, not silently deleted. Tables, mean bars, conversion and tool-selection views share the same unscored stage flow. Both clients draw the supplied engine-derived ticks without importing a solver.

S03 (`particle_matter`) provides observable sorting for young learners, phase boundaries at standard pressure, fixed-size particle models, exact decimal closed-container mass totals, density and water buoyancy (including equality), atomic charge/mass numbers for elements 1–20, and reference-property matching. Heated counterexamples preserve particle count and size; diagrams are explicitly not to scale. Synthetic-material samples distinguish observed properties from manufacturing origin.

S04 (`reaction_ledger`) parses element subscripts and parenthesized groups, checks coefficient-weighted atom totals, separates retained and escaped mass, labels observations versus inferences, estimates net bond energy, compares controlled rate records, and tracks dynamic equilibrium. Nuclear ledgers include alpha, beta-minus and net proton-chain fusion with emitted-particle charge and mass numbers. Nuclear mass number is not exact rest mass; average bond energies are not exact laboratory enthalpies. Every reaction and activity is simulated, never a home procedure.

Misconception generation favors demonstrated counterexamples; copy lint requires at least 80% false claims per implemented kind and an explicit limit for any true boundary case. Factor labels carry authored noun phrases for use inside sentences.

`spark-topic-map.ts` includes all 252 science catalogue skills, canonical/universe identifiers, grades, subdomains and concrete specifications. Nine engineering practices remain unresolved for Forge/curriculum review. S07–S14 are assigned but not implemented; coverage explicitly tracks their kinds in `PENDING_KINDS`. Pending/unresolved topics retain authored teaching unchanged.

Attachment selects the first eligible learn/teach step, preserves existing teaching, excludes adaptive/reteach IDs, and resolves canonical or universe IDs. The structured-science hook currently returns null because templates carry no supported structured science specification. Scored answer collisions select alternate scenarios; exhaustion returns the unchanged lesson.

Both studios follow model → guided → misconception → alternate-representation reteach → fresh → done. Only Done acknowledges the step. Both retain cursor state, provide static views and captions, display wrong-choice feedback, and offer a plain version when an interest theme exists. Native is manual-paced; web disables replay/play under reduced motion. Tables and stacked cards require neither dragging nor color discrimination.

Run `SPARK_DUMP=1 pnpm exec vitest run tests/domains` in `packages/lesson-shell` to write every topic's full script or explicit pending/unresolved status to `~/spark-work/spark-scripts-dump.txt`. Native tests require `npx jest --config jest.config.cjs --testMatch '<rootDir>/src/components/teaching/domains/spark/**/*.test.tsx'` in `apps/mobile`.

The public TypeScript `TeachingSegment` union still names math models only. Studios use local structural display types and never import a solver. Runtime schema registration validates science segments. Client exports and native default test discovery are requested separately, without shared-file edits.

## Force and energy studios

S05 (`force_motion`) combines signed two-dimensional forces, mass and acceleration, balanced rest/coasting, cumulative distance–time slopes, signed one-dimensional sticking collisions, inverse-square gravity and magnet polarity/distance comparisons. Momentum uses reduced integer fractions internally and rounds the final velocity only for display. Force-arrow endpoints, heads and graph coordinates come from the engine. No-air falling comparisons use the same near-Earth gravitational field. Young learners compare harder/gentler pushes and side pushes without formal calculation vocabulary.

S06 (`energy_bar`) accounts for all eight named stores inside a stated boundary and transfers to the surroundings. It derives ½mv², mgh with 9.8 N/kg, useful/input efficiency, liquid-water Q=mcΔT with c=4.18 J/g°C, temperature rise, insulated mass-weighted mixing and hot-to-cold conduction. Bar geometry comes from the engine; every generated account reconciles exactly across the stated boundary. Heating/mixing exclude phase change and container heat capacity. Equal temperatures mean no **net** thermal transfer, not zero microscopic energy. Young learners compare sunlight, rubbing and faster motion with word-level copy.

All six registered kinds generate demonstrated false misconception claims. Dump-wide copy lint limits each hint/construct/why to three distinct topic rows, counts repeated uses within one topic once, and rejects the banned generic language. Earlier-family copy uses catalogue teaching goals so a repeated scientific principle remains tied to a specific learning objective. Formula-display tokens are generated alongside parsed element counts; both renderers format numeric tokens as subscripts without importing chemistry solvers.

## Batch 4 S03/S04 skill-label review

All 27 rows were checked against their catalogue labels. “Changed” includes a corrected scenario without a focus change. Molecule and extended-structure rows now expose distinct counting views, not phase-change diagrams. New study families each have three records; the nuclear family also includes neutron-induced U-235 fission with both fragments and all emitted neutrons.

| Skill | Catalogue label | Focus | Review |
| --- | --- | --- | --- |
| `ngss.2-ps1-1` | Describe and classify materials by properties | `properties` | Retained: representation fits the named idea |
| `ngss.2-ps1-2` | Pick the right material for a job | `material_job` | Changed |
| `ngss.2-ps1-3` | Take small pieces and build something new | `conservation` | Retained: representation fits the named idea |
| `ngss.2-ps1-4` | Reversible vs. irreversible change | `reversible` | Changed |
| `ngss.5-ps1-1` | Particle model of matter | `particle_model` | Retained: representation fits the named idea |
| `ngss.5-ps1-2` | Weight doesn't vanish | `conservation` | Retained: representation fits the named idea |
| `ngss.5-ps1-3` | Identify the mystery material | `properties` | Retained: representation fits the named idea |
| `ngss.5-ps1-4` | Did mixing make something new? | `evidence` | Retained: representation fits the named idea |
| `ngss.hs-ess1-1` | Develop a model of the Sun's energy from fusion | `nuclear` | Changed |
| `ngss.hs-ess1-3` | Trace where elements in stars come from | `nuclear` | Retained: representation fits the named idea |
| `ngss.hs-ps1-1` | Use the periodic table to predict properties | `valence` | Changed |
| `ngss.hs-ps1-1.valence` | Use outer electrons to explain a table pattern | `valence` | Changed |
| `ngss.hs-ps1-2` | Use electron patterns to explain reaction products | `electron_products` | Changed |
| `ngss.hs-ps1-3` | Infer attraction from a bulk property | `attraction` | Changed |
| `ngss.hs-ps1-4` | Keep an energy ledger for bonds | `bond_energy` | Retained: representation fits the named idea |
| `ngss.hs-ps1-5` | Connect collision conditions to reaction rate | `rate` | Retained: representation fits the named idea |
| `ngss.hs-ps1-6` | Shift a reaction mixture toward more product | `equilibrium` | Retained: representation fits the named idea |
| `ngss.hs-ps1-7` | Use mathematical representations to show conservation of mass | `balance` | Retained: representation fits the named idea |
| `ngss.hs-ps1-8` | Model fission, fusion, and radioactive decay | `nuclear` | Changed |
| `ngss.hs-ps2-6` | Explain a material's design from its particles | `material_design` | Changed |
| `ngss.ms-ps1-1.g6` | Molecular models of substances | `molecule` | Changed |
| `ngss.ms-ps1-1.g6.extended` | Model extended structures | `extended_structure` | Changed |
| `ngss.ms-ps1-2.g6` | Reaction or not? Check the properties | `evidence` | Retained: representation fits the named idea |
| `ngss.ms-ps1-3.g6` | From nature to synthetic | `synthetic_materials` | Retained: representation fits the named idea |
| `ngss.ms-ps1-4.g6` | Particles, heat, and states of matter | `particle_model` | Retained: representation fits the named idea |
| `ngss.ms-ps1-5.g6` | Atoms in, atoms out | `balance` | Retained: representation fits the named idea |
| `ngss.ms-ps1-6.g6` | Design with chemistry's heat | `bond_energy` | Retained: representation fits the named idea |

# SPARK science teaching

`spark-schema.ts` owns the data-only contract. State facts, task answers and claim truth are rechecked against the deterministic engine. Wrong options require example-specific feedback; correct options have none. Participation never creates score or mastery evidence.

S01 (`fair_test`) provides notebook observations/inferences, controlled two-setup comparisons, repeated trials, one-decimal means, ranges, conservative conclusions, claim evidence, and threshold-based design comparisons. Overlapping trial spread remains inconclusive. Authored data are simulated, never observations attributed to the learner. Physical scenarios are virtual. Questions focus uses a measurable-question task; age bands control narration and chrome. Choice positions hash the segment and task identifiers, and feedback explains each misconception separately.

S02 (`measurement_lab`) provides virtual rulers (including equal cubes and millimeters), cylinders, thermometers, balances, spring scales and stopwatches. Tick values, display precision, ruler offsets, means, ranges, median-absolute-deviation outliers and dimensional metric conversions are engine checked. Missing readings are not zero; unusual readings are flagged, not silently deleted. Tables, mean bars, conversion and tool-selection views share the same unscored stage flow. Both clients draw the supplied engine-derived ticks without importing a solver.

S03 (`particle_matter`) provides observable sorting for young learners, phase boundaries at standard pressure, fixed-size particle models, exact decimal closed-container mass totals, density and water buoyancy (including equality), atomic charge/mass numbers for elements 1–20, and reference-property matching. Heated counterexamples preserve particle count and size; diagrams are explicitly not to scale. Synthetic-material samples distinguish observed properties from manufacturing origin.

S04 (`reaction_ledger`) parses element subscripts and parenthesized groups, checks coefficient-weighted atom totals, separates retained and escaped mass, labels observations versus inferences, estimates net bond energy, compares controlled rate records, and tracks dynamic equilibrium. Nuclear ledgers include alpha, beta-minus and net proton-chain fusion with emitted-particle charge and mass numbers. Nuclear mass number is not exact rest mass; average bond energies are not exact laboratory enthalpies. Every reaction and activity is simulated, never a home procedure.

Misconception generation favors demonstrated counterexamples; copy lint requires at least 80% false claims per implemented kind and an explicit limit for any true boundary case. Factor labels carry authored noun phrases for use inside sentences.

`spark-topic-map.ts` includes all 252 science catalogue skills, canonical/universe identifiers, grades, subdomains and concrete specifications. Nine engineering practices remain unresolved for Forge/curriculum review. S05–S14 are assigned but not implemented; coverage explicitly tracks their kinds in `PENDING_KINDS`. Pending/unresolved topics retain authored teaching unchanged.

Attachment selects the first eligible learn/teach step, preserves existing teaching, excludes adaptive/reteach IDs, and resolves canonical or universe IDs. The structured-science hook currently returns null because templates carry no supported structured science specification. Scored answer collisions select alternate scenarios; exhaustion returns the unchanged lesson.

Both studios follow model → guided → misconception → alternate-representation reteach → fresh → done. Only Done acknowledges the step. Both retain cursor state, provide static views and captions, display wrong-choice feedback, and offer a plain version when an interest theme exists. Native is manual-paced; web disables replay/play under reduced motion. Tables and stacked cards require neither dragging nor color discrimination.

Run `SPARK_DUMP=1 pnpm exec vitest run tests/domains` in `packages/lesson-shell` to write every topic's full script or explicit pending/unresolved status to `~/spark-work/spark-scripts-dump.txt`. Native tests require `npx jest --config jest.config.cjs --testMatch '<rootDir>/src/components/teaching/domains/spark/**/*.test.tsx'` in `apps/mobile`.

The public TypeScript `TeachingSegment` union still names math models only. Studios use local structural display types and never import a solver. Runtime schema registration validates science segments. Client exports and native default test discovery are requested separately, without shared-file edits.

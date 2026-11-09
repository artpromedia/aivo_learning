# SPARK science teaching

`spark-schema.ts` owns the data-only contract. State facts, task answers and claim truth are rechecked against the deterministic engine. Wrong options require example-specific feedback; correct options have none. Participation never creates score or mastery evidence.

Batch one implements S01 (`fair_test`): notebook observations/inferences, controlled two-setup comparisons, repeated trials, one-decimal means, ranges, conservative conclusions, claim evidence, and threshold-based design comparisons. Overlapping trial spread remains inconclusive. Authored data are simulated, never observations attributed to the learner. Physical scenarios are virtual.

`spark-topic-map.ts` includes all 252 science catalogue skills, canonical/universe identifiers, grades, subdomains and concrete specifications. Nine engineering practices remain unresolved for Forge/curriculum review. S02–S14 are assigned but not implemented; coverage explicitly tracks their kinds in `PENDING_KINDS`. Pending/unresolved topics retain authored teaching unchanged.

Attachment selects the first eligible learn/teach step, preserves existing teaching, excludes adaptive/reteach IDs, and resolves canonical or universe IDs. The structured-science hook currently returns null because templates carry no supported structured science specification. Scored answer collisions select alternate scenarios; exhaustion returns the unchanged lesson.

Both studios follow model → guided → misconception → alternate-representation reteach → fresh → done. Only Done acknowledges the step. Both retain cursor state, provide static views and captions, display wrong-choice feedback, and offer a plain version when an interest theme exists. Native is manual-paced; web disables replay/play under reduced motion. Tables and stacked cards require neither dragging nor color discrimination.

Run `SPARK_DUMP=1 pnpm exec vitest run tests/domains` in `packages/lesson-shell` to write every topic's full script or explicit pending/unresolved status to `~/spark-work/spark-scripts-dump.txt`. Native tests require `npx jest --config jest.config.cjs --testMatch '<rootDir>/src/components/teaching/domains/spark/**/*.test.tsx'` in `apps/mobile`.

The public TypeScript `TeachingSegment` union still names math models only. Studios use local structural display types and never import a solver. Runtime schema registration validates science segments. Client exports and native default test discovery are requested separately, without shared-file edits.

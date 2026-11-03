# P5 schema proposals

## Adopted SceneSpec contract

Science payloads use a new optional top-level `scienceActivity` field, exported and validated by `sceneScienceActivitySchema`. The legacy `sceneBandActivitySchema` remains the staged-base six-kind contract (`fracline`, `angle`, `balance`, `coordplot`, `evidence`, `funcgraph`). A scene must not carry both `bandActivity` and `scienceActivity`.

The nine science kinds are strict and bounded: `scilab`, `atom`, `periodic`, `bonding`, `balance-eq`, `stoich`, `genetics`, `vectors`, and `datasets`. Genetics uses strict mode-specific payloads for Punnett, pedigree, and codon activities. Arrays, numeric ranges, strings, and model ids are bounded by the schema. `sceneSpecSchema.superRefine` treats either activity field as an authored band interaction for manipulate/order scenes.

`projectSceneForClient` preserves the stimulus-only science payload while stripping the answer and other server-held copy. No new answer kind is added. The existing scorer continues to evaluate `values`, `range`, and `choice`.

Scilab may carry a bounded `responseKeys` list naming which learner-controlled model inputs are included in the submitted `values` response. It contains input keys only, never expected values or computed outputs. This is needed when the model exposes more controls than the scene scores; both web and native submit only those named learner-edited values.

## Why there is no clientStepSchema proposal

`apps/web/src/lib/lesson-shell/clientStepSchema.ts` is not an owned path and its legacy `clientBandActivity` union intentionally remains unchanged. Its `clientScene` is derived from `sceneSpecSchema.innerType().omit(...)`; the new optional top-level `scienceActivity` field is therefore included by the inferred client projection without extending or editing that hard-coded six-kind union. `ClientSceneSpec` also explicitly carries the field for the TypeScript projection. This is the selected wire design, not a proposed workaround.

## Future server `quantity` answer kind (proposal only)

Do not implement this kind in P5. A future server-owned answer kind could accept `{ value, unit }`, convert through an allow-listed dimension/unit table, canonicalize with a documented decimal policy, and compare against the stored target/tolerance. It should reject unknown units and dimension mismatches and must not trust a client-provided canonical value. Until such a contract is approved, P5 converts equivalent units on the client and submits the existing `range` value; the server remains the sole authority for the stored range verdict.

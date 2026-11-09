# P6 backend notes

`evaluateAssignmentsByKey(accept, assignments)` is a deterministic
server-side evidence helper for revision and other multi-dimension scenes.
It returns one boolean for each accepted dimension, based only on whether the
submitted value for that dimension is among its accepted values. It does not
decide whether extra assignment keys are allowed; `evaluateSceneAnswer`
remains authoritative for the overall verdict and applies `allowExtra`.

`drafts` is an ungraded response snapshot field. It is retained for authored
drafts, but is not read by `evaluateSceneAnswer` and must not be used as
evidence of correctness.

The learning service must route the new `sequence` and `assignments` answer
kinds through `evaluateSceneAnswer`; it must not reproduce verdict logic in a
client or service-specific switch. For dimension-level evidence (for example,
revision criteria), use `evaluateAssignmentsByKey(accept, assignments)` and
retain its per-key booleans alongside the overall authoritative verdict.

Speech recording and consent are deferred: P6 has no recording capture,
upload, storage, or consent contract. Speech recognition was not added.
Speech screens use authored self-check/partner-check participation only.

`apps/web/src/lib/lesson-shell/clientStepSchema.ts` remains the non-owned client
mirror. The required additive answer-kind and activity validation changes are
recorded in `proposed-diffs.md`; this P6 work did not edit the mirror.

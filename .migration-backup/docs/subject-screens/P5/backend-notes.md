# P5 backend notes

## Scoring and client projection

The client receives `scienceActivity` stimulus only. Expected values, accepted ranges/tolerances, and correct-choice indexes remain in the server-held `SceneSpec.answer`. `projectSceneForClient` strips the answer and server-held feedback as before. The answer-key resolver and scorer keep the existing answer kinds:

- `values`: exact match by authored key;
- `range`: value within stored target plus/minus tolerance;
- `choice`: submitted choice matches a stored accepted value.

Do not grade a displayed model output in the browser. The UI submits a response using the existing shape and consumes only the server verdict. Offline and pending states remain unverified; a lost response is never shown as correct.

## Proposed quantity answer kind (not part of this change)

Scientific measurements naturally pair a decimal and unit. A future server contract may add a `quantity` answer kind that accepts a numeric amount and unit, validates the dimension, canonicalizes server-side with decimal-safe arithmetic, and compares with stored tolerance. It should define how unit aliases and locale decimal separators normalize, set finite bounds/precision, and have property tests for equivalent units. Do not accept client-computed canonical quantities as authoritative.

P5 does not add that kind: stoichiometry and measured-output interactions convert to canonical target units on the client and submit the existing `range` response. This preserves compatibility with `e2e/utils/steps.ts` and the scorer. The proposal requires owner approval and a server migration before use.

## Wire design / client schema

No optional diff to `clientStepSchema.ts` is needed. Its client scene is derived from `sceneSpecSchema.innerType().omit(...)`, so `scienceActivity` as a new optional top-level field is available in inferred runtime and types while the old six-value `bandActivity` union remains unchanged. The server-side client projection type explicitly includes and copies the science payload. Services and e2e-owned copies are not modified.

## Offline and support behavior

Science renderers reuse the established support ladder. A pending submission locks duplicate checks; a correct/incorrect/unverified state is derived from the host response. A wrong attempt leaves the controls and work visible. Support copy is served by the server, not duplicated from the stored scene on the client. A definitive refusal leaves recovery and exit to the lesson shell.

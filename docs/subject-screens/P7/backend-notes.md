# P7 backend integration boundary

- Generator does **not yet emit** timeline/casefile/classify/mapgrid/datachart/flow/program/algoviz. No generator prompt changes were made. Registered synthetic exemplars exercise the engine and gallery, not production generation.
- Learning service uses content-pack server evaluation. `packages/lesson-shell/src/answer-key.ts` handles assign (first accepted value), path (deterministic BFS) and program (validated solution clone); client previews cannot decide correctness.
- The web client schema mirror in `apps/web/src/lib/lesson-shell/clientStepSchema.ts` still needs the proposed patch to admit new band kinds and key-free assign/path/program answer kinds. Owned component dispatch does not bypass that admission gate.
- `e2e/utils/steps.ts` must mirror answer kinds, response fields and the server-held-field table (including program solution). Owned-tree lesson-shell mirror tests deliberately expose that missing non-owned change.
- Learning-svc's enumerated answer-key test and e2e `wireGuess` need deterministic wrong assign/path/program cases. The proposed patch includes those and a database-independent P7 key/projection test. DB-backed integration remains conditional on DATABASE_URL; a skipped database test is not a production validation.
- Client schema and e2e mirrors are intentionally outside the owned patch; see proposed-diffs.md. Temporarily applying/reversing the proposal for verification does not authorize shipping only half the integration.
- Offline/save/reconnect/resume/denied states are shell-owned. Local preview is available without a grading round trip, but does not imply an attempt was synced. Transient React editor/assignment state is not a durable edit journal.

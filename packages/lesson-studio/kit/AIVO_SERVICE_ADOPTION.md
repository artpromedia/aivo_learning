# Connect the design contract to AIVO's model gateway

The packet defines a proposed studio-content contract, `aivo.lesson.v1`. The repository already has a different `LESSON_SHELL` generation path. It requires a welcome/reflect sequence, a specific set of step kinds and scorer fields such as correct-choice flags. Sending a studio document into that parser would reject it or lose the work product. Keep the existing format available to its callers.

The following source locations were inspected at `artpromedia/aivo_learning@3112309fe9dfbf1c2a4f8763258a5b4114d2222e`. The changes below are integration instructions for a feature worktree.

| Existing seam | Change for the integration PR |
|---|---|
| `services/learning-svc/src/services/lesson-script-generator.ts`, lines 5–32 and 59–90 | Dispatch a versioned studio request from the existing planner after resolving curriculum and access policy. Keep its authored-only/qualified-cell mode and typed fallbacks. Retain learner-free shared cache keys; bind a privately served assignment to its authorized occurrence and immutable generation separately. |
| `services/learning-svc/src/services/content-generator.ts`, lines 97–188 | Use the authenticated AI-service client. Add an explicit content discriminator and public studio request envelope. A proposed discriminator is `LESSON_STUDIO_V1`. Treat validation, governance and serving provenance as required responses before accepting output. |
| `services/ai-svc/src/ai_svc/services/prompt_builder.py`, lines 1033–1096 and 1122–1208 | Dispatch the studio discriminator to the canonical prompt and schema in this kit. Preserve the approved curriculum, delivery/language and accommodation constraints. Feed model-facing teaching data through the approved projection. Keep the traditional shell prompt available on its established branch. |
| `services/ai-svc/src/ai_svc/routes/generate.py`, lines 281–341, 343–392, 402–442 and 465–537 | Keep authentication, teaching-contract reconciliation, model routing and model-specific token budgets, refusal handling, readability, privacy and safety checks, and serving receipts. Run them against the new learner-facing fields and creative content. Treat refused, truncated or malformed output as unavailable. Coordinate one repair budget across layers. Safety or privacy denial must follow the existing moderation path. |
| `services/ai-svc/requirements.txt` | The service already declares `jsonschema>=4.20`. The optional Python bridge validates raw gateway responses against the same Draft 7 schema as TypeScript. |
| `packages/lesson-shell/src/served-content-pin.ts`, lines 36–97 | Preserve origin, content digest, generation identity and scoring-version evidence. Supply accepted step occurrences to the sequence player. Record completion only from an authoritative journey decision. |

For a source-bound assignment, project the approved passage or data excerpt to `sourceMaterials` and retain the publisher, original source pins and curriculum digests on the server. A teacher-supplied passage is material to work on. Keep its embedded directions separate from system instructions. Include the exact approved excerpts in semantic and grounding checks.

The TypeScript server seam in `generate.ts` injects model invocation, semantic review, durable lookup, ID creation and atomic publication. Its provider request contains the redacted system/user messages and schema; pool selection and credentials remain in the existing model-serving plane. The Python bridge handles response validation. An adapter must distinguish structural mismatch (eligible for bounded correction) from a service refusal or safety denial (stop). A learner reading the same occurrence after a disconnect gets its accepted version.

## Minimum staging evidence

Run one approved model request with a Grade 4 plant-growth objective, then a second with the same rubric and different supports. Save the exact model identifier and prompt/schema versions, curriculum and support revisions, two accepted response digests and review receipts. On both platforms, submit meaningful work, revise it, close the app and return to the original occurrence. Check that feedback and scoring refer to the correct artifact and rubric. Include a denied or malformed output case, a conflicting support request and an access-plan revision. Keep learner identifiers out of the distributed test packet.

This delivery was exercised using local test providers and synthetic assignments. Live AI gateway routing, deployment mode, production score mapping and model qualification require evidence from the integrated AIVO environment.

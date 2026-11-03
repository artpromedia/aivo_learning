# Proposed non-owned mirror changes

Artifact: `~/p7/proposed-nonowned.patch`, kept separate from `P7.patch`. These changes require the relevant owners; they are not left applied to the working tree.

| File | Proposed change | Why required |
|---|---|---|
| apps/web/src/lib/lesson-shell/clientStepSchema.ts | Add eight strict projected band schemas and key-free assign/path/program answer variants | Client admission otherwise rejects generated P7 scenes before dispatch; must not expose server answer keys |
| e2e/utils/steps.ts | Extend SceneAnswer/response shapes, answer-kind and server-held tables; deterministic wireGuess cases | Shell mirror assertions and e2e wrong-response helpers must recognize assign/path/program and strip solution/hiddenTests |
| services/learning-svc/tests/lesson-shell-answer-keys.test.ts | Wrong guesses plus a database-independent test over registered P7 exemplars | Verify generated correct keys grade and projected wrong guesses do not; avoid treating a debugging seed as a solution |

Program solution is server-held and stripped. This proposal adds no production generator prompt or database migration. Verification temporarily applies the patch, runs lesson-shell tests, then reverses it and checks all three files for restoration. The owned-tree mirror failure is expected-new-but-nonowned, not a claim that unpatched production admission works.

# Scratch Pad E2E Certification

Verification record for the scratch pad system. All runs executed against
this branch (`claude/aivo-scratch-pad-system-ky52n7`).

## Test suites

| Suite | Command | Result |
|---|---|---|
| Shared package unit tests (registries, reducer, autosave, recognition guardrails, handwriting, adaptation, analytics sanitizer) | `pnpm --filter @aivo/scratch-pad test` | 42/42 pass |
| Surface protocol (incl. extended scratchpad command) | `pnpm --filter @aivo/tutor-surface-protocol test` | 12/12 pass |
| learning-svc full suite (incl. 8 scratch pad route tests: lifecycle, idempotent autosave, permission scoping, confidence-aware recognition, review ledgering, exports, status guards; stageplan builder scratch pad beats) | `pnpm --filter @aivo/learning-svc test` | 111 pass / 0 fail |
| ai-svc surface directives + prompt builder | `python3 -m pytest tests/test_surface_directives.py tests/test_prompt_builder.py` | 126 pass |
| Web app suite | `pnpm --filter @aivo/web test` | 975/975 pass |
| Mobile suite (incl. strict read-parity, contract parity) | `apps/mobile: npm test` | 48/48 pass |
| Events package | `pnpm --filter @aivo/events test` | pass |
| **E2E — scratch pad** (`e2e/tests/learner-scratch-pad.spec.ts`) | `npx playwright test tests/learner-scratch-pad.spec.ts` | 10/10 pass |
| **E2E — full platform suite** | `npx playwright test` | 70 pass / 21 skipped / 0 fail |

## E2E scenarios certified

1. Learner opens a **math scratch pad** (Nova, `math_grid`), autosaves
   strokes, replays the same autosave (offline-sync semantics → duplicate
   no-op), submits, gets an artifact + confidence band that is **not**
   auto-accepted for ink, and re-submit is idempotent.
2. **K-2 number-writing practice** adapts: high-support K profile receives
   the `model_and_trace` guide level on the `number_practice` template.
3. **Letter-writing practice** opens for early learners (Sage, `letter_practice`).
4. **Sentence writing via the keyboard alternative** recognizes
   deterministically (`recognized` band), `mayMarkIncorrect` stays false
   under the assistive policy, and the learner self-confirmation loop works.
5. **Science diagram labeling** (Spark) accepts tap-to-place labels and
   deterministically matches targets.
6. **Parent review**: history lists the session, the authenticated SVG
   preview streams (no public URL), the learner cannot post feedback (403),
   the parent can, and the session transitions to `reviewed`.
7. **Teacher review** of authorized work via history.
8. **Unauthorized access**: anonymous callers get 401 on create/detail/preview.
   (Cross-tenant 403 is additionally covered by the learning-svc route test
   "unauthenticated and cross-tenant callers are rejected".)
9. **Invalid mode/template/tutor combinations** rejected with 400s.
10. **Post-submit autosave refused (409)**; CSS-injection stroke colors
    rejected at validation.

## CI gates (all green on this branch)

| Gate | Result |
|---|---|
| `pnpm i18n:audit` (10 locales incl. Arabic RTL) | PASS — P0=0 P1=0 |
| `pnpm prod:surface-contract` | PASS — 0 findings |
| `pnpm persistence:stubs` | PASS |
| `pnpm mobile:parity:strict` | PASS — 0 findings |
| `pnpm mobile:audit` / `mobile:role-audit` | PASS |
| `pnpm route:audit` / `rbac:audit` | PASS |
| `pnpm forms:audit` / `clicks:audit` | PASS |
| `pnpm check:no-coming-soon` | PASS |
| `pnpm adaptive:no-bypass` | PASS |
| Typecheck: web (0 errors), mobile (0), learning-svc, tutor-svc, db, events, scratch-pad | PASS |

## Performance notes

Stroke rendering is a single SVG path per stroke with op-based undo (flat
memory at hundreds of strokes); autosave is incremental (delta payloads,
point-thinned, ≤512KB) and never blocks the UI (interval + fire-and-forget
with retry); artifacts are capped at 4MB and previews render server-side
from vectors so review pages load a small SVG rather than stroke history.

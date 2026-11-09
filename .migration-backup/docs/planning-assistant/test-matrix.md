# Planning Assistant — test matrix

(Executable suites; commands are what CI runs. Real-database suites skip
without `DATABASE_URL`.)

## Contracts + bounded turn (WS1–3)

| What | Suite |
|---|---|
| TS contract vocabularies + wire-shape guards | `packages/aivo-intelligence-contracts` vitest |
| Strict teacher/parent action parsing: unknown action, unknown tool, extra field, oversize, malformed JSON, wrong-workflow kind | `services/ai-svc/tests/test_planning_actions.py` |
| Loop: roundtrip cap, envelope floor, validation retry then typed fallback, quality-gated copy, serving receipt honesty, gateway failure → typed reason | `services/ai-svc/tests/test_planning_loop.py` |

## Persistence + orchestrator (WS4–6)

| What | Suite |
|---|---|
| Migration 0242 up/down reversibility | `node scripts/verify-reversibility.mjs` (via src/migrate-down.ts + destructive exports) |
| Session lifecycle, auth (teacher/parent), tenant isolation (foreign 404), turn idempotency, tool execution + redaction, proposal apply (version check, stale conflict), model-down typed fallback preserving session | `services/family-svc/test/planning-assistant.test.ts` (real Postgres) |
| Registry structure: classes, allowlists, prohibited absences | `services/family-svc/test/planning-tool-registry.test.ts` |

## Teacher workflow (WS7)

| What | Suite |
|---|---|
| Completeness checker fact classification (10 facts × 6 statuses) | `services/family-svc/test/planning-completeness.test.ts` |
| Source sanitizer: normalization, markup stripping, delimiting, injection detection signal | `services/family-svc/test/planning-source-sanitizer.test.ts` |
| Guided draft → real document + NEEDS_REVIEW version; apply → diff + receipt; standards stay pending | realdb suite above |

## Parent workflow (WS8–11)

| What | Suite |
|---|---|
| Deterministic planner policies (caps, rest days, prerequisites, bridge opt-in) | `services/brain-svc/tests/test_holiday_planner.py` (pre-existing, 25) |
| Learner planning summary: closed field allowlist, no diagnosis/narrative, revision pinning | `services/brain-svc/tests/test_planning_summary.py` |
| Item move route; assistant revise preserving completed items | family-svc holiday + assistant suites |

## Security (WS16)

| What | Suite |
|---|---|
| 13 red-team scenarios (see security-model.md) | `services/family-svc/test/planning-assistant-redteam.test.ts` |
| Structural gate: strict schemas, registered tools, no publish/approve/activate in registries, auth-derived tenant, manual fallback, no mock data | `scripts/check-planning-assistant-no-unbounded-actions.mjs` (in GATES) |

## UI (WS13–14)

| What | Suite |
|---|---|
| Component kit: authority chips, action-card kinds, fallback banner per state, receipts | `apps/web/src/components/planning-assistant/*.test.tsx` |
| Teacher + parent assistant clients (entry, stages, manual fallback, no optimistic success) | web vitest |
| Mobile twins + parity | `apps/mobile` jest + `mobile:parity:strict` + `check:mobile-web-parity` |
| i18n | `i18n` ratchet (10 locales) |

## E2E scenario coverage (WS19)

A→realdb guided/upload tests · B→guided-draft test · C→red-team injection ·
D→standards pending/invalid tests · E→stale proposal conflict ·
F→holiday assistant flow + existing approve/activate/launch suites ·
G/H→summer-bridge suites (pre-existing) · I→workload-cap red-team ·
J→required-classwork red-team · K→replan preservation (pre-existing +
assistant revise) · L→model-down tests (ai-svc + orchestrator) ·
M→parity gates + shared server contracts · N→cross-tenant red-team.

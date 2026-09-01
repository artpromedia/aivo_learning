# CC-06 holds — files the orchestrator must land outside CC-06's area

`iep-governed-callers.test.ts.txt` is the P1 regression test the independent reviewer asked for.
It is preserved here as `.txt` (not collected by any runner) because it FAILS on the current tree by
design: `apps/web/src/server/services/iep/service.ts:generatePwn` calls `generate()` without
`tenantId`, so the governed path fails closed to the deterministic PWN template and no ai-svc call is
made. `service.ts` is outside CC-06's assigned area, so the fix is a HOLD for the orchestrator:

1. In `generatePwn` (service.ts ~604) add to the `generate({...})` call:
   `tenantId: actor.tenantId, learnerId, purpose: "iep_notice",`
2. In `services/iep/drafter.ts` stamp `purpose: "iep_draft"` on both `generate()` calls (~566, ~581).
3. Copy `iep-governed-callers.test.ts.txt` to `apps/web/src/server/__tests__/iep-governed-callers.test.ts`
   (the import paths in the file are already relative to that location) and run
   `cd apps/web && npx vitest run src/server/__tests__/iep-governed-callers.test.ts`.

Executed once on the current tree (from `apps/web/src/server/brain/__tests__/`, then removed):

```
 × generatePwn — governed brain path caller contract (CC-06) > sends the actor's tenant, the learner
   and purpose iep_notice to ai-svc, and persists the SERVED notice
     → expected [] to have a length of 1 but got +0
 Test Files  1 failed (1)   Tests  1 failed (1)
```

That failure is the regression being detected (zero ai-svc calls). With step 1 applied the request
body carries `tenant_id === actor.tenantId`, `learner_id === "liam"`, `purpose === "iep_notice"`, and the
persisted `iepMeetings.detail` is the served text, not the template.

Inside CC-06's area the omission is no longer silent: `brain/llm.ts` emits a structured
`llm.governed_path_unavailable` warning (`reason: missing_tenant_context`, purpose, request id) on every
tenant-less call (`governed-generation.test.ts` proves it).

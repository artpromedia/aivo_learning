# [B06] data-governance-svc: authorize consent writes; research export honors consent

## Gaps closed
- G-004 Consent ledger can be written or revoked by any authenticated actor (P0)
- G-065 research-svc "anonymized" export ignores research consent and includes functioning level (P2)

## Prerequisites
None.

## Context
The `consents` table in data-governance-svc is the source of truth that brain-svc checks before building a learner's brain (`services/brain-svc/src/brain_svc/services/clone_job_worker.py:19-23`, consent types `child_data_collection`, `ai_personalization`). B08 will make ai-svc read it too. Public `POST /consent` (`services/data-governance-svc/src/routes/consent/index.ts:43-87`) and `POST /consent/revoke` (`:105-125`) call `actorOf(request)` but perform no authorization, and the create route accepts `tenantId`, `actorId` and `actorRole` from the body. The web app mirrors guardian consent through the separate internal route `POST /api/data-governance/internal/consents` (x-service-token, `apps/web/src/server/services/compliance/consentForwarding.ts:63`), which is properly gated.
research-svc `GET /api/research/export/anonymized` (`services/research-svc/src/routes/analytics.ts:222-275`) exports every learner's keyed pseudonym, `functioningLevel` and `enrolledAt` with no `research_participation` consent filter, although measurement protocols enforce that purpose (`src/services/measurement/protocols.ts:135`).

## Files to read first
1. `services/data-governance-svc/src/routes/consent/index.ts`
2. `services/data-governance-svc/src/routes/context.ts` (`actorOf`, role helpers)
3. `services/data-governance-svc/src/services/consent-store.ts` (purposes at :33-54)
4. `services/data-governance-svc/src/server.ts:58-60` (internal upsert gating)
5. `apps/web/src/server/services/compliance/consentForwarding.ts`, `consent.ts`
6. `packages/db/src/learner-access.ts` (`resolveLearnerAccess`, guardian relationship)
7. `services/research-svc/src/routes/analytics.ts`

## Required changes
1. `POST /consent`: allowed callers are (a) the guardian of record for `subjectId` (resolve via `resolveLearnerAccess` with action `consent`), (b) `district_admin` / `school_admin` for consent types the district holds authority for under FERPA school-official rules, scoped to their tenant and the learner's school, (c) `platform_admin` with a support reason header audited. Everyone else 403. Ignore body `tenantId`, `actorId`, `actorRole`; derive all three from the verified context and the learner row.
2. `POST /consent/revoke`: same authorization as create. Revoke must target one `(subjectId, consentType)` within the caller's tenant.
3. Learners and teachers can never write consent. Add an explicit test.
4. Audit events already emitted keep their shape but now carry the verified actor.
5. research-svc anonymized export: inner-join the consent ledger on `research_participation` (active, effective now), drop `functioningLevel` from the export unless the protocol explicitly lists it and has an ethics reference, and record an access audit row.

API contract changes:
- `POST /consent`, `POST /consent/revoke`: 403 for unauthorized callers; body `tenantId`/`actorId`/`actorRole` ignored (no longer echoed from input).
- `GET /api/research/export/anonymized`: fewer rows (consented only); `functioningLevel` field removed by default.

## Constraints
- Do not change `POST /api/data-governance/internal/consents` or its caller.
- Do not change `GET /consent` (admin read) semantics.
- No migrations expected. If the purpose index is missing for the research join, add an additive index migration with a down file.
- Tests: `vitest run && tsx --test test/*.test.ts`.

## Tests to write
`services/data-governance-svc/test/consent-authorization.test.ts`: guardian grants for own child → 201; parent for another family's child → 403; learner token → 403; teacher token → 403; district admin in another tenant → 403; body `actorRole: "platform_admin"` from a parent token → stored as parent; revoke by unrelated parent → 403 and record unchanged.
`services/research-svc/src/__tests__/anonymized-export-consent.test.ts`: learner without `research_participation` excluded; `functioningLevel` absent.

## Verification commands
```
pnpm --filter @aivo/data-governance-svc test
pnpm --filter @aivo/data-governance-svc exec tsc --noEmit
pnpm --filter @aivo/research-svc test
pnpm e2e:golden-journey   # guardian acknowledgement path still passes
```

## Definition of done
- All verification commands pass.
- Only guardians and scoped authorities can change consent; the golden journey still records guardian consent.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B06`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.

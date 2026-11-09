# C3 native detail integration handoff

Base reviewed: `a204f3aa89726f9e92ff0acbeda6903ad4e97488`.

The care adapter now supports the configured native origin and current Bearer token. Care contributions persist in the canonical family service, with a durable receipt and idempotent retry. This change records support context; no adaptation, profile, mastery, IEP, therapy note or goal measurement consumer is connected to these records.

## APIs Devin can reuse

| Native journey | Existing client/endpoint | Integration |
|---|---|---|
| Parent memories | `lib/api/tutor-memories.ts`; `GET/DELETE /api/bff/tutor/api/tutor/agent/memories/:learnerId[/memoryId]` | Reuse canonical tutor persistence and shared origin/auth helpers. |
| Parent this-week | `components/parent-adaptive/api.ts` `fetchFamilyOverview`; `GET /api/family/adaptive/learners/:learnerId/overview` | Reuse existing transport. |
| Parent plan-changes | Same module `fetchPlanChanges`; `GET /api/family/adaptive/learners/:learnerId/plan-changes` | Reuse existing transport. |
| Parent digest | Same module `fetchWeeklyDigest`; `GET /api/family/adaptive/learners/:learnerId/digest` | In-app read; this is not an email-delivery contract. |
| Teacher response review | `lib/api/index.ts` `listDomainReviews` / `decideDomainReview`; learning service `/api/learning/domain-reviews[/responseId/decide]` | Domain response review is separate from quiz-submission grading. |
| Therapist adaptive-care overview | `components/care-adaptive/api.ts` `fetchCareOverview`; `GET /api/care/adaptive/learners/:learnerId/overview` | Shared origin/auth fixed by this patch. |
| Care contribution | Same module `submitCareEvidence`; `POST /api/care/adaptive/learners/:learnerId/evidence` | Forwarded to family service and persisted as support context. |

The shared care adapter uses `apiUrl` / `authHeaders` for overview GET and evidence POST, sends the current token and `x-aivo-surface`, and URL-encodes the learner ID. Same-origin web calls continue to work. The existing Result envelope, unavailable/degraded/conflict handling and source-state UI vocabulary remain in place. Both methods reject failed HTTP responses even if their bodies claim success.

The local family/care routes use the existing verified native Bearer and browser session actor resolver. The forwarding evidence route requires a matching service-session actor and delegates the learner contribution decision to the canonical family service. No new native authentication scheme is needed.

## Durable contribution contract

Canonical write: `POST /api/family/learners/:learnerId/care-support-evidence`.

Body:

```json
{
  "setting": "clinic",
  "observed": "Picture schedule helped the learner begin practice.",
  "supportUsed": "Picture schedule",
  "outcome": "worked-well",
  "confidence": "medium",
  "clientRequestId": "caller-retained-operation-key"
}
```

- `setting`: `home | school | clinic | community`.
- `observed`: nonblank string, maximum 2,000 characters.
- `supportUsed`: string, maximum 2,000 characters; empty is allowed.
- `outcome`: `worked-well | mixed | did-not-help | not-sure`.
- `confidence`: `high | medium | low`.
- Strings cannot contain NUL; unknown fields are rejected.
- A client request key is required by the canonical endpoint, in `clientRequestId` or `idempotency-key`. If both are present they must normalize identically. Keys accept up to 512 characters and use the existing service normalization policy for storage.

First successful write returns HTTP 201; a matching replay returns HTTP 200. Both carry the same persisted receipt:

```json
{
  "status": "success",
  "data": {
    "receipt": {
      "id": "persisted-record-uuid",
      "kind": "care_evidence_recorded",
      "actor": "verified-actor-user-uuid",
      "at": "2026-10-26T12:00:00.000Z"
    },
    "deduped": false
  }
}
```

Only the server supplies the receipt. The adapter requires a nonempty id/actor, exact receipt kind and valid timestamp. Failed or malformed responses cannot complete the UI flow. Same key with a different learner, role or contribution conflicts with HTTP 409 within the learner tenant. Validation errors return 400. Caregiver/therapist roles must pass the current canonical `OBSERVATION_CONTRIBUTE` permission check; missing, expired, narrowed, foreign or revoked authority returns uniform 403, including on replay. Authenticated evidence responses use `Cache-Control: private, no-store`.

Devin should call:

```ts
const clientRequestId = crypto.randomUUID();
// Retain this key with this exact learner and draft until a final outcome.
const result = await submitCareEvidence(learnerId, draft, { clientRequestId });
// After an uncertain timeout/network failure, retry the same draft with the same key.
```

The additive options argument preserves existing two-argument callers by generating one key per invocation. Such legacy calls are not safely idempotent across separate manual invocations: a retry would generate a new key. Neither the adapter nor the forwarding route automatically retries. Generate a new key after changing the draft or starting a different contribution. Show completion only for a validated successful receipt, keep the selected learner fixed, and preserve unavailable/degraded/conflict recovery states.

## Persistence and privacy

Migration `0351_care_support_evidence` creates the family-owned `care_support_evidence` table. It retains structured fields, immutable actor/learner attribution, request digest and receipt timestamp. UPDATE is blocked; canonical privacy erasure may delete records. Tenant RLS scopes access to the learner tenant, including authorized cross-tenant collaborators. An advisory transaction lock and unique tenant/actor/request-key index serialize concurrent retries. After waiting, the service rechecks live authority and restores the learner tenant context before its RLS-protected read/write.

The support row and content-free audit append commit together. Audit failure rolls back the row. Text stays out of audit metadata and domain events. The store does not write `brain_insights`, `caregiver_observations`, learning profiles, mastery, IEP, therapy notes or measurements. Recording support context alone does not imply a change to an adaptive plan or a measured learning impact.

Parent-authorized family data export includes these records through an explicit field projection, excluding idempotency internals. The canonical learner lifecycle inventory and learning-service DSAR export/erase implementation include this table. The down migration is registered with destructive-export metadata so rollback requires the existing export workflow.

## Verification

- Web Vitest 2.1.9 (repository-locked): 25 adapter/forwarding tests passed, covering native/current auth, configured origin, payload/key forwarding, auth clearing, HTTP failure with success body, malformed receipt, unavailable transport and no automatic retry.
- Real HTTP/JWT and isolated PostgreSQL 18.3: 11 tests passed with no skips, covering durable/replayed receipt, four concurrent retries, mismatch, live grant revocation, invalid input, foreign/no authority, content-free atomic audit, unchanged profile/clinical stores, parent export, DSAR export/erase and actual down/forward migration.
- The database suite also exercises a non-owner `app_runtime` role without superuser/RLS bypass: accepted cross-tenant contributor write/replay, revoked replay denial and no unscoped record visibility.
- Database package build and family-service TypeScript checks passed against the selective source checkout.

These are local contract/database tests. A running Next.js deployment, native device origin/token configuration and final screen behavior still need Devin's integration checks.

# B06: guardian signature status and durable family requests

Status: server contracts implemented in `services/iep-svc`. The client work belongs to D07 and is listed at the end.

Web clients reach these routes through the canonical IEP proxy (`/api/iep-canonical/<rest>` → iep-svc `/api/iep/<rest>`). The proxy needs `iep:read` for GET and `iep:write` for writes, and iep-svc then re-checks the caller's relationship to the learner.

## Who holds the family decision

Both resources use one rule, re-resolved on every request. It is the same rule consent decisions already use (34 C.F.R. §300.520):

- **Before rights transfer:** the learner's guardian holds the decision.
- **After an age-of-majority rights transfer:** the eligible student holds it, and the guardian loses it. A transfer is recorded as `rightsTransferredAt` on any of the learner's plans.

Everyone else is refused: same-tenant strangers, classroom teachers, staff using a family route, and other tenants.

## 1. Guardian-safe signature status

`GET /api/iep/versions/:versionId/family-signature-status` (sent as `Cache-Control: private, no-store`).

| HTTP | Meaning |
|---|---|
| 200 | The caller holds the family decision on this version's learner. |
| 403 `IEP_CAPABILITY_REQUIRED` | No family decision right. This is the same body as every other IEP denial. |
| 404 | No such version in the caller's tenant. |
| 401 | Unauthenticated. |

200 body:

```json
{
  "versionId": "…", "versionNumber": 3, "versionState": "draft",
  "contentHash": "…",
  "relationship": "guardian",
  "signerRole": "parent_guardian",
  "signatureRequired": true,
  "signable": true,
  "notSignableReason": null,
  "signed": false,
  "mySignatures": [{ "id": "…", "signerRole": "parent_guardian", "intent": "agreement", "signatureKind": "typed",
                     "consentEstablishing": false, "signedAt": "…", "validity": "valid", "versionHash": "…" }],
  "asOf": "…"
}
```

Field notes:
- `contentHash` is exactly the `versionHash` a signature must send.
- `relationship` is `guardian` or `self`.
- `signerRole` is `parent_guardian` for a guardian. For `self`, it is the caller's active `eligible_student` team role, or `null`.
- `notSignableReason` is one of `version_superseded`, `version_historical`, `version_voided`, `no_signing_role` or `already_signed`.

The response carries only the caller's own signing facts. It never includes other signers, the team roster, `required`, `complete` or `collectedCount`. The staff routes (`GET …/signature-status` and `GET …/signatures`) are unchanged and stay staff-only.

### Sign route hardening

These checks apply to `POST /api/iep/versions/:versionId/signatures` for every signer, at signing time:

| Check | Answer |
|---|---|
| Version state is not `draft` or `active` | `409 version_not_signable`, with `versionState` in the body. Superseded, historical and voided versions are closed. |
| `versionHash` does not match the version | `409 version_hash_mismatch` (unchanged). |
| `parent_guardian` signer after a rights transfer | `403 no_signing_authority`. Before this change the guardian could still sign after the transfer. |

## 2. Family requests

This is a new resource, kept separate from staff recommendations, consent decisions and signatures. Filing a request changes nothing on the legal record.

Migration `packages/db` `0368_sped_family_requests` creates:
- `sped_family_requests`
- `sped_family_request_events`, an append-only history

It has a reviewed down migration and destructive-export entries.

### States

```
submitted ─acknowledge→ acknowledged ─start-review→ in_review ─respond→ responded ─close→ closed
submitted / acknowledged / in_review ─respond→ responded
responded ─reply (family)→ in_review
any open state ─withdraw (family)→ withdrawn        any open state ─close (staff)→ closed
```

- `amend` (family) is allowed only in `submitted` or `acknowledged`, and keeps the state.
- A `reply` in any other open state also keeps the state.
- `withdrawn` and `closed` are terminal.

### Routes

The family routes require the current family decision right. For transitions, the caller must also be the original requester.

| Route | Body | Result |
|---|---|---|
| `POST /api/iep/learners/:learnerId/family-requests` | `{ clientRequestId, topic, concern, evidence?, versionId? }` | 201 `{ request, history, replayed:false }`. The same `clientRequestId` again returns 200 `{ replayed:true }` with the original request. A different body under that id is 409 `idempotency_key_conflict`. If the learner has no plan, 409 `no_iep_plan`. |
| `GET /api/iep/learners/:learnerId/family-requests` | | `{ requests }`: the caller's own requests. |
| `GET /api/iep/family-requests/:requestId` | | `{ request, history }`. |
| `POST …/:requestId/amend` | `{ expectedVersion, clientRequestId?, concern?, evidence? }` | `{ request, event, replayed }` |
| `POST …/:requestId/reply` | `{ expectedVersion, clientRequestId?, body }` | same |
| `POST …/:requestId/withdraw` | `{ expectedVersion, clientRequestId?, reason? }` | same |

School routes require `family_request.read` or `family_request.respond`. These new IEP actions are granted to the case manager, SPED lead and school admin. The policy version moved to `2026.11.1`.

| Route | Body | Result |
|---|---|---|
| `GET /api/iep/learners/:learnerId/family-requests` | | Every request on the learner. |
| `GET /api/iep/family-requests/queue` | | Open requests routed to the caller. Each row is re-authorized. |
| `POST …/:requestId/acknowledge` | `{ expectedVersion, clientRequestId? }` | `{ request, event, replayed }` |
| `POST …/:requestId/start-review` | `{ expectedVersion, clientRequestId? }` | same |
| `POST …/:requestId/respond` | `{ expectedVersion, clientRequestId?, body }` | same |
| `POST …/:requestId/close` | `{ expectedVersion, clientRequestId?, body? }` | same |

Field limits:
- `topic`: `goal | support | service | child | meeting | other`.
- `concern`, `evidence`, `body`: 1 to 4000 characters (`evidence` may be empty).
- `reason`: up to 1000 characters.
- `clientRequestId`: 8 to 100 characters of `[A-Za-z0-9._:-]`.

`request` fields:
- `id` and `reference`. The reference is the authoritative identifier to show the family, in the form `FR-XXXXXXXX`.
- `learnerId`, `planId`, `versionId`, `topic`, `concern`, `evidence`.
- `state` and `version`, the optimistic-concurrency token.
- `requesterRelationship`.
- `routed`: whether a case manager received the request.
- Timestamps: `acknowledgedAt`, `respondedAt`, `withdrawnAt`, `closedAt`, `createdAt`, `updatedAt`.
- Staff views also get `requesterPersonId` and `routedToPersonId`.

`history[]` and `event` fields: `{ seq, kind, actorSide, body, fromState, toState, createdAt }`, where `kind` is one of `submitted`, `amended`, `acknowledged`, `review_started`, `family_reply`, `staff_response`, `withdrawn` or `closed`.

### Replay and errors

| Case | Answer |
|---|---|
| Retried transition with the same `clientRequestId` | The recorded event, `replayed: true`. Not applied again and not published again. |
| `clientRequestId` reused for another action or actor | 409 `idempotency_key_conflict` |
| Lost a version race | 409 `stale_version`, with `currentVersion` and `retryable: true`. Re-read, then decide. |
| Transition not allowed from the current state | 409 `illegal_transition`, with `state` |
| Caller can see the request but may not take this action (for example, staff withdrawing, or the family acknowledging) | 403 `IEP_CAPABILITY_REQUIRED` |
| Caller cannot see the request | 404 `family_request_not_found`. This is the same as for a request that does not exist. |

### Routing and notification

- At submission, the request is routed to the plan's active case manager. `routed: false` means the plan had none; the request is still visible to the SPED lead and school admin on the learner.
- Every recorded transition writes one `sped_outbox` row in the same transaction (`iep.family_request.<kind>`). The payload holds ids and states only, never the family's words. Delivery and retry are handled by the existing outbox dispatcher.

### Not included

- **Attachments.** Requests are text only; no upload route is accepted until a scanned upload path exists.
- **Eligible-student writes through the web.** The canonical proxy admits the learner role for GET only, so an eligible student can read but not file, amend or sign through `apps/web`, even though iep-svc accepts it. This also applies to the existing sign route. Widening the proxy needs a security review.

## D07 client work (Devin)

1. **FamilySignature** (`apps/web/src/components/family-iep/decide/FamilySignature.tsx`):
   - Read `family-signature-status` instead of the staff `signature-status`. The current screen falls into its "not available" branch because the staff read is denied.
   - Send `signerRole` and `contentHash` exactly as served.
   - Render `notSignableReason`.
   - After signing, re-read the projection to show the canonical receipt (`mySignatures`).
   - On `version_not_signable` or `version_hash_mismatch`, re-read; do not retry blindly.
2. **RequestChangeWizard**:
   - Keep the prepare/print path.
   - Add a "Send to the school" action that creates the request. Generate the `clientRequestId` once per draft and reuse it on retry. Show the returned `reference`.
   - Clear the local draft only after a 201, or after a 200 with `replayed: true`.
3. **TrackRequestAbsent**:
   - Replace it with a real tracker over `GET …/family-requests` and the detail route: state, ordered history, reply, amend (only while `submitted` or `acknowledged`) and withdraw, each sending `expectedVersion`.
   - Handle `stale_version` by re-reading.
4. **Staff queue**: a case-manager inbox over `GET /api/iep/family-requests/queue`, with acknowledge, respond and close.

## Evidence (local; real Postgres 16; no browser runs)

| Suite | Tests | Covers |
|---|---|---|
| `services/iep-svc/src/routes/__tests__/b06-family-signature-status.test.ts` | 4 | Guardian reads, signs and reads back; staff-only reads; denials; supersession; rights transfer |
| `services/iep-svc/src/routes/__tests__/b06-family-requests.test.ts` | 4 | Full request → queue → acknowledge → respond → reply → close journey; replay; concurrent duplicate submits; stale version; illegal transitions; teacher, stranger and other-tenant denial; rights transfer; outbox rows |
| `services/iep-svc/src/domain/family-requests.test.ts` | 4 | State machine |
| `services/iep-svc/src/routes/__tests__/signatures.test.ts` | existing | Unchanged guardian and staff signing |

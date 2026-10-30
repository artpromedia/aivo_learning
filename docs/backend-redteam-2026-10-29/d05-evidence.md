# D05 — Claude backend implementation handoff

## Evidence boundary

**Nothing here is backend/live evidence.** This is a frontend implementation and
contract proposal handoff. JSON below is illustrative documentation, not observed
production responses, approvals, execution receipts, curriculum qualification,
serving proof, browser certification, or release authorization. Tests mock service
responses. No live backend or browser checks were performed. No backend source,
shared package source, shared allowlist, generated docs, README.md or D06.md was
edited. `@aivo/security` ignored dist was rebuilt to repair stale local exports;
`git status --short -- packages` remained empty.

Scope: privacy execution, support consent evidence, content workflow, release
manifest preview, and their existing page dependencies. `/platform/corrections` and audit
are navigation destinations, not new D05 HTTP consumers. Caller-owned consent
CRUD, privacy-policy proposal/approval/revoke, and legacy content publish are not
called by this implementation.

## Authoritative reconciliation at 8c8cdc6f0

Fetched `origin/claude/fervent-thompson-90mq4f` and confirmed its exact head:
`8c8cdc6f0ce4ba13d05783f8e2f00a73cebec295`. Read files via `git show`,
not a merge. The D05 section in
`docs/release/2026-10-30-devin-frontend-handoff.md` supersedes older release asks.

**EXISTING / consumed real:** `services/admin-svc/src/routes/compliance.ts`
now returns `evidenceState: configured | observed | verified | stale | unknown`
beside `status: pass | warn | fail | unknown`, with ID, label, category, evidence,
optional runbook and lastCheckedAt. GET path is
`/api/admin-svc/compliance/controls`, no query/body/version string; server
`compliance.read` capability, no step-up. Standard R errors apply.
The reader normalizes missing/invalid evidenceState to unknown; classification
uses the server state, not IDs, environment strings or inferred timestamp age.
Only **status pass AND evidenceState observed/verified** can render green.
Configured is "configured — not verified", stale is amber, unknown is neutral;
non-pass is never green. This is not candidate binding or release certification.
`mfa-adoption` (internal nine-role roster) and
`mfa-adoption-customer-admins` remain separate controls in the response/UI.

**PROPOSED / proposed-not-implemented:** the handoff states no new real privacy
policy/job lists, operator consent evidence or CMS workflow contracts. Inspection
of the authoritative governance execution, identity impersonation and admin CMS
routes likewise found existing real endpoints, not the proposed list/consent/
workflow paths. Existing create-job same-key/body replay remains the recovery
path; the optional operationKeyDigest lookup is still not built or called.
Caller-owned consent CRUD is not substituted for an operator-scoped consent
read. Legacy CMS publish is still not called; serving eligibility has no HTTP
read contract. The wire examples below for these proposals remain proposals.

## Shared transport, errors, authorization and write rules

- Browser paths are `/api/bff/<alias>/<upstream-path-without-leading-slash>`;
  server readers use `svcJsonMeta(alias, upstreamPath)` directly. Services/aliases:
  data-governance-svc/governance, identity-svc/identity, admin-svc/admin,
  billing-svc/billing. Never trust browser-supplied actor or role headers.
- The BFF copies request headers except `host`, `connection`, `content-length`,
  `transfer-encoding`, then replaces authoritative identity/auth headers and strips
  browser-supplied human delegation. Thus `idempotency-key` is forwarded upstream.
  `x-step-up-token` is forwarded only when explicitly sent. `bffMutate` now accepts
  an additive fifth argument `{ idempotencyKey }`; older calls still work.
- GET examples have **no request body** (`null` in an HTTP body/example column
  means absent, not the bytes `null`). Unless specified below there is no query.
  Real legacy responses have **no contract version string**. Do not invent one.
  Proposed version literals are mandatory; missing/wrong literals are unavailable.
- Read failure profile **R**: 403 → permission-limited, never empty. Missing route,
  404, 501, 5xx, network failure or invalid success → unavailable. Known-job 404 is
  specifically not-found. Valid empty arrays are empty, not unavailable. 401 reads
  are unavailable/unknown; no authentication or authority is inferred.
- New create/content writes profile **W**: `Idempotency-Key` must match
  `/^[A-Za-z0-9_.:-]{16,128}$/` (UI uses UUIDs). Atomically scope the key to caller,
  tenant/resource and operation. Same key + same exact body → replay prior result,
  including the original ID; same key + different body → **409
  `idempotency_conflict`**. Require **428 `idempotency_key_required`** if absent or
  invalid. Store body digest and result transactionally with the mutation/audit.
  Do not apply this requirement retroactively to legacy run/cancel/import calls:
  legacy import still sends no key. Run/cancel now use the shared controller for
  retention and an idempotency header, but the backend does not promise replay:
  unknown run/cancel is recovered by reading the known job, never automatic resend.
- `d05-write-op.ts` freezes exact JSON bodies; unresolved write metadata is retained per tab.
  Network/408/5xx or malformed successful receipt → unknown; retry resends original
  bytes/key. Other 4xx → failed; 401/403 → denied. New user input invalidates the
  old generation only after a definitive result. Sending/unknown operations cannot
  be replaced by prepare, edit, dismiss or unmount. Unknown content writes have an
  exact-retry button while their exact body remains in memory; ordinary submits
  cannot mint a new key. No localStorage or optimistic server state. The write
  retention exception below uses non-secret sessionStorage metadata only.
- A proposed content write success is `{ "id": "persisted-operation-id" }` (200/201)
  at minimum. IDs are receipts, not completion/qualification. UI rereads detail and
  workflow. Recovery must match a returned receipt ID to a server entity. Workflow
  presently exposes task/review/publication IDs, not withdrawal receipt history;
  a lost withdrawal response therefore relies on idempotent POST replay while
  the exact body remains in memory. Reloaded digest-only metadata cannot replay
  it and remains blocked pending backend receipt correlation.
- Content writes: **409 `stale_version`, `digest_mismatch`, `review_not_approved`**
  → version/digest/approval conflict, reread before editing; **403
  `reviewer_is_author`, `publisher_is_reviewer`, `capability_required`** →
  permission-limited, no authority inferred. **401 `step_up_required`** → step-up
  unavailable for this content operation; no fake grant sent. 428 → key-required
  message. Other errors (including content 409 `idempotency_conflict`) → write
  unconfirmed/review server state. Network/5xx → explicit unknown/exact retry.
- Existing privacy write step-up: frontend operation **`dsar.erase`**, identity
  scope **`data:erase`**, explicit single-use `x-step-up-token`. The UI uses the
  existing runner; 401 `step_up_required` opens step-up and retries the same key.
- **Claude addition:** register **`content.publish`** with scope
  **`content:publish`** in `HIGH_RISK_OPERATIONS` and the identity issuance/
  verification scope tables. Specify review/publication/withdrawal coverage and
  single-use semantics. Until registered and frontend runner wired, content
  consumers send no grant and show step-up unavailable on refusal. Do not reuse
  `dsar.erase` or compliance export as a content privilege.
- Authorization must be server-side for every GET and POST, not merely the
  frontend `requireConsole` gate. Privacy: active **PLATFORM_ADMIN**, not
  impersonated/deactivated. Existing content reads/import/validate:
  **`content.manage`**. Proposed workflow retains that read authority; task:
  **`content.author`**, review: **`content.review`**, publish:
  **`content.publish`**, withdrawal: **`content.withdraw`**. Do not assume these
  proposed granular capabilities are registered merely because the UI validates
  their names. Consent: impersonation reviewer authority (existing platform
  **`impersonation.start`** capability), plus authority over the specific session,
  tenant and subject. No release capability or certification API is requested:
  the release preview reads a local file only.

## 1. Governance execution contracts

All paths in this section use data-governance-svc (`governance`) and active
PLATFORM_ADMIN. GETs need no step-up. New POST jobs uses W and `dsar.erase`;
existing run/cancel use `dsar.erase`, no key or expectedVersion/digest today.

### EXISTING catalog — no version literal

**GET `/api/governance/execution/catalog`**; query none; body absent.

```json
{
  "classes": [],
  "scope": "direct_subject_fields",
  "fullPhysicalCoverageCertified": false
}
```

Success 200. R applies, including 503 `privacy_storage_unavailable`/
`privacy_execution_unavailable`; 403 `privacy_operator_required` is permission-
limited. Empty classes do not establish full physical coverage.

### PROPOSED approved-policy list — `privacy-policies/v1` — proposed-not-implemented

**GET `/api/governance/execution/policies?status=approved`**; query `status=approved`;
body absent; proposed 200:

```json
{
  "contract": "privacy-policies/v1",
  "policies": [
    {
      "id": "30000000-0000-4000-8000-000000000001",
      "version": 1,
      "manifestHash": "manifest-sha256",
      "status": "approved",
      "proposedBy": "author",
      "approvedBy": "reviewer",
      "approvedAt": "2026-10-29T10:00:00Z",
      "revokedAt": null,
      "externalOwners": ["owner"],
      "classCount": 4
    }
  ],
  "asOf": "2026-10-29T12:00:00Z"
}
```

R applies. Eligible means approved, dated approver, not revoked, proposer ≠
approver. Draft/revoked are valid enum values but ineligible. Unavailable or 403
cannot enable creation; no free-form policy ID fallback. Empty list says no
eligible policy, not outage. This GET does **not exist** in the verified backend.

### EXISTING create job — no version literal

**POST `/api/governance/execution/jobs`**; query none; request:

```json
{
  "tenantId": "20000000-0000-4000-8000-000000000001",
  "subjectId": "10000000-0000-4000-8000-000000000001",
  "operation": "erase",
  "policyId": "30000000-0000-4000-8000-000000000001"
}
```

201 success (including idempotent replay):

```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "status": "planned",
  "scope": "direct_subject_fields",
  "unclassifiedCount": 0
}
```

`operation`: export/erase/retention. W applies. 409 `idempotency_conflict` → key
belongs to different inputs, do not retry with new key. 409
`approved_privacy_manifest_required` → independently approved manifest required.
428 → idempotency key required, creation unconfirmed. 400
`invalid_privacy_request` → write unconfirmed. 401 step-up uses runner; 403 →
permission-limited; 503 storage/execution unavailable → unknown/exact retry.
After a valid receipt the UI GETs that ID with the same tenant; POST is not a
rendered job. Same key/body POST replay **already returns the prior job**.

### EXISTING known-job read with proposed optional evidence — no version literal

**GET `/api/governance/execution/jobs/:id?tenantId=<uuid>`**; query required
`tenantId`, body absent. 200 example includes the proposed optional extensions:

```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "tenant_id": "20000000-0000-4000-8000-000000000001",
  "subject_id": "10000000-0000-4000-8000-000000000001",
  "operation": "erase",
  "status": "partial",
  "updated_at": "2026-10-29T12:00:00Z",
  "receipt_json": {
    "scope": "direct_subject_fields",
    "coverage": "declared",
    "classesDone": 2,
    "externalOwnersPending": 1,
    "checkpointDigest": "checkpoint",
    "asOf": "2026-10-29T12:00:00Z"
  },
  "checkpoint_json": {
    "__owners": { "owner": { "ok": false, "counts": {}, "error": "pending" } },
    "__exportsPurged": false
  },
  "scopeKind": "scoped",
  "fullDsarConfirmed": false,
  "owners": [
    {
      "owner": "owner",
      "state": "pending",
      "counts": { "rows": 1 },
      "error": null,
      "receiptAt": null
    }
  ],
  "legalHolds": [],
  "unclassified": [
    { "table": "unmapped", "column": "payload", "reason": "unclassified" }
  ],
  "objectStores": [
    { "store": "exports", "state": "pending", "receiptAt": null }
  ],
  "checkpoints": [
    { "at": "2026-10-29T12:00:00Z", "digest": "checkpoint", "classesDone": 2 }
  ],
  "blockReason": "external_owner",
  "allowedActions": ["retry", "cancel"]
}
```

Real GET currently returns snake-case row fields, receipt/checkpoint JSON;
camel-case detail extensions are **proposed**, not observed. Missing/invalid
optional sections show not exposed. ID/tenant mismatch rejects the response.
R applies; 404 `job_not_found` → not-found; 400 `tenant_context_required` →
unavailable, not empty. Status vocabulary: planned/running/partial/blocked/
complete/cancelled. Scope: scoped/full; owner state: pending/ok/failed; store state:
pending/purged/retained/failed; blockReason: legal_hold/unclassified/external_owner/
other; actions: run/retry/cancel.

**Claude invariant:** `fullDsarConfirmed=true` only if `scopeKind=full`, every
in-scope class and owner completes, object stores finish with approved
dispositions, no unresolved unclassified data or holds remain, and receipts bind
the approved manifest and job. UI additionally requires server boolean true AND
scope full. A scoped job can never fulfill a full DSAR. Existing JSON receipt and
checkpoint parsing must remain compatible.

### PROPOSED job list — `privacy-jobs/v1` — proposed-not-implemented

**GET `/api/governance/execution/jobs?tenantId=<uuid>&status=&cursor=`**; required
tenantId; status/cursor are strings (currently empty when unfiltered); no body.

```json
{
  "contract": "privacy-jobs/v1",
  "jobs": [
    {
      "id": "40000000-0000-4000-8000-000000000001",
      "tenantId": "20000000-0000-4000-8000-000000000001",
      "subjectId": "10000000-0000-4000-8000-000000000001",
      "operation": "erase",
      "status": "partial"
    }
  ],
  "nextCursor": null,
  "asOf": "2026-10-29T12:00:00Z"
}
```

Proposed 200; R applies. All returned tenants must equal requested tenant. Empty
jobs are empty; 404/501/invalid is list unavailable, preserving the known-job
inspector. This list GET **does not exist** in the verified backend.

### EXISTING run/retry and cancel — no version literals

**POST `/api/governance/execution/jobs/:id/run`** and **POST
`/api/governance/execution/jobs/:id/cancel`**; no query; each request:

```json
{ "tenantId": "20000000-0000-4000-8000-000000000001" }
```

200 examples respectively:

```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "status": "blocked",
  "reason": "legal_hold"
}
```

```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "status": "cancelled",
  "fencesPreserved": true
}
```

Run may instead return `{id,status,receipt}`. Mutations are not used as rendered
job state: always reread GET. Retry uses `/run`, allowed by server retry action
or partial without legal hold. 409 `privacy_job_not_cancellable`, 400
`invalid_privacy_request`/`tenant_context_required`, 404 `job_not_found` and other
denials show the backend error with an explicit current-state reread; network
says outcome unknown. 401 step-up handled by runner; no completion inferred.

### Optional recovery lookup — NOT called

Propose **GET `/api/governance/execution/jobs?tenantId=<uuid>&operationKeyDigest=<digest>`**,
PLATFORM_ADMIN, no body, no step-up, R profile. Suggested 200:

```json
{
  "contract": "privacy-jobs/v1",
  "jobs": [],
  "nextCursor": null,
  "asOf": "2026-10-29T12:00:00Z"
}
```

Resolve only within the authenticated operator/tenant/key namespace; do not
expose raw operation keys. The digest must match the server's stored request
identity, not just a coincidental subject/job. This is optional because
same-body/same-key POST replay already is recovery. Arbitrary known-job GET
inspection alone never proves which request created it.

## 2. Support-view consent

### Existing session reads — no version literals

identity-svc **GET `/api/impersonation/active`**, **GET
`/api/impersonation/history`**; no query/body; authenticated caller; no step-up or
idempotency. Active is caller-owned. History is reviewer-scoped when the signed
caller has `impersonation.start`, otherwise caller-owned. D05 sends no `adminId`.
Example 200 responses respectively:

```json
{
  "active": {
    "id": "session-1",
    "actorId": "operator",
    "subjectId": "subject",
    "tenantId": "tenant",
    "startedAt": "2026-10-29T10:00:00Z",
    "endsAt": "2026-10-29T13:00:00Z",
    "endedAt": null,
    "reason": "Support",
    "justificationTicketId": "ticket",
    "consentBasis": "recorded",
    "consentId": "consent-1",
    "allowWrites": false
  }
}
```

```json
{ "sessions": [] }
```

`active:null` is genuine empty. Session array items have the active object's
shape. R applies. Past endsAt without endedAt is expired-unrecorded; wire
allowWrites true is a warning, never write authority.

### PROPOSED session consent — `support-consent-state/v1` — proposed-not-implemented

identity-svc **GET `/api/impersonation/sessions/:sessionId/consent`**; no query/body,
step-up or idempotency. Require authenticated impersonation reviewer authority
and resource visibility, not caller-owned `/api/impersonation/consents` semantics.
Proposed 200:

```json
{
  "contract": "support-consent-state/v1",
  "sessionId": "session-1",
  "consent": {
    "id": "consent-1",
    "subjectUserId": "subject",
    "tenantId": "tenant",
    "policyVersion": "v1",
    "scope": "read_only",
    "grantedAt": "2026-10-29T10:00:00Z",
    "expiresAt": "2026-10-29T13:00:00Z",
    "revokedAt": null
  },
  "revocations": [
    {
      "event": "support.consent.revoked",
      "actorId": "subject",
      "actorRole": "learner",
      "reason": "Ended support",
      "at": "2026-10-29T11:00:00Z"
    }
  ],
  "asOf": "2026-10-29T12:00:00Z"
}
```

Consent can be null; revocations can be empty. R applies: no route today means
unavailable, not no consent. Suggested 403 `capability_required`/
`session_not_visible` and 404 `session_not_found` are handled by status, not
special code text. **Claude:** resolve the session under reviewer authority, join
the consent using session `consent_id`, verify consent subject/tenant match, and
read revocation events from authoritative `support.consent.revoked` audit events.
Do not infer current validity from consentBasis or issue a new consent here.
At most 25 sessions displayed/read, deduplicating active from history. Invalid
timestamps → unknown; mismatched session/consent/subject/tenant → unknown with
mismatch warning. asOf older than five minutes → stale. Otherwise classify
revoked/expired/not-yet-valid/current using readAt. Server success must include
an accurate asOf. No current consent grants writes.

## 3. Content packs and workflow

### EXISTING list/detail/import/validate — no version literals

admin-svc, server `content.manage` required. No query, step-up or idempotency on
these existing calls; no expectedVersion/contentDigest write precondition on
legacy import. GET bodies absent. R applies to list/detail.

- **GET `/api/admin/content-cms/packs`**, 200 example:
  `{"packs":[{"id":"pack-1","title":"Pack","version":"1.0.0","status":"draft"}],"count":1}`.
- **GET `/api/admin/content-cms/packs/:id`**, 200 example below. The full stored
  `pack` document is retained for digest computation, not stripped to these
  illustrative fields. ID/version must match envelope. Stored `pack.review` is
  pack-declared, not independent approval.

```json
{
  "id": "pack-1",
  "title": "Pack",
  "version": "1.0.0",
  "status": "draft",
  "pack": {
    "id": "pack-1",
    "version": "1.0.0",
    "review": {
      "reviewerId": "reviewer",
      "contentDigest": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "packVersion": "1.0.0"
    }
  }
}
```

The example digest is illustrative, not a computed attestation. UI computes
SHA-256 over canonical stored pack JSON excluding `review`, matching the
content-pack digest algorithm (object keys lexicographically sorted, arrays
ordered). It does not take a declared review digest as independent proof.

- **POST `/api/admin/content-cms/packs/validate`** and **POST
  `/api/admin/content-cms/packs`** existing import: body `{"pack": <full authored
pack>}`. Concrete structural example for both requests (not qualified content):

```json
{
  "pack": {
    "id": "pack-1",
    "title": "Counting",
    "version": "1.0.0",
    "schemaVersion": 1,
    "subject": "math",
    "gradeBand": "K",
    "skillGraphRefs": ["ccss-math-k"],
    "publisher": { "name": "Author", "email": "author@example.com" },
    "license": "Proprietary",
    "publishedAt": "2026-10-29T10:00:00Z",
    "assets": [],
    "activities": [
      {
        "id": "a1",
        "title": "Count",
        "skillId": "ccss-math.K.CC.A.1",
        "type": "tap",
        "prompt": "Tap once",
        "difficulty": "intro",
        "choices": [{ "id": "one", "label": "One", "correct": true }]
      }
    ]
  }
}
```

Validation 200 example (structural validity is separate from publishability):

```json
{
  "ok": true,
  "issueCount": 0,
  "issues": [],
  "publishable": false,
  "floorIssueCount": 1,
  "floorIssues": [
    {
      "code": "review_required",
      "detail": "Independent review is not established"
    }
  ]
}
```

Import 201 success example: `{"id":"pack-1","status":"draft","updatedAt":"2026-10-29T12:00:00Z","versionBumped":false,"publishable":false,"floorIssueCount":1,"floorIssues":[{"code":"review_required"}]}`.
Import is transactional/audited;
validation does not approve or publish. Existing dialog surfaces backend error
text for 400/403/409/422/5xx/network; no optimistic import success or automatic
new-key replay. Detail 404 is unavailable. Legacy POST `/packs/:id/publish` exists
but is not called and must not stand in for the proposed publications contract.

### PROPOSED workflow — `content-workflow/v1` — proposed-not-implemented

**GET `/api/admin/content-cms/packs/:id/workflow`**, admin-svc; no query/body,
step-up/idempotency; server read authority `content.manage`. Proposed 200:

```json
{
  "contract": "content-workflow/v1",
  "packId": "pack-1",
  "version": "1.0.0",
  "contentDigest": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "tasks": [
    {
      "id": "task-1",
      "kind": "author",
      "cell": {
        "skillId": "skill",
        "gradeBand": "K",
        "language": "en",
        "responseMode": "tap"
      },
      "assigneeId": null,
      "status": "open",
      "createdAt": "2026-10-29T10:00:00Z"
    }
  ],
  "reviews": [
    {
      "id": "review-1",
      "reviewerId": "reviewer",
      "contentDigest": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "version": "1.0.0",
      "decision": "approved",
      "decidedAt": "2026-10-29T11:00:00Z"
    }
  ],
  "publication": null,
  "serving": {
    "resolver": "tutor-svc/publishedPackCatalog@v1",
    "eligibility": "not_published",
    "quarantine": null,
    "evaluatedAt": "2026-10-29T12:00:00Z"
  },
  "caller": {
    "id": "publisher",
    "capabilities": [
      "content.author",
      "content.review",
      "content.publish",
      "content.withdraw"
    ]
  },
  "allowedActions": ["create_task", "review", "publish", "withdraw"],
  "asOf": "2026-10-29T12:00:00Z"
}
```

Empty task/review arrays are genuine empty; publication/serving may be null, which
means not exposed, not serving success. Publication shape when present:

```json
{
  "id": "publication-1",
  "publisherId": "publisher",
  "reviewerId": "reviewer",
  "reviewId": "review-1",
  "contentDigest": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "version": "1.0.0",
  "publishedAt": "2026-10-29T12:00:00Z"
}
```

R applies. Cross-pack/invalid responses are unavailable, not empty. Task states:
open/in_progress/done/cancelled; review decisions: approved/changes_requested.
Serving eligibility: servable/not_published/review_missing/digest_mismatch/
snapshot_missing/future_published_at/quarantined/unknown. Quarantine, if exposed:
`{"id":"incident","status":"active","scopeValue":"pack-1@1.0.0"}`.

### PROPOSED content writes — W, no separate response version literal — proposed-not-implemented

All admin-svc, no query; bodies below; 200/201 response example for EACH endpoint
is `{"id":"persisted-operation-id"}`. They are the proposed workflow-v1 write
family; UI receipt validator requires a nonempty `id`, not a made-up response
`contract` field. All require W and expectedVersion/contentDigest; proposed
step-up registration described above. Failures use the shared content denial
mapping, including 409 stale_version/digest_mismatch and 403 separation checks.

| Method and exact path                                | Required server capability | Request JSON example                                                                                                                                                                                             |
| ---------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/api/admin/content-cms/packs/:id/tasks`        | `content.author`           | `{"kind":"author","cell":{"skillId":"skill","gradeBand":"K","language":"en","responseMode":"tap"},"expectedVersion":"1.0.0","contentDigest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}` |
| POST `/api/admin/content-cms/packs/:id/reviews`      | `content.review`           | `{"expectedVersion":"1.0.0","contentDigest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","decision":"approved","note":"Reviewed the exact version"}`                                       |
| POST `/api/admin/content-cms/packs/:id/publications` | `content.publish`          | `{"expectedVersion":"1.0.0","contentDigest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","reviewId":"review-1"}`                                                                           |
| POST `/api/admin/content-cms/packs/:id/withdrawals`  | `content.withdraw`         | `{"expectedVersion":"1.0.0","contentDigest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","reason":"Confirmed correction incident","mode":"quarantine"}`                                    |

Typed task controls allow author/review kind; all four coverage fields empty →
cell null, otherwise all four required/nonblank. Review has a decision select and
note textarea (max 4000). Withdrawal mode withdraw/quarantine, trimmed reason
minimum **10**, maximum 4000 characters; enforce server-side too. Tasks also send
contentDigest, deliberately following the all-writes digest-binding requirement.

**Claude must enforce transactionally:**

1. Check signed actor capability, server allowedActions and resource scope;
   frontend guards are only UX. Caller must not forge reviewer/publisher IDs.
2. Lock/recheck current version against expectedVersion and recompute digest
   against stored content; refuse stale_version/digest_mismatch. Idempotent replay
   resolves an already accepted request before rejecting its now-changed head.
3. Reviewer ≠ author (author identity must be authoritative, not form text).
   Publisher ≠ approving reviewer. Review decision must still be approved and
   reviewId + digest + version must bind the exact immutable published snapshot.
4. Snapshot creation, publication state, receipt and audit must be atomic; no
   overwrite of a published version. Withdrawal/quarantine must invalidate serving
   consistently and audit actor/reason without claiming erasure or qualification.
5. Serving eligibility is computed from tutor-svc `publishedPackCatalog` rules:
   published head, immutable `<id>@<version>` snapshot, review digest equals
   computed content digest, nonfuture publishedAt, matching tenant scope, no active
   content_version quarantine for the digest. Do not equate publish with servable.
   The workflow server must expose actual resolver evidence or null/unavailable;
   frontend cannot infer this from validation, stored review or publication.

The UI requires matching pack/workflow version/digest and an approved matching
review with caller ≠ reviewer before offering publish. Reads after writes show
server state only. Coverage cells have no pack ID, so navigation falls back to
`/platform/content#pack-details` and actual linked pack IDs; no invented cell-to-
pack association or task. Corrections remain linked at `/platform/corrections`.

## 4a. EXISTING tutor deployed-build certification and coverage reads

Published source at **117af98cda0c6a3c7f2ff0fbf624b10092df5443** overrides the
stale "no certification API" language in
`docs/release/2026-10-30-devin-frontend-handoff.md`. No merge was performed.
These routes are real implementations, not proof of live deployment or success.

Both are tutor-svc **GET**, with **no query parameters and no request body**:

- `/api/tutors/certification-state`: `services/tutor-svc/src/routes/tutorOpsStatus.ts:92-120`.
- `/api/tutors/coverage-matrix`: same file `:83-89`; complete matrix shape and
  construction: `services/tutor-svc/src/lib/coverageMatrix.ts:23-55,88-126`.

No version discriminator exists on either wire contract. Strict runtime schemas
reject unknown fields, invalid enum/date/hash types, inconsistent gate states,
and summary/cell count mismatches. Read-only server consumers use
`svcJsonMeta("tutor", path)`; `server.ts` already supports tutor and
`service-registry.ts` maps it to `TUTOR_SVC_URL`. The helper forwards the
validated operator bearer and authoritative identity headers, with no-store and
a 15-second timeout. No named-service bypass is introduced. **No new BFF entries.**

Auth is source `tutorOpsStatus.ts:36-70`: named internal service caller, OR
verified operator bearer with canonical **ai.read** capability. Human permission
bags and impersonation restrictions are decided server-side. No step-up or
idempotency applies to these reads.

- 401 `missing_bearer_token` / `invalid_token` → **unauthorized**, no retry.
  A locally missing session is also unauthorized.
- 403 `forbidden`, `required_capability:"ai.read"`, reason from capability
  decision → **permission-limited (ai.read)**, no retry; never an outage.
  Anonymous service callers receive 403 `"named service caller required"`.
- 404/501 → endpoint unavailable, not empty; unset service URL → unavailable.
- 5xx/network/timeout/invalid response → unreadable, with a read-only page reload
  retry link. `svcJsonMeta` exposes status/reason, not upstream denial bodies.

Representative certification response (shape assembled from source; not a live receipt):

```json
{
  "state": "blocked",
  "rolloutFlagOn": false,
  "gate": {
    "enabled": false,
    "reason": "tutorAgenticMode flag off (set AIVO_FEATURE_TUTOR_AGENTIC_MODE to roll the agentic surface out)",
    "scorecardSha": null,
    "generatedAt": null
  },
  "lifecycles": [
    {
      "tutorKey": "nova",
      "stage": "shadow",
      "rolloutPercent": 5,
      "recertRequired": true,
      "reason": "b02 ops test",
      "updatedAt": "2026-10-30T12:00:00Z"
    }
  ],
  "authority": "deployed scorecard evidence gate (agenticGate) + persisted tutor lifecycle rows. Per-candidate CI stage and the evidence-bucket URL live on the agent-certification workflow run for the exact image digests; this endpoint never maps generic CI success to certification.",
  "asOf": "2026-10-30T12:00:00Z"
}
```

State is **blocked | certified_for_agentic**, displayed exactly. The latter
concerns the **DEPLOYED BUILD evidence gate ONLY**, not tutor lifecycle, rollout,
coverage, D06 or release qualification. Authority text stays visible verbatim.
No local state upgrade or override exists; a local manifest saying
`evidence_complete` cannot change a server `blocked` state.

Gate scorecardSha is nullable SHA256; generatedAt is nullable ISO datetime.
Lifecycle stage enum comes from
`packages/aivo-intelligence-contracts/src/tutor-agent.ts:164-178`:
absent, declared_only, implemented, wired, training_data_insufficient, trained,
evaluated, shadow, canary, production, degraded, disabled, unsupported.
Lifecycle rows are distinct from the gate and do not become ready from gate success.

**Claude handoff — fail-open lifecycle lookup:** source
`tutorOpsStatus.ts:95-97` catches lookup failure and substitutes an empty Map.
Empty rows therefore render **"Lifecycle evidence unknown (empty may mean lookup
failure)"**, never ready tutors or all policy checks passed. Backend should fail
closed or expose lifecycle lookup outcome explicitly. No client workaround is
attempted beyond honest unknown labelling.

No-scorecard, stale and SHA/image/corpus/orchestrator mismatch are distinct
**verbatim server reasons**, not invented frontend readiness enums:
`services/tutor-svc/src/agent/eval-gate.ts:77-89,121-181`.
The UI does not infer staleness from timestamps or compare this digest to a local
preview. Independent review status (including not-reviewed), candidate ID,
candidate SHA/image binding fields and per-candidate workflow/evidence URL are
**not exposed**. The UI explicitly says so instead of asserting reviewed or
not-reviewed. A candidate read contract remains a backend gap, not a guessed API.

Representative coverage response (source `coverageMatrix.ts:103-126`):

```json
{
  "generatedAt": "2026-10-30T12:00:00Z",
  "includesCmsCatalog": true,
  "cells": [
    {
      "tutorKey": "nova",
      "subject": "math",
      "gradeBand": "K",
      "declared": "missing",
      "resolution": "unresolvable",
      "candidateSources": []
    }
  ],
  "summary": {
    "covered_exact": 0,
    "covered_band_group": 0,
    "starter_only": 0,
    "unresolvable": 1,
    "total": 1
  }
}
```

gradeBand is K or 1–12. declared is authored/scaffold/missing/not_declared.
resolution is covered_exact/covered_band_group/starter_only/unresolvable.
candidateSources are strings. Server cache is five minutes; generatedAt and
includesCmsCatalog are visible. Seeds-only matrices are labelled not the
production answer. Valid zero cells with zero counts is empty, not unavailable.
The release section and content action loop show server starter_only/unresolvable
cells as objective-coverage gaps, linking to existing
`/platform/content/sufficiency`. No pack/task association is invented.
Ownership check (`git log`): sufficiency has prior D05 and separate completion
work (including `30d3c1d55`); its implementation is untouched.
Coverage counts never establish certification or instructional qualification.

Tests: new `tutor-release-evidence.test.tsx` cites
`services/tutor-svc/tests/b02-ops-status.test.ts:49-54,101-136`: exact asserted
flag-off, blocked, null scorecard, and nova shadow/recertification values. Backend
tests do not include a full JSON fixture; full envelopes/cells are constructed
from the cited route and matrix builder, not claimed copied backend snapshots.
Tests cover strict shapes, failures, empty lifecycle unknown, denied retry,
no-scorecard/stale/mismatch reasons, no preview override, and empty vs unavailable.
No backend tests or database service were run here.

Frontend verification for this published-contract follow-up:

- lint: `✔ No ESLint warnings or errors`.
- typecheck: `tsc --noEmit && tsc --noEmit -p tsconfig.tests.json`, exit 0.
- platform-api: `Test Files 30 passed (30)`; `Tests 265 passed (265)`.
- full suite: `Test Files 1 failed | 103 passed (104)`;
  `Tests 1 failed | 920 passed (921)`. Only failure is the protected BFF
  extractor: the same four GET gaps and dynamic-write MANUAL_REVIEW in section 6.
- route audit: `PASS: total=0 P0=0 P1=0 P2=0 P3=0`.
- changed-file Prettier check and `git diff --check`: exit 0.

No live-backend or visual/browser testing was performed; user-facing work is
visually unverified. Historical blocked/138-cell/no-post-image handoff facts
below are not a fresh live deployment observation.

## 4. EXISTING CLI release manifest / local untrusted preview

Authoritative source: `8c8cdc6f0:scripts/ci/generate-release-evidence-manifest.mjs`,
with package script `"release:evidence-manifest": "node scripts/ci/generate-release-evidence-manifest.mjs"`.
The original handoff lacks the later deployed-build certification route; source at
117af98cd now supplies that route (section 4a). It still supplies no candidate API.
Searches for the manifest generator and candidate endpoints across `services/**`
and the handoff found **no approved BFF/service-reachable manifest read route**.
Unrelated historical artifact/certification records are not a read API for this
manifest.

**Explicitly not requested — invented candidate APIs are not the deployed-build API:**
the previously invented release candidate/blocker endpoints are withdrawn, not
backend asks. The server reader, candidate ledger, `?candidate=` selection,
runtime contracts, tests and unused translation keys for those APIs were removed.
No replacement HTTP endpoint or allowlist entry is proposed.

Generate a file on the integrated checkout that includes the authoritative CLI:

```sh
pnpm release:evidence-manifest --scorecard <sealed-scorecard.json> --coverage <coverage-matrix.json> --out <manifest.json>
```

The flags take paths, not booleans. The CLI is on the authoritative backend branch;
this frontend-only reconciliation does not copy its script/package changes.

The console offers only a labelled local JSON file picker (maximum 1 MiB).
It reads file text in the browser, runtime-validates it, then renders
`sections`, `blockers` and `verdict` verbatim as values, without summarizing away
blocker reasons. The visible label is:
**Local file preview — not trusted or certified deployment evidence; the CLI
verdict is the only result**. The preview explicitly defers to server certification and includes
the full CLI command. No upload, HTTP request, storage, server action, mutation,
override or readiness assertion is involved. State is in React memory only;
changing the selection clears the old result, and superseded reads are ignored.
Invalid/unreadable/oversized files display an invalid result, never prior success.

### CLI schema: `aivo.release-evidence-manifest/v1`

Top-level fields are exactly `schema`, `generatedAt`, `sections`, `blockers`,
`verdict`. Timestamps must be valid ISO datetimes; verdict is
`blocked | evidence_complete`. Section names are exactly `integration`,
`migrations`, `corpus`, `certification`, `coverage`.
Every blocked section is `{state:"blocked", reason:string}`; blocked coverage
may additionally retain `summary` (the seeds-only case).

| Evidence section | Exact evidence fields besides `state:"evidence"`                                                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| integration      | `sha` (40 lowercase hex), `dirtyWorkingTree` (boolean)                                                                                                                     |
| migrations       | `latestTag` (string), `journalCount` (nonnegative integer), `latestDownMigrationPresent` (boolean)                                                                         |
| corpus           | `corpusSha256`, `scenarioSha256`, `orchestratorSha256` (64 lowercase hex); `promptVersions` (string map); `evalTutors` (string array); `passThreshold` (finite number)     |
| certification    | `executionMode:"post-image-http"`; nullable `servedModel`, `imageDigest`, `corpusSha256`; `verdict` (string, boolean or null, copied from scorecard, not re-verdicting it) |
| coverage         | optional `generatedAt` (the generator omits it when its input does); `summary` and `openGapCells` (nonnegative integer)                                                    |

Coverage summary has exactly nonnegative integer `total`, `covered_exact`,
`covered_band_group`, `starter_only`, `unresolvable`. The total must match
the category sum and `openGapCells = unresolvable + starter_only`.

Blockers are exactly `{section,reason}`. Validation requires the generator's
ordered blockers: each blocked section and its exact reason, followed by a
coverage blocker when an evidence coverage section has open gaps
(`"<n> promised cells lack objective coverage"`). Only an empty blocker list
can accompany `evidence_complete`; `blocked` must have the matching blockers.
The UI rejects inconsistencies, never repairs or upgrades the verdict.

If both corpus and certification expose a corpus SHA256 they must match. The
actual schema contains **no candidateId, gitSha alias, candidate digest map or
cross-section image-SHA binding**. Unknown/invented fields are rejected, not
silently stripped. There is no claim to validate provenance, signatures, a
scorecard seal, deployment identity or actual evidence truth in a local file.

**Current authoritative handoff facts (not independently live-verified here):**
the live manifest is **blocked**, **138 coverage cells are missing**, and there
is **no post-image certification**. An imported file cannot override those facts
or establish deployment/candidate readiness.

## 5. Existing page dependencies (not new proposed APIs)

These remain independent from execution/full DSAR, content qualification and
candidate readiness. All have no version literal; GET body absent. Query none
unless shown. They do not use W or expectedVersion/contentDigest.

| Service / method / exact path                            | Request / success JSON example                                                                                                                                                                                                                        | Authority and failure UX                                                                                                                                                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| billing-svc GET `/api/billing/admin/adjustment-policies` | No body; 200 `{"policies":[{"version":"v1","status":"draft","proposed_by":"author"}],"proposedDefault":null}`                                                                                                                                         | Active PLATFORM_ADMIN; no step-up; R. Draft remains proposed; active only independently approved with valid approved_at; proposedDefault presence is not approval.                                                                                |
| admin-svc GET `/api/admin-svc/compliance/controls`       | No body; 200 `{"controls":[{"id":"https-ingress","label":"TLS","status":"warn","evidenceState":"configured","evidence":"TLS receipt unavailable","category":"Network","lastCheckedAt":"2026-10-29T12:00:00Z"}],"generatedAt":"2026-10-29T12:00:00Z"}` | `compliance.read`; no step-up; R. Probe pass is not release qualification.                                                                                                                                                                        |
| admin-svc GET `/api/admin-svc/compliance/evidence`       | No body; 200 `{"bundles":[{"id":"bundle","bundleDate":"2026-10-29","filename":"evidence.tar.gz","sizeBytes":100,"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","summary":{},"generatedAt":"2026-10-29T12:00:00Z"}]}`     | Existing compliance managers PLATFORM_ADMIN/SECURITY; no step-up for listing; R; not candidate release evidence.                                                                                                                                  |
| admin-svc POST `/api/admin-svc/compliance/evidence/run`  | Body `{}`; 200 `{"status":"generated","bundleDate":"2026-10-29","sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sizeBytes":100}`                                                                                         | PLATFORM_ADMIN/SECURITY compliance managers; existing `compliance.export`/`data:export` step-up. 401/403 step_up_required invokes runner; other denials show bundle generation failure; no D05 idempotency key.                                   |
| admin-svc GET `/api/admin-svc/compliance/evidence/:date` | No query/body; binary gzip success, not JSON; headers include x-evidence-sha256 and content-disposition. Error JSON example `{"error":"step_up_required"}`                                                                                            | Same compliance-manager authority and `compliance.export`/`data:export` step-up; audited download; failure shown as download failure, not a release decision.                                                                                     |
| data-governance-svc GET `/dsar`                          | No query/body; 200 `{"requests":[]}`                                                                                                                                                                                                                  | Existing signed DSAR reviewer authority; linked D06/R14 queue, unchanged here. Error says queue state unknown, not empty.                                                                                                                         |
| data-governance-svc GET `/dsar/:id`                      | No query/body; 200 `{"request":{"id":"request-1","status":"fulfilled","type":"erase","tenantId":"tenant"},"timeline":[],"sla":{}}`                                                                                                                    | Signed platform_admin or district_admin processor; district_admin pinned to own tenant. 403 Out of scope / platform_admin or district_admin required and 404 Not found render unavailable. Timeline arrives in this response, not a separate GET. |

For both legacy DSAR reads, retain the actual service's signed platform_admin or
district_admin processor/tenant checks (`requireDsarProcessor` and
`tenantScopeFor`); this handoff does not propose broadening access. The unchanged
request UI's recorded fulfillment evidence is separate from the stricter new
execution-job fullDsarConfirmed gate. No policy approval, billing approval,
evidence bundle, audit navigation, or source-rights state is a release decision.

### Existing sufficiency consumer carried by the navigation surface

The sufficiency UI predates these D05 workflow-v1 writes; its only D05 behavior
change is navigation/coverage wording. For completeness, its existing HTTP
dependencies are enumerated here. These are **real legacy contracts, no version
literal**, not replacements for pack workflow or candidate readiness. All use
admin-svc. Reads require `curriculum.read` OR `content.manage`; writes require
`content.manage`, server-side. No step-up token or D05 Idempotency-Key is sent;
the existing service operation-wrapper replay is distinct from W. Do not claim
these calls already implement D05 exact-request retry. GETs have no body.

| Method and exact path                                                                      | Query / request JSON                                                               | Success example                                                                                                                                 |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/api/admin-svc/platform/content-sufficiency/scopes`                                   | No query/body                                                                      | 200 `{"scopes":[],"source":"live","asOf":"2026-10-29T12:00:00Z"}`                                                                               |
| GET `/api/admin-svc/platform/content-sufficiency/scopes/:id`                               | No query/body                                                                      | 200 scope envelope below                                                                                                                        |
| POST `/api/admin-svc/platform/content-sufficiency/scopes`                                  | No query; create JSON below                                                        | 201 scope envelope below, plus replayed/operation metadata; 200 on existing scope-key replay                                                    |
| PATCH `/api/admin-svc/platform/content-sufficiency/scopes/:id`                             | No query; `{"expectedVersion":1,"name":"Updated scope"}`                           | 200 scope envelope below with incremented version                                                                                               |
| POST `/api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts`                    | No query; `{"scopeVersion":1}`                                                     | 201 forecast envelope below plus `"tasks":{"opened":0,"confirmed":0}` and operation metadata                                                    |
| GET `/api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts`                     | No query/body                                                                      | 200 `{"scope":{"id":"scope-1","version":1},"forecasts":[],"source":"live","asOf":"2026-10-29T12:00:00Z"}`; nonempty scope uses full shape below |
| GET `/api/admin-svc/platform/content-sufficiency/scopes/:id/forecasts/:forecastId`         | No query/body                                                                      | 200 forecast envelope below                                                                                                                     |
| GET `/api/admin-svc/platform/content-sufficiency/tasks?scopeId=<uuid>&reviewState=<state>` | scopeId required by this UI; reviewState optional; no body                         | 200 `{"tasks":[],"source":"live","asOf":"2026-10-29T12:00:00Z"}`                                                                                |
| POST `/api/admin-svc/platform/content-sufficiency/tasks/:id/review`                        | No query; `{"reviewState":"in_review","note":"Checking inventory","ownerId":null}` | 200 task envelope below plus operation metadata                                                                                                 |

Create request example (scope IDs in examples are illustrative; actual route IDs
are UUIDs):

```json
{
  "scopeKey": "math-k-en",
  "name": "Math K",
  "targetSkills": [{ "skillId": "count", "subject": "math", "gradeBand": "K" }],
  "language": "en",
  "responseModes": ["selection"],
  "requiredAccommodations": [],
  "scenario": {
    "learners": 20,
    "sessionsPerWeek": 3,
    "itemsPerSession": {
      "teaching": 1,
      "practice": 2,
      "independent_check": 1,
      "delayed_transfer_probe": 0
    },
    "maxExposuresPerItem": 2,
    "spacedRepetitionShare": 0.2,
    "confidence": "medium"
  }
}
```

Scope success envelope example, shared by GET/create/patch:

```json
{
  "scope": {
    "id": "scope-1",
    "scopeKey": "math-k-en",
    "tenantId": null,
    "name": "Math K",
    "targetSkills": [
      { "skillId": "count", "subject": "math", "gradeBand": "K" }
    ],
    "prerequisiteBand": null,
    "language": "en",
    "responseModes": ["selection"],
    "requiredAccommodations": [],
    "scenario": {
      "learners": 20,
      "sessionsPerWeek": 3,
      "itemsPerSession": {
        "teaching": 1,
        "practice": 2,
        "independent_check": 1,
        "delayed_transfer_probe": 0
      },
      "maxExposuresPerItem": 2,
      "spacedRepetitionShare": 0.2,
      "confidence": "medium"
    },
    "status": "active",
    "version": 1,
    "createdBy": "operator",
    "createdAt": "2026-10-29T10:00:00Z",
    "updatedAt": "2026-10-29T10:00:00Z"
  },
  "source": "live",
  "asOf": "2026-10-29T12:00:00Z"
}
```

Forecast envelope example (partial/unknown supply must not imply sufficient):

```json
{
  "forecast": {
    "id": "forecast-1",
    "scopeId": "scope-1",
    "scopeVersion": 1,
    "runNo": 1,
    "asOf": "2026-10-29T12:00:00Z",
    "coverage": "partial",
    "inventorySources": [],
    "cells": [],
    "firstShortage": null,
    "assumptions": [],
    "unknowns": [{ "kind": "inventory", "detail": "Not exposed" }],
    "confidence": "low",
    "risks": [],
    "digest": "forecast-digest",
    "computedBy": "operator",
    "engineVersion": "v1",
    "createdAt": "2026-10-29T12:00:00Z"
  },
  "source": "live",
  "asOf": "2026-10-29T12:00:00Z"
}
```

Task review success example:

```json
{
  "task": {
    "id": "task-1",
    "scopeId": "scope-1",
    "dedupKey": "cell-key",
    "skillId": "count",
    "kind": "practice",
    "language": "en",
    "responseMode": "selection",
    "shortfall": 10,
    "planningWindowDays": 30,
    "openedByForecastId": "forecast-1",
    "lastConfirmedForecastId": "forecast-1",
    "ownerId": null,
    "ownerRole": null,
    "reviewState": "in_review",
    "alternative": null,
    "reviewedBy": "reviewer",
    "reviewedAt": "2026-10-29T12:00:00Z",
    "reviewNote": "Checking inventory",
    "approvedSupply": null,
    "expectedConfidence": null,
    "createdAt": "2026-10-29T10:00:00Z",
    "updatedAt": "2026-10-29T12:00:00Z"
  },
  "source": "live",
  "asOf": "2026-10-29T12:00:00Z"
}
```

Inherited failure handling: 403 → forbidden; 404 SCOPE_NOT_FOUND/
FORECAST_NOT_FOUND/TASK_NOT_FOUND → unavailable; 400 VALIDATION → field/action
error; 409 STALE_VERSION → stale scope, reread; 409 SCOPE_ARCHIVED and
ILLEGAL_TRANSITION/other review conflicts → error notice, never optimistic state;
network/5xx → unavailable/error. Scope patch expectedVersion and forecast
scopeVersion are numeric, unlike pack version strings. These requests do **not**
send pack contentDigest. Existing service must enforce task transitions,
approvedSupply/confidence bounds, scoped forecast identity and transactional
scope-version checks. Tests: `content-sufficiency.test.ts`,
`content-sufficiency-view.test.ts`, existing sufficiency rendering tests.

## 6. BFF integrator entries

Shared `apps/platform-admin/src/lib/platform-api/bff-allowlist.ts` is intentionally
untouched. Required entries from the extractor (line numbers change after
formatting; patterns are exact):

```ts
// admin
{ method: "GET", pattern: "/api/admin/content-cms/packs/:param/workflow" },
{ method: "GET", pattern: "/api/admin/content-cms/packs/:param" },
// governance
{ method: "GET", pattern: "/api/governance/execution/policies" },
{ method: "GET", pattern: "/api/governance/execution/jobs" },
```

Indirect shared-write call needs these additional admin allowlist entries, which
the extractor cannot discover through the runtime plan:

```ts
{ method: "POST", pattern: "/api/admin/content-cms/packs/:param/tasks" },
{ method: "POST", pattern: "/api/admin/content-cms/packs/:param/reviews" },
{ method: "POST", pattern: "/api/admin/content-cms/packs/:param/publications" },
{ method: "POST", pattern: "/api/admin/content-cms/packs/:param/withdrawals" },
```

Replace the extractor's placeholder MANUAL_REVIEW item with this narrow mapping
in its existing review table (governance POST jobs is already allowlisted):

```ts
{
  file: "apps/platform-admin/src/lib/platform-api/d05-write-op.ts",
  expr: "bffMutate(operation.method)",
  covers: [
    "POST governance /api/governance/execution/jobs",
    "POST governance /api/governance/execution/jobs/:param/run",
    "POST governance /api/governance/execution/jobs/:param/cancel",
    "POST admin /api/admin/content-cms/packs/:param/tasks",
    "POST admin /api/admin/content-cms/packs/:param/reviews",
    "POST admin /api/admin/content-cms/packs/:param/publications",
    "POST admin /api/admin/content-cms/packs/:param/withdrawals",
  ],
  note: "D05 immutable write plans; exact-key retries; no legacy publish",
},
```

Consent evidence reads are server-side `svcJsonMeta` calls, not browser BFF
calls, and are not extractor gaps. Tutor certification/coverage also use server
reads, with no new BFF entry. The manifest preview is local-only. No release
candidate/blocker entry remains required.
Do not widen an allowlist wildcard for these surfaces.

## 7. Source ↔ test map

Paths relative to `apps/platform-admin/src/`; test basenames under
`lib/platform-api/__tests__/` unless otherwise stated.

| Source                                                                                                                                                                                             | Tests / coverage                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/platform-api/d05-write-op.ts`, `client.ts`                                                                                                                                                    | `d05-write-op.test.ts`: exact body/key, immutable input, unknown retry, receipt recovery, superseded/late results, transport                                                                                                                                           |
| `lib/platform-api/privacy-execution.ts`; `app/platform/privacy/jobs/{PrivacyOperations,PrivacyJobsClient,page}.tsx`                                                                                | `privacy-operations.test.tsx`, `privacy-execution.test.ts`, `privacy-detail-render.test.tsx`, `privacy-job-render.test.tsx`: policy/list validation, scope/full gate, holds, unclassified evidence, create and denials                                                 |
| `lib/platform-api/d05-support-state.ts`, `d05-dependencies-server.ts`; `app/platform/impersonation/support-view-state/{ConsentFacts,SupportViewState}.tsx`                                         | `support-consent.test.tsx`, `d05-support-state.test.ts`, `d05-dependencies-server.test.ts`, `d05-dependencies-render.test.tsx`: timestamps, mismatches, revoke/expiry/stale, bounded reads, permissions, write warning                                                 |
| `lib/platform-api/content-lifecycle{,-server,-workflow}.ts`; `app/platform/content/[packId]/{page,ContentWorkflowClient,ContentActionInputs}.tsx`; content list/action-loop/sufficiency navigation | `content-workflow.test.tsx`, `content-lifecycle{,-server}.test.ts`, `content-lifecycle-render.test.tsx`, `content-sufficiency-view.test.ts`: digest/version binding, reviewer separation, proposed writes, unknown exact retry, typed controls and empty/invalid input |
| `lib/platform-api/release-evidence.ts`; `app/platform/compliance/{ReleaseEvidence,page}.tsx`                                                                                                       | `release-evidence.test.tsx`: valid blocked/complete manifests, exact blockers/verdict, digest/count mismatches, malformed/unknown-field rejection, local file read errors/size limit and labelled read-only markup                                                     |
| `lib/platform-api/compliance-evidence{,-server}.ts`; `app/platform/compliance/ComplianceClient.tsx`                                                                                                | `compliance-evidence{,-server}.test.ts`, `compliance-render.test.tsx`: server evidenceState validation, green only pass + observed/verified, two separate MFA populations, empty/unavailable/permission-limited                                                        |
| `messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json`                                                                                                                                                    | Existing catalog tests and render tests; new labels in `d05Operations` only                                                                                                                                                                                            |

## Write-recovery retention follow-up

The unresolved-write review supersedes the original in-memory-only write design.
**Release manifest previews remain non-persistent.** Write retention is a separate,
explicit exception: sessionStorage under `aivo:d05-write:` + encoded
`[operatorId,tenantId,resourceId]`. No operator session ID is supplied to these
forms; operator/tenant/resource isolation is enforced rather than inventing one.

Only method, path, scopeKey, exact permitted body (or redacted-body SHA256),
idempotencyKey, startedAt and state are serialized. No step-up token, auth header,
learner response artifact or receipt payload is retained. Privacy create's
tenantId/subjectId/policyId are validated pseudonymous UUIDs; this constrained
metadata is considered acceptable here, **not anonymous data**. Content review
notes and withdrawal reasons may contain sensitive free text. All content bodies
are therefore conservatively stored as a SHA256 marker, never plaintext. Their
exact body remains only in memory; after reload they cannot be safely replayed.

Load validates the strict record shape, operator/tenant/resource namespace,
body allowlist, idempotency format and age (maximum 24 hours). Persisted sending
becomes unknown. Foreign records under another operator/tenant namespace are not
disclosed or retried and remain for their original owner. Invalid or foreign-scope
records inside the current namespace are quarantined and shown as unresolved.
Expired/future records are not replayed and are not silently removed.
Acknowledgement is an explicit operator action that performs a successful
authoritative read before clearing an expired/quarantined record; it does **not**
assert that the earlier write succeeded. Failed/unavailable reads cannot clear it.
Storage failure blocks new writes rather than quietly degrading retention.

Prepare refuses replacement of sending/unknown operations (including edits to
body, path, action or version in the same family). Edit and unmount do not discard
them. Forms disable edits/new submits and show
"An earlier request has an unknown outcome — retry the same request or check
status." No new key or optimistic success resolves an unknown.

- Privacy create: mount rehydrates metadata; explicitly offer same-key/body POST
  replay, never auto-send it. A random known-job GET cannot attribute a lost
  create response. Replay works even if the proposed policy list is unavailable.
- Privacy run/cancel/retry: mount re-reads the known job; a matching terminal job
  read can resolve the retained operation. Partial/blocked/nonterminal state alone
  is not proof that a batch ran. Unknown run/cancel is not automatically or
  manually reissued by this form: the backend has no replay guarantee for it.
- Content: mount re-reads pack/workflow and matches returned receipt IDs when
  available. Unknown writes without a returned receipt cannot be correlated by
  merely seeing a similar task/review/publication. A redacted reloaded body
  therefore stays blocked, with no unsafe exact-retry claim. The proposed workflow
  currently has no withdrawal receipt history.

**Retention limits:** sessionStorage is per tab and cleared on tab close; another
browser/device cannot see it. The replay window is 24 hours. These limitations,
and redacted content bodies, require backend recovery support: operator-scoped
recent idempotency receipts, e.g.
`GET /api/governance/execution/jobs?tenantId=&operationKeyDigest=` plus equivalent
operator/tenant/resource-scoped content-write receipt lookup. Neither is built or
called. Multiple older unresolved records remain a fail-closed recovery limitation
until the backend supplies receipt correlation; the UI does not discard them.

Tests: `d05-write-retention.test.ts` covers remount/reload, exact body/key replay,
foreign operator/tenant isolation, invalid/quarantined and expired records,
explicit read-before-acknowledgement, sensitive-body digesting, no stored grant,
unavailable storage and known-job recovery. `d05-write-op.test.ts` covers refused
replacement, preserved edits/unmounts, definitive results and receipt matching.

**Backend status update:** deployed-build certification-state and coverage-matrix
are published at 117af98cd and consumed as documented in section 4a. The local
manifest preview remains separate and non-authoritative.

## 8. Availability and verification

Privacy policy/job lists, optional job-detail evidence, operator-scoped session
consent, and content workflow/actions remain **PROPOSED / proposed-not-implemented**.
Existing real governance execution, session lists and content pack endpoints are
unchanged. A proposed live-wired consumer is not an implemented backend contract:
unavailable/404/501/invalid responses stay unavailable, 403 stays permission-limited.
The protected browser BFF allowlist still requires section 6 integration.

Candidate certification APIs are **explicitly not requested**, not proposals to
implement. Local manifest parsing cannot certify or authorize deployment.
No backend, package source, shared allowlist, generated artifact, README, D06,
lockfile, merge, PR or browser/UI test is part of this reconciliation.

### Prior verification at c3e65f8d4 (not results for this reconciliation)

Lint/typecheck passed; platform-api: 28 files / 209 tests passed; full suite:
1 failed / 101 passed files, 1 failed / 864 passed tests. Sole failure was the
protected BFF allowlist extractor. Route audit: PASS total=0; prettier and diff
check passed. Original logs: `/home/ubuntu/d05-final-*.log`.

### Reconciliation verification

Current reconciliation checks (frontend only, never backend/live evidence):

- Lint: `✔ No ESLint warnings or errors`.
- Typecheck: `tsc --noEmit && tsc --noEmit -p tsconfig.tests.json`, exit 0.
- Platform-api: `Test Files 29 passed (29)`, `Tests 232 passed (232)`.
- Full suite: `Test Files 1 failed | 102 passed (103)`,
  `Tests 1 failed | 887 passed (888)`. The only failure is the protected BFF
  allowlist extractor: four GET gaps and one dynamic method/service manual-review
  mapping listed in section 6. The write mapping now includes job run/cancel.
- Route audit: `PASS: total=0 P0=0 P1=0 P2=0 P3=0`.
- Prettier and whitespace checks are run over the final changed-file set.

Logs: `/home/ubuntu/d05-reconcile-{lint,typecheck,api-tests,full-tests,route-audit}.log`.
The full suite initially caught an EN-identical French manifest label; it was
translated and the suite re-run with no failure except the protected extractor.
Existing Next/Vite deprecation and next-intl test time-zone warnings do not imply
live or backend verification. No browser/UI verification was performed.

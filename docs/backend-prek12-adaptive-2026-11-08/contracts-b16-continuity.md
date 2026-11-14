# B16 — Parent Continuity: family-to-school link and school change

Contract version: `product-success/v1` (unchanged envelope: every continuity response carries
`source: { service: "family-svc", contract: "product-success/v1" }` and `asOf`). This document
covers what B16 adds or tightens on top of `docs/product-success/feature-contracts.md § F2`;
the rest of the F2 surface (preview, commit, cancel, compensate, duplicates, recovery) is
unchanged.

Conventions
- Error bodies are `{ error: { code, message, retryable, fields?: [{ field, message }] } }`;
  `code` is one of the F2 codes (`VALIDATION_FAILED`, `NOT_FOUND`, `FORBIDDEN`,
  `CROSS_TENANT_DENIED`, `ILLEGAL_TRANSITION`, `STALE_VERSION`, `STALE_PREVIEW`,
  `PARTY_NOT_REQUIRED`, `DECISION_ALREADY_RECORDED`, `TRANSITION_IN_FLIGHT`, …).
- 401 is the shared `{ error: "unauthorized" }` envelope (no JWT / bad JWT).
- Authorization is server-owned: every party is derived from the verified JWT subject against
  the live rows (`learners.parent_id`, `learner_parents` seats, `users.role` + `users.tenant_id`).
  A tenant-scoped caller who is not in the learner's tenant never learns the learner exists
  (`404 NOT_FOUND`), a caller in the tenant without authority is `403 FORBIDDEN`; every refusal
  is an `audit_events` row `CONTINUITY_TRANSITION_REFUSED` with `details.code`.

## What was unavailable and what is now wired

| Before | Now |
|---|---|
| No destination lookup: a guardian could not obtain a `destinationTenantId` / `destinationSchoolId`; web and native hard-blocked `family_to_school_link` and `school_change` with "school lookup unavailable" | `GET /api/family/continuity/destinations` (below); both clients search, select, draft, preview and hand off to the detail page |
| A draft accepted any known tenant as destination (a B2C family tenant, a sponsor) | destination must be an active `B2B_SCHOOL` / `B2B_DISTRICT` tenant (`400 VALIDATION_FAILED`) |
| `staffUserIds` outside the destination tenant were only listed as `unavailable` in the preview | refused at draft time: `403 CROSS_TENANT_DENIED` naming each offending id |
| A retried identical decision was `409 DECISION_ALREADY_RECORDED` | idempotent replay: `200 { replayed: true }` with the recorded state; a *conflicting* decision stays `409` |
| Client copy claimed the lookup was unavailable unconditionally | the `unavailable` state renders only when the service refuses or is unreachable; "no results" and bad requests are distinct typed states |

The **invitation** is the transition itself: once a `family_to_school_link` / `school_change`
draft is previewed (status `previewed` or `awaiting_decisions`) with its `destination_admin`
decision still pending, it appears in `GET /api/family/continuity/inbox` for every live
`SCHOOL_ADMIN` / `DISTRICT_ADMIN` of the destination tenant (and for nobody else), and a
`notification_tasks` row (`continuity_decision_required`, deduped per admin and preview
version) is enqueued for each of them. No new table was needed; no migration ships with B16.

---

## GET `/api/family/continuity/destinations`

Query: `learnerId` (uuid, required) · `q` (2–120 characters after trim, required) ·
`kind` = `family_to_school_link` (default) | `school_change` · `limit` (clamped to 1–20,
default 20) · `cursor` (opaque, from a previous `nextCursor`).

Authorization (reader of the learner):
- the learner's primary guardian (`verifyParentOwnership` — `learners.parent_id = sub`, same tenant);
- an `ACCEPTED` / `ACTIVE` co-parent seat (`learner_parents`) in the learner's tenant;
- a live `PLATFORM_ADMIN` (JWT role AND users row).

Nobody else: a destination admin never searches on a family's behalf; a tenant admin of the
learner's tenant is not a guardian.

Directory rule (what can be returned at all):
- tenants with `type ∈ {B2B_SCHOOL, B2B_DISTRICT}` and `status` `active` (or unset);
- matching `tenants.name ILIKE %q%` **or** having an active school whose `schools.name ILIKE %q%`
  (`%`, `_`, `\` in `q` are literal);
- for `family_to_school_link` the learner's current tenant is **excluded**; for `school_change`
  it is included and flagged `current: true`;
- ordered by tenant name, then id; at most 20 tenants per page, at most 10 schools per tenant
  (matching schools first; otherwise the tenant's first schools alphabetically); closed schools
  (`schools.status ≠ active`) are never listed.

200
```json
{
  "destinations": [
    { "tenantId": "uuid", "name": "Harbor Unified District", "kind": "district", "current": false,
      "schools": [ { "id": "uuid", "name": "Harbor Middle", "city": "Harborview", "state": "WA" } ] }
  ],
  "kind": "family_to_school_link",
  "learnerId": "uuid",
  "hasMore": true,
  "nextCursor": "eyJvIjoyMH0",
  "source": { "service": "family-svc", "contract": "product-success/v1" },
  "asOf": "2026-11-08T12:00:00.000Z"
}
```
The response schema is closed (`additionalProperties: false` on destinations and schools): it
can never carry admin names or e-mails, phone numbers, enrolment capacity or counts, seat
limits, settings, or any learner data. `cache-control: private, no-store`.

Non-success
| Status | `error.code` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` (`fields[0].field` = `q`) | `q` shorter than 2 or longer than 120 characters after trim |
| 400 | `VALIDATION_FAILED` (`kind`) | `kind` not `family_to_school_link` / `school_change` |
| 400 | `VALIDATION_FAILED` (`cursor`) | cursor not minted by this endpoint |
| 401 | — | no / invalid JWT |
| 403 | `FORBIDDEN` | caller is in the learner's tenant but is not a guardian / co-parent seat (e.g. another parent, the learner) |
| 404 | `NOT_FOUND` | `learnerId` not a uuid, unknown, or the caller's tenant is not the learner's tenant (including a destination tenant's admin) |

Idempotency: pure read; safe to retry. Rate-limit posture: the 2-character minimum, the
20-tenant page and the 10-school cap bound the cost of each call; the BFF's per-service
limits apply unchanged.

---

## POST `/api/family/continuity/transitions` — B16 tightening

Unchanged body/idempotency (`idempotencyKey` replay returns the original row with
`replayed: true`; a different requester's key is `409 IDEMPOTENCY_KEY_REUSED`). For
`kind ∈ {family_to_school_link, school_change}` the following checks run BEFORE any row is
written and in this order, after the kind-specific body validation:

| Status | `error.code` | Rule |
|---|---|---|
| 400 | `VALIDATION_FAILED` `{ fields: [{ field: "destinationTenantId" }] }` | destination tenant unknown, or not `B2B_SCHOOL` / `B2B_DISTRICT` (a B2C family or sponsor tenant), or `status ≠ active` |
| 403 | `CROSS_TENANT_DENIED` `{ fields: [{ field: "request.staffUserIds", message: "<id> is not an active member of the destination tenant" }…] }` | (`family_to_school_link`) any `staffUserIds` entry is unknown, deactivated, or belongs to another tenant |
| 403 | `CROSS_TENANT_DENIED` | `destinationSchoolId` / `toSchoolId` is not a school of the destination tenant (unchanged) |
| 400 | `VALIDATION_FAILED` | `school_change` to the learner's own tenant without `toSchoolId` (unchanged) |

Drafting authority is unchanged: the learner's primary guardian or a live admin of the
destination tenant (naming their own tenant) may draft; a platform reviewer may draft any kind.
Only `TEACHER` / `THERAPIST` destination members receive grants at commit (others remain
`unavailable` in the preview with a reason — honest, not silent).

Clients call `POST …/:id/preview` right after a successful draft of these kinds so the
destination inbox receives the invitation immediately; a preview failure leaves the draft
intact (the detail page offers the same action).

---

## GET `/api/family/continuity/inbox` — invitation visibility (unchanged, pinned by tests)

Readers: live `SCHOOL_ADMIN` / `DISTRICT_ADMIN` whose users row tenant equals the JWT tenant
(their own tenant's slice: `destinationTenantId = tenant`), or live `PLATFORM_ADMIN`
(`account_manager_recovery` / `duplicate_review` only). Anyone else: `403 FORBIDDEN`.
Default view: `previewed` / `awaiting_decisions` rows whose `destination_admin` decision is still
pending (`pendingDecision: { party: "destination_admin", role }`); `?status=authorized|committed|cancelled`
is the tenant's history (`pendingDecision: null`). A source district's admins never see a
`school_change` that leaves for another district; a `family_to_school_link` is never visible to
any tenant but the destination.

---

## POST `/api/family/continuity/transitions/:id/decisions` — idempotent replay

Authorization first (unchanged): the caller must hold `party` for this transition
(`409 PARTY_NOT_REQUIRED` if the kind does not need that party; `403 FORBIDDEN` if the caller does
not hold it — e.g. a guardian naming `destination_admin`, a destination teacher, a source-district
admin; `404 NOT_FOUND` for a caller outside both tenants). Only then:

- **Replay** — a recorded decision for `party` exists and the request is identical
  (same `actorId`, same `decision`, same `previewVersion` as both the record and the transition's
  current preview): `200 { transition, decisions, replayed: true }` with the CURRENT state,
  whatever it is now (`awaiting_decisions`, `authorized`, `cancelled`) and whatever
  `expectedVersion` the retry still carries. No audit row is added (nothing changed).
- **Conflict** — a recorded decision for `party` exists but differs (other actor, other
  decision, or another preview version): `409 DECISION_ALREADY_RECORDED`.
- **Fresh decision** (unchanged): `409 ILLEGAL_TRANSITION` unless the transition is
  `previewed` / `awaiting_decisions` and previewed at least once; `409 STALE_VERSION` on a wrong
  `expectedVersion`; `409 STALE_PREVIEW` when `previewVersion` is not the current one;
  `409 VERIFICATION_REQUIRED` for recovery without a strong method. Success:
  `200 { transition, decisions, replayed: false }` — the first decision moves
  `previewed → awaiting_decisions`; the last required approval moves it to `authorized`; any
  reject moves it to `cancelled` with `cancelReason = rejected_by_<party>` (terminal: later
  decisions and commit are `409 ILLEGAL_TRANSITION`).

Audit (unchanged, pinned): `CONTINUITY_TRANSITION_DECIDED` (`details.party`, `decision`,
`previewVersion`, `verificationMethod`, `status`), then `CONTINUITY_TRANSITION_AUTHORIZED` or
`CONTINUITY_TRANSITION_CANCELLED` (`details.reason = rejected_by_destination_admin`). Exactly one
DECIDED row per recorded decision — replays add none.

---

## Commit (unchanged, pinned by tests)

`POST …/:id/commit` by a party that approved (or a platform reviewer), with every approval
re-verified against live authority (`409 AUTHORITY_REVOKED` cancels the transition otherwise).
For `family_to_school_link`: one `learner_record_links` row (`tenantId` = family tenant — custody
never moves; `linkedTenantId` / `linkedSchoolId` = destination; `scope` = approved preview
`willLink`), one `learner_access_grants` row per approved staff member (`invitationSource =
"district"`, `status = ACCEPTED`, `grantedBy` = the approving destination admin, default
permissions for the relationship via `createProgrammeGrantInTx`), external affiliation /
reassessment receipts `not_compensable` with `detail.status = "unavailable"` while
`IDENTITY_SVC_URL` / `RECOMMENDATION_SVC_URL` are unset. `202 { transition, receipts }`;
re-commit of a `committed` row is `409 ILLEGAL_TRANSITION`.

---

## Clients

- `apps/web/src/lib/api/index.ts` `searchContinuityDestinations({ learnerId, q, kind, cursor?, limit? })`
  → `Result<ContinuityDestinationsResponse>`; BFF allowlist entry
  `GET /api/family/continuity/destinations`. Shared by native through `@mobile/shared`.
- `apps/web/src/lib/contracts/continuity.ts`: `ContinuityDestination*` types,
  `DestinationSearchState` (`idle | loading | empty | error | forbidden | unavailable | success`),
  `destinationSearchStateFromResult` (maps `CONTINUITY_UNAVAILABLE`, `SERVICE_UNCONFIGURED`,
  `SERVICE_UNREACHABLE`, `TIMEOUT`, `SVC_5xx` → `unavailable`; `SVC_401/403/404` → `forbidden`;
  anything else → `error`), `destinationSelectionComplete` (a same-tenant `school_change` needs a
  school id).
- Web `ParentContinuityDraftView` / native `ParentContinuityDraft`: destination search with
  the typed states above, selection card (tenant, optional school, "the destination's
  administrators receive this request in their continuity inbox" note), scope checkboxes
  (`LINKABLE_CONTINUITY_SCOPES`, default = the server's `DEFAULT_LINK_SCOPE`), create → preview
  → detail. The overview no longer blocks the two kinds.
- Locale keys `continuity.destinations.*`, `continuity.draft.scopeHeading|scopeHelp` in all
  10 catalogs; `continuity.overview.schoolLookupUnavailable` retired (its claim is no longer
  true).

## Tests

- `services/family-svc/test/b16-continuity-destinations.test.ts` (real Postgres): B16-1…B16-7
  as listed in the file header (lookup filtering / PII / pagination / validation; lookup
  authorization; `school_change` current-tenant flag; draft refusals + audit; invitation
  visibility, no self-approval, cross-tenant decision denial, approve → commit (link + grant),
  identical vs conflicting replays; terminal decline; cross-district `school_change` inbox
  boundary). `f2-learner-continuity.test.ts` F2-B6 updated to the replay contract.
- `apps/mobile/src/__tests__/components/parent-continuity-destinations.test.tsx`: idle,
  loading, empty, error+retry, forbidden, unavailable (no draft possible), success → create
  with ids → preview → navigate, `school_change` same-tenant school requirement.
- `apps/web/src/components/parent/continuity.test.tsx`: idle → empty (not "unavailable"),
  unavailable only on service refusal (create disabled), select → create → preview.

# D02/B04 effective tutor availability

**Status: PROPOSED v1 — no backend implementation exists; not evidence of availability.**

This document specifies the read consumed by the web and native discovery and
entry screens. Neither client manufactures an available result when this read
is missing. The proposal is not an implementation or a production certification.

## Existing reads are not this contract

- `services/tutor-svc/src/routes/agentAvailability.ts`,
  `GET /api/tutor/agent/availability?tutorKey=…`, reports only the per-tutor
  **agentic** rollout/evidence/profile/operator gates. Its callers are
  service-token backends, not browsers. It does not resolve learner entitlement,
  quota, profile response method, or reviewed objective coverage.
- `services/learning-svc/src/routes/lesson-shell.ts` tutor `readiness` and
  `readinessV2` are readiness projections owned by another PR, not effective
  availability. Existing consumer readiness lines are unchanged.
- `services/tutor-svc/src/lib/coverageMatrix.ts` is offline CLI coverage evidence
  built from candidate resolution; it has no learner/plan/provider/pause decision.
  Authored counts and registry enablement cannot stand in for this read.

## Endpoint, authorization, and scope

```http
GET /api/learning/tutor-availability/effective?learnerId=<id>&language=<locale>[&tutorKey=<slug>][&objectiveId=<id>&objectiveVersion=<v>][&assignmentId=<id>]
Cache-Control: no-store
```

The route belongs to **learning-svc**. Clients use the BFF path
`/api/bff/learning/api/learning/tutor-availability/effective` with the same query.
`learnerId` and `language` are required. `tutorKey`, paired
`objectiveId`/`objectiveVersion`, and `assignmentId` are optional. Reject malformed,
unknown tutor, unpaired objective, or inconsistent assignment scope with 400.
No client-supplied grade or response method is accepted: resolve `gradeBand` and
`responseMethod` from the stored learner profile, including its accommodations.

Authenticate the user, derive the tenant from authentication, and use
`requireLearnerAccess(request, reply, db, learnerId, "read")` from
`services/learning-svc/src/lib/tenant.ts` for learner self, linked guardian, or
authorized staff access. Never trust a query tenant or a frontend role assertion.
401 means missing/invalid authentication; 403 means authenticated but denied
learner/tenant access. No step-up is needed: this is a pure read, not a reservation,
session preparation, entitlement mutation, or usage debit. There is no idempotency
key or idempotency ledger for this endpoint.

## Full 200 schema

The following TypeScript describes the JSON body, not an existing service export.
Every property is required except `retryAfter`. Nullable fields must be explicit
JSON null, not omitted. Timestamps are ISO-8601 strings; count fields are integers
greater than or equal to zero.

```ts
type EffectiveAvailabilityV1 = {
  contract: "aivo.tutor-availability.effective.v1";
  learnerId: string;
  scope: {
    gradeBand: string;
    language: string;
    responseMethod: string;
    tutorKey: string | null;
    objectiveId: string | null;
    objectiveVersion: string | null;
    assignmentId: string | null;
  };
  authority: {
    revision: string;
    issuedAt: string;
    expiresAt: string;
  };
  tutors: Array<{
    tutorKey: string;
    subjectId: string;
    state:
      | "available"
      | "locked_by_plan"
      | "quota_exhausted"
      | "content_not_qualified"
      | "unsupported_response_method"
      | "provider_unavailable"
      | "paused_by_operator"
      | "unavailable";
    reasonCode: string;
    objective: { id: string; version: string } | null;
    reviewedCoverage: {
      status: "reviewed" | "partial" | "not_reviewed" | "unknown";
      reviewedObjectives: number;
      totalObjectives: number;
      reviewRevision: string;
    } | null;
    alternatives: Array<{
      tutorKey: string;
      objectiveId: string;
      objectiveVersion: string;
    }>;
    retryAfter?: string;
  }>;
};
```

MUST include exactly one row for **all 14 canonical tutor keys** from
`@aivo/billing-entitlements`, even for a tutor-scoped read. The canonical set is:
`nova`, `sage`, `spark`, `chrono`, `pixel`, `echo`, `harmony`,
`atlas`, `cadence`, `vigor`, `lingua`, `forge`, `compass`, and `muse`. The scope selects the
entry/start context, not permission to omit unavailable tutors. Unknown future
tutor-key rows are ignored by v1 clients; omitted known tutors display `unknown`,
never available. Duplicate keys, unknown states, malformed known rows, wrong
contract/learner, or mismatched echoed scope invalidate the whole response.
`scope.language`, `tutorKey`, `objectiveId`, `objectiveVersion`, and `assignmentId`
MUST equal the request (absent optional query values echo null). No cross-learner
response may be reused. If an objective is requested, its ID and version must
match the selected tutor's `objective` before a client permits Start.

## Authority and decision sources

| State                         | Meaning and required authority                                                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `available`                   | All required current checks passed: entitlement/quota, reviewed content qualification, stored-profile response-method support, provider health, and operator controls. Registry `unlocked` is not evidence.                                |
| `locked_by_plan`              | Session access is denied by the real entitlement/plan decision from `resolveSessionAccess` in `packages/entitlement-runtime/src/session-access.ts`.                                                                                        |
| `quota_exhausted`             | That same resolver's usage/quota decision denies another lesson; do not infer this from a client counter or label it a plan lock.                                                                                                          |
| `content_not_qualified`       | The reviewed candidate/CMS qualification path used by planning cannot serve the stored grade/profile and requested objective/version. Use reviewed/published/quarantine gates, not authored counts or the offline matrix as a live answer. |
| `unsupported_response_method` | Actual lesson/renderer capability checks cannot support the stored profile's response method and required accommodations for this tutor/objective. Do not downgrade the learner's method to obtain availability.                           |
| `provider_unavailable`        | Current serving provider/model health/capability and routing authority cannot satisfy the request. Agentic rollout enablement alone is not provider health. Include `retryAfter` where known.                                              |
| `paused_by_operator`          | The live tutor controls authority (`services/tutor-svc/src/agent/tutor-controls.ts`, managed through `routes/agentOps.ts`) reports pause/kill/withdrawal. Do not publish a disconnected client flag.                                       |
| `unavailable`                 | A required authority cannot establish a safe available decision, or another explicit server refusal applies; `reasonCode` must identify the actual cause, not imply success.                                                               |

The integration must compose these existing authorities into a new learner-scoped
read. There is no existing composed route or agreed precedence implementation.
Multiple denials must never collapse to available; the backend must choose a
stable, documented denial precedence and truthful `reasonCode`. No new provider
health or response-method authority is claimed implemented by this consumer PR.

`authority.revision` is a nonempty opaque revision binding the decision inputs;
`issuedAt` and `expiresAt` are parseable ISO instants with expiresAt > issuedAt.
TTL guidance: **at most 120 seconds**, shorter for volatile provider availability;
for `provider_unavailable`, use `retryAfter` to guide a shorter expiry/recheck,
not to extend stale authority. At now >= expiresAt the client fails closed as
`stale` and re-reads. Do not cache in shared proxies or persistent client storage.
The consumer has only a memory Map keyed by session user, learner, language,
tutor, objective ID/version, and assignment, expiring at authority.expiresAt.

## Coverage and alternatives

`reviewedCoverage` describes **reviewed content goals in the resolved scope**, not
learner course completion, mastery, entitlement, or full grade coverage. Counts
must come from versioned review evidence (`reviewRevision`). `reviewed` means
reviewed scope, `partial` means only part is reviewed, `not_reviewed` means not
reviewed, and `unknown` means review evidence is insufficient. Null means no
coverage report. The UI says “Reviewed: n of m goals” separately from availability;
it must never claim “K-12 complete.” A small practice set does not prove a course.

Alternatives are explicit tutor + objective/version suggestions, not assignment
replacement. Entry links carry the alternative objective and the **original**
assignmentId and say “Your assigned goal stays the same.” Backend authorization
and qualification must still check that alternative; no silent goal swapping.

## Errors, HTTP, and versioning

- 400: malformed query, unsupported locale/tutor, unpaired objective version, or
  invalid assignment/objective context.
- 401: missing/invalid authentication.
- 403: authenticated user lacks learner/tenant read permission.
- 404: unknown learner (respect the access boundary; do not leak other tenants).
- 501: proposed effective-availability contract not implemented.
- 503: required decision authorities cannot safely answer.

Send `Cache-Control: no-store` on success and error. Clients map 401/403 to
unauthorized; 404/501/network/timeout/5xx to contract unavailable, never ready.
Malformed successful payloads are invalid. The contract string is the version
boundary; any breaking schema or semantic change requires **v2**, not a silent
change to the v1 string.

**`/prepare` remains authoritative and must re-check all gates** (including access,
quota, qualification, response method, provider and pause) when preparing a real
lesson. Client Start bypasses its memory cache and repeats this read first; an
available discovery snapshot is never authorization for a later lesson.

## BFF and inventory integration

A new prefix was chosen because the BFF allowlist's
`GET /api/learning/lesson-shell/:param` pattern would mis-route a lesson-shell
sub-path. The integration agent must add exactly this entry in the learning
section of `apps/web/src/lib/services/bff-allowlist.ts`, without a wildcard:

```ts
{ method: "GET", pattern: "/api/learning/tutor-availability/effective" }
```

`node apps/web/scripts/extract-bff-calls.mjs --check` resolves the template-string
call through the shared fetch transport and reports **one uncovered web call**
with exactly the pattern above. It does **not** request a MANUAL_REVIEW entry;
required new MANUAL_REVIEW entries: **none**. Native reuses this source via `@/`.
The allowlist was intentionally not edited by this consumer change.

`pnpm journeys:inventory` was run in gate mode, not write mode: 364 routes,
719 controls (513 service-wired, 206 next-local, 28 audited handlers), PASS with
zero findings. No route-control/journey inventory regeneration was requested by
that gate. This does not certify a whole release gate: the BFF extraction check
remains blocked until integration, and no release or generated artifacts were
edited by hand.

## Consumer sources and tests

- Shared: `apps/web/src/lib/api/effective-availability.ts`,
  `apps/web/src/lib/api/useEffectiveAvailability.ts`.
- Web: `apps/web/src/components/learner/{StagesClient,TutorPreviewClient,TutorAvailability}.tsx`,
  locale passed by `apps/web/src/app/learner/(app)/stages/page.tsx` and
  `stages/[tutorId]/page.tsx`.
- Native: `apps/mobile/src/screens/{Tutors,TutorPreview}.tsx`,
  `apps/mobile/src/components/NativeTutorAvailability.tsx`.
- Copy: `apps/web/messages/*.json`, shared by native.
- Shared tests: `apps/web/src/lib/api/__tests__/effective-availability.test.tsx`.
- Web tests: `apps/web/src/components/learner/{StagesClient,TutorPreviewClient}.test.tsx`,
  existing `__tests__/tutor-readiness-intake.test.tsx`, i18n coverage test.
- Native tests: `apps/mobile/src/__tests__/components/effective-availability.test.tsx`,
  existing `tutor-discovery-w1.test.tsx` and `tutor-preview-locked.test.tsx`.

## Integration risk / unavailable evidence

**Until the backend ships, every lesson Start on web and native entry pages is
fail-closed disabled. This is expected, not a successful availability read. Do
not ship this integration to production before the backend and exact BFF
allowlist entry ship.** E2E start-lesson journeys need the real endpoint; no
fixture/stub fallback may make them green as evidence of production availability.

Unavailable: backend implementation, real tenant/profile/entitlement/content/
provider/pause composition, live endpoint evidence, and production Start E2E
evidence. Unit-test transport responses are test inputs, not availability proof.
Native and web were not visually verified. Existing readiness-based preparing
navigation restrictions remain unchanged, as required by the readiness ownership
boundary; effective availability itself does not hide hub tiles.

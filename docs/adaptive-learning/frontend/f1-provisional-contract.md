# PROVISIONAL — F1 gallery contract and B4 requests

**NOT an approved wire contract. NOT a production implementation.** Synthetic values may only be consumed by the internal web / dev-only Expo galleries. B4 must ratify field names, authorization, response schemas and behavior before Gate B. Do not copy the local mayDecide predicate into production.

## Observed today

Read: apps/web/src/lib/api/recommendation-approvals.ts, RecommendationApprovalsCard, services/recommendation-svc/src/services/types.ts and routes/recommendations.ts, existing visibility/consumer handoffs and mobile linking.ts.

- Web client statuses: PENDING, APPROVED, AMENDED, DECLINED, APPLIED, FAILED. family_b2c / school_governed scopes. It exposes current/proposed values, summaries, confidence, safety flags, timestamps and basic decision/application actor data.
- Service already defines all twelve type identifiers in the gallery. Do **not** request “new twelve types” as if absent. Their field-specific content, policy and parent-readable projection still need a frozen B4 schema.
- Service already has expiresAt, baseProfileVersion, baseObservedStateVersion, evidence/evidenceSufficiency, requiredRecipients, appliedReceipt, engagements and an EXPIRED legal transition. These need frontend projection/normalization, not necessarily new storage or routes.
- Existing writes: approve, amend, decline, and POST /api/recommendations/:id/engagements. An engagement is not automatically proof of a reminder schedule, IEP referral, care-team note, rollback or multi-party aggregation.
- Existing client distinguishes SERVICE_UNCONFIGURED from configured read failure and recognizes already_decided / stale_recommendation conflicts. The gallery does not change those adapters.

## Required B4 contract table

All names below are proposed design concepts, not invented endpoint paths.

| Request | Required data / behavior | Why needed / acceptance |
| --- | --- | --- |
| B4-F1-01 Read envelope | suggestionId, learnerId, type, schemaVersion, fetchedAt, freshness, serverTime, correlationId, read status/reason, pagination and confirmed totals only if supplied | Distinguish loading, confirmed empty, partial, unavailable and stale; never manufacture counts. |
| B4-F1-02 Typed change | currentValue, proposedValue, human summaries per audience/locale; field path, units/allowed values, safety flags; preserve raw IDs only for correlation | Every one of twelve changes must have meaningful from → to and no raw enum as a person-facing label. |
| B4-F1-03 Evidence | evidence source IDs/types, observation/lesson dates, plain-language findings, sufficiency, confidence description, provenance/visibility and redaction | Explain why without diagnostic or learner-facing level labels; do not turn confidence into an invented statistic. Existing service evidence must be projected. |
| B4-F1-04 Policy | decisionScope, policyVersion, districtId, actor capabilities, allowed decisions, structured reason codes + localized-copy mapping, parentRequired=true, placement delegation, teacher eligibility | Prevent exposing buttons the server would refuse. Server revalidates every write. Therapist never decides; teacher never bypasses parent. |
| B4-F1-05 Parties | required parties, role, authorized actor scope, pending/approved/amended/declined/withdrawn states, decidedAt/by, aggregate approval/application eligibility | Recipients alone are not parties. Show who decided and who remains. Define veto, repeated votes, revoked access and role reassignment. |
| B4-F1-06 Lifecycle | pending/approved/applied/failed/declined/amended/deferred/expired/undone/IEP-routed mapping; base profile and observed versions; proposal revision | Service EXPIRED must reach web/mobile. Specify transitions instead of inferring from timestamps. “Not now” requires defined durable engagement/defer semantics, not relabelled decline. |
| B4-F1-07 Decision receipt | request/idempotency key, decisionId, actor/role, proposal version, confirmed status/time, audit reference, resulting profile version, pending parties, application status, authoritative effectivity | Never call sending “saved”. Only confirmed applied receipt authorizes next-lesson copy. Handle duplicate submit, timeout, stale version and already-decided conflicts without another write. |
| B4-F1-08 Undo | canUndo, until (server timestamp), reason unavailable, eligible roles, original decision/version reference, rollback constraints, restored profile version and durable undo receipt | Undo after approval must not imply arbitrary rollback after downstream changes. Expired windows hide the control. No countdown urgency or optimistic restored state. |
| B4-F1-09 Reminders | allowed reminder choices, timezone, nextReminderAt, expiresAt bound, delivery preferences, schedule/cancel capabilities, receipt, typed scheduling errors | Tomorrow/next-week are example choices only; revalidate eligibility and record schedule durably. Define suppression after decision, consent loss, expiry and duplicates. |
| B4-F1-10 IEP handoff | affectsIEP, structured reason, authorized team/process destination, handoff state, action capability, referral/team reference and acknowledgement receipt | No one-tap approval; do not treat opening a link as a created referral, meeting or IEP amendment. |
| B4-F1-11 Consent | required scope, missing/revoked/valid state, actor eligibility, safe consent-review destination, resume token/version behavior | No approval until lawful scope confirmed; no generic forbidden page masquerading as a consent action. |
| B4-F1-12 Contributions | recommend/observation type, required comment schema, authorized author/recipient scopes, durable note ID/time/audit receipt, read visibility, failure and moderation/redaction rules | A care-team note never approves the profile. Do not assume the generic engagement route supports these semantics until B4 says so. |
| B4-F1-13 Notifications | notificationId, kind new/reminder/decided_elsewhere, suggestion/learner target, unread/read state, createdAt, safe destination, actor-scoped summary, deduplication/delivery receipt | Existing #recommendations target is a learner section, not yet a unique suggestion target. No new query parameter is invented. Define login/resume and wrong-account/permission recoveries. |
| B4-F1-14 District policy write | supported options and explanations, role/capabilities, current policyVersion, step-up challenge reference, concurrency guard and server audit receipt | Reuse existing step-up mechanism at Gate B. Preview is not a saved settings form. Define effect on already-pending suggestions, not just future ones. |
| B4-F1-15 Error taxonomy | typed unavailable/unconfigured/permission/consent/offline/stale/expired/already-decided/validation/retryable/unknown-ack reason, recovery capability, correlation reference | Safe retry versus reconciliation; unavailable never becomes empty. Policy denial must be explainable before submit. |
| B4-F1-16 Privacy / localization | audience-safe summaries, locale coverage/fallback contract, evidence access scopes, notification redaction and audit retention | Keep learner-visible text free of diagnoses/levels; parent copy is plain and strengths-based. |

## Provisional fixture shape

fixtures.ts intentionally carries contract=PROVISIONAL_F1_GALLERY_ONLY, synthetic IDs, the existing twelve service type identifiers, baseProfileVersion, narrative evidence keys, parent-required policy, role-party states, nullable applied receipt, server-shaped undo eligibility/deadline and expiresAt.

The gallery UI state union includes view/transport states as well as lifecycle states; it is **not** a proposal to add LOADING, OFFLINE or SUBMITTING to the persisted recommendation status enum. Confirmation choices only swap fixtures. No request leaves either gallery, no record persists, no server time is fabricated as the current time.

## Integration gates

1. B4 approves/freeze-tests the wire projection and typed capabilities.
2. Replace fixtures only in authorized Gate B production components, using existing adapters; retire legacy mobile brain_recommendations only after an approved bridge.
3. Contract tests for party aggregation, server authority, versions, stale/duplicate decisions, consent, expiry, reminder scheduling, unknown acknowledgements, undo and IEP handoff.
4. Real auth, network, notification resume, step-up and receipt evidence. Gallery screenshots are not that evidence.

## Gate B mobile integration (today's API)

The production parent suggestion screens use the shared recommendation-approvals adapter, not gallery fixtures or family-svc brain_recommendations. Detail resolves the candidate from the learner's pending list and checks both IDs; there is no individual GET in the BFF allowlist. The service's current notification link is `/parent/learners/{learnerId}?recommendation={id}` (recommendation-notifier.ts); mobile dispatches a bounded safe ID through a query destination. This is distinct from the gallery's older section link above.

The mobile-local `ParentSuggestion` type marks optional undo, parties, expiry and policy explanation fields PROVISIONAL. They are omitted from the UI until a server projection supports them. Only a server-sent `EXPIRED` status is honored; timestamps never infer expiry. An IEP-affecting candidate has no decision controls and directs the parent to the IEP team process without claiming a referral was created. History is limited to server engagements.

Connectivity is offline only when `navigator.onLine === false` provides a real signal. Native connectivity remains unknown without an owner-approved NetInfo-class dependency; no dependency is added. Read unavailability covers both connection and service failures without claiming offline. A write with unknown acknowledgement offers an identical-decision retry and never claims success without a returned, decided server row. The service's same-actor, same-decision replay supplies the authoritative receipt.

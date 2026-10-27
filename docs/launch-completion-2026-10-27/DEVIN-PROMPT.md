# Devin frontend implementation prompt

Integrate the AIVO launch-operations backend changes from this stacked PR, on top of the dashboard and launch-backend PRs. Inspect the final combined branch before changing code. Preserve all existing server-side authorization and release holds. Implement the screens and error handling against these real contracts; do not mark missing evidence as complete or replace failures with success toasts.

## Support view

1. Parent/customer consent: call identity-svc `POST /api/impersonation/consents` with `{learnerId, affirmed:true, expiresInSeconds}` or `{subjectUserId, affirmed:true, expiresInSeconds}` (exactly one identifier). Bounds are 60–86400 seconds. The server resolves the canonical user, current guardian, age and tenant. Display `GET /api/impersonation/consents`; allow grantor revocation through `DELETE /api/impersonation/consents/:id`. Consent is a deliberate action with an expiry and visible read-only scope.
2. Operator start: existing platform BFF, `POST identity /api/impersonation/start`, body `{subject_user_id,reason,ttl_seconds,allow_writes:false}`. Use the consent response's `subjectUserId`, not a learner-record UUID. Require a fresh `user:impersonate` step-up grant in `x-step-up-token` and a stable random `Idempotency-Key` per logical start. Keep the same key/body during network retry. The server clamps session and consent expiry.
3. Keep the original platform cookie. Store the returned support bearer in component/session memory only. Do not remint it, put it in a URL or localStorage, or turn it into a normal customer cookie. The response is `{token,session:{id,subjectId,endsAt,allowWrites,consentBasis}}`.
4. Read supported customer JSON through `GET /api/support-view/{family|learning|assessment}/api/{family|learning|assessment}/...`, header `x-aivo-support-token`. The proxy binds the token's actor to the normal platform cookie and forwards it verbatim. It allows JSON reads only, with a 2 MiB response cap. Current reviewed reads are family learners list and `learners/:uuid/{detail|sessions|mastery|activity}`, plus learning `progress/:uuid`; assessment and other retrieval surfaces remain refused until explicitly reviewed. GET generation/planning routes are not read-only merely because they use GET. No arbitrary service, download, export or mutation proxy.
5. Show a persistent support banner, subject, reason, expiry countdown and stop action. Stop through the ordinary platform BFF `POST identity /api/impersonation/stop` using the original operator session and body `{session_id:session.id}`. Clear local bearer state on stop, expiry, sign-out, 401/403 or revoked grant. Show 503 as verifier/service unavailable. Never silently switch to an ordinary user token.
6. Test guardian versus stranger, expired/revoked consent, wrong operator, cross-tenant target, missing/replayed step-up, write attempts, logout on another replica, Clerk session ended/suspended identity link, and verifier outage. Backend unit tests are not deployed evidence.

## Billing adjustments

Use the platform BFF's `billing` service and the allowlisted `/api/billing/admin/...` paths:

- `GET /adjustment-policies` returns the proposed example and actual policies. No active policy means “policy approval required,” not “configured.”
- `POST /adjustment-policies` with `{version,policy}` creates a draft. Enumerated policy fields are defined in `adjustment-policy.ts`; render them as choices and explain access effects.
- `POST /adjustment-policies/:version/approve` requires a different current platform admin. Both writes require fresh `config:update` step-up. Display self-approval refusals.
- `GET /adjustments?tenantId=...` lists durable cases, including unresolved provider mappings and policy holds. `POST /adjustments/:id/reconcile` re-fetches the provider event; it also requires step-up. Never submit caller-built provider state.
- Render `pending_policy`, `needs_review`, `access_retained`, `access_revoked`, and `ignored_stale` distinctly. Do not show access retention as a refund payment, restoration, or a won-dispute guarantee. No UI action should imply money moved when only entitlement access changed.

## Privacy execution

Use platform BFF service `governance`, prefix `/api/governance/execution`:

| Method/path | Contract |
| --- | --- |
| GET `/catalog` | Server-known direct classes/exportable fields; physical coverage is not certified. |
| POST `/policies` | Immutable version plus `{classes:[{table,owner,disposition,basis,exportFields,retentionDays,anonymize?}],externalOwners:[]}`. Owner/basis/disposition/clock require explicit review; no generated legal defaults. |
| POST `/policies/:id/approve` | A different current root admin approves the exact manifest hash. |
| POST `/policies/:id/revoke` | Stop future batches using the policy. |
| POST `/jobs` | `{tenantId,subjectId,operation:'export'|'erase'|'retention',policyId}` plus stable `Idempotency-Key`. |
| GET `/jobs/:id?tenantId=...` | Durable status, checkpoint and scoped receipt. Tenant query is mandatory. |
| POST `/jobs/:id/run` | `{tenantId}`; executes one bounded batch. |
| POST `/jobs/:id/cancel` | `{tenantId}`; preserves existing erasure fences. |

All privacy writes require fresh `data:erase` step-up. This applies to each explicit run call; do not reuse a consumed proof or auto-loop a destructive request. Show planned/running/partial/blocked/cancelled/complete states and retry controls. A completed declared-scope job has `fullDsarConfirmed:false`: do not mark a full DSAR fulfilled or label the platform fully covered. Show legal-hold and cascade-review refusals as blocks requiring resolution. Do not put export bodies in analytics or browser logs; use existing private artifact/download authority rather than public URLs.

## Speech and images

Use the existing capture/turn authorization flow and server routes. Fresh STT/TTS and images now require owned serving bindings, pinned safety artifacts and workload identity. Surface 503 as unavailable and retain the established localized/deterministic fallback. Never insert a hosted API key or request a vendor model to make the UI look working. Do not claim microphone, Safari/iOS playback, slow-talk pacing, latency, image safety or accessibility acceptance until those journeys are actually measured on the named candidate/device.

## Delivery

Implement actual screens, loading/empty/blocked/error states and meaningful interaction tests. Include a manual browser/device journey checklist with exact candidate SHA and observed results. Link evidence artifacts from real producer runs; leave missing proof visibly pending. Keep implementation and evidence claims separate in the PR description.

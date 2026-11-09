# Codex to Claude API needs

## C2C-001

- Product capability: Universal tutor capability-pack adapter and readiness UI.
- Required endpoint/event/field: Publish `packages/aivo-intelligence-contracts`, V1 freeze digest, runtime validator, and the complete `TutorCapabilityPack` and readiness vocabulary exports specified by the charter.
- Contract version: Frozen V1 (unknown until bootstrap).
- Authorization: Package consumption at build time; readiness APIs tenant-scoped for learner/adult roles and platform-scoped for platform admin.
- Idempotency: Capability reads are side-effect free; deployment/kill-switch commands require caller-supplied idempotency keys.
- Expected success shape: Runtime-validated contract exports plus version/digest; API responses use the frozen success envelope.
- Expected unavailable/error states: Contract-version mismatch, `NOT_IMPLEMENTED`, `RESTRICTED`, `BLOCKED`, dependency unavailable, and authorized-but-not-entitled must be distinguishable.
- Version pins: Exact bootstrap commit SHA, contract version, schema digest, content artifact version, and model deployment binding.
- Tests Codex will run after delivery: Compile product adapter against exact exports; validate all 16 packs; unknown-field rejection; readiness-state rendering; kill-switch and rollback compatibility.

## C2C-002

- Product capability: Durable browser/mobile outbox settlement and cross-device reconciliation.
- Required endpoint/event/field: Idempotent command ingestion and `AppliedDecisionReceipt` lookup/stream keyed by tenant, learner, device, command, and authoritative revision; expose `sync_pending`, `sync_failed`, and `settled_confirmed` transitions.
- Contract version: Frozen V1.
- Authorization: Learner may write only their active session; authorized co-view/assisted actor attribution is immutable; adult/admin reads follow tenant policy.
- Idempotency: Required client command UUID; identical replay returns the original durable receipt and conflicting payload returns a conflict envelope.
- Expected success shape: Durable receipt with server timestamp, authoritative revision, actor/assistance attribution, and affected resource refs.
- Expected unavailable/error states: Offline, timeout/unknown outcome, stale profile, revoked session, conflict, forbidden actor, policy blocked, dependency unavailable.
- Version pins: API version, contract version, profile revision, observed checkpoint, content artifact, policy/model binding.
- Tests Codex will run after delivery: Disconnect-after-write, duplicate replay, reconnect/resume, device change, stale/revoked profile, actor/co-view attribution, and no premature success UI.

## C2C-003

- Product capability: Platform-admin intelligence readiness matrix without invented metrics.
- Required endpoint/event/field: Authorized read models for dataset, model, artifact, scorecard, deployment, capacity, drift, safety, fallback, content retirement, tenant-policy resolution, incident, and rollback state.
- Contract version: Frozen V1.
- Authorization: Platform-admin scope with audited tenant impersonation prohibited; tenant admins receive only policy-filtered tenant views.
- Idempotency: Reads are side-effect free; rollback and kill-switch commands require idempotency keys and reason codes.
- Expected success shape: Nullable observations with `observedAt`, source/version refs, readiness state, and explicit availability metadata.
- Expected unavailable/error states: Unknown must remain distinct from zero; stale, redacted, insufficient data, restricted, blocked, retired, service unavailable.
- Version pins: Dataset, scorecard, deployment, content artifact, policy, and API versions.
- Tests Codex will run after delivery: Null/unknown presentation, small-cell suppression, cross-role denial, stale data, outage/fallback, incident and rollback state.

## C2C-004

- Product capability: Client multimodal services without hosted/raw runtime access.
- Required endpoint/event/field: Governed local OCR/vision/ASR/TTS capability discovery and job APIs with locale certification, consent requirements, offline availability, provenance, and safety status.
- Contract version: Frozen V1.x additive contract if absent from V1.
- Authorization: Tenant/learner/session scoped; voice/camera requires recorded purpose-specific consent where policy requires it.
- Idempotency: Job submission requires client UUID; retries return the same job/receipt.
- Expected success shape: Capability status or artifact ref with locale, engine/version, device/offline classification, expiry, and accessibility alternatives.
- Expected unavailable/error states: Locale uncertified, consent required/withdrawn, offline unsupported, restricted, model unavailable, invalid media, safety blocked.
- Version pins: Engine, model deployment, locale certification, artifact, consent/policy, and contract versions.
- Tests Codex will run after delivery: Certified/uncertified locale gating, RTL language disclosure, consent withdrawal, offline fallback, no-egress, captions/transcript/audio-description parity.

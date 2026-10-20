# Next-stage N1–N6 implementation and handoff

Source: `AIVO_Next_Stage_Improvements_New_Prompts_2026-10-19(1).txt`, supplied 20 October 2026. This is new work from that pack, not the Complete Learning Experience master prompt.

## Dependency and ownership record

- Reviewed main: `04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe`.
- Integration base: PR #249, `19a43aeb04fcbf0555336760f778d543b08ef548`, combines Claude B/B2/R/R2 and Devin F/F2. Preserve its objective binding, qualified item-bank scoring, receipt attribution, adaptive teaching, progress wording and responsive components.
- Import the four existing packaging changes from PR #244, `5b94b65c2d8da5a505653f67909eb48a1cdfcf30`, as a dependency merge. Do not build another mobile alias fix.
- Product Success F1–F7 remains the correction/recall, continuity, content sufficiency, efficacy, human-case, cost and adoption owner.
- Codex owns this backend/routing change. **Devin owns this pack's frontend prompt**, including capture hooks/controls and native adapters. No new learner/adult UI or speech hook implementation is supplied here.
- No applicable AGENTS.md was found in the inspected root, service/package/docs trees or apps/web ancestors. No deployment, main merge, production erasure, live microphone or family message was performed.

| Scope | Backend boundary                                                                                        | Version and result                                                                                                | Devin integration                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| N1    | content-pack numeric evaluator, lesson-shell scorer/machine, learning route and web answer persistence  | `numeric-interpretation/v1`, `numeric/v1`, `response-validity/v1`; accepted clarification has zero credit/penalty | Preserve raw input; localize short guidance from interpretation status/reason; offer edit/another method                                    |
| N2    | family self capture policy, AI transcription, speech-eval forwarding, web middleware                    | `speech-capture/v1`; denied, unavailable, response-language-changed                                               | All SpeakPanel/TalkBar/hook/native entries consume one eligibility decision; generation ownership and late-event disposal are frontend work |
| N3    | family self day context, saved holiday/calendar settings, existing Today composer/events                | `learner-day-context/v1`, `day-workload/v1`, `web-plan-v2-civil-capacity`                                         | Render requiredToday, recommended, optional/deferred, unknowns and adult overload; save time/rest choices through existing authority        |
| N4    | generic/direct/device push, in-app mirrors, durable drain, email outbox provider seam                   | `notification-delivery/v1`; suppressed/deferred/provider_accepted/failed/unknown                                  | Existing preferences include quietHours and explicit frequency policy; display acceptance separately from reading                           |
| N5    | assessment retention/direct delete/upload fence, export claim/remint, learning subscriber               | migrations 0322–0323; completed only after confirmation                                                           | Existing governance surfaces must show retrying/review/held/partial and remint recovery                                                     |
| N6    | verified AI request context, workload JWKS verifier, existing local gate + shared registry SQL, metrics | opt-in signed capacity context and migration 0324                                                                 | Consume existing overload/recovery envelope; no invented throughput or success claim                                                        |

## N1 interpretation and evidence

The entire response is parsed. Approved digits are ASCII, Arabic-Indic, Eastern Arabic-Indic and full-width; Unicode minus and NBSP/narrow-NBSP spacing normalize explicitly. The item chooses decimal dot/comma/Arabic separator, optional grouping, fractions, percentage, exponent and enumerated unit multipliers. UI locale never selects the grammar. Default grammar is dot decimal without grouping; undeclared comma/Arabic separators request clarification. Counts are safe integers; ranges use the item's declared tolerance. Negative zero becomes zero. Non-finite, overflow/underflow and decimal mantissas exceeding 15 significant digits are unsupported rather than silently rounded. Integer representations retain safe-integer semantics.

An interpretation carries raw input, accepted grammar, normalized value/unit, reason and version. Invalid/ambiguous/unsupported input does not increment a knowledge attempt, reveal a hint or fabricate conceptual error. Valid wrong numbers retain the existing hint ladder. Fallback speech no longer uses token count, word overlap or `saidAloud` to award correctness/mastery. Participation stays unscored; qualified upstream item-bank scorers stay intact. The metadata follows persisted verdicts and both answer transports.

Use the read-only scoped `next-stage-historical-impact.sql` before any historical correction. Known script/content refs go through the existing F1 incident impact-preview/adjudication owner. Missing lineage stays uncertain. No automatic rescore or fabricated legacy scorer version is introduced.

## N2 capture contract

`GET /api/family/learner/capture-policy?sessionId=<canonical UUID>&turnId=<step id>` uses the authenticated learner-self resolver, organization flag, current purpose consent (including expiry/revocation), tenant, persisted active turn/selected voice method and approved response language. Browser permission/API support remain separate client facts. Missing canonical session/language/purpose authority fails closed; a web-local fallback session alone does not authorize a capture upload.

AI `/api/ai/transcribe` requires `session_id`, `turn_id`, `capture_generation`, explicit locale and the learner bearer. Internal speech-eval forwards the original learner bearer via `X-Aivo-Learner-Authorization` alongside its existing workload credential. The policy is checked before decoding/provider use and again before releasing transcript text. Revocation/turn/language changes discard the result. A generation is lifecycle correlation, not proof of fresh consent or a server nonce. Missing context refuses before the speech-eval upstream upload.

Middleware grants `microphone=(self)` only to canonical first-party learner stage documents, with restrictive defaults elsewhere; camera/geolocation remain denied. This is capability policy, not product consent. Actual emitted browser headers and successful supported-browser capture are **not certified** by the pure policy test.

Devin: bind every entry (SpeakPanel, TalkBar, shared recognition hook, native speech adapters and upload callers) to learner/session/turn/generation/response language. Guard/detach late result/error/end callbacks; invalidate on turn, learner, language, consent, logout, navigation/reset, interruption and unmount. Distinguish finish from cancel, prevent overlapping starts, preserve typed text and allow transcript review. T05 and the browser/native parts of T04/T06 remain frontend/device holds.

## N3 day contract

The family read model consumes saved holiday available minutes/rest/offline days, authorized active teacher assignments and canonical completed lesson durations. A complete canonical assignment-version ledger removes only that AIVO assignment; unrelated practice never claims school completion. The web composer also consumes its existing resume/review/practice sources. Required work carries the original assignment ID/version/deadline; future deadlines remain school obligations but are not automatically requiredToday. Source coverage is these AIVO owners, not a claim that every external school/LMS activity is known.

Known completed activity consumes capacity. Equivalent IDs deduplicate conservatively; unidentified cross-store mirrors and unknown/truncated accounting remain partial. Required work is considered first; an oversized obligation remains visible and produces adult reprioritization, while smaller eligible work can fit. Rest/offline means no recommendation; unknown capacity/duration is explicit rather than an invented estimate. Existing review storage remains the backlog owner; query/card limits and a lower-bound pending count avoid constructing unlimited catch-up demands. `optionalItems` are possible choices without a claimed time fit.

An authorized saved family zone wins, then user preference. Missing/invalid zones use a labelled provisional UTC source and partial state. Civil-day windows search real instants (including 23/25-hour DST days). The existing plan event ledger pins a started day/zone until its original midnight; a new preference takes effect next day, preserving accepted choices. Not-today interest pauses now use saved calendar civil midnight. School deadlines retain their owner's instants; notification quiet windows use the recipient's own zone.

Persisted Today view, timezone-change UX, short-session/adult controls and whole connected-school coverage require integration review with Devin and the existing calendar/classroom owners; local allocator tests alone do not close T07–T09.

## N4 dispatch policy and recovery

All push entry routes now reach the same durable decision and provider seam. Latest preferences, category, quiet hours, frequency, expiry, canonical task/notice relevance and current devices are read at dispatch. Learning reminders need a task/notice reference; completed/read/expired work suppresses delivery. Producer urgency cannot bypass policy. An in-app record persists independently of push suppression. Related queued tutor updates coalesce; their in-app records remain separate.

Proposed bounded push policy: at most 12 attempts per recipient/local day, at least 15 minutes apart; saved preferences may be stricter. Missing recipient timezone suppresses. Quiet windows crossing midnight/DST defer to a permitted instant or expire. A provider attempt is persisted before I/O; interrupted/ambiguous push outcomes become unknown and are not blindly replayed. Provider acceptance never means read. Seven-day transport receipt cleanup is separate from the learning-task owner. Payloads contain generic lock-screen copy and validated existing destinations; no bearer link or raw message body is persisted in transport rows.

The existing email outbox still owns retry scheduling. Its final provider seam rereads email/category/marketing preferences, recipient calendar, relevance and frequency. Daily digest preference currently imposes a one-per-day cap: **it is not a newly assembled multi-message digest**. Suppressed email rows become superseded with a policy reason; deferred rows return to pending with next_retry_at. Only fixed, server-rendered verify_email/password_reset/mfa_code templates qualify for an authentication exemption. A raw tag/urgent flag cannot grant it. Production cannot bypass the durable seam with EMAIL_OUTBOX_DISABLED. The generic SMS route has no verified recipient-phone binding in the current identity model; it suppresses with recipient_channel_binding_unavailable until that binding exists. No real family messages were sent.

These are reviewable policy defaults, not measured engagement outcomes. Preference changes after an external provider call starts cannot recall an already accepted message.

## N5 lifecycle and recovery

0322 adds durable attempt/error/next-retry/review state to the existing source document row. Storage errors retain locator and metadata; only confirmed delete/already-absent completes. Holds/review/non-due tasks are filtered before batch limits. Failed/unconfirmed uploads are retried; interrupted upload_pending rows are recoverable after one hour. Upload commits the locator before external I/O, then rechecks the existing subject fence under the learner write barrier. Internal erasure raises permanent canonical-alias fences and drains prior writes before inventory. Direct delete shares this durable path and returns 202 retrying or 409 held/review. Legacy deleted tombstones are marked review, not retroactively certified.

Export download atomically claims current hash/generation, ready state, expiry, consumption and subject fence before reading bytes. A read failure consumes the token and returns EXPORT_REMINT_REQUIRED; an authorized adult remints through the existing export-link action. A stale remint cannot overwrite a rotated generation. Recheck the claim/fence after storage read. Sensitive replies carry private/no-store, no-referrer and nosniff. Already-started delivery cannot be retrieved. Actual Fastify matched/error/404 log hooks use route templates; query-bearing bearer strings also redact. Live ingress/CDN/WAF/log-export verification remains an operational hold.

The learning subscriber resolves tenant-scoped canonical learner/user aliases, uses child-before-parent ordering and one database transaction, and exports explicit allowlists. It covers tutor plans/outcomes/claims/receipts, adaptive records, entry checks/CBM, lesson content/events, assignment ledger and explicit learning records. Scratch work/derived files remain a blocking owner review until their write/fence and physical disposition contract is qualified; their locators are preserved. Existing shared explainer assets remain shared.

`packages/db/src/learner-lifecycle-inventory.ts` records 286 current learner-keyed classes. Implemented learning/document owners are explicit; **review_required is a blocking classification, not coverage**. A populated unclassified class refuses this subscriber before it can confirm export/erasure. Existing coordinator receipts therefore remain partial/retryable. The schema check flags new learner keys; a separate FK check covers owned session/outcome children. JSON-only identities, alternate stores and unclassified owners still require owner review; do not advertise global lifecycle completion merely because tests pass. A missing database or unresolved subject alias cannot return an empty successful receipt.

## N6 capacity policy and qualification

Existing edge limits are per IP. Existing gateway body/shape limits, local queue/rate/concurrency/breaker controls and workload verification remain; they are process/workload bounds. Existing database replay and kill-switch owners remain. The new registry queue is the declared shared pool/tenant/class bound, independent of replica count. It does not replace runtime/GPU resource limits or the cost owner.

Default: AIVO_SHARED_CAPACITY=off. When enabled, AI middleware derives request-local tenant from the existing verified identity JWT (internal callers forward the learner credential); asserted body/header tenant alone cannot sign context. Verified learner traffic is interactive, other verified roles background; shadow invoke is always background. The assertion binds workload subject, exact model/body digest, expiry (30 seconds), class and an HMAC tenant pseudonym. The gateway uses the existing issuer/JWKS/revocation/invoke-grant mechanism. Raw learner/tenant identifiers are not metric labels.

Required configuration: AIVO_CAPACITY_CONTEXT_ISSUER, AIVO_CAPACITY_CONTEXT_KID, AIVO_CAPACITY_CONTEXT_KEY_FILE, AIVO_CAPACITY_TENANT_KEY_FILE (stable >=32-byte pseudonym key), AIVO_CAPACITY_POOL_ID, AIVO_CAPACITY_RUNTIME_HARD_LIMIT_SECONDS, and AIVO_SHARED_CAPACITY_POLICY JSON containing pool_slots, tenant_slots, background_slots, max_queued, tenant_queued, lease_seconds. Explicit policy ceilings reserve capacity from any one tenant/background cohort. The hard runtime bound must cover the gateway deadline; lease duration covers that declared bound plus 30 seconds. All replicas serving the same physical pool must use the same pool ID/key/policy. Rotate assertion keys through existing JWKS; rotate the tenant pseudonym key only after draining the entire pool. Policy drift on an existing pool refuses; do not introduce a second pool ID to bypass an active ceiling.

SQL admission serializes pool decisions, bounds both queues, considers least-recently-served eligible tenants then FIFO, and expires queued deadlines/active leases. Shared outage/context failure refuses with Retry-After; there is no local-only relaxation. Existing hosted recovery remains outside this pool. Registry waits use the existing bounded database budget. Cancellation before runtime cleans up late SQL admission. After an unconfirmed runtime call, the local slot releases and the shared lease remains through its declared horizon; HTTP cancellation alone cannot certify GPU stop. Runtime hard bounds/cancel acknowledgements must be qualified before enabling this feature.

/metrics adds bounded class/state probes, queue-wait histogram, shared counts, oldest wait, active tenant count/peak occupancy and observation timestamp. Shared SQL gauges are repeated observations across replicas: use max by class, not sum; reject stale observation timestamps. Histogram p50/p95/p99 describe observed gateway waits, not learning efficacy or unmeasured GPU cancellation lag.

Qualification HOLD: several synthetic class starts, mixed text/voice and noisy background traffic, multiple real gateway processes, controllable inference backend, measured tail latency/fairness/overload and runtime cancellation lag. Agree resource-specific budgets before running; no passing numbers are invented. Disable shared admission and drain before rolling back 0324; preserve pending document deletion locators and export destructive transport data before rolling back 0322/0323. Rollback does not undo physical deletion, retrieve delivered bytes or rescore history.

## Verification record

Local checks used pinned source from PR #249 plus these changes, synthetic records and controlled storage/provider seams. The workspace was a materialized source snapshot, not a complete installed monorepo. No full-repository build/test, native PostgreSQL server or deployment ran locally. PGlite ran actual PostgreSQL SQL in one local engine with the relevant FK closure; it is not native or multi-process qualification.

- Vitest: numeric interpretation, fallback scorer/state machine, existing score suite, civil-day allocation/DST, lifecycle schema classification and pure speech policy.
- Node suites: actual Fastify log hooks/metrics and dispatch provider spies; database suites cover canonical capture/day context, durable storage deletion/fence recovery, atomic export store claims, tutor FK lifecycle/rollback/classification holds and shared capacity SQL ceilings/drift.
- Python unittest: upload consent/language refusals; real RSA signing checked by the gateway verifier; concurrent verified request context; capacity context/policy, state outage, cancellation cleanup and conservative runtime lease hold/telemetry.
- Scoped strict TypeScript checks pass for interpretation/scoring/state, civil-day/calendar helpers, dispatch policy, learning lifecycle and export claim modules. Broad service/frontend typechecks remain CI work.
- Isolated 0322–0324 upgrade/rollback/upgrade column-shape and aggregate-query syntax smoke passed in PGlite; this is not complete-journal/native rollback certification.
- Native PostgreSQL CI workflow is added for dispatch, shared SQL and **two separate export-claim client processes**. Existing family/assessment/learning strict DB-certification manifests include the new suites. Native process test and operational T18 have not been locally executed.

T01–T03 have isolated scorer/interpreter evidence. T04/T06 have backend policy evidence; browser/device and T05 remain Devin holds. T07–T09 have allocator/canonical-data/DST evidence, with persisted UI/day transition integration pending. T10–T12 have no-send provider-spy evidence, not live provider delivery. T13–T15 have local SQL/FK/storage-injection evidence; native multi-process and full data-owner closure remain holds. T16–T17 have signed-context/controller/SQL evidence; T18 is unqualified. This record deliberately does not certify overall launch readiness.

### Recorded local commands and outcomes

The following focused runs passed: **29 Vitest cases**, **14 Node policy/ASR/log cases**, **11 database cases** (PGlite), and **11 Python unittest cases**. The corrected notification seam was rerun: its 3 pure-policy and 2 database/provider-spy cases pass. Scoped strict TypeScript and isolated migration smoke also pass. No skip is counted as a pass.

CI/native commands committed with the change include:

```sh
pnpm --filter @aivo/db run build:if-stale
pnpm --filter @aivo/db run db:migrate
node scripts/ci/db-certification.mjs run --service family-svc --out db-certification
node scripts/ci/db-certification.mjs run --service assessment-svc --out db-certification
node scripts/ci/db-certification.mjs run --service learning-svc --out db-certification
pnpm --filter @aivo/comms-svc exec tsx --test tests/n4-push-dispatch.test.ts tests/n5-access-log.test.ts ../model-serving-svc/tests/shared-capacity-db.test.ts ../data-governance-svc/src/__tests__/n5-download-claim.test.ts ../data-governance-svc/src/__tests__/n5-download-process.test.ts
PYTHONPATH=services/ai-svc/src:services/model-serving-svc/src python -m unittest discover -s services/ai-svc/tests -p test_capacity_signing.py
PYTHONPATH=services/ai-svc/src python -m unittest discover -s services/ai-svc/tests -p test_capture_upload_policy.py
PYTHONPATH=services/model-serving-svc/src python -m unittest discover -s services/model-serving-svc/tests -p 'test_*capacity*.py'
```

These are reproducible native/installed-repository commands, not a claim they ran in this partial workspace. Local execution used the matching source files with a scratch dependency/alias harness and controlled provider/database seams.

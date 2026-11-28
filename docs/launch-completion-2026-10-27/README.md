---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Launch operations implementation

Built on backend branch `codex/launch-backend-a0b6361`, commit `b560307b21807af61e483a09b5d1645dd1b503ef`. This is a stacked backend change; it does not merge the preceding PRs, deploy a release, issue refunds, erase customer records, approve model rights, or certify launch.

| Requested area | Implemented here | Remaining launch requirement |
| --- | --- | --- |
| Model/content qualification | Content-certification workflow now requires the owned gateway, an explicit owned model allowlist/default, and workload identity. Live assessment evaluation no longer treats a hosted API key as the prerequisite. Existing measured gates, scorecard verification, image pins and model approval authorities remain authoritative. | Run real qualification and content evaluation against approved candidate artifacts; satisfy actual failing gates and independent reviews. No new model scorecard or supported-scope approval is asserted. |
| Privacy operations | Independently reviewed manifests; credential-safe export projections; idempotent plans; bounded keyset batches; leases, checkpoints and retry; legal holds rechecked between batches; dependency/cascade checks; database write fences; export-byte purge; authenticated owner receipts; revoke/cancel controls. Catalog includes direct learner/user/child/subject keys and canonical identity roots. | Full DSAR coverage still requires reviewed ownership/dispositions for every populated class and JSON/object stores, including communications, engagement, research and reports. Receipts explicitly carry `fullDsarConfirmed:false`; scoped job completion cannot close a full DSAR. |
| Refund/dispute policy | Versioned policies proposed and approved by different current platform admins; mandatory bound step-up; durable adjustment cases; fresh Stripe readback; full/partial/historical classification; dispute review/loss/win handling; idempotent scoped plan-access revocation. Winning a dispute never silently restores access. | Product/finance must approve the actual policy. No policy is activated by this migration. Actual money movement and dispute submission remain provider/operator actions. Focus add-ons retain their existing refund behavior, with a new guard against zero/partial refunds. |
| Deployed integration/device evidence | New mandatory PostgreSQL and owned-media contract CI lane; existing candidate-bound runtime, physical Focus, launch ledger and production certificate workflows are documented in the runbook. | Execute real deployed integration journeys and physical-device checks on the final merged candidate. Unit fixtures and local PostgreSQL results cannot supply these receipts. |
| Production support view | PostgreSQL session authority, explicit expiring guardian/adult consent, per-read revocation/role/tenant/session checks, legacy and live Clerk session verification, mandatory request audit, read-only allowlist, separate platform support-view proxy. | Deploy migration/services, enable real step-up, configure internal verification and owned service URLs, then run operator/logout/consent-revocation journeys. No live production session was opened here. |
| Fresh speech/images | Owned ASR/TTS/image client plus offline local-bundle worker, pinned manifest/file hashes, bounded requests, serialized admission/deadlines, verified gateway/runtime identity, mandatory child-safety protocol, accounting receipts, pitch-preserving slow talk. New reserved `aivo-image` contract ID. | Supply rights-reviewed model/voice bundles, real safety evaluator, measured quality/latency/device results, approved serving bindings and immutable deployment images. Model weights and actual inference were not available in this environment. |

## Operation boundaries

Migration `0353_launch_completion_operations` adds the durable stores and database fences. Apply it before deploying the new consumers. Controlled rollback requires the registered table/column exports; removing fences reopens subject writes and must follow the repository rollback procedure. Test down/up only on disposable databases.

Support sessions are always read-only in the durable implementation. Start requires `user:impersonate` step-up, an `Idempotency-Key`, a live actor login and active consent. The original platform cookie remains unchanged. The browser holds the returned short-lived support bearer in memory and presents it only to the dedicated proxy. Services revalidate the ledger on each read; verifier/audit outages deny access. Tenant disablement, revocation, logout, role changes and consent relationship changes stop subsequent reads. Clerk sessions require the configured issuer-bound active identity link and live Clerk status; outage is a refusal, never a cached authorization.

Privacy policy bodies specify table owner, reviewed basis, disposition, export fields and retention clock. There is no default retention/legal decision. Destructive jobs require an approved manifest and current root operator. Run executes at most one 200-row class batch or one external-owner dispatch. A later legal hold blocks the next destructive batch. Cancellation preserves erasure fences. Full-scope erasure/export refuses populated unclassified direct classes. Retained audit chains cannot be directly purged/anonymized by this executor; their owner controls redaction. Object deletion failure, owner failure, unknown dependencies and unexpired cascading children prevent confirmation.

The media worker loads only mounted offline files from its pinned manifest, never downloads checkpoints, refuses unlisted/symlinked/tampered files, and does not report ready before loading. The generator's NSFW flag is insufficient: image pixels and speech/image prompt text require an independently approved `aivo-safety` result with all child-media checks and the exact content digest. Missing models or safety evidence return unavailable. Local transport fixtures prove contracts, not model quality.

See [DEVIN-PROMPT.md](DEVIN-PROMPT.md), [EVIDENCE-RUNBOOK.md](EVIDENCE-RUNBOOK.md), and [VALIDATION.md](VALIDATION.md).

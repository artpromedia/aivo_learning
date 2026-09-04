# State matrix
Shared vocabulary (both modes; server-computed, client renders):
IDLE · COLLECTING_CONTEXT · SOURCE_UPLOADING · SOURCE_EXTRACTING · SOURCE_PARSING · NEEDS_INPUT · TOOL_RUNNING · PROPOSAL_READY · VALIDATING · VALIDATION_BLOCKED · READY_FOR_REVIEW · APPLYING_DRAFT_CHANGE · DRAFT_CHANGE_APPLIED · READY_FOR_APPROVAL · APPROVED · ACTIVE · PAUSED · COMPLETED · FEATURE_DISABLED · MODEL_UNAVAILABLE · SERVICE_UNAVAILABLE · PARTIAL_FAILURE · PERMISSION_DENIED · SESSION_EXPIRED · STALE_SOURCE · OFFLINE_WITH_CACHED_DATA · OFFLINE_WITH_QUEUED_CHANGE

| State | Teacher rendering | Parent rendering |
|---|---|---|
| SOURCE_* | pipeline card steps (Stage 1), aria-live narration | n/a |
| NEEDS_INPUT | AssistantQuestionCards (Stage 2–3) | availability form gaps |
| PROPOSAL_READY | draft workbench, ✦ chips | plan views, ✦ "not approved yet" |
| VALIDATION_BLOCKED | red standards blockers, publish disabled reason | workload/conflict block on Apply |
| APPLYING/APPLIED | inline diff spinner → PersistedReceipt | same (plan version receipt) |
| READY_FOR_APPROVAL | Stage 8 summary → PublishSheet | Stage 6 → "Approve plan" |
| ACTIVE/PAUSED/COMPLETED | published version states (existing) | Stage 7 chip + pause/resume/replan |
| FEATURE_DISABLED | labeled disabled page (flag pattern) | card hidden, hub unchanged |
| MODEL_UNAVAILABLE | amber banner + manual editor fully usable | banner + buttons still work |
| SERVICE_UNAVAILABLE / PARTIAL_FAILURE | ErrorState w/ retry + last-good timestamp, never zeros | same |
| PERMISSION_DENIED | server message verbatim (403) | same |
| SESSION_EXPIRED | local restore + re-auth | same |
| STALE_SOURCE | "source changed since parse" banner + re-parse | "calendar re-verified" prompt |
| OFFLINE_* | read-only cached draft | cached today + queued-writes chip (outbox) |

Every assistant action renders exactly one of: read-only info · proposed change · persisted draft change · approval-required change · typed refusal · retryable failure. Never optimistic success before a persistence receipt.

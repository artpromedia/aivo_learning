# Intelligence workspace

Gate P2 · Design for review · Base `05f14d466326d62e0383aab9560ea9437d6628f5`

## Decision and scope

Keep one Intelligence entry under AI and models. The overview at `/platform/intel` opens the pipeline. A stage name opens its existing console and preserves the source context. The diagram presents work in operational order. It does not measure conversion. One connector can produce many runs, and an alert can refer to an earlier stage. No operator should infer a loss of records by comparing adjacent counts.

The offline design offers **B7 sample** and **Current coverage**. The former shows labelled examples of the proposed summary and selected records. The latter describes what the repository can supply. It makes no production call. In the console, when B7 is absent, keep authorised detail readers usable and label unavailable summary cells `not_configured`. Never count a page of records as the whole queue.

The selected stage has a black panel with a single finding. The diagram connects that record to three fields from the same row. It uses no weighted lines. The table below provides the same fields and peer records. The stage name, focus ring and underline identify selection. Only stage names are interactive. Display each count as plain text until its total can be reproduced by a list with the identical scope, predicate and coverage.

## Reads and dependencies

The proposed B7 contract is `PipelineResponse` from `GET /api/admin-svc/platform/intel/pipeline`. Keep each stage’s source, read time, source time, missing sources and reason. The sample has one shared timestamp. If times differ, display each one separately. Worst operational risk and read state are independent. A failed read leaves both count and worst risk unknown. A genuine empty response may show zero and no risk. A partial result cannot imply an all-clear.

The existing detail contracts use `OverviewSourceResult<T>`. The table abbreviates identity-svc’s `/api/platform/curriculum-sync` as **I** and model-serving-svc’s `/api/model-serving/model-program` as **M**. All reads go through the registered platform service reader. The methods below are GET.

| Stage and existing route suffix under `/platform/intel` | Detail source and contract | Operator decision and limit |
|---|---|---|
| Sources · `/sources` | I `/connectors` → `IntelSourceRow[]`. M `/source-cards` → `IntelSourceCardRow[]`. | Distinguish connector verification, instructional rights and training rights. A source card has separate evidence and authority. |
| Sync · `/sync` | I `/runs?limit=200` → `IntelSyncRun[]`, plus connectors for display names. | Show check, fetch, parse, normalise and diff. Mark stages beyond the first failure as not run. Distinguish retry from dead-letter requeue. |
| Review · `/review`, `/review/[diffId]` | I `/review-queue` → `IntelReviewCandidate[]`. I `/diffs/{id}` → `IntelDiffRow` and `/diffs/{id}/document` supply the comparison. Source cards have their own queue. | Review the actual revision. Missing comparisons prevent a decision. Rejecting requires a written note. Keep acceptance, approval, publication and rollback distinct. |
| Licences · `/licenses` | I `/license-review?horizonDays=30` → current and attention sets of `IntelLicenseRow`. M `/source-cards` is independent. | Inspect effective dates, rights holder, instruction and training. Never convert an expiring right into permission to train. Keep an unreadable source separate. |
| Datasets · `/datasets` | M `/manifests` → `IntelDatasetRow[]`. M `/dataset-releases` → `DatasetReleasesView`. | Inspect the grant chain, blocked reasons and approvals. A manifest approval cannot by itself prove an active dataset release. |
| Campaigns · `/campaigns`, `/campaigns/[campaignId]` | M `/status/campaigns?limit=100` → `IntelCampaignRow[]`. M `/status/campaigns/{id}` → `CampaignDetailRow`. | Inspect prerequisites, environment, budget, lease, heartbeat, measured progress, checkpoint identity and readiness. Missing progress stays unknown. Qualification requires a separate decision after completion. |
| Evals · `/evals` | M `/status/base-models` → `IntelBaseModelRow[]` and `/status/candidates?limit=100` → `IntelCandidateRow[]`. The legacy `EvalRegistryView` needs an adapter for B10i’s narrower `EvaluationResponse`. | Keep base evaluation, candidate evidence and qualification distinct. Never substitute a synthetic result for measured evidence. Show the missing registry independently. B10i covers suites, holdouts and contamination checks only. Omit benchmark admission pending an owner projection. |
| Deployments · `/deployments` | M `/status/deployments?limit=200` → `IntelDeploymentRow[]`. | Show stage, active status, serve-time verdict, signed ceiling, resolved rollback target and blockers. A live binding can be refused. Null verdict means unknown. |
| Policy · `/policy` | `notServed<never>` produces `ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED`. B10b would supply the read. | Explain the proposed planner and ranker versions, modes, observation times and decisions. Withhold values, editing and rollout actions. |
| Alerts · `/alerts` | `deriveIntelAlerts` combines I `/stale`, `/license-review` and `/runs` into `IntelAlert[]`. Separate admin-svc `/api/admin-svc/audit-log` requires its own permission. | A condition clears when its underlying source recovers. Missing dependencies suppress the combined total. Use the existing cause owner. There is no acknowledgement button. |
| Adaptive health · `/adaptive-health` | `PlanRetentionHealthPlane[]` returns `WEB_LOCAL_PLANE_NOT_EXPORTED`. B10c would supply independent aggregates. | Show distinct plans created and retention checks scheduled as separate aggregates only if approved. Neither measures completion. Show no rate, count or learner content. No control-plane import or database access from the customer app. |
| Capabilities · `/capabilities` | Model-serving `/api/model-serving/capability-registry` → `CapabilityRow[]`. | Coverage is limited to model family members and aliases. Require evidence reference and verification time for live. Show an unverified live claim as not run. Show the declared fallback and owner when available. |

## Access and safety

Use `requireConsole` with the existing stage key, or `intel-overview` for the two adjacent tabs. Intersect the family, effective permission bag, assignment and owner’s checks before fetching each source. Never use a service credential to expand human access. Keep the reference-only `/platform/intel/state-gallery` out of production navigation.

| Family | Effective design |
|---|---|
| Super Admin | Show only actions admitted by the relevant console, capability, service and resource state. A role label alone cannot authorise a transition. |
| Security | The UI matrix marks Licences and Alerts as manage. The identity source gate still requires wildcard authority. Omit unavailable actions and withhold those source values. Model source-card decisions require independent capability and reviewer checks. |
| DevOps and Engineering | Read-only where permitted. Name the use of manage access in prose. Show no mutating markup. Restricted curriculum sources remain restricted even if the stage itself is visible. |
| Finance, Sales, Marketing, Support and Customer Care | Omit Intelligence from rail, search results, palette and response props. Reject direct navigation without returning protected records. |

Do not assign powers to the four design personas without server roles. Remove the legacy locked-action pattern from the proposed slice. A forbidden action has no button, tooltip, keyboard shortcut or preloaded intent. The production server must withhold the corresponding payload. A permission change clears sensitive context and forces a fresh read.

For J11, use existing identity authorisation for review and publication, including `content:manage` and the second-approval rule. Require `compliance:read` in addition to the source capability for the licence list. Source-card decisions use `model_program.source_card.decide` or `model_program.source_card.revoke`. The corresponding approve or revoke capability requires fresh `config:update` verification and human delegation. Apply the same operation-specific decision to campaign qualification and rejection. Preserve the reason and target through re-verification. Show the server receipt with actor, acting-for identity if present, operation ID, result, delivery and audit. Failed audit delivery requires an attention block.

Production promotion, deployment rollback and the kill switch are **service-owner operations** on this revision. A console-side capability label does not create an authorised service endpoint. Transfer the binding identity, reason and incident reference to the existing release process. Keep the journey open until an authorised read confirms the outcome. A service token cannot be offered to the browser. The tutor shutdown flow has a different target and cannot substitute for this operation.

## Corrections for the slice

- **Path alignment.** The server reader concatenates its base and path. Source cards, manifests and dataset releases omit the service prefix while the status readers include it. Align each existing adapter with its mounted route and test exactly one prefix using the configured base. Preserve failures as failures.
- **Unavailable versus absent.** Policy and Adaptive health currently return `unavailable` for a known missing feed. The new presentation should map only these known gaps to `not_configured`, preserving their reason codes. Keep genuine outages and refusals distinct. Do not silently convert a missing audit result to an empty array.
- **Capability evidence.** The current adapter checks presence of a reference and timestamp. This is not cryptographic signature verification. The model-serving owner checks runtime identity against the declared binding. Do not label the UI proof as independently signature-verified.
- **Responsive and keyboard checks.** Keyboard focus follows the displayed stages, followed by the summary table and selected evidence. Enter or Space selects a stage. Return focus to the selected stage after a refresh. At narrow widths the same controls wrap, tables become labelled records and the diagram changes to a field list. Localise all strings in the ten catalogues, use logical spacing and isolate machine identifiers for Arabic.
- **Release evidence.** Exercise all nine families, explicit empty grants, owner refusals, an expired proof, a failed audit write, stale evidence, over-cap pages, a partial Alerts feed, a missing source timestamp, an unverified live claim, unavailable service-only controls and the two absent aggregate feeds. No review mock-up establishes service readiness.

## Repository evidence

Paths below are relative to `apps/platform-admin/src` unless they begin with `services/` or `packages/`.

| Decision | Evidence checked |
|---|---|
| Family, stage and capability visibility | `lib/rbac/roles.ts:103–123,151–177,300–301,417–431`, `lib/rbac/intel.ts:50–110`, `services/identity-svc/src/routes/platform-curriculum-sources.ts:68–86` |
| Stage reads, capped pages and input honesty | `lib/platform-api/intel.ts:107–175,220–323,358–386,450–525,545–665,685–765`, `lib/platform-api/intel-shared.ts:1–61`, `lib/platform-api/operator-status.ts:38–45`, `app/platform/intel/alerts/page.tsx:22–36` |
| Adapter alignment | `lib/platform-api/server.ts:131–155`, `lib/platform-api/service-registry.ts:40–50`, `app/platform/intel/datasets/release-families-read.ts:15`, `app/platform/intel/evals/registry-read.ts:13`, `services/model-serving-svc/src/model_serving_svc/main.py:69–88` and sibling `routes/model_program.py:775`, `routes/source_cards.py:448`, `routes/dataset_releases.py:545` |
| Verification and honest gaps | `lib/adaptive-intel/readers.ts:21–95`, `lib/adaptive-intel/capability-shared.ts:54–111`, `app/platform/intel/policy/page.tsx:10–24`, `services/model-serving-svc/src/model_serving_svc/routes/readiness.py:312–321,413–531` |
| Operation boundaries | `lib/platform-api/model-program-operations.ts:68–119`, `app/platform/intel/deployments/page.tsx:11–21`, `services/identity-svc/src/routes/platform-curriculum-sync.ts:519–594,690–701,782–865,967–976,1044–1048`, `packages/security/src/platform.ts:190–210` |

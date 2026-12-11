/**
 * @aivo/admin-contracts — the contracts the two admin surfaces implement.
 *
 * apps/platform-admin (the internal control plane) and apps/web `/admin/*`
 * (the customer enterprise console) are separate apps on separate hosts with
 * separate sessions — that separation is sacred (admin design, ground rule 1).
 * What they SHARE is meaning: what a grid query is, what an export policy
 * permits, what a receipt records, how a compliance score is computed. Those
 * live here, typed once, so the two implementations can differ in density and
 * chrome but never in semantics.
 */
export * from "./grid.js";
export * from "./scope.js";
export * from "./export-policy.js";
export * from "./receipt.js";
export * from "./operation.js";
export * from "./compliance.js";
export * from "./org.js";
export * from "./dashboard.js";
export * from "./provenance.js";
export * from "./chart-geometry.js";
export * from "./transport.js";
export * from "./district-overview-contract.js";
export * from "./activity-presentation.js";
export * from "./sped-definitions.js";
export * from "./incidents.js";
export * from "./metric-format.js";
export * from "./chart-series.js";
export * from "./record-links.js";
export * from "./pad-deposit.js";
export * from "./seat-utilization.js";
export * from "./staff-workspace.js";
export * from "./staff-route-manifest.js";
export * from "./staff-marketing.js";
export * from "./staff-config-change.js";

// Platform administration wire contracts. Eligibility is enforced by the service.
export * from "./platform-badges.js";
export * from "./platform-evaluation.js";
export * from "./platform-notifications.js";
export {
  platformProofHeadersSchema,
  platformOperationEvidenceSchema,
  platformMutationOutcomeSchema,
  platformMutationOutcomeFor,
  platformNoQuerySchema,
  type PlatformProofHeaders,
  type PlatformOperationEvidence,
  type PlatformMutationOutcome,
  type PlatformNoQuery,
} from "./platform-operation.js";
export * from "./platform-pilot.js";
export * from "./platform-pipeline.js";
export * from "./platform-policy.js";
export * from "./platform-records.js";
export * from "./platform-recovery.js";
export * from "./platform-rollout.js";
export {
  platformSearchKindSchema,
  type PlatformSearchKind,
  platformSearchBodySchema,
  platformSearchResultSchema,
  type PlatformSearchBody,
  type PlatformSearchResult,
  platformSearchResultFor,
} from "./platform-search.js";
export { platformSourceStateSchema, type PlatformSource, platformEnvelope } from "./platform-source.js";
export * from "./platform-support-view.js";
export * from "./platform-workspace.js";

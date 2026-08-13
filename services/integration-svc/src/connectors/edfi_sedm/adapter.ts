/**
 * Ed-Fi SEDM 6.1 EXPORT adapter orchestration — ties the source client
 * (iep-svc HTTP reads), the mapper (canonical JSON → Ed-Fi documents), the
 * capability ladder, and the exchange receipt together, per the
 * Interoperability Plan's constraints:
 *   - feature-gated (`edfiSedm61`, default off) — see `feature-gate.ts`;
 *   - never reads `sped_*` tables directly — every read is HTTP via
 *     `source-client.ts`;
 *   - unmapped fields preserved, never dropped (`mapper.ts` passthrough);
 *   - mapping version + adapter identity stamped on every receipt
 *     (`receipt.ts`);
 *   - IDEA events / service deliveries are read the same way every other
 *     surface is — `sourceClient.getIdeaEvents` /
 *     `sourceClient.getServiceDeliveries` against iep-svc's real
 *     `listIepLearnerIdeaEvents` / `listIepLearnerServiceDeliveries` routes
 *     (both learner-scoped, independent of whether the plan has an active
 *     version) — a read failure on either is a `source_read_error` finding,
 *     never a thrown exception, exactly like the plan/version reads below.
 */
import { isFeatureEnabled } from "../../lib/feature-gate.js";
import { resolveEdFiSedmCapabilities, type EdFiSedmCapabilityState } from "./capabilities.js";
import {
  mapStudentIdeaEvent,
  mapStudentIndividualEducationPlan,
  mapStudentIndividualEducationPlanGoal,
  mapStudentSpecialEducationProgramAssociation,
  mapStudentSpecialEducationServiceDelivery,
  mapStudentSpecialEducationServicePrescription,
} from "./mapper.js";
import {
  InMemoryEdFiSedmCheckpointStore,
  recordEdFiSedmReceipt,
  type EdFiSedmCheckpointStore,
  type EdFiSedmReceipt,
  type EdFiSedmReceiptDb,
} from "./receipt.js";
import {
  ADAPTER_IDENTITY,
  EDFI_DATA_STANDARD_VERSION,
  MAPPING_VERSION,
  type EdFiMappingFinding,
  type EdFiSedmAnyDocument,
} from "./types.js";
import type { EdFiSedmSourceClient } from "./source-client.js";

export interface EdFiSedmExportTarget {
  learnerId: string;
  planId: string;
}

export interface RunEdFiSedmExportInput {
  tenantId: string;
  targets: EdFiSedmExportTarget[];
  sourceClient: EdFiSedmSourceClient;
  runId?: string;
  checkpoint?: EdFiSedmCheckpointStore;
  /** Injected so unit tests never need a real database. Omit to skip persistence. */
  receiptDb?: EdFiSedmReceiptDb;
  triggeredBy?: string;
}

export interface EdFiSedmLearnerExportResult {
  learnerId: string;
  planId: string;
  status: "exported" | "skipped_checkpointed" | "error";
  documents: EdFiSedmAnyDocument[];
  findings: EdFiMappingFinding[];
  receipt?: EdFiSedmReceipt;
}

export interface RunEdFiSedmExportResult {
  status: "completed" | "feature_disabled";
  adapterIdentity: typeof ADAPTER_IDENTITY;
  mappingVersion: typeof MAPPING_VERSION;
  dataStandardVersion: typeof EDFI_DATA_STANDARD_VERSION;
  capabilities: EdFiSedmCapabilityState[];
  results: EdFiSedmLearnerExportResult[];
  /** Every finding across every learner in this run — never dropped, always surfaced. */
  findings: EdFiMappingFinding[];
}

/**
 * Findings for any surface with no iep-svc source route — reported once per
 * run. Empty today: all five surfaces are sourced (see `capabilities.ts`).
 * Kept so a future surface that genuinely has no route yet is reported the
 * same honest way, never silently skipped.
 */
function unavailableSourceFindings(capabilities: EdFiSedmCapabilityState[]): EdFiMappingFinding[] {
  return capabilities
    .filter((c) => c.status === "NOT_AVAILABLE_SOURCE")
    .map((c) => ({
      kind: "surface_unavailable_source" as const,
      surface: c.surface,
      detail: `${c.surface}: no iep-svc canonical read route exists for this run — 0 documents produced (${c.reason}). Not an invented endpoint call.`,
    }));
}

async function exportOneLearner(
  input: RunEdFiSedmExportInput,
  target: EdFiSedmExportTarget,
): Promise<{ documents: EdFiSedmAnyDocument[]; findings: EdFiMappingFinding[] }> {
  const documents: EdFiSedmAnyDocument[] = [];
  const findings: EdFiMappingFinding[] = [];

  const planResult = await input.sourceClient.getPlan(input.tenantId, target.planId);
  if (!planResult.ok) {
    findings.push({
      kind: "source_read_error",
      surface: "STUDENT_IEP",
      sourceId: target.planId,
      detail: `iep-svc plan read failed: ${planResult.error}`,
    });
    return { documents, findings };
  }
  const rawPlan = planResult.data as unknown as Record<string, unknown>;

  const association = mapStudentSpecialEducationProgramAssociation(rawPlan);
  documents.push(association.document);
  findings.push(...association.findings);

  const activeVersionId =
    typeof rawPlan.activeVersionId === "string" && rawPlan.activeVersionId.length > 0
      ? rawPlan.activeVersionId
      : undefined;

  let activeVersionNumber: number | undefined;
  if (activeVersionId) {
    const versionResult = await input.sourceClient.getVersion(input.tenantId, activeVersionId);
    if (!versionResult.ok) {
      findings.push({
        kind: "source_read_error",
        surface: "STUDENT_IEP",
        sourceId: activeVersionId,
        detail: `iep-svc version read failed: ${versionResult.error}`,
      });
    } else {
      const rawVersion = versionResult.data as unknown as Record<string, unknown>;
      activeVersionNumber =
        typeof rawVersion.versionNumber === "number" ? rawVersion.versionNumber : undefined;

      const content = versionResult.data.content;
      for (const rawGoal of content.goals as unknown as Record<string, unknown>[]) {
        const mapped = mapStudentIndividualEducationPlanGoal(rawGoal);
        documents.push(mapped.document);
        findings.push(...mapped.findings);
      }
      for (const rawRx of content.servicePrescriptions as unknown as Record<string, unknown>[]) {
        const mapped = mapStudentSpecialEducationServicePrescription(rawRx);
        documents.push(mapped.document);
        findings.push(...mapped.findings);
      }
    }
  } else {
    findings.push({
      kind: "no_active_version",
      surface: "STUDENT_IEP_GOALS",
      sourceId: target.planId,
      detail: "Plan has no active version — goals and service prescriptions are version-bound, so none were exported for this run.",
    });
  }

  const planDocument = mapStudentIndividualEducationPlan(rawPlan, activeVersionNumber);
  documents.push(planDocument.document);
  findings.push(...planDocument.findings);

  // IDEA events and service deliveries are learner-scoped, not plan/version-
  // bound — read them regardless of whether the plan has an active version.
  const ideaEventsResult = await input.sourceClient.getIdeaEvents(input.tenantId, target.learnerId);
  if (ideaEventsResult.ok) {
    for (const rawEvent of ideaEventsResult.data as unknown as Record<string, unknown>[]) {
      const mapped = mapStudentIdeaEvent(rawEvent);
      documents.push(mapped.document);
      findings.push(...mapped.findings);
    }
  } else {
    findings.push({
      kind: "source_read_error",
      surface: "IDEA_EVENTS",
      sourceId: target.learnerId,
      detail: `iep-svc IDEA-events read failed: ${ideaEventsResult.error}`,
    });
  }

  const serviceDeliveriesResult = await input.sourceClient.getServiceDeliveries(input.tenantId, target.learnerId);
  if (serviceDeliveriesResult.ok) {
    for (const rawDelivery of serviceDeliveriesResult.data as unknown as Record<string, unknown>[]) {
      const mapped = mapStudentSpecialEducationServiceDelivery(rawDelivery);
      documents.push(mapped.document);
      findings.push(...mapped.findings);
    }
  } else {
    findings.push({
      kind: "source_read_error",
      surface: "SERVICE_DELIVERY",
      sourceId: target.learnerId,
      detail: `iep-svc service-deliveries read failed: ${serviceDeliveriesResult.error}`,
    });
  }

  return { documents, findings };
}

export async function runEdFiSedmExport(input: RunEdFiSedmExportInput): Promise<RunEdFiSedmExportResult> {
  const flagOn = isFeatureEnabled("edfiSedm61");
  const capabilities = resolveEdFiSedmCapabilities(flagOn);
  if (!flagOn) {
    return {
      status: "feature_disabled",
      adapterIdentity: ADAPTER_IDENTITY,
      mappingVersion: MAPPING_VERSION,
      dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
      capabilities,
      results: [],
      findings: [],
    };
  }

  const checkpoint = input.checkpoint ?? new InMemoryEdFiSedmCheckpointStore();
  const runId = input.runId ?? `edfi-sedm-export:${input.tenantId}:${Date.now()}`;
  const cp = (await checkpoint.load(runId)) ?? { runId, completedLearnerIds: [] };
  const done = new Set(cp.completedLearnerIds);

  const runFindings: EdFiMappingFinding[] = [...unavailableSourceFindings(capabilities)];
  const results: EdFiSedmLearnerExportResult[] = [];

  for (const target of input.targets) {
    if (done.has(target.learnerId)) {
      results.push({ learnerId: target.learnerId, planId: target.planId, status: "skipped_checkpointed", documents: [], findings: [] });
      continue;
    }

    const { documents, findings } = await exportOneLearner(input, target);
    const hasReadError = findings.some((f) => f.kind === "source_read_error");
    const status: EdFiSedmLearnerExportResult["status"] = hasReadError && documents.length === 0 ? "error" : "exported";

    let receipt: EdFiSedmReceipt | undefined;
    if (input.receiptDb) {
      const documentCounts: Record<string, number> = {};
      for (const doc of documents) {
        documentCounts[doc.meta.surface] = (documentCounts[doc.meta.surface] ?? 0) + 1;
      }
      receipt = await recordEdFiSedmReceipt(input.receiptDb, {
        tenantId: input.tenantId,
        learnerId: target.learnerId,
        planId: target.planId,
        capabilities,
        documentCounts,
        findings,
        status: status === "error" ? "failed" : hasReadError ? "partial" : "succeeded",
        triggeredBy: input.triggeredBy,
      });
    }

    results.push({ learnerId: target.learnerId, planId: target.planId, status, documents, findings, receipt });
    runFindings.push(...findings);

    done.add(target.learnerId);
    await checkpoint.save({ runId, completedLearnerIds: [...done] });
  }

  return {
    status: "completed",
    adapterIdentity: ADAPTER_IDENTITY,
    mappingVersion: MAPPING_VERSION,
    dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
    capabilities,
    results,
    findings: runFindings,
  };
}

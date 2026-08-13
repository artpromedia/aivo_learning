/**
 * Exchange receipts + checkpointing for the Ed-Fi SEDM 6.1 export adapter —
 * follows this service's existing patterns rather than inventing new ones:
 *
 *   - Receipts reuse `integration_connections` (one synthetic connection per
 *     tenant, `connectorId: "edfi_sedm_61"`) + `integration_sync_logs`
 *     (`syncType: "edfi_sedm_export"`) — the SAME tables every roster
 *     connector's sync history already lives in
 *     (`services/integration-svc/src/routes/connectors.ts`). No new schema.
 *     Every receipt row's `details` carries the mapping version, adapter
 *     identity, and per-surface capability status
 *     (Interoperability Plan: "mapping versions are recorded on every
 *     exchange receipt").
 *   - The per-learner checkpoint mirrors `pipeline/orchestrator.ts`'s
 *     `CheckpointStore` (per-entity-kind there; per-learner here): a worker
 *     killed mid-run resumes without re-emitting already-exported learners.
 */
import { and, desc, eq } from "drizzle-orm";
import { integrationConnections, integrationSyncLogs } from "@aivo/db";
import {
  ADAPTER_IDENTITY,
  EDFI_DATA_STANDARD_VERSION,
  MAPPING_VERSION,
  type EdFiMappingFinding,
} from "./types.js";
import type { EdFiSedmCapabilityState } from "./capabilities.js";

export const EDFI_SEDM_CONNECTOR_ID = "edfi_sedm_61" as const;
export const EDFI_SEDM_SYNC_TYPE = "edfi_sedm_export" as const;

/** Structural slice of the Drizzle handle this module needs — test-injectable. */
export interface EdFiSedmReceiptDb {
  select: (...args: never[]) => unknown;
  insert: (...args: never[]) => unknown;
}

/**
 * Find (or create) the synthetic per-tenant connection row every export
 * receipt attaches to. `connectorType: "sis"` is the closest fit in the
 * existing enum (`lms | sis | sso | assessment`) — Ed-Fi is a state/SIS-
 * adjacent interchange standard, not an LMS.
 */
export async function ensureEdFiSedmConnection(db: EdFiSedmReceiptDb, tenantId: string): Promise<string> {
  const dbAny = db as any;
  const [existing] = await dbAny
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.tenantId, tenantId),
        eq(integrationConnections.connectorId, EDFI_SEDM_CONNECTOR_ID),
      ),
    )
    .orderBy(desc(integrationConnections.createdAt))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await dbAny
    .insert(integrationConnections)
    .values({
      tenantId,
      connectorId: EDFI_SEDM_CONNECTOR_ID,
      connectorName: "Ed-Fi SEDM 6.1 (early access)",
      connectorType: "sis",
      status: "active",
      metadata: { adapterIdentity: ADAPTER_IDENTITY, exportOnly: true },
    })
    .returning();
  return created.id;
}

export interface EdFiSedmReceiptInput {
  tenantId: string;
  learnerId: string;
  planId?: string;
  capabilities: EdFiSedmCapabilityState[];
  documentCounts: Record<string, number>;
  findings: EdFiMappingFinding[];
  status: "succeeded" | "partial" | "failed";
  triggeredBy?: string;
}

export interface EdFiSedmReceipt {
  receiptId: string;
  connectionId: string;
  adapterIdentity: typeof ADAPTER_IDENTITY;
  mappingVersion: typeof MAPPING_VERSION;
  dataStandardVersion: typeof EDFI_DATA_STANDARD_VERSION;
}

/** Record one exchange receipt row. Mapping version + adapter identity are ALWAYS stamped. */
export async function recordEdFiSedmReceipt(
  db: EdFiSedmReceiptDb,
  input: EdFiSedmReceiptInput,
): Promise<EdFiSedmReceipt> {
  const dbAny = db as any;
  const connectionId = await ensureEdFiSedmConnection(db, input.tenantId);
  const totalDocuments = Object.values(input.documentCounts).reduce((n, c) => n + c, 0);
  const [row] = await dbAny
    .insert(integrationSyncLogs)
    .values({
      connectionId,
      syncType: EDFI_SEDM_SYNC_TYPE,
      status: input.status === "succeeded" ? "completed" : input.status,
      recordsSynced: totalDocuments,
      recordsFailed: input.findings.filter((f) => f.kind === "source_read_error").length,
      details: {
        adapterIdentity: ADAPTER_IDENTITY,
        mappingVersion: MAPPING_VERSION,
        dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
        learnerId: input.learnerId,
        planId: input.planId ?? null,
        capabilities: input.capabilities,
        documentCounts: input.documentCounts,
        findings: input.findings,
      },
      errors: input.findings
        .filter((f) => f.kind === "readback_divergence" || f.kind === "source_read_error")
        .map((f) => ({ kind: f.kind, detail: f.detail })),
      triggeredBy: input.triggeredBy ?? null,
      completedAt: new Date(),
    })
    .returning();

  return {
    receiptId: row.id,
    connectionId,
    adapterIdentity: ADAPTER_IDENTITY,
    mappingVersion: MAPPING_VERSION,
    dataStandardVersion: EDFI_DATA_STANDARD_VERSION,
  };
}

/* ---------------------------------------------------------------------- */
/* Checkpointing — per-learner, mirrors pipeline/orchestrator.ts.          */
/* ---------------------------------------------------------------------- */

export interface EdFiSedmCheckpoint {
  runId: string;
  completedLearnerIds: string[];
}

export interface EdFiSedmCheckpointStore {
  load(runId: string): Promise<EdFiSedmCheckpoint | null>;
  save(cp: EdFiSedmCheckpoint): Promise<void>;
}

/** In-memory checkpoint store — single-process dev/test; a durable store is a straightforward swap. */
export class InMemoryEdFiSedmCheckpointStore implements EdFiSedmCheckpointStore {
  private map = new Map<string, EdFiSedmCheckpoint>();
  async load(runId: string) {
    return this.map.get(runId) ?? null;
  }
  async save(cp: EdFiSedmCheckpoint) {
    this.map.set(cp.runId, { runId: cp.runId, completedLearnerIds: [...cp.completedLearnerIds] });
  }
}

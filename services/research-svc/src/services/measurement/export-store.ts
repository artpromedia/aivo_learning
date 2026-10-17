/**
 * F4 — export persistence around the pure `buildExport`.
 *
 * Exposure is recomputed from the owners' ledgers first (so the
 * insufficient-exposure count is current), then the export is built from
 * the participant and observation ledgers and stored with a monotonically
 * increasing `exportVersion` per protocol.
 */
import { and, desc, eq } from "drizzle-orm";
import { measurementExports } from "@aivo/db";
import { UUID_RE, notFound } from "./errors.js";
import { buildExport, type MeasurementExport } from "./exports.js";
import { listObservations } from "./observations.js";
import { listParticipants, pseudonymScope, recomputeExposure } from "./participants.js";
import type { ProtocolRow } from "./protocols.js";

export type ExportRow = typeof measurementExports.$inferSelect;

export async function createExport(
  db: any,
  protocol: ProtocolRow,
  opts: { k?: number; minimumObservations?: number },
  requestedBy: string,
): Promise<{ export: ExportRow; built: MeasurementExport }> {
  await recomputeExposure(db, protocol);
  const participants = await listParticipants(db, protocol.id);
  const observations = await listObservations(db, protocol.id);
  const [latest] = await db
    .select({ exportVersion: measurementExports.exportVersion })
    .from(measurementExports)
    .where(eq(measurementExports.protocolId, protocol.id))
    .orderBy(desc(measurementExports.exportVersion))
    .limit(1);
  const exportVersion = (latest?.exportVersion ?? 0) + 1;
  const built = buildExport({
    protocol,
    participants: participants.map((p) => ({ id: p.id, pseudonym: p.pseudonym, stage: p.stage, exit: p.exit, exposure: p.exposure })),
    observations,
    exportVersion,
    k: opts.k,
    minimumObservations: opts.minimumObservations,
    pseudonymScope: protocol.tenantId ? pseudonymScope(protocol.tenantId) : "research-export:<participant tenant>",
    generatedAt: new Date().toISOString(),
  });
  const [row] = await db
    .insert(measurementExports)
    .values({
      protocolId: protocol.id,
      protocolVersion: protocol.version,
      exportVersion,
      provenance: built.provenance,
      denominators: built.denominators,
      results: built.results,
      completeness: built.completeness,
      correctionHistory: built.correctionHistory,
      claimEligibility: built.claimEligibility,
      digest: built.digest,
      requestedBy,
    })
    .returning();
  return { export: row, built };
}

export async function getExport(db: any, protocolId: string, exportId: string): Promise<ExportRow> {
  if (!UUID_RE.test(exportId)) throw notFound("EXPORT_NOT_FOUND", "export not found");
  const [row] = await db
    .select()
    .from(measurementExports)
    .where(and(eq(measurementExports.protocolId, protocolId), eq(measurementExports.id, exportId)))
    .limit(1);
  if (!row) throw notFound("EXPORT_NOT_FOUND", "export not found");
  return row;
}

export function exportView(row: ExportRow) {
  return {
    id: row.id,
    protocolId: row.protocolId,
    protocolVersion: row.protocolVersion,
    exportVersion: row.exportVersion,
    denominators: row.denominators,
    results: row.results,
    completeness: row.completeness,
    correctionHistory: row.correctionHistory,
    claimEligibility: row.claimEligibility,
    provenance: row.provenance,
    digest: row.digest,
    requestedBy: row.requestedBy,
    createdAt: row.createdAt,
  };
}

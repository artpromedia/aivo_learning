/**
 * F6 — persistence for the service-cost tables (billing-svc owned).
 * Every mutation of a period row is guarded by `expectedVersion`
 * (`UPDATE … WHERE version = expected`); a miss is a stale version.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  serviceCostComponents,
  serviceCostPeriods,
  serviceCostReconciliations,
  serviceRevenueComponents,
} from "@aivo/db";
import type { ComponentDraft, PeriodRow, RevenueDraft } from "./types.js";
import type { ReconciliationResult } from "./reconcile.js";

export interface StoredComponent extends ComponentDraft {
  id: string;
  periodId: string;
}

export interface StoredRevenue extends RevenueDraft {
  id: string;
  periodId: string;
}

export async function loadPeriod(db: any, id: string): Promise<PeriodRow | null> {
  const [row] = await db.select().from(serviceCostPeriods).where(eq(serviceCostPeriods.id, id));
  return (row as PeriodRow) ?? null;
}

export async function loadComponents(db: any, periodId: string): Promise<StoredComponent[]> {
  const rows = await db
    .select()
    .from(serviceCostComponents)
    .where(eq(serviceCostComponents.periodId, periodId))
    .orderBy(asc(serviceCostComponents.componentKey));
  return rows.map(normalizeComponent);
}

export async function loadRevenue(db: any, periodId: string): Promise<StoredRevenue[]> {
  const rows = await db
    .select()
    .from(serviceRevenueComponents)
    .where(eq(serviceRevenueComponents.periodId, periodId))
    .orderBy(asc(serviceRevenueComponents.componentKey));
  return rows.map((r: any) => ({ ...r, asOf: toIso(r.asOf) }));
}

export async function loadLatestReconciliation(db: any, periodId: string): Promise<{ runNo: number; status: string; lines: unknown[]; toleranceBps: number; sources: unknown[]; createdAt: Date } | null> {
  const [row] = await db
    .select()
    .from(serviceCostReconciliations)
    .where(eq(serviceCostReconciliations.periodId, periodId))
    .orderBy(desc(serviceCostReconciliations.runNo))
    .limit(1);
  return row ?? null;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string") return v;
  return new Date().toISOString();
}

function normalizeComponent(r: any): StoredComponent {
  return {
    ...r,
    valueMinor: r.valueMinor === null || r.valueMinor === undefined ? null : Number(r.valueMinor),
    asOf: toIso(r.asOf),
  };
}

/**
 * Upsert components by (periodId, componentKey). `replaceSources` names the
 * sources whose existing rows NOT in `drafts` are deleted (a re-collect
 * drops stale ledger-derived rows but never a manual record).
 */
export async function upsertComponents(
  tx: any,
  periodId: string,
  drafts: ComponentDraft[],
  opts: { replaceSources?: string[]; dropKeys?: string[] } = {},
): Promise<{ recorded: number; replaced: number }> {
  const existing: { componentKey: string; source: string }[] = await tx
    .select({ componentKey: serviceCostComponents.componentKey, source: serviceCostComponents.source })
    .from(serviceCostComponents)
    .where(eq(serviceCostComponents.periodId, periodId));
  const existingKeys = new Set(existing.map((e) => e.componentKey));
  const draftKeys = new Set(drafts.map((d) => d.componentKey));
  const toDrop = new Set<string>(opts.dropKeys ?? []);
  if (opts.replaceSources) {
    for (const e of existing) {
      if (opts.replaceSources.includes(e.source) && !draftKeys.has(e.componentKey)) toDrop.add(e.componentKey);
    }
  }
  if (toDrop.size > 0) {
    await tx
      .delete(serviceCostComponents)
      .where(and(eq(serviceCostComponents.periodId, periodId), inArray(serviceCostComponents.componentKey, [...toDrop])));
  }
  let replaced = 0;
  for (const d of drafts) {
    if (existingKeys.has(d.componentKey)) replaced += 1;
    await tx
      .insert(serviceCostComponents)
      .values({
        periodId,
        category: d.category,
        componentKey: d.componentKey,
        source: d.source,
        valueStatus: d.valueStatus,
        valueMinor: d.valueMinor,
        currency: d.currency,
        fxProvenance: d.fxProvenance,
        quantity: d.quantity ?? {},
        provenance: d.provenance ?? {},
        allocationPolicyVersion: d.allocationPolicyVersion,
        drivers: d.drivers ?? {},
        asOf: new Date(d.asOf),
      })
      .onConflictDoUpdate({
        target: [serviceCostComponents.periodId, serviceCostComponents.componentKey],
        set: {
          category: d.category,
          source: d.source,
          valueStatus: d.valueStatus,
          valueMinor: d.valueMinor,
          currency: d.currency,
          fxProvenance: d.fxProvenance,
          quantity: d.quantity ?? {},
          provenance: d.provenance ?? {},
          allocationPolicyVersion: d.allocationPolicyVersion,
          drivers: d.drivers ?? {},
          asOf: new Date(d.asOf),
          updatedAt: new Date(),
        },
      });
  }
  return { recorded: drafts.length, replaced };
}

export async function replaceRevenue(tx: any, periodId: string, drafts: RevenueDraft[]): Promise<void> {
  await tx.delete(serviceRevenueComponents).where(eq(serviceRevenueComponents.periodId, periodId));
  for (const d of drafts) {
    await tx.insert(serviceRevenueComponents).values({
      periodId,
      kind: d.kind,
      componentKey: d.componentKey,
      valueStatus: d.valueStatus,
      valueMinor: d.valueMinor,
      currency: d.currency,
      fxProvenance: d.fxProvenance,
      provenance: d.provenance ?? {},
      asOf: new Date(d.asOf),
    });
  }
}

export async function insertReconciliation(tx: any, periodId: string, result: ReconciliationResult, ranBy: string, note: string | null): Promise<{ runNo: number }> {
  const [{ max }] = await tx
    .select({ max: sql<string>`coalesce(max(${serviceCostReconciliations.runNo}), 0)` })
    .from(serviceCostReconciliations)
    .where(eq(serviceCostReconciliations.periodId, periodId));
  const runNo = Number(max) + 1;
  await tx.insert(serviceCostReconciliations).values({
    periodId,
    runNo,
    lines: result.lines,
    status: result.status,
    toleranceBps: result.toleranceBps,
    sources: result.sources,
    note,
    ranBy,
  });
  return { runNo };
}

/**
 * Bump the period version iff it still equals `expectedVersion`; returns the
 * updated row or null (stale). `patch` may set denominators / status /
 * readModel / allocationPolicyId / closedBy / closedAt.
 */
export async function bumpPeriod(tx: any, id: string, expectedVersion: number, patch: Record<string, unknown>): Promise<PeriodRow | null> {
  const [row] = await tx
    .update(serviceCostPeriods)
    .set({ ...patch, version: sql`${serviceCostPeriods.version} + 1`, updatedAt: new Date() })
    .where(and(eq(serviceCostPeriods.id, id), eq(serviceCostPeriods.version, expectedVersion)))
    .returning();
  return (row as PeriodRow) ?? null;
}

export function periodView(row: PeriodRow) {
  const p = row as PeriodRow & Record<string, unknown>;
  return {
    id: p.id,
    period: p.period,
    subjectKind: p.subjectKind,
    subjectKey: p.subjectKey,
    status: p.status,
    currency: p.currency,
    denominators: p.denominators ?? {},
    allocationPolicyId: p.allocationPolicyId ?? null,
    readModelAsOf: p.readModelAsOf ? toIso(p.readModelAsOf) : null,
    version: p.version,
    closedBy: p.closedBy ?? null,
    closedAt: p.closedAt ? toIso(p.closedAt) : null,
    createdAt: p.createdAt ? toIso(p.createdAt) : null,
    updatedAt: p.updatedAt ? toIso(p.updatedAt) : null,
  };
}

export function componentView(c: StoredComponent) {
  return {
    id: c.id,
    category: c.category,
    componentKey: c.componentKey,
    source: c.source,
    valueStatus: c.valueStatus,
    valueMinor: c.valueMinor,
    currency: c.currency,
    fxProvenance: c.fxProvenance ?? null,
    quantity: c.quantity ?? {},
    provenance: c.provenance ?? {},
    allocationPolicyVersion: c.allocationPolicyVersion ?? null,
    drivers: c.drivers ?? {},
    asOf: c.asOf,
  };
}

export function revenueView(r: StoredRevenue) {
  return {
    id: r.id,
    kind: r.kind,
    componentKey: r.componentKey,
    valueStatus: r.valueStatus,
    valueMinor: r.valueMinor === null || r.valueMinor === undefined ? null : Number(r.valueMinor),
    currency: r.currency,
    fxProvenance: r.fxProvenance ?? null,
    provenance: r.provenance ?? {},
    asOf: r.asOf,
  };
}

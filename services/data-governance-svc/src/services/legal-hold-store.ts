/**
 * Legal-hold store (Workstream A3, GL-A3-6).
 *
 * The authoritative lifecycle for the `legal_holds` entity: place, release
 * (a hold never just disappears — it is released by someone, for a reason),
 * and the active-holds query every deletion path consults SERVER-SIDE.
 * Caller-asserted holds are never trusted again.
 *
 * In-memory store for tests/dev; Postgres store in production, selected the
 * same way as the deletion store.
 */
import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { legalHolds } from "@aivo/db";

export type LegalHoldScopeType = "tenant" | "district" | "learner";

export interface LegalHoldRecord {
  id: string;
  tenantId: string;
  scopeType: LegalHoldScopeType;
  scopeId: string;
  reason: string;
  matterRef?: string | null;
  custodian: string;
  placedAt: string;
  expiresAt?: string | null;
  releasedAt?: string | null;
  releasedBy?: string | null;
  releaseReason?: string | null;
}

export interface PlaceHoldInput {
  tenantId: string;
  scopeType: LegalHoldScopeType;
  scopeId: string;
  reason: string;
  matterRef?: string;
  custodian: string;
  expiresAt?: string;
}

export interface ReleaseHoldInput {
  releasedBy: string;
  releaseReason: string;
}

/** The subject coordinates a deletion touches; any matching scope blocks. */
export interface HoldSubject {
  tenantId?: string | null;
  learnerId?: string | null;
  districtId?: string | null;
}

export function isActiveHold(hold: LegalHoldRecord, at: Date = new Date()): boolean {
  if (hold.releasedAt) return false;
  if (hold.expiresAt && new Date(hold.expiresAt).getTime() <= at.getTime()) return false;
  return true;
}

function matchesSubject(hold: LegalHoldRecord, subject: HoldSubject): boolean {
  if (hold.scopeType === "tenant") return hold.scopeId === subject.tenantId;
  if (hold.scopeType === "district") return hold.scopeId === subject.districtId;
  return hold.scopeId === subject.learnerId;
}

export interface LegalHoldStore {
  place(input: PlaceHoldInput): Promise<LegalHoldRecord>;
  release(id: string, input: ReleaseHoldInput): Promise<LegalHoldRecord | null>;
  get(id: string): Promise<LegalHoldRecord | null>;
  list(tenantId: string, includeReleased?: boolean): Promise<LegalHoldRecord[]>;
  /** Active holds whose scope covers the subject (tenant/district/learner). */
  activeHoldsFor(subject: HoldSubject): Promise<LegalHoldRecord[]>;
}

export class InMemoryLegalHoldStore implements LegalHoldStore {
  private records = new Map<string, LegalHoldRecord>();

  async place(input: PlaceHoldInput): Promise<LegalHoldRecord> {
    const record: LegalHoldRecord = {
      id: randomUUID(),
      tenantId: input.tenantId,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      reason: input.reason,
      matterRef: input.matterRef ?? null,
      custodian: input.custodian,
      placedAt: new Date().toISOString(),
      expiresAt: input.expiresAt ?? null,
      releasedAt: null,
      releasedBy: null,
      releaseReason: null,
    };
    this.records.set(record.id, record);
    return record;
  }

  async release(id: string, input: ReleaseHoldInput): Promise<LegalHoldRecord | null> {
    const existing = this.records.get(id);
    if (!existing) return null;
    if (existing.releasedAt) {
      throw new Error("hold already released");
    }
    const released: LegalHoldRecord = {
      ...existing,
      releasedAt: new Date().toISOString(),
      releasedBy: input.releasedBy,
      releaseReason: input.releaseReason,
    };
    this.records.set(id, released);
    return released;
  }

  async get(id: string): Promise<LegalHoldRecord | null> {
    return this.records.get(id) ?? null;
  }

  async list(tenantId: string, includeReleased = false): Promise<LegalHoldRecord[]> {
    return [...this.records.values()].filter(
      (h) => h.tenantId === tenantId && (includeReleased || !h.releasedAt),
    );
  }

  async activeHoldsFor(subject: HoldSubject): Promise<LegalHoldRecord[]> {
    return [...this.records.values()].filter(
      (h) => isActiveHold(h) && matchesSubject(h, subject),
    );
  }

  clear(): void {
    this.records.clear();
  }
}

function rowToRecord(row: typeof legalHolds.$inferSelect): LegalHoldRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    scopeType: row.scopeType as LegalHoldScopeType,
    scopeId: row.scopeId,
    reason: row.reason,
    matterRef: row.matterRef,
    custodian: row.custodian,
    placedAt: row.placedAt.toISOString(),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
    releasedBy: row.releasedBy,
    releaseReason: row.releaseReason,
  };
}

export class PostgresLegalHoldStore implements LegalHoldStore {
  constructor(private readonly db: any) {}

  async place(input: PlaceHoldInput): Promise<LegalHoldRecord> {
    return this.db.transaction(async (tx:any) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"privacy-hold:"+input.tenantId},0))`);
    const [row] = await tx
      .insert(legalHolds)
      .values({
        tenantId: input.tenantId,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
        reason: input.reason,
        matterRef: input.matterRef ?? null,
        custodian: input.custodian,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      })
      .returning();
    return rowToRecord(row);
    });
  }

  async release(id: string, input: ReleaseHoldInput): Promise<LegalHoldRecord | null> {
    // Release only an unreleased hold — the WHERE clause is the guard, so
    // two concurrent releases cannot both claim it.
    const [row] = await this.db
      .update(legalHolds)
      .set({
        releasedAt: new Date(),
        releasedBy: input.releasedBy,
        releaseReason: input.releaseReason,
      })
      .where(and(eq(legalHolds.id, id), isNull(legalHolds.releasedAt)))
      .returning();
    if (!row) {
      const existing = await this.get(id);
      if (existing) throw new Error("hold already released");
      return null;
    }
    return rowToRecord(row);
  }

  async get(id: string): Promise<LegalHoldRecord | null> {
    const [row] = await this.db
      .select()
      .from(legalHolds)
      .where(eq(legalHolds.id, id))
      .limit(1);
    return row ? rowToRecord(row) : null;
  }

  async list(tenantId: string, includeReleased = false): Promise<LegalHoldRecord[]> {
    const rows = await this.db
      .select()
      .from(legalHolds)
      .where(
        includeReleased
          ? eq(legalHolds.tenantId, tenantId)
          : and(eq(legalHolds.tenantId, tenantId), isNull(legalHolds.releasedAt)),
      );
    return rows.map(rowToRecord);
  }

  async activeHoldsFor(subject: HoldSubject): Promise<LegalHoldRecord[]> {
    // Fetch unreleased holds for the subject's tenant, filter scope + expiry
    // in code (three scope shapes; the row count per tenant is tiny).
    if (!subject.tenantId) return [];
    const rows = await this.db
      .select()
      .from(legalHolds)
      .where(and(eq(legalHolds.tenantId, subject.tenantId), isNull(legalHolds.releasedAt)));
    return rows
      .map(rowToRecord)
      .filter((h: LegalHoldRecord) => isActiveHold(h) && matchesSubject(h, subject));
  }
}

export function selectLegalHoldStore(db: any | null | undefined): LegalHoldStore {
  return db ? new PostgresLegalHoldStore(db) : new InMemoryLegalHoldStore();
}

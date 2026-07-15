/**
 * Content-pack storage backend for admin-svc.
 *
 * Sprint-5 promoted the validate/publish lifecycle off a process-local Map
 * (data loss on restart, no cross-replica visibility) onto the durable
 * `content_packs` postgres table. This module owns that storage contract so
 * the route handler in `routes/content-cms.ts` is purely HTTP glue.
 *
 * PUBLISHED PACKS ARE IMMUTABLE. The store enforces the production
 * contract:
 *
 *   - Once a pack row is published, its content can never be overwritten.
 *     `upsert` rejects content changes to a published id unless the new
 *     version is semver-GREATER; a version bump starts a NEW draft while
 *     the published content stays frozen.
 *   - `publish` writes an immutable per-version snapshot row keyed
 *     `<id>@<version>` (the `@` separator is reserved; plain pack ids may
 *     not contain it) in the same `content_packs` table, so every published
 *     version remains readable verbatim even after later version bumps.
 *     Re-publishing the same (id, version) is idempotent only when the
 *     content digest is identical — divergent content is rejected.
 *   - Mutations accept a REQUIRED-when-provided `audit` callback. The
 *     Postgres store runs mutation + audit in ONE transaction (the callback
 *     receives the transaction handle), so a failed audit append rolls the
 *     mutation back. The memory store runs the audit BEFORE mutating.
 *
 * Two implementations:
 *   - `dbStore(db)`     — production. Postgres-backed; tenant-scoped writes.
 *   - `memoryStore()`   — dev/test ONLY. Gated by `AIVO_PERSISTENCE=memory`
 *                         in non-prod. `createPackStore()` refuses to return
 *                         it in production: a missing DB handle is a fatal
 *                         misconfiguration, never a silent fallback.
 */
import { eq } from "drizzle-orm";
import { contentPacks } from "@aivo/db";
import {
  computeContentDigest,
  isSemverGreater,
  isValidSemver,
  sealAuthoredPack,
  validateAuthoredPackFloor,
  validateContentPack,
  type ContentPack,
} from "@aivo/content-pack";

export interface ValidationSummary {
  ok: boolean;
  issueCount: number;
  ranAt: string;
}

export interface PackRecord {
  id: string;
  title: string;
  version: string;
  subject: string;
  gradeBand: string;
  status: "draft" | "published";
  updatedAt: string;
  lastValidation?: ValidationSummary;
  pack: ContentPack;
}

export type PackSummary = Omit<PackRecord, "pack">;

export type PackStoreErrorCode =
  | "invalid_pack_id"
  | "published_immutable"
  | "published_version_conflict";

/** Raised when a mutation violates the immutability contract. */
export class PackStoreError extends Error {
  readonly code: PackStoreErrorCode;
  constructor(code: PackStoreErrorCode, message: string) {
    super(message);
    this.name = "PackStoreError";
    this.code = code;
  }
}

/** What an `upsert` did — used by the route to emit the right audit event. */
export interface UpsertResult {
  record: PackRecord;
  /** True when this id did not exist before. */
  created: boolean;
  /** True when the upsert started a new draft version over a published
   * pack (semver-greater bump; the published snapshot stays frozen). */
  versionBumped: boolean;
  /** Previous version when `versionBumped` is true. */
  previousVersion?: string;
}

/**
 * Audit hooks run atomically with the mutation. The Postgres store passes
 * its transaction handle as `tx` (audit writes join the mutation's
 * transaction); the memory store passes `null` and runs the hook BEFORE
 * mutating. A throwing hook aborts the mutation — no best-effort swallow.
 */
export type StoreAuditHook = (tx: unknown) => Promise<void>;
/** Upsert variant — receives what the upsert is about to do / did, so the
 * caller can emit `imported` vs `version_bumped` events. */
export type UpsertAuditHook = (
  tx: unknown,
  info: { created: boolean; versionBumped: boolean; previousVersion?: string },
) => Promise<void>;

export interface PackStore {
  list(): Promise<PackSummary[]>;
  get(id: string): Promise<PackRecord | null>;
  /** Read the immutable snapshot of a published (id, version). */
  getVersion(id: string, version: string): Promise<PackRecord | null>;
  upsert(pack: ContentPack, audit?: UpsertAuditHook): Promise<UpsertResult>;
  setValidation(id: string, v: ValidationSummary): Promise<void>;
  publish(id: string, ranAt: string, audit?: StoreAuditHook): Promise<PackRecord | null>;
}

export type Db = ReturnType<typeof import("@aivo/db").createDb>;

// Re-export the validators so callers run them identically on create,
// import, validate, and publish without a second dependency on the package.
export { validateContentPack, validateAuthoredPackFloor, computeContentDigest };
export type { ContentPack };

/** Snapshot key for a published (id, version). `@` is reserved. */
function versionKey(id: string, version: string): string {
  return `${id}@${version}`;
}

/**
 * Demo pack used as a non-prod seed only. Never inserted in production.
 * Sealed so the dev validate → publish flow exercises the same floor as
 * real CMS packs (real `ccss-math-k` skills, digest-verified review).
 */
export const SEED_PACKS: ContentPack[] = [
  sealAuthoredPack(
    {
      id: "k-math-fall-2026",
      title: "K Math Fall 2026",
      version: "1.0.0",
      schemaVersion: 1,
      subject: "math",
      gradeBand: "K",
      skillGraphRefs: ["ccss-math-k"],
      publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivo.local" },
      license: "Proprietary",
      publishedAt: "2026-08-01T00:00:00Z",
      assets: [],
      activities: [
        {
          id: "a-count-1",
          title: "Count to 1",
          skillId: "ccss-math.K.CC.A.1",
          type: "tap",
          prompt: "Tap the circle one time.",
          difficulty: "intro",
          choices: [{ id: "ok", label: "Tap once", correct: true }],
        },
        {
          id: "a-count-2",
          title: "Which shows 2?",
          skillId: "ccss-math.K.CC.B.4",
          type: "multiple_choice",
          prompt: "Which group shows exactly 2 dots?",
          difficulty: "core",
          choices: [
            { id: "two", label: "• •", correct: true },
            { id: "one", label: "•", correct: false },
            { id: "three", label: "• • •", correct: false },
          ],
        },
      ],
    },
    {
      reviewerId: "curriculum@aivo.local",
      reviewerName: "AIVO Curriculum Team",
      reviewedAt: "2026-08-01T00:00:00Z",
      standards: ["ccss-math.K.CC.A.1", "ccss-math.K.CC.B.4"],
      releaseNotes: "Dev seed: counting starter items for the validate → publish flow.",
    },
  ),
];

function recordFromPack(p: ContentPack, status: "draft" | "published" = "draft"): PackRecord {
  return {
    id: p.id,
    title: p.title,
    version: p.version,
    subject: p.subject,
    gradeBand: p.gradeBand,
    status,
    updatedAt: new Date(0).toISOString(),
    pack: p,
  };
}

function assertPlainPackId(id: string): void {
  if (id.includes("@")) {
    throw new PackStoreError(
      "invalid_pack_id",
      `Pack id "${id}" may not contain "@" — it is reserved for immutable version snapshots.`,
    );
  }
}

/**
 * Decide what an upsert against the current head row is allowed to do.
 * Shared by both stores so the immutability contract cannot drift.
 */
function classifyUpsert(
  existing: PackRecord | null,
  incoming: ContentPack,
): { created: boolean; versionBumped: boolean; previousVersion?: string; noop: boolean } {
  if (!existing) return { created: true, versionBumped: false, noop: false };
  if (existing.status !== "published") {
    return { created: false, versionBumped: false, noop: false };
  }
  // Published head: content is frozen.
  const sameContent = computeContentDigest(existing.pack) === computeContentDigest(incoming);
  if (sameContent && existing.version === incoming.version) {
    return { created: false, versionBumped: false, noop: true };
  }
  const canCompare = isValidSemver(incoming.version) && isValidSemver(existing.version);
  if (!canCompare || !isSemverGreater(incoming.version, existing.version)) {
    throw new PackStoreError(
      "published_immutable",
      `Pack "${incoming.id}" v${existing.version} is published and immutable; ` +
        `bump to a semver-greater version to start a new draft (got "${incoming.version}").`,
    );
  }
  return {
    created: false,
    versionBumped: true,
    previousVersion: existing.version,
    noop: false,
  };
}

// ─────────────────────────── In-memory store ───────────────────────────

/** Module-scoped state for the in-memory store. Exported for tests. */
export const _packStoreState: Map<string, PackRecord> = new Map();

function seedMemory(): void {
  _packStoreState.clear();
  for (const p of SEED_PACKS) _packStoreState.set(p.id, recordFromPack(p));
}
seedMemory();

/** Test hook — clear/reset state between tests. */
export function _resetPackStoreForTest(): void {
  seedMemory();
}

export function memoryStore(): PackStore {
  return {
    async list() {
      const rows = Array.from(_packStoreState.values())
        .filter((r) => !r.id.includes("@"))
        .map(({ pack: _pack, ...rest }) => rest);
      rows.sort((a, b) => a.id.localeCompare(b.id));
      return rows;
    },
    async get(id) {
      return _packStoreState.get(id) ?? null;
    },
    async getVersion(id, version) {
      return _packStoreState.get(versionKey(id, version)) ?? null;
    },
    async upsert(pack, audit) {
      assertPlainPackId(pack.id);
      const existing = _packStoreState.get(pack.id) ?? null;
      const cls = classifyUpsert(existing, pack);
      if (cls.noop) {
        return { record: existing!, created: false, versionBumped: false };
      }
      // Mutation happens only after a successful audit append.
      if (audit) await audit(null, cls);
      const rec = recordFromPack(pack, cls.versionBumped ? "draft" : (existing?.status ?? "draft"));
      rec.updatedAt = new Date().toISOString();
      rec.lastValidation = cls.versionBumped ? undefined : existing?.lastValidation;
      _packStoreState.set(pack.id, rec);
      return {
        record: rec,
        created: cls.created,
        versionBumped: cls.versionBumped,
        previousVersion: cls.previousVersion,
      };
    },
    async setValidation(id, v) {
      const r = _packStoreState.get(id);
      if (r) r.lastValidation = v;
    },
    async publish(id, ranAt, audit) {
      const r = _packStoreState.get(id);
      if (!r) return null;
      const snapKey = versionKey(id, r.version);
      const snapshot = _packStoreState.get(snapKey);
      if (snapshot && computeContentDigest(snapshot.pack) !== computeContentDigest(r.pack)) {
        throw new PackStoreError(
          "published_version_conflict",
          `Pack "${id}" v${r.version} was already published with different content; bump the version.`,
        );
      }
      // Audit first — publish must not land if the audit append fails.
      if (audit) await audit(null);
      if (!snapshot) {
        const snap = { ...recordFromPack(r.pack, "published"), id: snapKey, updatedAt: ranAt };
        _packStoreState.set(snapKey, snap);
      }
      r.status = "published";
      r.updatedAt = ranAt;
      return r;
    },
  };
}

// ─────────────────────────── Postgres store ───────────────────────────

function rowToRecord(row: Record<string, unknown>): PackRecord {
  return {
    id: row.packKey as string,
    title: row.title as string,
    version: row.version as string,
    subject: row.subject as string,
    gradeBand: row.gradeBand as string,
    status: row.status as "draft" | "published",
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    lastValidation: (row.lastValidation as ValidationSummary | null) ?? undefined,
    pack: row.pack as ContentPack,
  };
}

type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

async function getByKey(handle: Tx, key: string): Promise<PackRecord | null> {
  const rows = (await handle
    .select()
    .from(contentPacks)
    .where(eq(contentPacks.packKey, key))
    .limit(1)) as unknown as Record<string, unknown>[];
  return rows[0] ? rowToRecord(rows[0]) : null;
}

export function dbStore(db: Db): PackStore {
  return {
    async list() {
      const rows = (await db.select().from(contentPacks)) as unknown as Record<string, unknown>[];
      return rows
        .map((r) => {
          const { pack: _pack, ...rest } = rowToRecord(r);
          return rest;
        })
        .filter((r) => typeof r.id === "string" && !r.id.includes("@")) // hide malformed rows + immutable version snapshots
        .sort((a, b) => a.id.localeCompare(b.id));
    },
    async get(id) {
      return getByKey(db, id);
    },
    async getVersion(id, version) {
      return getByKey(db, versionKey(id, version));
    },
    async upsert(pack, audit) {
      assertPlainPackId(pack.id);
      return await (db as unknown as { transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }).transaction(
        async (tx) => {
          const existing = await getByKey(tx, pack.id);
          const cls = classifyUpsert(existing, pack);
          if (cls.noop) {
            return { record: existing!, created: false, versionBumped: false };
          }
          const now = new Date();
          const values = {
            packKey: pack.id,
            title: pack.title,
            version: pack.version,
            subject: pack.subject,
            gradeBand: pack.gradeBand,
            pack,
            updatedAt: now,
          };
          let row: Record<string, unknown>;
          if (!existing) {
            [row] = (await tx
              .insert(contentPacks)
              .values(values)
              .returning()) as unknown as Record<string, unknown>[];
          } else {
            [row] = (await tx
              .update(contentPacks)
              .set(
                cls.versionBumped
                  ? // A version bump over a published head starts a fresh
                    // draft; the published content lives on in its snapshot.
                    { ...values, status: "draft", lastValidation: null }
                  : values,
              )
              .where(eq(contentPacks.packKey, pack.id))
              .returning()) as unknown as Record<string, unknown>[];
          }
          // Audit joins the same transaction: if it throws, the upsert
          // rolls back with it.
          if (audit) await audit(tx, cls);
          return {
            record: rowToRecord(row),
            created: cls.created,
            versionBumped: cls.versionBumped,
            previousVersion: cls.previousVersion,
          };
        },
      );
    },
    async setValidation(id, v) {
      await db
        .update(contentPacks)
        .set({ lastValidation: v, updatedAt: new Date() })
        .where(eq(contentPacks.packKey, id));
    },
    async publish(id, ranAt, audit) {
      return await (db as unknown as { transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }).transaction(
        async (tx) => {
          const head = await getByKey(tx, id);
          if (!head) return null;
          const snapKey = versionKey(id, head.version);
          const snapshot = await getByKey(tx, snapKey);
          if (snapshot && computeContentDigest(snapshot.pack) !== computeContentDigest(head.pack)) {
            throw new PackStoreError(
              "published_version_conflict",
              `Pack "${id}" v${head.version} was already published with different content; bump the version.`,
            );
          }
          if (!snapshot) {
            await tx.insert(contentPacks).values({
              packKey: snapKey,
              title: head.title,
              version: head.version,
              subject: head.subject,
              gradeBand: head.gradeBand,
              status: "published",
              pack: head.pack,
              updatedAt: new Date(ranAt),
            });
          }
          const [row] = (await tx
            .update(contentPacks)
            .set({ status: "published", updatedAt: new Date(ranAt) })
            .where(eq(contentPacks.packKey, id))
            .returning()) as unknown as Record<string, unknown>[];
          // Publish is not durable unless its audit event is: the append
          // shares this transaction, so a failure rolls everything back.
          if (audit) await audit(tx);
          return row ? rowToRecord(row) : null;
        },
      );
    },
  };
}

/**
 * Choose the appropriate store with hard production safety:
 *
 *   prod:    requires a Db handle. No memory fallback.
 *   non-prod with AIVO_PERSISTENCE=memory: explicit memory store.
 *   non-prod otherwise:                    db when handle is present,
 *                                          memory when not (unit tests).
 *
 * This mirrors the dual-path convention used by family-svc / billing-svc and
 * makes "we accidentally shipped the memory store" a startup error rather
 * than a data-loss incident waiting for a restart.
 */
export function createPackStore(db?: Db): PackStore {
  const isProd = process.env.NODE_ENV === "production";
  const wantsMemory = process.env.AIVO_PERSISTENCE === "memory";

  if (isProd) {
    if (wantsMemory) {
      throw new Error(
        "AIVO_PERSISTENCE=memory is not allowed in production (would lose content packs on restart and across replicas).",
      );
    }
    if (!db) {
      throw new Error(
        "admin-svc content-pack store requires a database handle in production; refusing to use in-memory store.",
      );
    }
    return dbStore(db);
  }

  if (wantsMemory) return memoryStore();
  return db ? dbStore(db) : memoryStore();
}

/**
 * Seed the demo pack into an empty table outside production, so dev/staging
 * keep a working validate→publish target. Production starts empty; real packs
 * arrive via the create endpoint / authoring pipeline.
 */
export async function seedDbIfDevEmpty(store: PackStore): Promise<void> {
  if (process.env.NODE_ENV === "production") return;
  const existing = await store.list();
  if (existing.length > 0) return;
  for (const p of SEED_PACKS) await store.upsert(p);
}

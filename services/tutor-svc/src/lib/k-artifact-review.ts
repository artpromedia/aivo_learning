/**
 * Adult review of unscored kindergarten artifacts (R15 owner decision A).
 *
 * A drawing, a recording or a photo a kindergarten learner handed in is
 * kept with no verdict (lib/k-learner-work.ts); its receipt says
 * `review: "available"`. This module is the review-queue item type for that
 * work, opened by the learner-work/v1 `artifactRef`:
 *
 *   - who may review and view: the learner's guardians and the adults with
 *     an active relationship that grants learner work review (assigned
 *     teachers and therapists), from the canonical relationship resolver
 *     (`requireLearnerRelationship`, packages/db/src/learner-access.ts).
 *     Platform staff, district/school administration, caregivers, the
 *     learner and service principals are not reviewers. Same-tenant
 *     membership is never a relationship and cross-tenant is denied;
 *   - an item is one kept answer row carrying an artifact reference; its
 *     `artifactKey` is the SHA-256 of the canonical reference, so "open by
 *     artifactRef" never needs the row id;
 *   - a review is an adult's note and an optional "seen" mark. It never
 *     scores, never touches mastery and produces no evidence beyond "an
 *     adult reviewed this"; the receipt then reads `review: "reviewed"`;
 *   - media leaves the service only through a short-lived read token
 *     (AES-256-GCM sealed: tamper-proof and opaque, no id in the URL), bound
 *     to the adult who opened it, the tenant and one artifact, valid for
 *     five minutes, and re-authorized when it is used.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { requireLearnerRelationship, type LearnerRelationship } from "@aivo/db";
import { stableStringify, type LearnerWorkArtifactRef } from "@aivo/lesson-shell/client";
import { kStoredWorkOf } from "./k-learner-work.js";

type Env = Record<string, string | undefined>;

export const K_ARTIFACT_REVIEWER_RELATIONSHIPS = ["guardian", "teacher", "therapist"] as const satisfies readonly LearnerRelationship[];
export type KArtifactReviewerRelationship = (typeof K_ARTIFACT_REVIEWER_RELATIONSHIPS)[number];

export const K_REVIEW_NOTE_MAX = 1000;
export const K_ARTIFACT_READ_TTL_SECONDS = 300;

/* ------------------------------- Viewers -------------------------------- */

export type KArtifactViewer =
  | { ok: true; actorId: string; relationship: KArtifactReviewerRelationship; relationships: LearnerRelationship[]; learner: { id: string; tenantId: string; userId: string; parentId: string } }
  | { ok: false; status: 401 | 403 | 404; body: Record<string, unknown> };

/**
 * The caller's right to view and review this learner's kindergarten
 * artifacts. A refusal is one answer for "no such learner" and "not yours"
 * except where the caller is not an adult at all.
 */
export async function resolveKArtifactViewer(db: any, request: FastifyRequest, learnerId: string): Promise<KArtifactViewer> {
  const auth = (request as { auth?: { sub?: unknown; role?: unknown; tenantId?: unknown } }).auth ?? {};
  const sub = typeof auth.sub === "string" ? auth.sub : "";
  const role = typeof auth.role === "string" ? auth.role.toLowerCase() : "";
  if (!sub) return { ok: false, status: 401, body: { error: "Unauthorized" } };
  if (role === "service") return { ok: false, status: 403, body: { error: "Forbidden", code: "service_not_a_reviewer" } };
  if (role === "learner") return { ok: false, status: 403, body: { error: "Forbidden", code: "adult_only" } };
  const decision = await requireLearnerRelationship(
    db,
    {
      actorId: sub,
      actorRole: role || undefined,
      actorTenantId: typeof auth.tenantId === "string" ? auth.tenantId : undefined,
      learnerId,
      // No support reason is ever passed: platform and district staff are not
      // reviewers of a child's work (they keep the audited privacy processes).
    },
    K_ARTIFACT_REVIEWER_RELATIONSHIPS,
  );
  if (!decision.allow || !decision.learner) {
    if (decision.reason === "learner_not_found" || decision.reason === "invalid_input") {
      return { ok: false, status: 404, body: { error: "learner_not_found" } };
    }
    return { ok: false, status: 403, body: { error: "Forbidden", code: "not_a_reviewer" } };
  }
  const relationship = K_ARTIFACT_REVIEWER_RELATIONSHIPS.find((r) => decision.relationships.includes(r))!;
  return { ok: true, actorId: sub, relationship, relationships: decision.relationships, learner: decision.learner };
}

/* ---------------------------- Artifact items ----------------------------- */

/** The canonical text of a reference (key order independent). */
export const canonicalArtifactRef = (ref: LearnerWorkArtifactRef): string => stableStringify(ref);

/** SHA-256 hex of the canonical reference: the item's lookup key. */
export const kArtifactKey = (ref: LearnerWorkArtifactRef): string => createHash("sha256").update(canonicalArtifactRef(ref), "utf8").digest("hex");

/** The kept artifact reference of an answer row, or null when the row kept none (or was scored). */
export function keptArtifactRefOf(row: { response: unknown }): LearnerWorkArtifactRef | null {
  const stored = kStoredWorkOf(row as never);
  if (!stored || stored.scored === true || !stored.value) return null;
  for (const part of stored.value.parts) {
    if (part.kind === "artifact") return part.ref;
  }
  return null;
}

/* ------------------------------ Read tokens ------------------------------ */

/**
 * What a read token names. Tenant and learner are not carried: the read
 * route re-reads them from the photo row or the answer row, then
 * re-authorizes the adult against that learner.
 */
export interface KArtifactReadClaims {
  /** `photo`: a tutor_k_photos id. `ink`: the tutor_k_step_answers id whose kept drawing is read (its stored preview). */
  kind: "photo" | "ink";
  id: string;
  /** The adult the read was minted for (auth.sub, a users.id). */
  actorId: string;
  /** Expiry, epoch seconds. */
  exp: number;
}

let processKey: Buffer | null = null;
/** The shared key tutor-svc keeps in `tutor_service_keys` (loaded by primeKArtifactReadKey). */
let sharedKey: Buffer | null = null;

export const K_ARTIFACT_READ_KEY_PURPOSE = "k-artifact-read:v1";

type KeyDb = { execute(query: ReturnType<typeof sql>): PromiseLike<unknown> };
const keyRows = (result: unknown): Array<{ key_bytes?: unknown }> =>
  (Array.isArray(result) ? result : (result as { rows?: unknown[] } | null)?.rows ?? []) as Array<{ key_bytes?: unknown }>;

/**
 * Load (or, on first use, create) the shared sealing key in
 * `tutor_service_keys`, so every replica seals and opens the same tokens
 * without a provisioned secret. Racing replicas converge on the first row
 * written (INSERT … ON CONFLICT DO NOTHING, then read back). Never logs the
 * key. Returns false when the store cannot be read; the caller retries.
 */
export async function primeKArtifactReadKey(db: KeyDb): Promise<boolean> {
  try {
    await db.execute(sql`INSERT INTO tutor_service_keys (purpose, key_bytes)
      VALUES (${K_ARTIFACT_READ_KEY_PURPOSE}, ${randomBytes(32)}) ON CONFLICT (purpose) DO NOTHING`);
    const [row] = keyRows(await db.execute(sql`SELECT key_bytes FROM tutor_service_keys WHERE purpose = ${K_ARTIFACT_READ_KEY_PURPOSE}`));
    const bytes = row?.key_bytes;
    const buf = Buffer.isBuffer(bytes) ? bytes : bytes instanceof Uint8Array ? Buffer.from(bytes) : null;
    if (!buf || buf.length !== 32) return false;
    sharedKey = createHash("sha256").update(Buffer.concat([Buffer.from(`${K_ARTIFACT_READ_KEY_PURPOSE}:`, "utf8"), buf])).digest();
    return true;
  } catch {
    return false;
  }
}

/** Test seam: forget the loaded shared key. */
export function resetKArtifactReadKeyForTests(): void {
  sharedKey = null;
  processKey = null;
}

/**
 * The sealing key, in order: K_ARTIFACT_READ_KEY (at least 32 characters);
 * else the shared key tutor-svc keeps in `tutor_service_keys`
 * (primeKArtifactReadKey, loaded at startup), which every replica shares;
 * else, outside production only, a random per-process key. In production
 * with neither, no media can be read (the open route says so) until the
 * shared key loads.
 */
export function kArtifactReadKey(env: Env = process.env): Buffer | null {
  const configured = (env.K_ARTIFACT_READ_KEY ?? "").trim();
  if (configured.length >= 32) return createHash("sha256").update(`k-artifact-read:v1:${configured}`, "utf8").digest();
  if (sharedKey) return sharedKey;
  if (env.NODE_ENV === "production") return null;
  processKey ??= randomBytes(32);
  return processKey;
}

const UUID_HEX_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const uuidBytes = (id: string): Buffer | null => (UUID_HEX_RE.test(id) ? Buffer.from(id.replace(/-/g, ""), "hex") : null);
const uuidOf = (b: Buffer): string => {
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
/** kind (1) + exp (4) + id (16) + actor (16). */
const CLAIMS_BYTES = 37;

/**
 * Mint a read: AES-256-GCM over a 37-byte claim (kind, expiry, the row id,
 * the adult), so the token is tamper-proof, opaque (no id readable in the
 * URL) and short enough for a path segment. Null when no key is configured
 * or an id is not a uuid.
 */
export function mintKArtifactReadToken(claims: Omit<KArtifactReadClaims, "exp">, now: Date = new Date(), env: Env = process.env): { token: string; expiresAt: string } | null {
  const key = kArtifactReadKey(env);
  const id = uuidBytes(claims.id);
  const actor = uuidBytes(claims.actorId);
  if (!key || !id || !actor) return null;
  const exp = Math.floor(now.getTime() / 1000) + K_ARTIFACT_READ_TTL_SECONDS;
  const plain = Buffer.alloc(CLAIMS_BYTES);
  plain[0] = claims.kind === "photo" ? 1 : 2;
  plain.writeUInt32BE(exp >>> 0, 1);
  id.copy(plain, 5);
  actor.copy(plain, 21);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const sealed = Buffer.concat([cipher.update(plain), cipher.final()]);
  return { token: `v1.${Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString("base64url")}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export type KArtifactReadVerdict = { ok: true; claims: KArtifactReadClaims } | { ok: false; reason: "invalid" | "expired" | "unavailable" };

export function openKArtifactReadToken(token: unknown, now: Date = new Date(), env: Env = process.env): KArtifactReadVerdict {
  const key = kArtifactReadKey(env);
  if (!key) return { ok: false, reason: "unavailable" };
  if (typeof token !== "string" || !/^v1\.[A-Za-z0-9_-]{80,120}$/.test(token)) return { ok: false, reason: "invalid" };
  const raw = Buffer.from(token.slice(3), "base64url");
  if (raw.length !== 12 + CLAIMS_BYTES + 16) return { ok: false, reason: "invalid" };
  let plain: Buffer;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12 + CLAIMS_BYTES));
    plain = Buffer.concat([decipher.update(raw.subarray(12, 12 + CLAIMS_BYTES)), decipher.final()]);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const kind = plain[0] === 1 ? "photo" : plain[0] === 2 ? "ink" : null;
  if (!kind) return { ok: false, reason: "invalid" };
  const exp = plain.readUInt32BE(1);
  if (exp * 1000 <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, claims: { kind, id: uuidOf(plain.subarray(5, 21)), actorId: uuidOf(plain.subarray(21, 37)), exp } };
}

/** The path a minted token is read at (behind the web BFF: `/api/bff/tutor` + this). */
export const kArtifactReadPath = (token: string) => `/api/tutor/k-lessons/artifact-reads/${token}`;

export const __testing = {
  resetProcessKey(): void {
    processKey = null;
  },
};

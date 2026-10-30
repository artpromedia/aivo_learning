/**
 * Published CMS content-pack catalog read for the objective planner
 * (B02/BR01: "a CMS publication alone is not discovered by this resolver").
 *
 * The admin CMS (services/admin-svc lib/pack-store.ts) persists packs in the
 * shared `content_packs` table: a head row per logical pack id, plus an
 * IMMUTABLE per-version snapshot row keyed `<id>@<version>` written at
 * publish. This module reads that catalog for plan composition, serving only
 * content that currently clears production eligibility:
 *
 *   - head row status "published" (drafts never fill a production gap);
 *   - the immutable snapshot row for the head's version exists and is what
 *     the plan pins — a later publish bumps the head but can never change a
 *     snapshot, so an in-flight plan's pinned version resolves verbatim;
 *   - the pack carries a human review attestation whose contentDigest
 *     matches the pack bytes (an edit after review invalidates it);
 *   - publishedAt is not in the future (mirrors getSeededPack's date gate);
 *   - tenant scope: platform-global rows (tenant_id NULL) or the learner's
 *     own tenant;
 *   - the content digest is not under an ACTIVE serving quarantine
 *     (content_serving_quarantines, scope content_version) — the same gate
 *     learning-svc's correction workflow drives.
 *
 * Every read degrades to honest absence: a failed catalog read returns no
 * candidates (the planner falls back to the reviewed seed registry or
 * refuses), never an invented pack.
 */
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { contentPacks, contentServingQuarantines } from "@aivo/db";
import { computeContentDigest, type ContentPack } from "@aivo/content-pack";

/** Snapshot key for a published (id, version) — pack-store's convention. */
function versionKey(id: string, version: string): string {
  return `${id}@${version}`;
}

/** Shape + review-attestation + date eligibility for serving one pack. */
export function isServablePublishedPack(pack: unknown, now: Date): pack is ContentPack {
  if (!pack || typeof pack !== "object") return false;
  const p = pack as ContentPack;
  if (!p.id || !p.version || !Array.isArray(p.activities) || p.activities.length === 0) return false;
  const publishedAt = Date.parse(p.publishedAt ?? "");
  if (Number.isNaN(publishedAt) || publishedAt > now.getTime()) return false;
  const digest = p.review?.contentDigest;
  if (!digest) return false; // unreviewed content never serves production
  try {
    return computeContentDigest(p) === digest;
  } catch {
    return false;
  }
}

/** Digests under an ACTIVE content_version serving quarantine. */
export async function quarantinedPackDigests(
  db: any,
  digests: readonly string[],
): Promise<Set<string>> {
  const wanted = [...new Set(digests.filter((d) => typeof d === "string" && d.length > 0))];
  if (wanted.length === 0) return new Set();
  try {
    const rows: Array<{ scopeValue: string }> = await db
      .select({ scopeValue: contentServingQuarantines.scopeValue })
      .from(contentServingQuarantines)
      .where(
        and(
          eq(contentServingQuarantines.status, "active"),
          eq(contentServingQuarantines.scopeKind, "content_version"),
          inArray(contentServingQuarantines.scopeValue, wanted),
        ),
      );
    return new Set(rows.map((r) => r.scopeValue));
  } catch {
    // An unreadable quarantine register fails CLOSED for CMS candidates:
    // the caller treats every digest as potentially quarantined.
    return new Set(wanted);
  }
}

interface HeadRow {
  packKey: string;
  version: string;
  subject: string;
  gradeBand: string;
}

/** Read the immutable published snapshot for (id, version), eligibility-checked. */
async function readSnapshot(
  db: any,
  id: string,
  version: string,
  tenantId: string | null,
  now: Date,
): Promise<ContentPack | null> {
  const rows: Array<{ pack: unknown; status: string; tenantId: string | null }> = await db
    .select({
      pack: contentPacks.pack,
      status: contentPacks.status,
      tenantId: contentPacks.tenantId,
    })
    .from(contentPacks)
    .where(eq(contentPacks.packKey, versionKey(id, version)))
    .limit(1);
  const row = rows[0];
  if (!row || row.status !== "published") return null;
  if (row.tenantId && row.tenantId !== tenantId) return null;
  return isServablePublishedPack(row.pack, now) ? (row.pack as ContentPack) : null;
}

export interface PublishedCmsCandidates {
  /** Packs whose authored band equals the learner's band exactly. */
  exact: ContentPack[];
  /** Packs whose band GROUP covers the learner's band (K-2, 3-5, …). */
  inGroup: ContentPack[];
}

/**
 * Discover the published CMS packs a tutor may compose from. `subjects` is
 * the tutor definition's declared subject list — a pack outside it is never
 * a candidate, however it is graded. Quarantine filtering happens in the
 * caller (which also covers seeded candidates with one probe).
 */
export async function loadPublishedCmsCandidates(
  db: any,
  args: {
    tenantId: string | null;
    subjects: readonly string[];
    gradeBand: string | undefined;
    coversBand: (packBand: string | undefined, learnerBand: string) => boolean;
    now?: Date;
  },
): Promise<PublishedCmsCandidates> {
  const now = args.now ?? new Date();
  const subjects = args.subjects.map((s) => s.toLowerCase());
  if (subjects.length === 0) return { exact: [], inGroup: [] };
  try {
    const heads: HeadRow[] = await db
      .select({
        packKey: contentPacks.packKey,
        version: contentPacks.version,
        subject: contentPacks.subject,
        gradeBand: contentPacks.gradeBand,
      })
      .from(contentPacks)
      .where(
        and(
          eq(contentPacks.status, "published"),
          args.tenantId
            ? or(isNull(contentPacks.tenantId), eq(contentPacks.tenantId, args.tenantId))
            : isNull(contentPacks.tenantId),
        ),
      );
    const exact: ContentPack[] = [];
    const inGroup: ContentPack[] = [];
    for (const head of heads) {
      if (head.packKey.includes("@")) continue; // snapshot rows are not heads
      if (!subjects.includes(String(head.subject ?? "").toLowerCase())) continue;
      const bandExact = !args.gradeBand || head.gradeBand === args.gradeBand;
      const bandGroup =
        !bandExact && !!args.gradeBand && args.coversBand(head.gradeBand, args.gradeBand);
      if (!bandExact && !bandGroup) continue;
      const pack = await readSnapshot(db, head.packKey, head.version, args.tenantId, now);
      if (!pack) continue;
      (bandExact ? exact : inGroup).push(pack);
    }
    // Deterministic order inside each tier: newest publish first by
    // publishedAt, then id, so repeated composition is stable.
    const order = (a: ContentPack, b: ContentPack) =>
      Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.id.localeCompare(b.id);
    exact.sort(order);
    inGroup.sort(order);
    return { exact, inGroup };
  } catch {
    return { exact: [], inGroup: [] };
  }
}

/** Resolve one explicitly requested pack id through the published catalog. */
export async function loadPublishedCmsPackById(
  db: any,
  args: { tenantId: string | null; packId: string; now?: Date },
): Promise<ContentPack | null> {
  const now = args.now ?? new Date();
  if (!args.packId || args.packId.includes("@")) return null;
  try {
    const rows: Array<{ version: string; status: string }> = await db
      .select({ version: contentPacks.version, status: contentPacks.status })
      .from(contentPacks)
      .where(eq(contentPacks.packKey, args.packId))
      .limit(1);
    const head = rows[0];
    if (!head || head.status !== "published") return null;
    return readSnapshot(db, args.packId, head.version, args.tenantId, now);
  } catch {
    return null;
  }
}

/**
 * Resolve a plan's PINNED (id, version) from the immutable snapshot rows.
 * A later publish bumps the head but never rewrites a snapshot, so the
 * in-flight plan keeps teaching from exactly what it pinned; a digest
 * mismatch (either side) is `null`, never a substitution. Containment of a
 * quarantined pinned version stays with the existing correction policy —
 * this resolver does not silently drop an in-flight plan.
 */
export async function resolvePinnedCmsPack(
  db: any,
  ref: { packId: string; version: string; contentDigest?: string } | undefined,
): Promise<ContentPack | null> {
  if (!ref?.packId || !ref.version) return null;
  try {
    const rows: Array<{ pack: unknown; status: string }> = await db
      .select({ pack: contentPacks.pack, status: contentPacks.status })
      .from(contentPacks)
      .where(eq(contentPacks.packKey, versionKey(ref.packId, ref.version)))
      .limit(1);
    const row = rows[0];
    if (!row || row.status !== "published") return null;
    const pack = row.pack as ContentPack;
    if (!pack || pack.id !== ref.packId || pack.version !== ref.version) return null;
    const digest = pack.review?.contentDigest;
    if (!digest || computeContentDigest(pack) !== digest) return null;
    if (ref.contentDigest && ref.contentDigest !== digest) return null;
    return pack;
  } catch {
    return null;
  }
}

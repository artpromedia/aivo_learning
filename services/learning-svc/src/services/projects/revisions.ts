/**
 * E2 artifact revisions — the single writer of learner_project_artifact_revisions.
 *
 * Revision identity is explicit: every write names the revision it edited
 * from (`baseRevisionId`). Under a row lock on the artifact,
 * `resolveRevisionWrite` decides:
 *   fast_forward → the revision is `saved`, becomes the head, the prior head
 *                  is `superseded`;
 *   conflict     → another device/contributor wrote first. The new revision is
 *                  still SAVED (status `conflicted`) so BOTH versions are
 *                  preserved; the artifact turns `conflicted` and the head does
 *                  not move until the learner reconciles.
 * A replay of the same clientRevisionId with the same content is a no-op
 * (`duplicate`); the same key with different content is refused.
 *
 * Authorship is written by the server, block by block, never inferred from
 * presentation: an unchanged block keeps the contribution it already had
 * (an accepted tutor suggestion stays a suggestion when the learner edits a
 * different block); a changed or new block is the author's. An adult writer
 * must declare whether they entered work for the learner or scribed the
 * learner's own words. Used by the project routes and by E4 offline
 * reconciliation (which replays queued revisions through this function).
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  learnerProjectArtifactRevisions as revisions,
  learnerProjectArtifacts as artifacts,
  learnerProjectMedia as media,
} from "@aivo/db";
import { resolveRevisionWrite, type ContributionKind, type RevisionProvenance } from "@aivo/aivo-intelligence-contracts";
import { stableDigest } from "../../lib/learning-experience.js";

export type ArtifactBlock = { id: string; type: "text" | "media" | "drawing"; text?: string; mediaId?: string };
export type ArtifactContent = { blocks: ArtifactBlock[] };

/**
 * The ONLY provenance a client may declare: an adult says whether they
 * entered work for the learner or wrote down the learner's own words. A
 * learner never declares provenance (the server derives learner authorship),
 * and no client ever supplies contribution kinds for other blocks or a
 * `byUserId` — online routes and offline reconciliation share this rule.
 */
export function declaredAdultContribution(value: unknown): RevisionProvenance["contributions"] | null {
  const kind = value === "scribed_learner_words" ? "adult_scribed_learner_words" : value === "entered_for_learner" ? "adult_entered_for_learner" : null;
  return kind ? [{ kind, blockIds: [] }] : null;
}

export interface RevisionWire {
  id: string;
  artifactId: string;
  revisionNumber: number;
  baseRevisionId: string | null;
  parentRevisionIds: string[];
  status: string;
  authorKind: string;
  authorUserId: string;
  deviceId: string | null;
  clientRevisionId: string;
  content: ArtifactContent;
  mediaIds: string[];
  contentDigest: string;
  provenance: RevisionProvenance;
  changeNote: string | null;
  createdAt: string;
}

export interface ArtifactState {
  id: string;
  status: string;
  version: number;
  headRevisionId: string | null;
}

export interface WriteArtifactRevisionInput {
  tenantId: string;
  learnerId: string;
  artifactId: string;
  actorUserId: string;
  authorKind: "learner" | "adult";
  clientRevisionId: string;
  baseRevisionId: string | null;
  content: ArtifactContent;
  mediaIds: string[];
  deviceId?: string | null;
  changeNote?: string | null;
  contributions?: RevisionProvenance["contributions"];
  accessSupports?: string[];
  /** Runs inside the write transaction after a saved/conflict write (audit/outbox on the same commit). */
  afterWrite?: (tx: any, result: WriteArtifactRevisionResult) => Promise<void>;
}

export interface WriteArtifactRevisionResult {
  disposition: "saved" | "conflict" | "duplicate" | "refused_archived" | "not_found" | "invalid";
  reason?: string;
  revision?: RevisionWire;
  head?: RevisionWire | null;
  artifact?: ArtifactState;
}

const BLOCK_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const CLIENT_REVISION_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const MAX_BLOCKS = 200;
const MAX_TEXT = 10_000;
const LEARNER_KINDS = new Set<ContributionKind>(["learner_authored", "ai_suggestion_accepted", "adult_suggestion_accepted", "access_support"]);
const ADULT_KINDS = new Set<ContributionKind>(["adult_entered_for_learner", "adult_scribed_learner_words", "access_support"]);

export function toRevisionWire(row: any): RevisionWire {
  return {
    id: row.id,
    artifactId: row.artifactId,
    revisionNumber: row.revisionNumber,
    baseRevisionId: row.baseRevisionId ?? null,
    parentRevisionIds: (row.parentRevisionIds as string[]) ?? [],
    status: row.status,
    authorKind: row.authorKind,
    authorUserId: row.authorUserId,
    deviceId: row.deviceId ?? null,
    clientRevisionId: row.clientRevisionId,
    content: row.content as ArtifactContent,
    mediaIds: (row.mediaIds as string[]) ?? [],
    contentDigest: row.contentDigest,
    provenance: row.provenance as RevisionProvenance,
    changeNote: row.changeNote ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  };
}

function artifactState(row: any): ArtifactState {
  return { id: row.id, status: row.status, version: row.version, headRevisionId: row.headRevisionId ?? null };
}

/** Validate and normalize client content. Returns an error code or the clean content. */
export function validateContent(content: unknown, mediaIds: unknown): { ok: true; content: ArtifactContent; mediaIds: string[] } | { ok: false; reason: string } {
  const c = content as { blocks?: unknown } | null;
  if (!c || !Array.isArray(c.blocks)) return { ok: false, reason: "content_blocks_required" };
  if (c.blocks.length > MAX_BLOCKS) return { ok: false, reason: "too_many_blocks" };
  const ids = new Set<string>();
  const blocks: ArtifactBlock[] = [];
  const ids_ = Array.isArray(mediaIds) ? mediaIds : [];
  if (!ids_.every((m) => typeof m === "string" && /^[0-9a-f-]{36}$/i.test(m))) return { ok: false, reason: "invalid_media_ids" };
  const mediaSet = new Set<string>(ids_ as string[]);
  for (const raw of c.blocks as any[]) {
    if (!raw || typeof raw.id !== "string" || !BLOCK_ID_RE.test(raw.id) || ids.has(raw.id)) return { ok: false, reason: "invalid_block_id" };
    ids.add(raw.id);
    if (raw.type === "text") {
      if (typeof raw.text !== "string" || raw.text.length > MAX_TEXT) return { ok: false, reason: "invalid_text_block" };
      blocks.push({ id: raw.id, type: "text", text: raw.text });
    } else if (raw.type === "media" || raw.type === "drawing") {
      if (typeof raw.mediaId !== "string" || !mediaSet.has(raw.mediaId)) return { ok: false, reason: "block_media_not_declared" };
      blocks.push({ id: raw.id, type: raw.type, mediaId: raw.mediaId, ...(typeof raw.text === "string" && raw.text.length <= 280 ? { text: raw.text } : {}) });
    } else {
      return { ok: false, reason: "invalid_block_type" };
    }
  }
  return { ok: true, content: { blocks }, mediaIds: [...mediaSet] };
}

function sameBlock(a: ArtifactBlock | undefined, b: ArtifactBlock): boolean {
  return !!a && a.type === b.type && (a.text ?? null) === (b.text ?? null) && (a.mediaId ?? null) === (b.mediaId ?? null);
}

type Entry = RevisionProvenance["contributions"][number];

/** Kind + metadata a parent revision recorded for one block, if any. */
function priorEntryFor(parent: RevisionWire | null, blockId: string): Entry | null {
  if (!parent) return null;
  return parent.provenance?.contributions?.find((c) => c.blockIds.includes(blockId)) ?? null;
}

/**
 * Block-level authorship for a new revision. Unchanged blocks carry their
 * parent's contribution; changed/new blocks take an explicit per-block kind
 * from `declared` (validated per author) or the author's default.
 */
export function composeProvenance(input: {
  authorKind: "learner" | "adult";
  actorUserId: string;
  content: ArtifactContent;
  parents: RevisionWire[];
  declared?: RevisionProvenance["contributions"];
  accessSupports?: string[];
}): { ok: true; provenance: RevisionProvenance } | { ok: false; reason: string } {
  const allowed = input.authorKind === "learner" ? LEARNER_KINDS : ADULT_KINDS;
  const declared = input.declared ?? [];
  for (const d of declared) {
    if (!d || !allowed.has(d.kind) || !Array.isArray(d.blockIds)) return { ok: false, reason: "contribution_kind_not_allowed" };
  }
  const adultDefault = declared.find((d) => d.kind === "adult_entered_for_learner" || d.kind === "adult_scribed_learner_words")?.kind ?? null;
  if (input.authorKind === "adult" && !adultDefault) return { ok: false, reason: "adult_contribution_required" };
  const buckets = new Map<string, Entry>();
  const add = (template: Omit<Entry, "blockIds">, blockId: string | null) => {
    const key = `${template.kind}|${template.suggestionId ?? ""}|${template.tutorSlug ?? ""}|${template.byUserId ?? ""}`;
    const entry = buckets.get(key) ?? { ...template, blockIds: [] };
    if (blockId && !entry.blockIds.includes(blockId)) entry.blockIds.push(blockId);
    buckets.set(key, entry);
  };
  for (const block of input.content.blocks) {
    const explicit = declared.find((d) => d.blockIds.includes(block.id) && d.kind !== "access_support");
    let carried: Entry | null = null;
    for (const parent of input.parents) {
      const prior = parent.content.blocks.find((b) => b.id === block.id);
      if (sameBlock(prior, block)) {
        carried = priorEntryFor(parent, block.id);
        if (carried) break;
      }
    }
    if (explicit) {
      const { blockIds: _b, ...meta } = explicit;
      add({ ...meta, byUserId: meta.byUserId ?? input.actorUserId }, block.id);
    } else if (carried) {
      const { blockIds: _b, ...meta } = carried;
      add(meta, block.id);
    } else if (input.authorKind === "learner") {
      add({ kind: "learner_authored", byUserId: input.actorUserId }, block.id);
    } else {
      add({ kind: adultDefault!, byUserId: input.actorUserId }, block.id);
    }
  }
  // Declared entries that name no surviving block (e.g. an accepted "remove")
  // are kept: the revision still contains accepted outside help.
  for (const d of declared) {
    if (d.kind === "access_support") continue;
    if (!d.blockIds.some((id) => input.content.blocks.some((b) => b.id === id))) {
      const { blockIds: _b, ...meta } = d;
      add({ ...meta, byUserId: meta.byUserId ?? input.actorUserId }, null);
    }
  }
  const supports = [...new Set(input.accessSupports ?? [])]
    .filter((s) => typeof s === "string" && s.length > 0 && s.length <= 40)
    .slice(0, 10);
  return { ok: true, provenance: { contributions: [...buckets.values()], accessSupports: supports } };
}

async function readyMediaCheck(tx: any, projectId: string, mediaIds: string[]): Promise<boolean> {
  if (!mediaIds.length) return true;
  const rows = await tx
    .select({ id: media.id })
    .from(media)
    .where(and(inArray(media.id, mediaIds), eq(media.projectId, projectId), eq(media.status, "ready"), isNull(media.deletedAt)));
  return rows.length === mediaIds.length;
}

async function loadRevision(tx: any, id: string | null): Promise<RevisionWire | null> {
  if (!id) return null;
  const [row] = await tx.select().from(revisions).where(eq(revisions.id, id)).limit(1);
  return row ? toRevisionWire(row) : null;
}

async function nextRevisionNumber(tx: any, artifactId: string): Promise<number> {
  const [{ max }] = await tx
    .select({ max: sql<number>`coalesce(max(${revisions.revisionNumber}), 0)::int` })
    .from(revisions)
    .where(eq(revisions.artifactId, artifactId));
  return Number(max ?? 0) + 1;
}

export async function writeArtifactRevision(db: any, input: WriteArtifactRevisionInput): Promise<WriteArtifactRevisionResult> {
  if (!CLIENT_REVISION_RE.test(input.clientRevisionId)) return { disposition: "invalid", reason: "invalid_client_revision_id" };
  const valid = validateContent(input.content, input.mediaIds);
  if (!valid.ok) return { disposition: "invalid", reason: valid.reason };
  const digest = stableDigest({ content: valid.content, mediaIds: [...valid.mediaIds].sort() });
  return db.transaction(async (tx: any) => {
    const [artifact] = await tx
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, input.artifactId), eq(artifacts.tenantId, input.tenantId), eq(artifacts.learnerId, input.learnerId)))
      .for("update");
    if (!artifact) return { disposition: "not_found" as const };
    const [existing] = await tx
      .select()
      .from(revisions)
      .where(and(eq(revisions.artifactId, artifact.id), eq(revisions.clientRevisionId, input.clientRevisionId)))
      .limit(1);
    if (existing) {
      if (existing.contentDigest !== digest) return { disposition: "invalid" as const, reason: "idempotency_key_conflict" };
      return {
        disposition: "duplicate" as const,
        revision: toRevisionWire(existing),
        head: await loadRevision(tx, artifact.headRevisionId),
        artifact: artifactState(artifact),
      };
    }
    const decision = resolveRevisionWrite({
      headRevisionId: artifact.headRevisionId ?? null,
      baseRevisionId: input.baseRevisionId,
      artifactStatus: artifact.status,
    });
    if (decision === "refused_archived") return { disposition: "refused_archived" as const, artifact: artifactState(artifact) };
    const base = await loadRevision(tx, input.baseRevisionId);
    if (input.baseRevisionId && (!base || base.artifactId !== artifact.id)) return { disposition: "invalid" as const, reason: "base_revision_unknown" };
    if (!(await readyMediaCheck(tx, artifact.projectId, valid.mediaIds))) return { disposition: "invalid" as const, reason: "media_not_ready" };
    const provenance = composeProvenance({
      authorKind: input.authorKind,
      actorUserId: input.actorUserId,
      content: valid.content,
      parents: base ? [base] : [],
      declared: input.contributions,
      accessSupports: input.accessSupports,
    });
    if (!provenance.ok) return { disposition: "invalid" as const, reason: provenance.reason };
    const fastForward = decision === "fast_forward";
    const [inserted] = await tx
      .insert(revisions)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        artifactId: artifact.id,
        revisionNumber: await nextRevisionNumber(tx, artifact.id),
        baseRevisionId: input.baseRevisionId,
        parentRevisionIds: input.baseRevisionId ? [input.baseRevisionId] : [],
        status: fastForward ? "saved" : "conflicted",
        authorKind: input.authorKind,
        authorUserId: input.actorUserId,
        deviceId: input.deviceId ? String(input.deviceId).slice(0, 80) : null,
        clientRevisionId: input.clientRevisionId,
        content: valid.content,
        mediaIds: valid.mediaIds,
        contentDigest: digest,
        provenance: provenance.provenance,
        changeNote: input.changeNote ? String(input.changeNote).slice(0, 280) : null,
      })
      .returning();
    const now = new Date();
    let updated;
    if (fastForward) {
      if (artifact.headRevisionId)
        await tx.update(revisions).set({ status: "superseded" }).where(and(eq(revisions.id, artifact.headRevisionId), eq(revisions.status, "saved")));
      [updated] = await tx
        .update(artifacts)
        .set({ headRevisionId: inserted.id, status: "active", version: artifact.version + 1, updatedAt: now })
        .where(eq(artifacts.id, artifact.id))
        .returning();
    } else {
      [updated] = await tx
        .update(artifacts)
        .set({ status: "conflicted", version: artifact.version + 1, updatedAt: now })
        .where(eq(artifacts.id, artifact.id))
        .returning();
    }
    const result: WriteArtifactRevisionResult = {
      disposition: fastForward ? "saved" : "conflict",
      revision: toRevisionWire(inserted),
      head: fastForward ? toRevisionWire(inserted) : await loadRevision(tx, artifact.headRevisionId),
      artifact: artifactState(updated),
    };
    if (input.afterWrite) await input.afterWrite(tx, result);
    return result;
  });
}

/**
 * Reconcile a conflicted artifact: the learner (or a helping adult) keeps
 * content drawn from the head and ONE preserved conflicted revision. The
 * merge revision records both parents; both are kept as history (`merged`).
 */
export async function reconcileArtifact(
  db: any,
  input: Omit<WriteArtifactRevisionInput, "baseRevisionId"> & { keepRevisionIds: [string, string]; expectedVersion: number },
): Promise<WriteArtifactRevisionResult & { currentVersion?: number }> {
  if (!CLIENT_REVISION_RE.test(input.clientRevisionId)) return { disposition: "invalid", reason: "invalid_client_revision_id" };
  const valid = validateContent(input.content, input.mediaIds);
  if (!valid.ok) return { disposition: "invalid", reason: valid.reason };
  const digest = stableDigest({ content: valid.content, mediaIds: [...valid.mediaIds].sort() });
  return db.transaction(async (tx: any) => {
    const [artifact] = await tx
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, input.artifactId), eq(artifacts.tenantId, input.tenantId), eq(artifacts.learnerId, input.learnerId)))
      .for("update");
    if (!artifact) return { disposition: "not_found" as const };
    const [existing] = await tx
      .select()
      .from(revisions)
      .where(and(eq(revisions.artifactId, artifact.id), eq(revisions.clientRevisionId, input.clientRevisionId)))
      .limit(1);
    if (existing) {
      if (existing.contentDigest !== digest) return { disposition: "invalid" as const, reason: "idempotency_key_conflict" };
      return { disposition: "duplicate" as const, revision: toRevisionWire(existing), head: await loadRevision(tx, artifact.headRevisionId), artifact: artifactState(artifact) };
    }
    if (artifact.version !== input.expectedVersion) return { disposition: "invalid" as const, reason: "stale_version", currentVersion: artifact.version };
    if (artifact.status !== "conflicted") return { disposition: "invalid" as const, reason: "artifact_not_conflicted" };
    const [a, b] = input.keepRevisionIds;
    if (!a || !b || a === b) return { disposition: "invalid" as const, reason: "two_revisions_required" };
    const keep = await tx.select().from(revisions).where(and(eq(revisions.artifactId, artifact.id), inArray(revisions.id, [a, b])));
    const head = keep.find((r: any) => r.id === artifact.headRevisionId);
    const branch = keep.find((r: any) => r.id !== artifact.headRevisionId && r.status === "conflicted");
    if (keep.length !== 2 || !head || !branch) return { disposition: "invalid" as const, reason: "keep_head_and_one_conflicted_revision" };
    if (!(await readyMediaCheck(tx, artifact.projectId, valid.mediaIds))) return { disposition: "invalid" as const, reason: "media_not_ready" };
    const provenance = composeProvenance({
      authorKind: input.authorKind,
      actorUserId: input.actorUserId,
      content: valid.content,
      parents: [toRevisionWire(head), toRevisionWire(branch)],
      declared: input.contributions,
      accessSupports: input.accessSupports,
    });
    if (!provenance.ok) return { disposition: "invalid" as const, reason: provenance.reason };
    const [inserted] = await tx
      .insert(revisions)
      .values({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        artifactId: artifact.id,
        revisionNumber: await nextRevisionNumber(tx, artifact.id),
        baseRevisionId: head.id,
        parentRevisionIds: [head.id, branch.id],
        status: "saved",
        authorKind: input.authorKind,
        authorUserId: input.actorUserId,
        deviceId: input.deviceId ? String(input.deviceId).slice(0, 80) : null,
        clientRevisionId: input.clientRevisionId,
        content: valid.content,
        mediaIds: valid.mediaIds,
        contentDigest: digest,
        provenance: provenance.provenance,
        changeNote: input.changeNote ? String(input.changeNote).slice(0, 280) : "Kept parts of both versions",
      })
      .returning();
    await tx.update(revisions).set({ status: "merged" }).where(inArray(revisions.id, [head.id, branch.id]));
    const [{ open }] = await tx
      .select({ open: sql<number>`count(*)::int` })
      .from(revisions)
      .where(and(eq(revisions.artifactId, artifact.id), eq(revisions.status, "conflicted")));
    const [updated] = await tx
      .update(artifacts)
      .set({ headRevisionId: inserted.id, status: Number(open) > 0 ? "conflicted" : "active", version: artifact.version + 1, updatedAt: new Date() })
      .where(eq(artifacts.id, artifact.id))
      .returning();
    const result: WriteArtifactRevisionResult = { disposition: "saved", revision: toRevisionWire(inserted), head: toRevisionWire(inserted), artifact: artifactState(updated) };
    if (input.afterWrite) await input.afterWrite(tx, result);
    return result;
  });
}

/** Block-level comparison with each block's recorded contribution. */
export function compareRevisions(from: RevisionWire, to: RevisionWire) {
  const kindOf = (rev: RevisionWire, id: string) => priorEntryFor(rev, id)?.kind ?? null;
  const fromById = new Map(from.content.blocks.map((b) => [b.id, b]));
  const toById = new Map(to.content.blocks.map((b) => [b.id, b]));
  const blocks: Array<{ blockId: string; change: "added" | "removed" | "changed" | "unchanged"; before: ArtifactBlock | null; after: ArtifactBlock | null; contribution: string | null }> = [];
  for (const b of to.content.blocks) {
    const prior = fromById.get(b.id);
    blocks.push({ blockId: b.id, change: !prior ? "added" : sameBlock(prior, b) ? "unchanged" : "changed", before: prior ?? null, after: b, contribution: kindOf(to, b.id) });
  }
  for (const b of from.content.blocks) {
    if (!toById.has(b.id)) blocks.push({ blockId: b.id, change: "removed", before: b, after: null, contribution: kindOf(from, b.id) });
  }
  return {
    from: { id: from.id, revisionNumber: from.revisionNumber, createdAt: from.createdAt },
    to: { id: to.id, revisionNumber: to.revisionNumber, createdAt: to.createdAt },
    blocks,
    summary: {
      added: blocks.filter((b) => b.change === "added").length,
      removed: blocks.filter((b) => b.change === "removed").length,
      changed: blocks.filter((b) => b.change === "changed").length,
    },
  };
}

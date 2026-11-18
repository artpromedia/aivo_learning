/**
 * E2 — learner portfolio (contract learner-portfolio/v1).
 *
 * The portfolio is the learner's own collection: only the learner adds,
 * edits and shares entries; entries are PRIVATE by default. A share pins the
 * revision chosen at share time, so later private edits never silently
 * expand what an adult can see. Every adult read re-checks the share
 * (active, unexpired), the audience snapshot AND the adult's live
 * relationship — a removed caregiver or revoked teacher loses access on the
 * next request. Media go through short-lived, bearer-free links bound to the
 * share, the media item and the viewer. Copies already downloaded cannot be
 * recalled; the preview and the export say so.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import {
  learnerPortfolioEntries as entries,
  learnerPortfolioShares as shares,
  learnerProjectArtifactRevisions as revisions,
  learnerProjectArtifacts as artifacts,
  learnerProjectMedia as media,
} from "@aivo/db";
import { PORTFOLIO_SHARE_AUDIENCES, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";
import {
  CLIENT_KEY_RE,
  UUID_RE,
  callerOf,
  emitExperienceEvent,
  experienceEnabledForTenant,
  featureDisabled,
  isUniqueViolation,
  refuse,
  requireLearnerRelationshipAccess,
} from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { OWNER_RELS, iso, loadEntry } from "../services/projects/access.js";
import { compareRevisions, toRevisionWire } from "../services/projects/revisions.js";
import {
  AUDIENCE_RELATIONSHIPS,
  PORTFOLIO_COPY_NOTICE,
  liveRelationshipsOf,
  mediaLinksAvailable,
  mintMediaLinkToken,
  resolveShareAudience,
  verifyMediaLinkToken,
} from "../services/projects/sharing.js";
import { defaultMediaStorage, type MediaStorage } from "../services/projects/media-storage.js";
import { mediaWire, sendMediaBytes } from "./projects.js";
import { learningRouteLog } from "../lib/route-log.js";

const CONTRACT = "learner-portfolio/v1";

export interface PortfolioRouteDeps {
  storage?: MediaStorage;
}

function entryWire(e: any) {
  return {
    id: e.id,
    learnerId: e.learnerId,
    projectId: e.projectId ?? null,
    artifactId: e.artifactId,
    revisionId: e.revisionId,
    title: e.title,
    status: e.status,
    position: e.position,
    version: e.version,
    createdAt: iso(e.createdAt),
    updatedAt: iso(e.updatedAt),
  };
}

function shareWire(s: any, now = new Date()) {
  const expired = s.status === "active" && s.expiresAt && new Date(s.expiresAt) <= now;
  return {
    id: s.id,
    entryId: s.entryId,
    revisionId: s.revisionId,
    audience: s.audience,
    audienceSize: (s.audienceUserIds as string[])?.length ?? 0,
    status: expired ? "expired" : s.status,
    expiresAt: iso(s.expiresAt),
    revokedAt: iso(s.revokedAt),
    createdAt: iso(s.createdAt),
  };
}

const isShareLive = (s: any, now = new Date()) => s.status === "active" && (!s.expiresAt || new Date(s.expiresAt) > now);

export function registerPortfolioRoutes(app: FastifyInstance, db: any, deps: PortfolioRouteDeps = {}): void {
  const storage = () => deps.storage ?? defaultMediaStorage();
  const enabled = (req: FastifyRequest, context?: string | null | { learnerId?: string | null; tenantId?: string | null }) =>
    experienceEnabledForTenant(db, req, "learnerProjectsPortfolio", context);

  const revisionOfArtifact = async (artifactId: string, revisionId: string) => {
    if (!UUID_RE.test(revisionId)) return null;
    const [rev] = await db.select().from(revisions).where(and(eq(revisions.id, revisionId), eq(revisions.artifactId, artifactId))).limit(1);
    return rev ?? null;
  };

  // -------------------------------------------------------------------------
  // Entries (learner curates)
  // -------------------------------------------------------------------------
  app.post<{ Params: { learnerId: string }; Body: any }>("/api/learning/learners/:learnerId/portfolio/entries", async (request, reply) => {
    if (!(await enabled(request, request.params.learnerId))) return featureDisabled(reply, "portfolio");
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, ["self"]);
    if (!scope) return;
    const b: any = request.body ?? {};
    const title = typeof b.title === "string" && b.title.trim().length > 0 && b.title.trim().length <= 120 ? b.title.trim() : null;
    if (!(typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId)) || !UUID_RE.test(String(b.artifactId)) || !title)
      return refuse(reply, 400, "invalid_entry", "clientRequestId, artifactId, revisionId and title are required");
    const [a] = await db.select().from(artifacts).where(and(eq(artifacts.id, b.artifactId), eq(artifacts.learnerId, scope.learnerId), eq(artifacts.tenantId, scope.tenantId))).limit(1);
    if (!a) return refuse(reply, 404, "artifact_not_found", "not found");
    const rev = await revisionOfArtifact(a.id, String(b.revisionId));
    if (!rev) return refuse(reply, 404, "revision_not_found", "pick a saved version of this work");
    if (rev.status === "conflicted") return refuse(reply, 409, "revision_conflict", "choose which version to keep before adding it", { recovery: { action: "reconcile", artifactId: a.id } });
    const replay = async () => {
      const [existing] = await db.select().from(entries).where(and(eq(entries.tenantId, scope.tenantId), eq(entries.learnerId, scope.learnerId), eq(entries.clientRequestId, b.clientRequestId))).limit(1);
      if (!existing) return null;
      return existing.revisionId === rev.id && existing.artifactId === a.id
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, entry: entryWire(existing) })
        : refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different entry");
    };
    const prior = await replay();
    if (prior) return prior;
    try {
      const [row] = await db
        .insert(entries)
        .values({ tenantId: scope.tenantId, learnerId: scope.learnerId, projectId: a.projectId, artifactId: a.id, revisionId: rev.id, title, status: "private", position: Number.isInteger(b.position) ? b.position : 0, clientRequestId: b.clientRequestId })
        .returning();
      await emitLessonAudit({ db, request, eventType: "PORTFOLIO_ENTRY_SAVED", tenantId: scope.tenantId, learnerId: scope.learnerId, resourceType: "learner_portfolio_entry", resourceId: row.id, details: { artifactId: a.id } });
      return reply.code(201).send({ contract: CONTRACT, entry: entryWire(row) });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const raced = await replay();
        if (raced) return raced;
      }
      throw err;
    }
  });

  // C1 (mobile PortfolioEntries): a read that fails — the access decision
  // or any of the three reads — is a typed 503 `temporarily_unavailable`,
  // never a 500 the client maps to `null`. Additive `state` ("ok"|"empty")
  // and `readAt` say an empty list is a confirmed empty list.
  app.get<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/portfolio/entries", async (request, reply) => {
    let scope: Awaited<ReturnType<typeof requireLearnerRelationshipAccess>>;
    let rows: any[];
    let shareRows: any[];
    let arts: any[];
    try {
      scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, OWNER_RELS);
      if (!scope) return;
      rows = await db
        .select()
        .from(entries)
        .where(and(eq(entries.tenantId, scope.tenantId), eq(entries.learnerId, scope.learnerId), ne(entries.status, "removed")))
        .orderBy(asc(entries.position), desc(entries.createdAt))
        .limit(200);
      const ids = rows.map((r: any) => r.id);
      shareRows = ids.length ? await db.select().from(shares).where(inArray(shares.entryId, ids)).orderBy(desc(shares.createdAt)) : [];
      const artIds = [...new Set(rows.map((r: any) => r.artifactId))];
      arts = artIds.length ? await db.select({ id: artifacts.id, headRevisionId: artifacts.headRevisionId }).from(artifacts).where(inArray(artifacts.id, artIds as string[])) : [];
    } catch (err) {
      learningRouteLog.logger.warn({ err }, "portfolio entries read failed");
      if (reply.sent) return;
      return refuse(reply, 503, "temporarily_unavailable", "your portfolio could not be read right now", { retryable: true });
    }
    return {
      contract: CONTRACT,
      enabled: await enabled(request, { tenantId: scope.tenantId }),
      state: rows.length > 0 ? "ok" : "empty",
      readAt: new Date().toISOString(),
      entries: rows.map((e: any) => ({
        ...entryWire(e),
        // The entry shows the version the learner chose; newer private work is
        // flagged, never swapped in.
        newerVersionAvailable: arts.find((x: any) => x.id === e.artifactId)?.headRevisionId !== e.revisionId,
        shares: shareRows.filter((s: any) => s.entryId === e.id).map((s: any) => shareWire(s)),
      })),
    };
  });

  app.patch<{ Params: { entryId: string }; Body: any }>("/api/learning/portfolio/entries/:entryId", async (request, reply) => {
    const loaded = await loadEntry(db, request, reply, request.params.entryId, ["self"]);
    if (!loaded) return;
    const e = loaded.row;
    const b: any = request.body ?? {};
    if (!Number.isInteger(b.expectedVersion)) return refuse(reply, 400, "expected_version_required", "expectedVersion is required");
    const patch: Record<string, unknown> = {};
    if (b.title !== undefined) {
      const t = typeof b.title === "string" ? b.title.trim() : "";
      if (!t || t.length > 120) return refuse(reply, 400, "invalid_title", "title must be 1–120 characters");
      patch.title = t;
    }
    if (b.position !== undefined) {
      if (!Number.isInteger(b.position)) return refuse(reply, 400, "invalid_position", "position must be an integer");
      patch.position = b.position;
    }
    if (b.revisionId !== undefined && b.revisionId !== e.revisionId) {
      if (!(await enabled(request, { tenantId: e.tenantId }))) return featureDisabled(reply, "portfolio");
      const rev = await revisionOfArtifact(e.artifactId, String(b.revisionId));
      if (!rev || rev.status === "conflicted") return refuse(reply, 404, "revision_not_found", "pick a saved version of this work");
      // Existing shares keep their own pinned revision.
      patch.revisionId = rev.id;
    }
    let revokeShares = false;
    if (b.status !== undefined && b.status !== e.status) {
      if (b.status === "removed") {
        patch.status = "removed";
        patch.removedAt = new Date();
        revokeShares = true;
      } else if (b.status === "private" && e.status === "removed") {
        patch.status = "private";
        patch.removedAt = null;
      } else return refuse(reply, 409, "illegal_transition", "entries are private, shared by sharing, or removed");
    }
    if (!Object.keys(patch).length) return { contract: CONTRACT, entry: entryWire(e) };
    let updated: any;
    let revokedShareIds: string[] = [];
    await db.transaction(async (tx: any) => {
      [updated] = await tx
        .update(entries)
        .set({ ...patch, version: e.version + 1, updatedAt: new Date() })
        .where(and(eq(entries.id, e.id), eq(entries.version, b.expectedVersion)))
        .returning();
      if (updated && revokeShares)
        revokedShareIds = (
          await tx
            .update(shares)
            .set({ status: "revoked", revokedAt: new Date(), revokedByUserId: loaded.scope.caller.sub })
            .where(and(eq(shares.entryId, e.id), eq(shares.status, "active")))
            .returning({ id: shares.id })
        ).map((s: { id: string }) => s.id);
    });
    if (!updated) {
      const [current] = await db.select({ version: entries.version }).from(entries).where(eq(entries.id, e.id));
      return refuse(reply, 409, "stale_version", "this entry changed; re-read it", { currentVersion: current?.version });
    }
    await emitLessonAudit({ db, request, eventType: "PORTFOLIO_ENTRY_UPDATED", tenantId: e.tenantId, learnerId: e.learnerId, resourceType: "learner_portfolio_entry", resourceId: e.id, details: { fields: Object.keys(patch), sharesRevoked: revokedShareIds.length } });
    // Removing an entry withdraws every live share of it; each withdrawal is audited like a direct revoke.
    for (const shareId of revokedShareIds)
      await emitLessonAudit({ db, request, eventType: "PORTFOLIO_SHARE_REVOKED", tenantId: e.tenantId, learnerId: e.learnerId, resourceType: "learner_portfolio_share", resourceId: shareId, details: { by: loaded.scope.relationship, reason: "entry_removed" } });
    return { contract: CONTRACT, entry: entryWire(updated), sharesRevoked: revokeShares };
  });

  app.get<{ Params: { entryId: string }; Querystring: { from?: string; to?: string } }>("/api/learning/portfolio/entries/:entryId/compare", async (request, reply) => {
    const loaded = await loadEntry(db, request, reply, request.params.entryId, OWNER_RELS);
    if (!loaded) return;
    const e = loaded.row;
    const from = await revisionOfArtifact(e.artifactId, String(request.query.from ?? ""));
    const to = await revisionOfArtifact(e.artifactId, String(request.query.to ?? e.revisionId));
    if (!from || !to) return refuse(reply, 404, "revision_not_found", "both versions must belong to this work");
    return { contract: CONTRACT, entryId: e.id, ...compareRevisions(toRevisionWire(from), toRevisionWire(to)) };
  });

  // -------------------------------------------------------------------------
  // Shares
  // -------------------------------------------------------------------------
  const mediaOfRevision = async (rev: any) => {
    const ids = (rev.mediaIds as string[]) ?? [];
    return ids.length ? db.select().from(media).where(inArray(media.id, ids)) : [];
  };

  app.post<{ Params: { entryId: string }; Body: any }>("/api/learning/portfolio/entries/:entryId/shares/preview", async (request, reply) => {
    const loaded = await loadEntry(db, request, reply, request.params.entryId, ["self"]);
    if (!loaded) return;
    const { row: e, scope } = loaded;
    const b: any = request.body ?? {};
    if (!PORTFOLIO_SHARE_AUDIENCES.includes(b.audience)) return refuse(reply, 400, "invalid_audience", "choose who to share with");
    const audience = b.audience as PortfolioShareAudience;
    const members = await resolveShareAudience(db, scope.learnerId, scope.learner.userId, audience, typeof b.userId === "string" ? b.userId : null);
    const [rev] = await db.select().from(revisions).where(eq(revisions.id, e.revisionId)).limit(1);
    const mediaRows = await mediaOfRevision(rev);
    // A preview shows exactly which work would reach which adults: audited
    // (ids and audience only) so a later share can be traced to what was shown.
    await emitLessonAudit({ db, request, eventType: "PORTFOLIO_SHARE_PREVIEWED", tenantId: e.tenantId, learnerId: e.learnerId, resourceType: "learner_portfolio_entry", resourceId: e.id, details: { audience, revisionId: rev.id, audienceSize: members.length } });
    return {
      contract: CONTRACT,
      entryId: e.id,
      audience,
      members: members.map((m) => ({ userId: m.userId, displayName: m.displayName, relationship: m.relationship })),
      audienceAvailable: members.length > 0,
      unavailableReason: members.length ? null : "no_adult_with_this_relationship",
      revision: { id: rev.id, revisionNumber: rev.revisionNumber, createdAt: iso(rev.createdAt), content: rev.content },
      media: mediaRows.map(mediaWire),
      mediaReady: mediaRows.every((m: any) => m.status === "ready" && !m.deletedAt),
      copyNotice: PORTFOLIO_COPY_NOTICE,
    };
  });

  app.post<{ Params: { entryId: string }; Body: any }>("/api/learning/portfolio/entries/:entryId/shares", async (request, reply) => {
    if (!(await enabled(request))) return featureDisabled(reply, "portfolio");
    const loaded = await loadEntry(db, request, reply, request.params.entryId, ["self"]);
    if (!loaded) return;
    const { row: e, scope } = loaded;
    const b: any = request.body ?? {};
    if (!(typeof b.clientRequestId === "string" && CLIENT_KEY_RE.test(b.clientRequestId)) || !PORTFOLIO_SHARE_AUDIENCES.includes(b.audience))
      return refuse(reply, 400, "invalid_share", "clientRequestId and audience are required");
    if (e.status === "removed") return refuse(reply, 409, "illegal_transition", "this entry was removed");
    const expiresAt = b.expiresAt ? new Date(b.expiresAt) : null;
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) return refuse(reply, 400, "invalid_expiry", "expiresAt must be in the future");
    const [existing] = await db.select().from(shares).where(and(eq(shares.entryId, e.id), eq(shares.clientRequestId, b.clientRequestId))).limit(1);
    if (existing)
      return existing.audience === b.audience
        ? reply.code(200).send({ contract: CONTRACT, replayed: true, share: shareWire(existing) })
        : refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different share");
    const members = await resolveShareAudience(db, scope.learnerId, scope.learner.userId, b.audience, typeof b.userId === "string" ? b.userId : null);
    if (!members.length) return refuse(reply, 422, "share_audience_unauthorized", "no adult with that relationship can see this right now", { recovery: { action: "choose_another_audience" } });
    const [rev] = await db.select().from(revisions).where(eq(revisions.id, e.revisionId)).limit(1);
    const mediaRows = await mediaOfRevision(rev);
    if (mediaRows.some((m: any) => m.status !== "ready" || m.deletedAt)) return refuse(reply, 409, "media_not_ready", "a file in this version is not ready to share");
    let row: any;
    await db.transaction(async (tx: any) => {
      [row] = await tx
        .insert(shares)
        .values({
          tenantId: e.tenantId,
          learnerId: e.learnerId,
          entryId: e.id,
          revisionId: e.revisionId,
          audience: b.audience,
          audienceUserIds: members.map((m) => m.userId),
          createdByUserId: scope.caller.sub,
          createdByKind: "learner",
          status: "active",
          expiresAt,
          clientRequestId: b.clientRequestId,
        })
        .returning();
      await tx.update(entries).set({ status: "shared", updatedAt: new Date() }).where(eq(entries.id, e.id));
      await emitExperienceEvent(tx, { feature: "portfolio", event: "portfolio_shared", tenantId: e.tenantId, aggregateType: "learner_portfolio_share", aggregateId: row.id, transitionKey: "shared", contract: CONTRACT, categories: { audience: b.audience, audienceSize: members.length } });
    });
    await emitLessonAudit({ db, request, eventType: "PORTFOLIO_SHARED", tenantId: e.tenantId, learnerId: e.learnerId, resourceType: "learner_portfolio_share", resourceId: row.id, details: { audience: b.audience, audienceSize: members.length } });
    return reply.code(201).send({ contract: CONTRACT, share: shareWire(row), members: members.map((m) => ({ displayName: m.displayName, relationship: m.relationship })), copyNotice: PORTFOLIO_COPY_NOTICE });
  });

  app.post<{ Params: { shareId: string } }>("/api/learning/portfolio/shares/:shareId/revoke", async (request, reply) => {
    if (!UUID_RE.test(request.params.shareId)) return refuse(reply, 404, "share_not_found", "not found");
    const [s] = await db.select().from(shares).where(eq(shares.id, request.params.shareId)).limit(1);
    if (!s) return refuse(reply, 404, "share_not_found", "not found");
    const scope = await requireLearnerRelationshipAccess(db, request, reply, s.learnerId, OWNER_RELS);
    if (!scope) return;
    if (s.status !== "active") return { contract: CONTRACT, share: shareWire(s), replayed: true };
    let row: any;
    await db.transaction(async (tx: any) => {
      [row] = await tx.update(shares).set({ status: "revoked", revokedAt: new Date(), revokedByUserId: scope.caller.sub }).where(and(eq(shares.id, s.id), eq(shares.status, "active"))).returning();
      const stillShared = await tx.select({ id: shares.id }).from(shares).where(and(eq(shares.entryId, s.entryId), eq(shares.status, "active"))).limit(1);
      if (!stillShared.length) await tx.update(entries).set({ status: "private", updatedAt: new Date() }).where(and(eq(entries.id, s.entryId), eq(entries.status, "shared")));
      await emitExperienceEvent(tx, { feature: "portfolio", event: "portfolio_share_revoked", tenantId: s.tenantId, aggregateType: "learner_portfolio_share", aggregateId: s.id, transitionKey: "revoked", contract: CONTRACT });
    });
    await emitLessonAudit({ db, request, eventType: "PORTFOLIO_SHARE_REVOKED", tenantId: s.tenantId, learnerId: s.learnerId, resourceType: "learner_portfolio_share", resourceId: s.id, details: { by: scope.relationship } });
    return { contract: CONTRACT, share: shareWire(row ?? s), copyNotice: PORTFOLIO_COPY_NOTICE };
  });

  /** Adult side: active share + audience snapshot + live relationship, on every read. */
  const authorizeShareViewer = async (request: any, reply: any, shareId: string) => {
    const caller = callerOf(request);
    if (!caller || caller.isService) {
      refuse(reply, 401, "authentication_required", "sign in to continue");
      return null;
    }
    if (!UUID_RE.test(shareId)) {
      refuse(reply, 404, "share_not_found", "not found");
      return null;
    }
    const [s] = await db.select().from(shares).where(eq(shares.id, shareId)).limit(1);
    if (!s) {
      refuse(reply, 404, "share_not_found", "not found");
    }
    if (!s) return null;
    const rels = await liveRelationshipsOf(db, caller.sub, s.learnerId);
    const isLearner = rels.includes("self");
    const inAudience = ((s.audienceUserIds as string[]) ?? []).includes(caller.sub);
    const relOk = AUDIENCE_RELATIONSHIPS[s.audience as PortfolioShareAudience].some((r) => rels.includes(r));
    if (!isLearner && !(inAudience && relOk)) {
      refuse(reply, 404, "share_not_found", "not found");
      return null;
    }
    if (!isShareLive(s)) {
      if (s.status === "active") await db.update(shares).set({ status: "expired" }).where(and(eq(shares.id, s.id), eq(shares.status, "active")));
      refuse(reply, 410, "share_revoked", "this share has ended", { status: s.status === "active" ? "expired" : s.status });
      return null;
    }
    return { share: s, caller, isLearner };
  };

  app.get<{ Querystring: { learnerId?: string } }>("/api/learning/portfolio/shared-with-me", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller || caller.isService) return refuse(reply, 401, "authentication_required", "sign in to continue");
    const learnerId = String(request.query.learnerId ?? "");
    if (!UUID_RE.test(learnerId)) return refuse(reply, 400, "invalid_learner_id", "learnerId is required");
    const rels = await liveRelationshipsOf(db, caller.sub, learnerId);
    if (!rels.length) return refuse(reply, 404, "learner_not_found", "not found");
    const rows = await db.select().from(shares).where(and(eq(shares.learnerId, learnerId), eq(shares.status, "active"))).orderBy(desc(shares.createdAt)).limit(200);
    const visible = rows.filter(
      (s: any) => isShareLive(s) && ((s.audienceUserIds as string[]) ?? []).includes(caller.sub) && AUDIENCE_RELATIONSHIPS[s.audience as PortfolioShareAudience].some((r) => rels.includes(r)),
    );
    const entryIds = visible.map((s: any) => s.entryId);
    const entryRows = entryIds.length ? await db.select({ id: entries.id, title: entries.title }).from(entries).where(inArray(entries.id, entryIds)) : [];
    return {
      contract: CONTRACT,
      learnerId,
      shares: visible.map((s: any) => ({ ...shareWire(s), title: entryRows.find((x: any) => x.id === s.entryId)?.title ?? null })),
    };
  });

  app.get<{ Params: { shareId: string } }>("/api/learning/portfolio/shares/:shareId", async (request, reply) => {
    const viewer = await authorizeShareViewer(request, reply, request.params.shareId);
    if (!viewer) return;
    const s = viewer.share;
    const [e] = await db.select().from(entries).where(eq(entries.id, s.entryId)).limit(1);
    const [rev] = await db.select().from(revisions).where(eq(revisions.id, s.revisionId)).limit(1);
    const mediaRows = (await mediaOfRevision(rev)).filter((m: any) => m.status === "ready" && !m.deletedAt);
    if (!viewer.isLearner)
      await emitLessonAudit({ db, request, eventType: "PORTFOLIO_SHARED_READ", tenantId: s.tenantId, learnerId: s.learnerId, resourceType: "learner_portfolio_share", resourceId: s.id, details: { audience: s.audience } });
    return {
      contract: CONTRACT,
      share: shareWire(s),
      entry: { id: e.id, title: e.title },
      // The pinned revision — never the learner's newer private edits.
      revision: { id: rev.id, revisionNumber: rev.revisionNumber, createdAt: iso(rev.createdAt), content: rev.content, provenance: rev.provenance },
      media: mediaRows.map((m: any) => {
        const link = mintMediaLinkToken(s.id, m.id, viewer.caller.sub);
        return {
          ...mediaWire(m),
          link: link ? { href: `/api/learning/portfolio/shares/${s.id}/media/${m.id}?token=${encodeURIComponent(link.token)}`, expiresAt: link.expiresAt } : null,
        };
      }),
      mediaLinksAvailable: mediaLinksAvailable(),
      copyNotice: PORTFOLIO_COPY_NOTICE,
    };
  });

  app.get<{ Params: { shareId: string; mediaId: string }; Querystring: { token?: string } }>("/api/learning/portfolio/shares/:shareId/media/:mediaId", async (request, reply) => {
    const viewer = await authorizeShareViewer(request, reply, request.params.shareId);
    if (!viewer) return;
    const s = viewer.share;
    const mediaId = request.params.mediaId;
    const [rev] = await db.select({ mediaIds: revisions.mediaIds }).from(revisions).where(eq(revisions.id, s.revisionId)).limit(1);
    if (!UUID_RE.test(mediaId) || !((rev?.mediaIds as string[]) ?? []).includes(mediaId)) return refuse(reply, 404, "media_not_found", "this file is not part of the shared version");
    const verdict = verifyMediaLinkToken(request.query.token, s.id, mediaId, viewer.caller.sub);
    if (verdict === "unavailable") return refuse(reply, 503, "media_links_unavailable", "file links are not configured");
    if (verdict === "expired") return refuse(reply, 410, "media_link_expired", "this link expired; open the share again for a fresh one", { recovery: { action: "reload_share" } });
    if (verdict !== "valid") return refuse(reply, 403, "media_link_invalid", "this link is not valid for you");
    const [m] = await db.select().from(media).where(eq(media.id, mediaId)).limit(1);
    if (!m || m.status !== "ready" || m.deletedAt) return refuse(reply, 410, "media_not_ready", "this file is no longer available");
    const bytes = await storage().get(m.storageKey);
    if (!bytes) return refuse(reply, 404, "media_not_found", "the stored file is missing");
    return sendMediaBytes(reply, bytes, m.detectedMime ?? m.declaredMime);
  });

  // -------------------------------------------------------------------------
  // Export (existing policy: learner self or guardian)
  // -------------------------------------------------------------------------
  app.get<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/portfolio/export", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, OWNER_RELS);
    if (!scope) return;
    const rows = await db.select().from(entries).where(and(eq(entries.tenantId, scope.tenantId), eq(entries.learnerId, scope.learnerId), ne(entries.status, "removed"))).orderBy(asc(entries.position));
    const revIds = rows.map((r: any) => r.revisionId);
    const revRows = revIds.length ? await db.select().from(revisions).where(inArray(revisions.id, revIds)) : [];
    const mediaIds = [...new Set(revRows.flatMap((r: any) => (r.mediaIds as string[]) ?? []))] as string[];
    const mediaRows = mediaIds.length
      ? await db
          .select()
          .from(media)
          .where(and(inArray(media.id, mediaIds), eq(media.status, "ready"), isNull(media.deletedAt)))
      : [];
    const shareRows = rows.length ? await db.select().from(shares).where(inArray(shares.entryId, rows.map((r: any) => r.id))) : [];
    reply.header("cache-control", "private, no-store");
    return {
      contract: CONTRACT,
      learnerId: scope.learnerId,
      exportedAt: new Date().toISOString(),
      entries: rows.map((e: any) => {
        const rev = revRows.find((r: any) => r.id === e.revisionId);
        return {
          entry: entryWire(e),
          revision: rev ? toRevisionWire(rev) : null,
          media: rev ? mediaRows.filter((m: any) => ((rev.mediaIds as string[]) ?? []).includes(m.id)).map(mediaWire) : [],
          shares: shareRows.filter((s: any) => s.entryId === e.id).map((s: any) => shareWire(s)),
        };
      }),
      mediaBytes: "Files are downloaded one at a time from /api/learning/media/:id by the learner or a guardian.",
      copyNotice: PORTFOLIO_COPY_NOTICE,
    };
  });
}

/**
 * P6 (D05 handoff) — content workflow (content-workflow/v1):
 *
 *   GET  /api/admin/content-cms/packs/:id/workflow
 *   POST /api/admin/content-cms/packs/:id/tasks         (content.author)
 *   POST /api/admin/content-cms/packs/:id/reviews       (content.review)
 *   POST /api/admin/content-cms/packs/:id/publications  (content.publish + step-up)
 *   POST /api/admin/content-cms/packs/:id/withdrawals   (content.withdraw + step-up)
 *
 * The spine, enforced transactionally:
 *   - every write binds the EXACT head it was decided against:
 *     `expectedVersion` must equal the stored head version (409
 *     stale_version{currentVersion}) and `contentDigest` must equal the
 *     digest recomputed over the STORED pack (409 digest_mismatch) — a form
 *     value is never trusted;
 *   - separation of duties from AUTHORITATIVE identity: the reviewer is
 *     never the pack's author (the actor the import/version-bump audit
 *     attributes — 403 reviewer_is_author), and the publisher is never the
 *     approving reviewer (403 publisher_is_reviewer);
 *   - a publication binds reviewId + digest + version to the immutable
 *     `<id>@<version>` snapshot the pack store freezes, in ONE transaction
 *     with the audit row and the idempotency receipt; an unapproved or
 *     differently-bound review is 409 review_not_approved;
 *   - withdrawal/quarantine invalidates serving through the EXISTING
 *     content_serving_quarantines register the tutor catalog consults
 *     (scope content_version, value = the content digest) — it never claims
 *     erasure or re-qualification;
 *   - W idempotency: `Idempotency-Key` matching /^[A-Za-z0-9_.:-]{16,128}$/
 *     is REQUIRED (428 idempotency_key_required), scoped to (actor, route);
 *     same key + same body replays the stored `{id}` receipt, same key +
 *     different body is 409 idempotency_conflict, and a denial never
 *     consumes the key;
 *   - publication and withdrawal require a fresh single-use step-up grant
 *     in the dedicated `content:publish` scope (HIGH_RISK_OPERATIONS
 *     "content.publish"); tasks and reviews need the capability only.
 *
 * Serving eligibility in the workflow read is computed with the SAME rules
 * tutor-svc's publishedPackCatalog enforces (published head, immutable
 * snapshot, digest binding, non-future publishedAt, no active
 * content_version quarantine); an unreadable register reads "unknown",
 * never servable. Publish ≠ servable.
 */
import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  contentPacks,
  contentPackPublications,
  contentPackReviews,
  contentPackTasks,
  contentPackWithdrawals,
  contentServingQuarantines,
  idempotencyKeys,
  learningCorrectionIncidents,
} from "@aivo/db";
import { decidePlatformCapability, type PlatformCapability } from "@aivo/security";
import { requireAnyCapability, requireCapability } from "../lib/auth.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { createPackStore, computeContentDigest, type PackStore } from "../lib/pack-store.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

export const CONTENT_WORKFLOW_CONTRACT = "content-workflow/v1" as const;

const KEY_RE = /^[A-Za-z0-9_.:-]{16,128}$/;
const IDEMPOTENCY_TTL_MS = 24 * 3600_000;
const TASK_KINDS = new Set(["author", "review"]);
const REVIEW_DECISIONS = new Set(["approved", "changes_requested"]);
const WITHDRAWAL_MODES = new Set(["withdraw", "quarantine"]);

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function canonicalBodyDigest(body: unknown): string {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return sha256(JSON.stringify(canonical(body)));
}

function keyFrom(req: any): string | null {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  return typeof key === "string" && KEY_RE.test(key) ? key : null;
}

/** The pack's authoritative author: the actor the latest import /
 *  version-bump audit row attributes — never a form value. */
async function authoritativeAuthor(db: any, packId: string): Promise<string | null> {
  const [row] = await db
    .select({ actorId: adminAuditLog.actorId })
    .from(adminAuditLog)
    .where(
      and(
        eq(adminAuditLog.resourceType, "content_pack"),
        eq(adminAuditLog.resourceId, packId),
        inArray(adminAuditLog.action, ["content_pack.imported", "content_pack.version_bumped"]),
      ),
    )
    .orderBy(desc(adminAuditLog.seq))
    .limit(1);
  return row?.actorId ?? null;
}

async function auditWorkflow(
  tx: any,
  event: { action: string; actor: any; resourceId: string; details: Record<string, unknown> },
): Promise<void> {
  await appendAudit(tx, "admin_audit_log", adminAuditLog, {
    action: event.action,
    actorId: event.actor.sub,
    actorEmail: event.actor.email ?? "",
    actorRole: event.actor.role ?? "",
    onBehalfOfId: null,
    resourceType: "content_pack",
    resourceId: event.resourceId,
    details: event.details,
    ipAddress: null,
    userAgent: null,
    tenantId: null,
  });
}

/** Review finding 1: thrown inside the publish transaction when the pack
 *  head no longer matches the version/digest the route verified — the
 *  snapshot, publication row, audit and receipt all roll back with it. */
export class StaleHeadError extends Error {
  constructor(readonly currentVersion: string | null) {
    super("the pack changed before the publication committed");
    this.name = "StaleHeadError";
  }
}

/**
 * The in-transaction head binding (review finding 1): re-reads the pack head
 * under the SAME transaction `store.publish` runs in and throws when it no
 * longer matches the verified version/digest — a concurrent import between
 * the route's precheck and the publish transaction aborts everything.
 * Exported so the interleaving test can drive the REAL guard.
 */
export function publicationHeadGuard(expected: { packKey: string; version: string; contentDigest: string }) {
  return async (tx: any): Promise<void> => {
    const [head] = await tx
      .select({ version: contentPacks.version, pack: contentPacks.pack })
      .from(contentPacks)
      .where(eq(contentPacks.packKey, expected.packKey))
      .limit(1);
    if (
      !head ||
      head.version !== expected.version ||
      computeContentDigest(head.pack) !== expected.contentDigest
    ) {
      throw new StaleHeadError(head?.version ?? null);
    }
  };
}

export function registerContentWorkflowRoutes(app: FastifyInstance, db: any): void {
  const store: PackStore = createPackStore(db ?? undefined);

  const idemTenant = (actorSub: string) => `platform:${actorSub}`;

  async function readStored(actorSub: string, route: string, key: string) {
    const rows = await db
      .select({
        responseBody: idempotencyKeys.responseBody,
        responseStatus: idempotencyKeys.responseStatus,
        expiresAt: idempotencyKeys.expiresAt,
      })
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.tenantId, idemTenant(actorSub)),
          eq(idempotencyKeys.route, route),
          eq(idempotencyKeys.idempotencyKey, key),
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row || row.expiresAt <= new Date()) return null;
    return { status: row.responseStatus, body: row.responseBody as any };
  }

  function sendStored(reply: any, stored: { status: number; body: any }) {
    const { __idem, ...publicBody } = stored.body ?? {};
    void __idem;
    return reply.code(stored.status).send(publicBody);
  }

  async function storeReceipt(
    tx: any,
    actorSub: string,
    route: string,
    key: string,
    bodySha256: string,
    status: number,
    body: Record<string, unknown>,
  ) {
    await tx.insert(idempotencyKeys).values({
      tenantId: idemTenant(actorSub),
      route,
      idempotencyKey: key,
      responseStatus: status,
      responseBody: { ...body, __idem: { bodySha256 } },
      expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
    });
  }

  /** A 23505 on the idempotency store itself (two same-key requests racing). */
  function isIdemKeyRace(err: any): boolean {
    let cursor: any = err;
    for (let depth = 0; cursor && depth < 4; depth += 1) {
      if (
        cursor.code === "23505" &&
        String(cursor.constraint_name ?? cursor.constraint ?? "").includes("idempotency_keys")
      ) {
        return true;
      }
      cursor = cursor.cause;
    }
    return false;
  }

  /** Deterministic unique-key race recovery: the loser replays the winner's
   *  stored receipt when the identity matches, or gets the typed conflict —
   *  never a 500. */
  async function replayKeyRace(reply: any, actorSub: string, route: string, key: string, digest: string) {
    const stored = await readStored(actorSub, route, key);
    if (!stored || stored.body?.__idem?.bodySha256 !== digest) {
      return reply.code(409).send({
        error: "this Idempotency-Key was already used with a different request",
        code: "idempotency_conflict",
      });
    }
    return sendStored(reply, stored);
  }

  /** Shared write preamble. Returns null after replying. */
  async function writeContext(
    req: any,
    reply: any,
    capability: PlatformCapability,
    route: string,
    opts: { stepUp?: boolean } = {},
  ) {
    if (!db) {
      reply.code(503).send({ error: "content workflow store unavailable", retryable: true });
      return null;
    }
    const actor = await requireCapability(req, reply, capability);
    if (!actor) return null;
    if (opts.stepUp && !(await verifyStepUpViaIdentity(req, "content:publish"))) {
      reply.code(401).send({ error: "step_up_required", scope: "content:publish" });
      return null;
    }
    const key = keyFrom(req);
    if (!key) {
      reply.code(428).send({ error: "a valid Idempotency-Key is required", code: "idempotency_key_required" });
      return null;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    // Review finding 2: the key binds the COMPLETE operation identity —
    // route namespace, URL pack target and canonical body — so the same
    // body/key aimed at a different pack can never replay another target's
    // receipt (and the target is read BEFORE any replay decision).
    const { id } = req.params as { id: string };
    const digest = canonicalBodyDigest({ __route: route, __target: id, body });
    const stored = await readStored(actor.sub, route, key);
    if (stored) {
      if (stored.body?.__idem?.bodySha256 !== digest) {
        reply.code(409).send({
          error: "this Idempotency-Key was already used with a different request",
          code: "idempotency_conflict",
        });
        return null;
      }
      sendStored(reply, stored);
      return null;
    }
    const record = await store.get(id);
    if (!record) {
      reply.code(404).send({ error: "Pack not found" });
      return null;
    }
    const expectedVersion = typeof body.expectedVersion === "string" ? body.expectedVersion : "";
    if (!expectedVersion || expectedVersion !== record.version) {
      reply.code(409).send({
        error: "the pack changed since you loaded it",
        code: "stale_version",
        currentVersion: record.version,
      });
      return null;
    }
    const storedDigest = computeContentDigest(record.pack);
    if (typeof body.contentDigest !== "string" || body.contentDigest !== storedDigest) {
      reply.code(409).send({
        error: "contentDigest does not match the stored content",
        code: "digest_mismatch",
      });
      return null;
    }
    return { actor, key, body, bodyDigest: digest, record, storedDigest };
  }

  // ── Workflow read. ─────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/workflow",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!db) return reply.code(503).send({ error: "content workflow store unavailable", retryable: true });
      const actor = await requireAnyCapability(req, reply, ["content.read", "content.manage"]);
      if (!actor) return;
      const { id } = req.params;
      const record = await store.get(id);
      if (!record) return reply.code(404).send({ error: "Pack not found" });
      const headDigest = computeContentDigest(record.pack);

      const [tasks, reviews, publications] = await Promise.all([
        db.select().from(contentPackTasks).where(eq(contentPackTasks.packKey, id)).orderBy(contentPackTasks.createdAt),
        db.select().from(contentPackReviews).where(eq(contentPackReviews.packKey, id)).orderBy(contentPackReviews.decidedAt),
        db
          .select()
          .from(contentPackPublications)
          .where(eq(contentPackPublications.packKey, id))
          .orderBy(desc(contentPackPublications.publishedAt))
          .limit(1),
      ]);
      const publication = publications[0] ?? null;

      // Serving eligibility — the SAME rules tutor-svc's publishedPackCatalog
      // enforces, with the register failing CLOSED into "unknown".
      let serving: Record<string, unknown> | null = null;
      {
        let eligibility = "not_published";
        let quarantine: Record<string, unknown> | null = null;
        if (publication) {
          const snapshot = await store.getVersion(id, publication.version);
          if (!snapshot) eligibility = "snapshot_missing";
          else if (computeContentDigest(snapshot.pack) !== publication.contentDigest)
            eligibility = "digest_mismatch";
          else if (new Date(publication.publishedAt).getTime() > Date.now())
            eligibility = "future_published_at";
          else {
            try {
              const [q] = await db
                .select()
                .from(contentServingQuarantines)
                .where(
                  and(
                    eq(contentServingQuarantines.status, "active"),
                    eq(contentServingQuarantines.scopeKind, "content_version"),
                    eq(contentServingQuarantines.scopeValue, publication.contentDigest),
                  ),
                )
                .limit(1);
              if (q) {
                eligibility = "quarantined";
                quarantine = { id: q.incidentId, status: q.status, scopeValue: q.scopeValue };
              } else {
                eligibility = "servable";
              }
            } catch {
              eligibility = "unknown";
            }
          }
        }
        serving = {
          resolver: "tutor-svc/publishedPackCatalog@v1",
          eligibility,
          quarantine,
          evaluatedAt: new Date().toISOString(),
        };
      }

      const capabilities = (
        ["content.author", "content.review", "content.publish", "content.withdraw"] as const
      ).filter((cap) => decidePlatformCapability(actor as never, cap).allowed);
      const approvedReview = [...reviews]
        .reverse()
        .find(
          (r: any) =>
            r.decision === "approved" && r.version === record.version && r.contentDigest === headDigest,
        );
      const allowedActions: string[] = [];
      if (capabilities.includes("content.author")) allowedActions.push("create_task");
      if (capabilities.includes("content.review")) allowedActions.push("review");
      if (
        capabilities.includes("content.publish") &&
        approvedReview &&
        !publication &&
        approvedReview.reviewerId !== actor.sub
      )
        allowedActions.push("publish");
      if (capabilities.includes("content.withdraw") && publication) allowedActions.push("withdraw");

      return {
        contract: CONTENT_WORKFLOW_CONTRACT,
        packId: id,
        version: record.version,
        contentDigest: headDigest,
        tasks: tasks.map((t: any) => ({
          id: t.id,
          kind: t.kind,
          cell: t.cell ?? null,
          assigneeId: t.assigneeId ?? null,
          status: t.status,
          createdAt: new Date(t.createdAt).toISOString(),
        })),
        reviews: reviews.map((r: any) => ({
          id: r.id,
          reviewerId: r.reviewerId,
          contentDigest: r.contentDigest,
          version: r.version,
          decision: r.decision,
          decidedAt: new Date(r.decidedAt).toISOString(),
        })),
        publication: publication
          ? {
              id: publication.id,
              publisherId: publication.publisherId,
              reviewerId: publication.reviewerId,
              reviewId: publication.reviewId,
              contentDigest: publication.contentDigest,
              version: publication.version,
              publishedAt: new Date(publication.publishedAt).toISOString(),
            }
          : null,
        serving,
        caller: { id: actor.sub, capabilities },
        allowedActions,
        asOf: new Date().toISOString(),
      };
    },
  );

  // ── Task create. ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/tasks",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const ctx = await writeContext(req, reply, "content.author", "admin.content.task");
      if (!ctx) return;
      const { body } = ctx;
      const kind = typeof body.kind === "string" ? body.kind : "";
      if (!TASK_KINDS.has(kind)) {
        return reply.code(422).send({ error: "kind must be author or review", code: "validation" });
      }
      let cell: Record<string, string> | null = null;
      if (body.cell !== undefined && body.cell !== null) {
        const c = body.cell as Record<string, unknown>;
        const fields = ["skillId", "gradeBand", "language", "responseMode"] as const;
        const values = fields.map((f) => (typeof c?.[f] === "string" ? (c[f] as string).trim() : ""));
        if (values.every((v) => v === "")) cell = null;
        else if (values.some((v) => v === "")) {
          return reply.code(422).send({
            error: "a coverage cell needs all of skillId, gradeBand, language and responseMode",
            code: "validation",
          });
        } else {
          cell = Object.fromEntries(fields.map((f, i) => [f, values[i]!])) as Record<string, string>;
        }
      }
      let result: { id: string };
      try {
        result = await db.transaction(async (tx: any) => {
        const [task] = await tx
          .insert(contentPackTasks)
          .values({ packKey: ctx.record.id, kind, cell, createdBy: ctx.actor.sub })
          .returning({ id: contentPackTasks.id });
        await auditWorkflow(tx, {
          action: "content_pack.task_created",
          actor: ctx.actor,
          resourceId: ctx.record.id,
          details: { taskId: task.id, kind, cell },
        });
        await storeReceipt(tx, ctx.actor.sub, "admin.content.task", ctx.key, ctx.bodyDigest, 201, {
          id: task.id,
        });
        return task;
        });
      } catch (err: any) {
        if (isIdemKeyRace(err)) {
          return replayKeyRace(reply, ctx.actor.sub, "admin.content.task", ctx.key, ctx.bodyDigest);
        }
        throw err;
      }
      return reply.code(201).send({ id: result.id });
    },
  );

  // ── Review create. ─────────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/reviews",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const ctx = await writeContext(req, reply, "content.review", "admin.content.review");
      if (!ctx) return;
      const { body } = ctx;
      const decision = typeof body.decision === "string" ? body.decision : "";
      if (!REVIEW_DECISIONS.has(decision)) {
        return reply.code(422).send({ error: "decision must be approved or changes_requested", code: "validation" });
      }
      const note = typeof body.note === "string" ? body.note : null;
      if (note !== null && note.length > 4000) {
        return reply.code(422).send({ error: "note is limited to 4000 characters", code: "validation" });
      }
      // Separation of duties from the AUDIT trail, never a form value.
      const author = await authoritativeAuthor(db, ctx.record.id);
      if (author && author === ctx.actor.sub) {
        return reply.code(403).send({ error: "the author cannot review their own pack", code: "reviewer_is_author" });
      }
      let result: { id: string };
      try {
        result = await db.transaction(async (tx: any) => {
        const [review] = await tx
          .insert(contentPackReviews)
          .values({
            packKey: ctx.record.id,
            reviewerId: ctx.actor.sub,
            contentDigest: ctx.storedDigest,
            version: ctx.record.version,
            decision,
            note,
          })
          .returning({ id: contentPackReviews.id });
        await auditWorkflow(tx, {
          action: "content_pack.reviewed",
          actor: ctx.actor,
          resourceId: ctx.record.id,
          details: { reviewId: review.id, decision, version: ctx.record.version, contentDigest: ctx.storedDigest },
        });
        await storeReceipt(tx, ctx.actor.sub, "admin.content.review", ctx.key, ctx.bodyDigest, 201, {
          id: review.id,
        });
        return review;
        });
      } catch (err: any) {
        if (isIdemKeyRace(err)) {
          return replayKeyRace(reply, ctx.actor.sub, "admin.content.review", ctx.key, ctx.bodyDigest);
        }
        throw err;
      }
      return reply.code(201).send({ id: result.id });
    },
  );

  // ── Publication. ───────────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/publications",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const ctx = await writeContext(req, reply, "content.publish", "admin.content.publication", {
        stepUp: true,
      });
      if (!ctx) return;
      const reviewId = typeof ctx.body.reviewId === "string" ? ctx.body.reviewId : "";
      if (!reviewId) return reply.code(422).send({ error: "reviewId is required", code: "validation" });
      const [review] = await db
        .select()
        .from(contentPackReviews)
        .where(and(eq(contentPackReviews.id, reviewId), eq(contentPackReviews.packKey, ctx.record.id)))
        .limit(1);
      // The review must be APPROVED and bind EXACTLY this version + digest —
      // a reviewer never approved what would actually go live otherwise.
      if (!review || review.decision !== "approved") {
        return reply.code(409).send({ error: "no approved review binds this publication", code: "review_not_approved" });
      }
      if (review.version !== ctx.record.version) {
        return reply.code(409).send({ error: "the approved review binds another version", code: "stale_version", currentVersion: ctx.record.version });
      }
      if (review.contentDigest !== ctx.storedDigest) {
        return reply.code(409).send({ error: "the approved review binds different content", code: "digest_mismatch" });
      }
      if (review.reviewerId === ctx.actor.sub) {
        return reply.code(403).send({ error: "the approving reviewer cannot publish", code: "publisher_is_reviewer" });
      }
      try {
        // store.publish freezes the immutable <id>@<version> snapshot; the
        // hook joins ITS transaction, so snapshot + publication row + audit
        // + idempotency receipt commit together or not at all.
        let publicationId = "";
        await store.publish(ctx.record.id, new Date().toISOString(), async (tx: any) => {
          // Review finding 1 (blocker): the version/digest binding is
          // re-verified INSIDE this transaction against the head the store
          // is actually freezing. A concurrent import between the route's
          // precheck and this transaction aborts EVERYTHING — snapshot,
          // publication row, audit and receipt — with a typed stale_version.
          await publicationHeadGuard({
            packKey: ctx.record.id,
            version: ctx.record.version,
            contentDigest: ctx.storedDigest,
          })(tx);
          const [publication] = await tx
            .insert(contentPackPublications)
            .values({
              packKey: ctx.record.id,
              publisherId: ctx.actor.sub,
              reviewerId: review.reviewerId,
              reviewId: review.id,
              contentDigest: ctx.storedDigest,
              version: ctx.record.version,
            })
            .returning({ id: contentPackPublications.id });
          publicationId = publication.id;
          await auditWorkflow(tx, {
            action: "content_pack.published",
            actor: ctx.actor,
            resourceId: ctx.record.id,
            details: {
              publicationId,
              reviewId: review.id,
              reviewerId: review.reviewerId,
              version: ctx.record.version,
              contentDigest: ctx.storedDigest,
            },
          });
          await storeReceipt(tx, ctx.actor.sub, "admin.content.publication", ctx.key, ctx.bodyDigest, 201, {
            id: publicationId,
          });
        });
        return reply.code(201).send({ id: publicationId });
      } catch (err: any) {
        if (err instanceof StaleHeadError) {
          return reply.code(409).send({
            error: "the pack changed before the publication committed",
            code: "stale_version",
            currentVersion: err.currentVersion ?? ctx.record.version,
          });
        }
        if (isIdemKeyRace(err)) {
          return replayKeyRace(reply, ctx.actor.sub, "admin.content.publication", ctx.key, ctx.bodyDigest);
        }
        if (err?.code === "published_immutable" || err?.code === "published_version_conflict") {
          return reply.code(409).send({ error: err.message, code: "stale_version", currentVersion: ctx.record.version });
        }
        if (err?.code === "23505" || err?.cause?.code === "23505") {
          return reply.code(409).send({ error: "this version is already published", code: "stale_version", currentVersion: ctx.record.version });
        }
        throw err;
      }
    },
  );

  // ── Withdrawal / quarantine. ───────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/withdrawals",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      const ctx = await writeContext(req, reply, "content.withdraw", "admin.content.withdrawal", {
        stepUp: true,
      });
      if (!ctx) return;
      const mode = typeof ctx.body.mode === "string" ? ctx.body.mode : "";
      if (!WITHDRAWAL_MODES.has(mode)) {
        return reply.code(422).send({ error: "mode must be withdraw or quarantine", code: "validation" });
      }
      const reason = typeof ctx.body.reason === "string" ? ctx.body.reason.trim() : "";
      if (reason.length < 10 || reason.length > 4000) {
        return reply.code(422).send({ error: "reason must be 10-4000 characters", code: "validation" });
      }
      const [publication] = await db
        .select()
        .from(contentPackPublications)
        .where(
          and(
            eq(contentPackPublications.packKey, ctx.record.id),
            eq(contentPackPublications.version, ctx.record.version),
          ),
        )
        .limit(1);
      if (!publication) {
        return reply.code(409).send({ error: "this version has no publication to withdraw", code: "review_not_approved" });
      }
      let result: { id: string };
      try {
        result = await db.transaction(async (tx: any) => {
        // Serving invalidation rides the EXISTING register the tutor catalog
        // consults — one incident, one active content_version quarantine on
        // the exact digest. No erasure or re-qualification is claimed.
        const [incident] = await tx
          .insert(learningCorrectionIncidents)
          .values({
            incidentKey: `content-withdrawal:${ctx.key}`,
            tenantId: null,
            kind: "content_withdrawal",
            status: "identified",
            affectedRef: { contentVersion: ctx.storedDigest, packKey: ctx.record.id, packVersion: ctx.record.version },
            servingWindowStart: new Date(publication.publishedAt),
            reason,
            openedBy: ctx.actor.sub,
            openedByRole: ctx.actor.role ?? "PLATFORM_ADMIN",
          } as any)
          .returning({ id: learningCorrectionIncidents.id });
        await tx.insert(contentServingQuarantines).values({
          incidentId: incident.id,
          scopeKind: "content_version",
          scopeValue: ctx.storedDigest,
          status: "active",
          reason,
          createdBy: ctx.actor.sub,
        } as any);
        const [withdrawal] = await tx
          .insert(contentPackWithdrawals)
          .values({
            packKey: ctx.record.id,
            actorId: ctx.actor.sub,
            version: ctx.record.version,
            contentDigest: ctx.storedDigest,
            mode,
            reason,
            incidentId: incident.id,
          })
          .returning({ id: contentPackWithdrawals.id });
        await auditWorkflow(tx, {
          action: "content_pack.withdrawn",
          actor: ctx.actor,
          resourceId: ctx.record.id,
          details: { withdrawalId: withdrawal.id, incidentId: incident.id, mode, reason, version: ctx.record.version },
        });
        await storeReceipt(tx, ctx.actor.sub, "admin.content.withdrawal", ctx.key, ctx.bodyDigest, 201, {
          id: withdrawal.id,
        });
        return withdrawal;
        });
      } catch (err: any) {
        if (isIdemKeyRace(err)) {
          return replayKeyRace(reply, ctx.actor.sub, "admin.content.withdrawal", ctx.key, ctx.bodyDigest);
        }
        throw err;
      }
      return reply.code(201).send({ id: result.id });
    },
  );
}

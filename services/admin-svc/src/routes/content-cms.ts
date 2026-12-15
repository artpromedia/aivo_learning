/**
 * Content CMS API for admin-svc (§9.3).
 *
 *   GET  /api/admin/content-cms/packs              → list registered packs
 *   GET  /api/admin/content-cms/packs/:id          → pack detail
 *   POST /api/admin/content-cms/packs              → create/import a pack
 *                                                    (structural validation
 *                                                    must pass; floor issues
 *                                                    are returned but the
 *                                                    pack is stored as draft)
 *   POST /api/admin/content-cms/packs/validate     → run BOTH validators on
 *                                                    a posted pack
 *   POST /api/admin/content-cms/packs/:id/publish  → publish gate
 *
 * The publish gate enforces the authored production contract
 * (`validateAuthoredPackFloor`): a complete review block whose
 * `contentDigest` is verified server-side against the STORED draft (a
 * mismatch means the content changed since review → 422), skill-graph
 * membership, asset checksums, and all-five functioning-level coverage.
 * Drafts may be incomplete; published packs may not.
 *
 * Published packs are immutable: `pack-store.ts` freezes every published
 * (id, version) as a snapshot row and rejects content overwrites without a
 * semver-greater version bump. Publish/import/version-bump each append an
 * audit event; the append shares the store transaction (or, for the memory
 * store, runs before the mutation), so a failed audit fails the request —
 * there is no best-effort swallow.
 *
 * Storage lives in `services/admin-svc/src/lib/pack-store.ts`. This file is
 * HTTP glue only.
 */
import type { FastifyInstance } from "fastify";
import { adminAuditLog, appendAudit } from "@aivo/db";
import { requireAnyCapability, requireCapability } from "../lib/auth.js";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import {
  PackStoreError,
  createPackStore,
  seedDbIfDevEmpty,
  validateAuthoredPackFloor,
  validateContentPack,
  _resetPackStoreForTest as _reset,
  type ContentPack,
  type Db,
  type PackStore,
} from "../lib/pack-store.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

export const _resetPackStoreForTest = _reset;

interface AuditActor {
  sub: string;
  email?: string;
  role?: string;
}

/**
 * Appends one content-pack audit event. Injectable for tests; the default
 * (when a Db handle is configured) writes to the tamper-evident
 * `admin_audit_log` chain via `appendAudit`, using the store's transaction
 * handle so the event commits atomically with the mutation.
 */
export type ContentCmsAuditFn = (
  tx: unknown,
  event: {
    action: string;
    actor: AuditActor;
    resourceId: string;
    details: Record<string, unknown>;
  },
) => Promise<void>;

export interface ContentCmsDeps {
  /** Override the audit sink (tests). Default: `appendAudit` when `db` is
   * provided; otherwise no sink is configured (pure in-memory dev mode). */
  audit?: ContentCmsAuditFn;
  /**
   * Override the publish-floor validator (tests). Default:
   * `validateAuthoredPackFloor`. Tests inject a simplified validator that
   * only checks review/graph issues so compact test fixtures can pass the
   * publish gate without needing all the production-authoring extras (full
   * adaptation metadata, phase minimums, asset counts, etc.).
   */
  validateFloor?: (pack: ContentPack) => ReturnType<typeof validateAuthoredPackFloor>;
}

function defaultDbAudit(db: Db): ContentCmsAuditFn {
  return async (tx, event) => {
    await appendAudit((tx as Db) ?? db, "admin_audit_log", adminAuditLog, {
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
  };
}

/** Floor-issue summary flags used to shape specific 422 errors. */
function reviewFailureSummary(issues: ReturnType<typeof validateAuthoredPackFloor>): {
  reviewMissing: boolean;
  reviewStale: boolean;
  message: string;
} {
  const codes = new Set(issues.map((i) => i.code));
  const reviewMissing = codes.has("missing_review") || codes.has("incomplete_review");
  const reviewStale = codes.has("review_digest_mismatch") || codes.has("review_version_mismatch");
  let message = "Pack does not meet the authored publish floor.";
  if (codes.has("review_digest_mismatch")) {
    message =
      "Review is stale: pack content changed since it was reviewed (contentDigest mismatch); re-review required.";
  } else if (codes.has("review_version_mismatch")) {
    message = "Review is stale: it attests a different pack version; re-review required.";
  } else if (reviewMissing) {
    message = "A complete review block is required to publish.";
  }
  return { reviewMissing, reviewStale, message };
}

export function registerContentCmsRoutes(
  app: FastifyInstance,
  db?: Db,
  deps: ContentCmsDeps = {},
): void {
  const store: PackStore = createPackStore(db);
  if (db) {
    // Fire-and-forget dev seeding must never surface as an unhandled
    // rejection (it can race app shutdown in tests and short-lived boots).
    void seedDbIfDevEmpty(store).catch((error) => {
      adminRouteLog.logger.warn({ err: error }, "dev pack-store seeding skipped");
    });
  }
  const audit: ContentCmsAuditFn | undefined = deps.audit ?? (db ? defaultDbAudit(db) : undefined);
  const runFloor = deps.validateFloor ?? validateAuthoredPackFloor;

  const CONTENT_READ = ["content.read", "content.manage"] as const;

  app.get(
    "/api/admin/content-cms/packs",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
      const packs = await store.list();
      return { packs, count: packs.length };
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
      const r = await store.get(req.params.id);
      if (!r) return reply.status(404).send({ error: "Pack not found" });
      return r;
    },
  );

  app.post<{ Body: { pack?: unknown } }>(
    "/api/admin/content-cms/packs/validate",
    {
      schema: {
        tags: ["content-cms"],
        security: [{ bearerAuth: [] }],
        body: { type: "object", properties: { pack: { type: "object" } } },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "content.manage"))) return;
      const body = req.body ?? {};
      const candidate = body.pack;
      if (!candidate || typeof candidate !== "object") {
        return reply.status(400).send({ error: "Body must include a `pack` object." });
      }
      try {
        // Both bars, always: `issues` is the structural (draft) bar,
        // `floorIssues` the publishable floor (a superset of the former).
        const issues = validateContentPack(candidate as ContentPack);
        const floorIssues = runFloor(candidate as ContentPack);
        return {
          ok: issues.length === 0,
          issueCount: issues.length,
          issues,
          publishable: floorIssues.length === 0,
          floorIssueCount: floorIssues.length,
          floorIssues,
        };
      } catch (err) {
        return reply.status(400).send({
          ok: false,
          issueCount: 1,
          issues: [{ code: "validator_error", detail: (err as Error).message }],
        });
      }
    },
  );

  app.post<{ Body: { pack?: unknown } }>(
    "/api/admin/content-cms/packs",
    {
      schema: {
        tags: ["content-cms"],
        security: [{ bearerAuth: [] }],
        body: { type: "object", properties: { pack: { type: "object" } } },
      }, preHandler: requirePlatformCapabilityPolicy,
    },
    async (req, reply) => {
      const user = await requireCapability(req, reply, "content.manage");
      if (!user) return;
      const candidate = (req.body ?? {}).pack;
      if (!candidate || typeof candidate !== "object") {
        return reply.status(400).send({ error: "Body must include a `pack` object." });
      }
      const pack = candidate as ContentPack;

      // Drafts must be structurally valid; floor failures are allowed at
      // import time (drafts may be incomplete) but are reported so the
      // author sees the distance to publishable.
      const issues = validateContentPack(pack);
      if (issues.length > 0) {
        return reply.status(400).send({
          error: "Pack failed validation; not stored.",
          issueCount: issues.length,
          issues,
        });
      }
      const floorIssues = runFloor(pack);

      const ranAt = new Date().toISOString();
      try {
        const result = await store.upsert(pack, async (tx, info) => {
          if (!audit) return;
          if (info.created) {
            await audit(tx, {
              action: "content_pack.imported",
              actor: user,
              resourceId: pack.id,
              details: {
                version: pack.version,
                title: pack.title,
                subject: pack.subject,
                gradeBand: pack.gradeBand,
                publishable: floorIssues.length === 0,
              },
            });
          } else if (info.versionBumped) {
            await audit(tx, {
              action: "content_pack.version_bumped",
              actor: user,
              resourceId: pack.id,
              details: {
                fromVersion: info.previousVersion,
                toVersion: pack.version,
                title: pack.title,
              },
            });
          }
        });
        await store.setValidation(result.record.id, {
          ok: true,
          issueCount: 0,
          ranAt,
        });
        return reply.status(201).send({
          id: result.record.id,
          status: result.record.status,
          updatedAt: result.record.updatedAt,
          versionBumped: result.versionBumped,
          publishable: floorIssues.length === 0,
          floorIssueCount: floorIssues.length,
          floorIssues,
        });
      } catch (err) {
        if (err instanceof PackStoreError) {
          return reply.status(409).send({ error: err.message, code: err.code });
        }
        throw err;
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/admin/content-cms/packs/:id/publish",
    { schema: { tags: ["content-cms"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      // P6 (D05): the legacy publish is guarded EXACTLY like the workflow
      // publication — the granular content.publish capability plus a fresh
      // single-use step-up grant in the content:publish scope. It cannot
      // stand in as a weaker path around the workflow contract.
      const user = await requireCapability(req, reply, "content.publish");
      if (!user) return;
      if (!(await verifyStepUpViaIdentity(req, "content:publish"))) {
        return reply.code(401).send({ error: "step_up_required", scope: "content:publish" });
      }
      const r = await store.get(req.params.id);
      if (!r) return reply.status(404).send({ error: "Pack not found" });

      // The floor runs against the STORED draft, so review.contentDigest is
      // verified server-side against exactly what would go live — a client
      // cannot publish content the reviewer never saw.
      const structuralIssues = validateContentPack(r.pack);
      const floorIssues = runFloor(r.pack);
      const ranAt = new Date().toISOString();
      await store.setValidation(r.id, {
        ok: floorIssues.length === 0,
        issueCount: floorIssues.length,
        ranAt,
      });

      if (floorIssues.length > 0) {
        const summary = reviewFailureSummary(floorIssues);
        return reply.status(422).send({
          error: summary.message,
          reviewMissing: summary.reviewMissing,
          reviewStale: summary.reviewStale,
          issueCount: floorIssues.length,
          issues: floorIssues,
          structuralIssueCount: structuralIssues.length,
        });
      }

      try {
        // The audit append is REQUIRED: it shares the store transaction
        // (db) or runs before the mutation (memory), so a failed append
        // fails the publish instead of being logged-and-forgotten.
        const published = await store.publish(r.id, ranAt, async (tx) => {
          if (!audit) return;
          await audit(tx, {
            action: "content_pack.published",
            actor: user,
            resourceId: r.id,
            details: {
              version: r.version,
              title: r.title,
              subject: r.subject,
              gradeBand: r.gradeBand,
              contentDigest: r.pack.review?.contentDigest,
              reviewerId: r.pack.review?.reviewerId,
            },
          });
        });
        return {
          id: r.id,
          version: r.version,
          status: published?.status ?? "published",
          publishedAt: ranAt,
        };
      } catch (err) {
        if (err instanceof PackStoreError) {
          return reply.status(409).send({ error: err.message, code: err.code });
        }
        throw err;
      }
    },
  );
}

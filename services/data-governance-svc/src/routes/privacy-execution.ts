import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { requirePlatformAdmin } from "./context.js";
import { hasVerifiedStepUp } from "../lib/step-up-internal.js";
import {
  privacyManifestDigest,
  validatePrivacyManifest,
  privacyExecutionCatalog,
  planPrivacyExecution,
  executePrivacyBatch,
  PrivacyExecutionError,
} from "../services/privacy-execution.js";
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
export function registerPrivacyExecutionRoutes(app: FastifyInstance, db: any) {
  async function operator(request: any, reply: any, write = false) {
    const actor = requirePlatformAdmin(request, reply);
    if (!actor) return null;
    if (!db) {
      reply.code(503).send({ error: "privacy_storage_unavailable" });
      return null;
    }
    if (write && !(await hasVerifiedStepUp(request, "data:erase", true))) {
      reply.code(401).send({ error: "step_up_required", scope: "data:erase" });
      return null;
    }
    const current = rows(
      await db.execute(
        sql`SELECT 1 FROM users WHERE id=${actor.actorId}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL`,
      ),
    );
    if (!current.length) {
      reply.code(403).send({ error: "privacy_operator_required" });
      return null;
    }
    return actor;
  }
  const failure = (reply: any, error: unknown) =>
    error instanceof PrivacyExecutionError
      ? reply.code(error.statusCode).send({ error: error.code })
      : reply
          .code(503)
          .send({ error: "privacy_execution_unavailable", retryable: true });
  app.get("/api/governance/execution/catalog", async (request, reply) => {
    if (!(await operator(request, reply))) return;
    return {
      classes: privacyExecutionCatalog(),
      scope: "direct_subject_fields",
      fullPhysicalCoverageCertified: false,
    };
  });
  // P6 (D05): approved-policy list — privacy-policies/v1. Eligibility is the
  // SERVER's: approved means a dated approval by someone other than the
  // proposer and no revocation; draft/revoked rows stay visible under their
  // honest status when unfiltered.
  app.get<{ Querystring: { status?: string } }>(
    "/api/governance/execution/policies",
    async (request, reply) => {
      if (!(await operator(request, reply))) return;
      const statusFilter = request.query?.status;
      if (
        statusFilter !== undefined &&
        !["approved", "draft", "revoked"].includes(statusFilter)
      )
        return reply.code(400).send({ error: "invalid_privacy_request" });
      try {
        const policies = rows(
          await db.execute(
            sql`SELECT id,version,manifest_hash,manifest_json,proposed_by,approved_by,approved_at,revoked_at FROM privacy_execution_policies ORDER BY version DESC`,
          ),
        )
          .map((p: any) => {
            const status = p.revoked_at
              ? "revoked"
              : p.approved_at && p.approved_by && p.approved_by !== p.proposed_by
                ? "approved"
                : "draft";
            const manifest = p.manifest_json ?? {};
            return {
              id: p.id,
              version: p.version,
              manifestHash: p.manifest_hash,
              status,
              proposedBy: p.proposed_by,
              approvedBy: p.approved_by ?? null,
              approvedAt: p.approved_at ? new Date(p.approved_at).toISOString() : null,
              revokedAt: p.revoked_at ? new Date(p.revoked_at).toISOString() : null,
              externalOwners: Array.isArray(manifest.externalOwners) ? manifest.externalOwners : [],
              classCount: Array.isArray(manifest.classes) ? manifest.classes.length : 0,
            };
          })
          .filter((p: any) => (statusFilter ? p.status === statusFilter : true));
        return {
          contract: "privacy-policies/v1",
          policies,
          asOf: new Date().toISOString(),
        };
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  // P6 (D05): tenant-scoped job list — privacy-jobs/v1. Every returned row
  // belongs to the REQUESTED tenant (RLS set + explicit predicate); empty is
  // empty, never an outage substitute.
  app.get<{ Querystring: { tenantId?: string; status?: string; cursor?: string } }>(
    "/api/governance/execution/jobs",
    async (request, reply) => {
      if (!(await operator(request, reply))) return;
      const { tenantId, status, cursor } = request.query ?? {};
      if (!uuid(tenantId))
        return reply.code(400).send({ error: "tenant_context_required" });
      const STATUSES = ["planned", "running", "partial", "blocked", "complete", "cancelled"];
      if (status && !STATUSES.includes(status))
        return reply.code(400).send({ error: "invalid_privacy_request" });
      let offset = 0;
      if (cursor) {
        const decoded = Number.parseInt(
          Buffer.from(String(cursor), "base64url").toString("utf8").replace(/^o:/, ""),
          10,
        );
        if (!Number.isInteger(decoded) || decoded < 0)
          return reply.code(400).send({ error: "invalid_privacy_request" });
        offset = decoded;
      }
      const PAGE = 50;
      try {
        return await db.transaction(async (tx: any) => {
          await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
          const jobRows = rows(
            await tx.execute(
              status
                ? sql`SELECT id,tenant_id,subject_id,operation,status FROM privacy_execution_jobs WHERE tenant_id=${tenantId}::uuid AND status=${status} ORDER BY created_at DESC,id DESC LIMIT ${PAGE + 1} OFFSET ${offset}`
                : sql`SELECT id,tenant_id,subject_id,operation,status FROM privacy_execution_jobs WHERE tenant_id=${tenantId}::uuid ORDER BY created_at DESC,id DESC LIMIT ${PAGE + 1} OFFSET ${offset}`,
            ),
          );
          const hasMore = jobRows.length > PAGE;
          return {
            contract: "privacy-jobs/v1",
            jobs: jobRows.slice(0, PAGE).map((j: any) => ({
              id: j.id,
              tenantId: j.tenant_id,
              subjectId: j.subject_id,
              operation: j.operation,
              status: j.status,
            })),
            nextCursor: hasMore
              ? Buffer.from(`o:${offset + PAGE}`, "utf8").toString("base64url")
              : null,
            asOf: new Date().toISOString(),
          };
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{ Body: any }>(
    "/api/governance/execution/policies",
    async (request, reply) => {
      const actor = await operator(request, reply, true);
      if (!actor) return;
      const manifest = request.body;
      if (!validatePrivacyManifest(manifest))
        return reply.code(400).send({ error: "invalid_privacy_manifest" });
      const hash = privacyManifestDigest(manifest);
      try {
        return await db.transaction(async (tx: any) => {
          const row = rows(
            await tx.execute(
              sql`INSERT INTO privacy_execution_policies(version,manifest_json,manifest_hash,proposed_by) VALUES(${manifest.version},${JSON.stringify(manifest)}::jsonb,${hash},${actor.actorId}::uuid) ON CONFLICT(version) DO NOTHING RETURNING id,version,manifest_hash`,
            ),
          )[0];
          if (!row)
            return reply.code(409).send({ error: "policy_version_exists" });
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: actor.actorId,
            eventType: "privacy.policy.proposed",
            resourceType: "privacy_policy",
            resourceId: row.id,
            details: { manifestHash: hash },
          });
          return reply.code(201).send({ ...row, status: "draft" });
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/governance/execution/policies/:id/approve",
    async (request, reply) => {
      const actor = await operator(request, reply, true);
      if (!actor) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "policy_not_found" });
      try {
        return await db.transaction(async (tx: any) => {
          const current = rows(
            await tx.execute(
              sql`SELECT 1 FROM users WHERE id=${actor.actorId}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL FOR SHARE`,
            ),
          );
          if (!current.length)
            throw new PrivacyExecutionError(403, "privacy_operator_required");
          const policy = rows(
            await tx.execute(
              sql`SELECT * FROM privacy_execution_policies WHERE id=${request.params.id}::uuid FOR UPDATE`,
            ),
          )[0];
          if (!policy) throw new PrivacyExecutionError(404, "policy_not_found");
          if (policy.proposed_by === actor.actorId)
            throw new PrivacyExecutionError(
              403,
              "independent_privacy_reviewer_required",
            );
          if (policy.revoked_at || policy.approved_at)
            throw new PrivacyExecutionError(409, "policy_not_draft");
          await tx.execute(
            sql`UPDATE privacy_execution_policies SET approved_by=${actor.actorId}::uuid,approved_at=now() WHERE id=${policy.id}::uuid`,
          );
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: actor.actorId,
            eventType: "privacy.policy.approved",
            resourceType: "privacy_policy",
            resourceId: policy.id,
            details: {
              manifestHash: policy.manifest_hash,
              proposedBy: policy.proposed_by,
            },
          });
          return {
            id: policy.id,
            status: "approved",
            manifestHash: policy.manifest_hash,
          };
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{
    Body: {
      tenantId: string;
      subjectId: string;
      operation: "export" | "erase" | "retention";
      policyId: string;
    };
  }>("/api/governance/execution/jobs", async (request, reply) => {
    const actor = await operator(request, reply, true);
    if (!actor) return;
    const body = request.body;
    if (
      !body ||
      ![body.tenantId, body.subjectId, body.policyId].every(uuid) ||
      !["export", "erase", "retention"].includes(body.operation)
    )
      return reply.code(400).send({ error: "invalid_privacy_request" });
    try {
      const job = await planPrivacyExecution(db, {
        ...body,
        actorId: actor.actorId!,
        operationKey: String(request.headers["idempotency-key"] ?? ""),
      });
      return reply.code(201).send({
        id: job.id,
        status: job.status,
        scope: job.plan_json.scope,
        unclassifiedCount: job.plan_json.unclassified.length,
      });
    } catch (error) {
      return failure(reply, error);
    }
  });
  app.get<{ Params: { id: string }; Querystring: { tenantId: string } }>(
    "/api/governance/execution/jobs/:id",
    async (request, reply) => {
      if (!(await operator(request, reply))) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "job_not_found" });
      if (!uuid(request.query.tenantId))
        return reply.code(400).send({ error: "tenant_context_required" });
      try {
        return await db.transaction(async (tx: any) => {
          await tx.execute(
            sql`SELECT set_config('app.tenant_id',${request.query.tenantId},true)`,
          );
          const job = rows(
            await tx.execute(
              sql`SELECT id,tenant_id,subject_id,operation,status,plan_json,checkpoint_json,receipt_json,created_at,updated_at FROM privacy_execution_jobs WHERE id=${request.params.id}::uuid AND tenant_id=${request.query.tenantId}::uuid`,
            ),
          )[0];
          if (!job) return reply.code(404).send({ error: "job_not_found" });

          // P6 (D05): camelCase evidence extensions beside the legacy
          // snake-case row — all DERIVED from the persisted plan /
          // checkpoint / receipt, never asserted. Today's execution engine
          // only runs declared-class ("scoped") plans, so fullDsarConfirmed
          // is false by the invariant: a scoped job can never fulfill a
          // full DSAR.
          const plan = job.plan_json ?? {};
          const checkpoint = job.checkpoint_json ?? {};
          const receipt = job.receipt_json ?? null;
          const ownerReceipts = checkpoint.__owners ?? {};
          const owners = (Array.isArray(plan.externalOwners) ? plan.externalOwners : []).map(
            (name: string) => {
              const r = ownerReceipts[name];
              return {
                owner: name,
                state: r?.ok ? "ok" : "pending",
                counts: r?.counts ?? {},
                error: r?.error ?? null,
                receiptAt: null,
              };
            },
          );
          const holds = rows(
            await tx.execute(
              sql`SELECT id,scope_type,expires_at FROM legal_holds WHERE tenant_id=${request.query.tenantId}::uuid AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now())`,
            ),
          ).map((h: any) => ({
            id: h.id,
            scopeType: h.scope_type,
            expiresAt: h.expires_at ? new Date(h.expires_at).toISOString() : null,
          }));
          const unclassified = (Array.isArray(plan.unclassified) ? plan.unclassified : []).map(
            (table: string) => ({ table, column: null, reason: "unclassified" }),
          );
          const objectStores =
            job.operation === "erase"
              ? [
                  {
                    store: "exports",
                    state: checkpoint.__exportsPurged ? "purged" : "pending",
                    receiptAt: null,
                  },
                ]
              : [];
          const classesDoneCount = (Array.isArray(plan.classes) ? plan.classes : []).filter(
            (c: any) => checkpoint[c.table]?.complete,
          ).length;
          const checkpoints = receipt
            ? [
                {
                  at: receipt.asOf ?? null,
                  digest: receipt.checkpointDigest ?? null,
                  classesDone: classesDoneCount,
                },
              ]
            : [];
          const blockReason =
            job.status === "blocked"
              ? unclassified.length > 0
                ? "unclassified"
                : "legal_hold"
              : owners.some((o: any) => o.state !== "ok") && job.status === "partial"
                ? "external_owner"
                : null;
          const allowedActions: string[] = [];
          if (job.status === "planned") allowedActions.push("run");
          if (job.status === "partial" || job.status === "blocked") allowedActions.push("retry");
          if (job.status !== "complete" && job.status !== "cancelled") allowedActions.push("cancel");

          return {
            ...job,
            scopeKind: "scoped",
            fullDsarConfirmed: false,
            owners,
            legalHolds: holds,
            unclassified,
            objectStores,
            checkpoints,
            blockReason,
            allowedActions,
          };
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{ Params: { id: string }; Body: { tenantId: string } }>(
    "/api/governance/execution/jobs/:id/run",
    async (request, reply) => {
      if (!(await operator(request, reply, true))) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "job_not_found" });
      if (!uuid(request.body?.tenantId))
        return reply.code(400).send({ error: "tenant_context_required" });
      try {
        return await executePrivacyBatch(
          db,
          request.params.id,
          request.body.tenantId,
        );
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/governance/execution/policies/:id/revoke",
    async (request, reply) => {
      const actor = await operator(request, reply, true);
      if (!actor) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "policy_not_found" });
      try {
        return await db.transaction(async (tx: any) => {
          const found = rows(
            await tx.execute(
              sql`UPDATE privacy_execution_policies SET revoked_at=COALESCE(revoked_at,now()) WHERE id=${request.params.id}::uuid RETURNING id`,
            ),
          )[0];
          if (!found) throw new PrivacyExecutionError(404, "policy_not_found");
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: actor.actorId,
            eventType: "privacy.policy.revoked",
            resourceType: "privacy_policy",
            resourceId: found.id,
            details: {},
          });
          return { id: found.id, status: "revoked" };
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
  app.post<{ Params: { id: string }; Body: { tenantId: string } }>(
    "/api/governance/execution/jobs/:id/cancel",
    async (request, reply) => {
      const actor = await operator(request, reply, true);
      if (!actor) return;
      if (!uuid(request.params.id) || !uuid(request.body?.tenantId))
        return reply.code(400).send({ error: "invalid_privacy_request" });
      try {
        return await db.transaction(async (tx: any) => {
          await tx.execute(
            sql`SELECT set_config('app.tenant_id',${request.body.tenantId},true)`,
          );
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${"privacy-hold:" + request.body.tenantId},0))`,
          );
          const found = rows(
            await tx.execute(
              sql`UPDATE privacy_execution_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=${request.params.id}::uuid AND tenant_id=${request.body.tenantId}::uuid AND status<>'complete' RETURNING id`,
            ),
          )[0];
          if (!found)
            throw new PrivacyExecutionError(409, "privacy_job_not_cancellable");
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: request.body.tenantId,
            userId: actor.actorId,
            eventType: "privacy.execution.cancelled",
            resourceType: "privacy_job",
            resourceId: found.id,
            details: { fencesPreserved: true },
          });
          return { id: found.id, status: "cancelled", fencesPreserved: true };
        });
      } catch (error) {
        return failure(reply, error);
      }
    },
  );
}

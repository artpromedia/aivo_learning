import type { FastifyInstance } from "fastify";
import { appendAudit, auditEvents } from "@aivo/db";
import { sql } from "drizzle-orm";
import { requirePlatformAdmin } from "./context.js";
import { hasVerifiedStepUp } from "../lib/step-up-internal.js";
import { guardedProcessorTask } from "../services/family-owner-dispatch.js";
import { UUID, validProof } from "../services/family-owner-proof.js";

const isDispatchOwner = (owner: string) =>
  owner === "comms-delivery-processors" || /^processor-[a-z][a-z0-9-]{0,44}$/.test(owner);
export function registerFamilyOwnerProof(app: FastifyInstance, db: any, stepUp = hasVerifiedStepUp) {
  app.get<{ Params: { id: string }; Querystring: { tenantId: string } }>(
    "/dsar/:id/owner-tasks",
    async (request, reply) => {
      const actor = requirePlatformAdmin(request, reply);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "privacy_storage_unavailable" });
      if (!UUID.test(request.params.id) || !UUID.test(request.query.tenantId))
        return reply.code(400).send({ error: "invalid_scope" });
      if (!(await stepUp(request, "data:erase", true)))
        return reply.code(401).send({ error: "step_up_required" });
      return db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id',${request.query.tenantId},true)`);
        const list = await tx.execute(sql`SELECT id,owner,status,attempts,next_attempt_at,dispatched_at
        FROM family_erasure_owner_tasks WHERE dsar_id=${request.params.id}::uuid AND tenant_id=${request.query.tenantId}::uuid ORDER BY owner`);
        return Array.isArray(list) ? list : list.rows;
      });
    },
  );
  app.post<{ Params: { id: string; owner: string }; Body: { tenantId: string } }>(
    "/dsar/:id/owner-tasks/:owner/prepare",
    async (request, reply) => {
      const actor = requirePlatformAdmin(request, reply);
      if (!actor) return;
      const { id, owner } = request.params;
      if (!db) return reply.code(503).send({ error: "privacy_storage_unavailable" });
      if (!UUID.test(id) || !UUID.test(request.body?.tenantId) || !isDispatchOwner(owner))
        return reply.code(400).send({ error: "invalid_scope" });
      if (!(await stepUp(request, "data:erase", true)))
        return reply.code(401).send({ error: "step_up_required" });
      try {
        return await guardedProcessorTask(db, request.body.tenantId, id, owner, async (tx, task) => {
          if (task.status === "confirmed" || task.status === "dispatched") return { status: task.status };
          if (
            task.dispatched_by &&
            task.dispatched_by !== actor.actorId &&
            new Date(task.next_attempt_at) > new Date()
          )
            return reply.code(409).send({ error: "owner_task_claimed" });
          await tx.execute(sql`UPDATE family_erasure_owner_tasks SET status='dispatching',dispatched_by=${actor.actorId}::uuid,
          next_attempt_at=now()+interval '10 minutes',attempts=attempts+1 WHERE id=${task.id}::uuid`);
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: request.body.tenantId,
            userId: actor.actorId,
            eventType: "dsar_owner_task_prepared",
            resourceType: "dsar_request",
            resourceId: id,
            details: { owner, taskId: task.id },
          });
          return {
            id: task.id,
            owner: task.owner,
            recordReferences: task.provider_refs,
            validForSeconds: 600,
          };
        });
      } catch {
        return reply.code(409).send({ error: "processor_task_unavailable" });
      }
    },
  );
  app.post<{ Params: { id: string; owner: string }; Body: { tenantId: string; caseDigest: string } }>(
    "/dsar/:id/owner-tasks/:owner/dispatched",
    async (request, reply) => {
      const actor = requirePlatformAdmin(request, reply);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "privacy_storage_unavailable" });
      const { id, owner } = request.params;
      if (
        !UUID.test(id) ||
        !UUID.test(request.body?.tenantId) ||
        !isDispatchOwner(owner) ||
        !/^[a-f0-9]{64}$/.test(request.body?.caseDigest)
      )
        return reply.code(400).send({ error: "invalid_dispatch_receipt" });
      if (!(await stepUp(request, "data:erase", true)))
        return reply.code(401).send({ error: "step_up_required" });
      try {
        return await guardedProcessorTask(db, request.body.tenantId, id, owner, async (tx, task) => {
          if (task.status === "confirmed") return { status: task.status };
          if (
            task.dispatched_by !== actor.actorId ||
            (task.status === "dispatching" && new Date(task.next_attempt_at) <= new Date())
          )
            return reply.code(409).send({ error: "owner_task_claim_required" });
          if (task.case_digest && task.case_digest !== request.body.caseDigest)
            return reply.code(409).send({ error: "conflicting_dispatch_receipt" });
          await tx.execute(sql`UPDATE family_erasure_owner_tasks SET status='dispatched',dispatched_at=coalesce(dispatched_at,clock_timestamp()),
          case_digest=${request.body.caseDigest},dispatched_by=${actor.actorId}::uuid WHERE id=${task.id}::uuid`);
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: request.body.tenantId,
            userId: actor.actorId,
            eventType: "dsar_owner_task_dispatched",
            resourceType: "dsar_request",
            resourceId: id,
            details: { owner, taskId: task.id, caseDigest: request.body.caseDigest },
          });
          return { status: "dispatched" };
        });
      } catch {
        return reply.code(409).send({ error: "processor_task_unavailable" });
      }
    },
  );

  app.post<{ Params: { id: string } }>("/dsar/:id/owner-proof", async (request, reply) => {
    const actor = requirePlatformAdmin(request, reply);
    if (!actor) return;
    if (!db || !actor.actorId) return reply.code(503).send({ error: "privacy_storage_unavailable" });
    if (!(await stepUp(request, "data:erase", true)))
      return reply.code(401).send({ error: "step_up_required" });
    if (
      !UUID.test(request.params.id) ||
      !validProof(request.body) ||
      request.body.dsarId !== request.params.id
    )
      return reply.code(400).send({ error: "invalid_owner_proof" });
    const p = request.body;
    if (
      ![
        "model-inventory",
        "problem-object-store",
        "offline-device-copies",
        "comms-delivery-processors",
        "brain-adult-footprint",
      ].includes(p.owner) &&
      !p.owner.startsWith("processor-")
    )
      return reply.code(400).send({ error: "unknown_erasure_owner" });
    const proof = {
      version: p.version,
      owner: p.owner,
      tenantId: p.tenantId,
      subjectType: p.subjectType,
      subjectId: p.subjectId,
      dsarId: p.dsarId,
      disposition: p.disposition,
      evidenceSha256: p.evidenceSha256,
      confirmedAt: p.confirmedAt,
      signature: p.signature,
      ...(p.processors ? { processors: p.processors.map((r) => ({ owner: r.owner, refs: r.refs })) } : {}),
    };
    return db.transaction(async (tx: any) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id',${p.tenantId},true)`);
      const found =
        await tx.execute(sql`SELECT d.id, q.id AS request_id, q.user_id, l.user_id AS learner_login FROM dsar_requests d
        JOIN family_deletion_subjects s ON s.dsar_id=d.id AND s.disposition='erase'
        JOIN account_deletion_requests q ON q.id=s.request_id AND q.tenant_id=d.tenant_id
        LEFT JOIN learners l ON l.id=d.subject_id AND d.subject_type='learner' AND l.tenant_id=q.tenant_id
        WHERE d.id=${p.dsarId}::uuid AND d.tenant_id=${p.tenantId}::uuid AND d.subject_id=${p.subjectId}::uuid
        AND d.subject_type=${p.subjectType} AND d.type='erasure' AND d.identity_verified
        AND (d.status IN ('approved','fulfilling') OR (d.status='fulfilled' AND ${p.owner}='offline-device-copies'))
        AND (q.status='processing' OR (q.status='held' AND q.progress_code='offline_device_confirmation_pending' AND ${p.owner}='offline-device-copies')) AND d.created_at<=${p.confirmedAt}::timestamptz FOR SHARE OF d`);
      const [bound] = Array.isArray(found) ? found : found.rows;
      if (!bound) return reply.code(409).send({ error: "owner_proof_scope_unavailable" });
      if (p.disposition === "inventory") {
        const privateIds = [
          p.tenantId,
          p.subjectId,
          p.dsarId,
          bound.request_id,
          bound.user_id,
          bound.learner_login,
          actor.actorId,
        ]
          .filter((id): id is string => typeof id === "string")
          .map((id) => id.toLowerCase());
        if (
          p.processors?.some((proc) =>
            proc.refs.some((ref) => privateIds.some((id) => ref.toLowerCase().includes(id))),
          )
        )
          return reply.code(400).send({ error: "provider_reference_contains_internal_id" });
      }
      let dispatchedAt: string | null = null;
      if (isDispatchOwner(p.owner)) {
        const task =
          await tx.execute(sql`SELECT dispatched_at FROM family_erasure_owner_tasks WHERE dsar_id=${p.dsarId}::uuid
          AND tenant_id=${p.tenantId}::uuid AND owner=${p.owner} AND status IN ('dispatched','confirmed') AND dispatched_at<=${p.confirmedAt}::timestamptz FOR UPDATE`);
        const [delivery] = Array.isArray(task) ? task : task.rows;
        if (!delivery) return reply.code(409).send({ error: "processor_request_not_dispatched" });
        dispatchedAt = new Date(delivery.dispatched_at).toISOString();
      }
      // Re-delivery is idempotent. A new delivery after the last signed
      // observation can supply fresh proof; preserve that previous evidence.
      const saved =
        await tx.execute(sql`INSERT INTO family_erasure_owner_proofs(dsar_id,tenant_id,owner,proof,recorded_by)
        VALUES(${p.dsarId}::uuid,${p.tenantId}::uuid,${p.owner},${JSON.stringify(proof)}::jsonb,${actor.actorId}::uuid)
        ON CONFLICT(dsar_id,owner) DO UPDATE SET proof=excluded.proof,
          prior_proofs=CASE WHEN family_erasure_owner_proofs.proof=excluded.proof THEN family_erasure_owner_proofs.prior_proofs
            ELSE family_erasure_owner_proofs.prior_proofs || jsonb_build_array(jsonb_build_object('proof',family_erasure_owner_proofs.proof,
              'recordedBy',family_erasure_owner_proofs.recorded_by,'recordedAt',family_erasure_owner_proofs.recorded_at)) END,
          recorded_by=CASE WHEN family_erasure_owner_proofs.proof=excluded.proof THEN family_erasure_owner_proofs.recorded_by ELSE excluded.recorded_by END,
          recorded_at=CASE WHEN family_erasure_owner_proofs.proof=excluded.proof THEN family_erasure_owner_proofs.recorded_at ELSE now() END
        WHERE family_erasure_owner_proofs.proof=excluded.proof OR
          ${dispatchedAt}::timestamptz > (family_erasure_owner_proofs.proof->>'confirmedAt')::timestamptz RETURNING owner`);
      if ((Array.isArray(saved) ? saved : saved.rows).length) {
        if (p.disposition === "inventory") {
          for (const item of p.processors ?? [])
            await tx.execute(sql`INSERT INTO family_erasure_owner_tasks
            (dsar_id,tenant_id,owner,provider_refs) VALUES (${p.dsarId}::uuid,${p.tenantId}::uuid,${item.owner},${JSON.stringify(item.refs)}::jsonb)
            ON CONFLICT(dsar_id,owner) DO NOTHING`);
        }
        await tx.execute(sql`UPDATE family_erasure_owner_tasks SET status='confirmed' WHERE
          dsar_id=${p.dsarId}::uuid AND tenant_id=${p.tenantId}::uuid AND owner=${p.owner}`);
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: p.tenantId,
          userId: actor.actorId,
          eventType: "dsar_owner_proof_recorded",
          resourceType: "dsar_request",
          resourceId: p.dsarId,
          details: { owner: p.owner, disposition: p.disposition, evidenceSha256: p.evidenceSha256 },
        });
      }
      return (Array.isArray(saved) ? saved : saved.rows).length
        ? { owner: p.owner, received: true }
        : reply.code(409).send({ error: "conflicting_owner_proof" });
    });
  });
}

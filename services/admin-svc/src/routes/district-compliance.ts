/**
 * District compliance lifecycle APIs (WS-F) — the tenant-scoped evidence
 * model behind the dashboard's compliance KPI and its methodology drawer.
 *
 * Boundaries:
 *   - READS and WRITES are authorized separately (requireComplianceRead /
 *     requireComplianceWrite): both pin the caller to their own tenant;
 *     writes additionally record a durable audit row per mutation with
 *     impersonation attribution.
 *   - Evidence responses carry METADATA only — titles, owners, dates,
 *     statuses, hasArtifact/sha256. Artifact keys and contents never leave
 *     this service through the dashboard or drawer payloads; artifact
 *     retrieval is a separate signed-URL concern.
 *   - Artifact references must live under the tenant's OWN prefix in the
 *     approved evidence object store (EVIDENCE_S3_* pattern) — a
 *     cross-tenant or absolute-URL reference is rejected at the API.
 *   - Every mutation recomputes the score (≤16 control rows) and persists
 *     a snapshot with the full method, so score history is auditable.
 */
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { adminAuditLog, appendAudit } from "@aivo/db";
import { DISTRICT_CONTROLS } from "@aivo/admin-contracts";
import { verifyJWT } from "@aivo/security";
import {
  DISTRICT_COMPLIANCE_CALC_VERSION,
  readDistrictCompliance,
  writeComplianceScoreSnapshot,
} from "../lib/district-compliance.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const ALLOWED_ROLES = new Set(["DISTRICT_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]);
const CONTROL_IDS = new Set<string>(DISTRICT_CONTROLS);
const CONTROL_STATUSES = new Set(["met", "partial", "missing", "excluded"]);
const EVIDENCE_SOURCES = new Set(["manual_upload", "integration", "attestation", "policy_doc"]);

interface Actor {
  sub: string;
  role: string;
  tenantId: string;
  email?: string;
  impersonatedBy?: string;
}

async function verifiedActor(req: any, reply: any, districtId: string): Promise<Actor | null> {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim(), { audience: BEARER_AUDIENCE })) as Actor;
    if (!ALLOWED_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "forbidden" });
      return null;
    }
    if (payload.tenantId !== districtId) {
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/** Evidence/score READ authorization: tenant-pinned org admin. */
const requireComplianceRead = verifiedActor;
/**
 * Evidence/control WRITE authorization — deliberately a separate gate so
 * write policy can tighten (step-up, dedicated permission) without
 * touching the read path. Today: same tenant-pinned org-admin family,
 * plus a durable audit row on every mutation.
 */
const requireComplianceWrite = verifiedActor;

function evidenceKeyPrefix(tenantId: string): string {
  return `district-compliance-evidence/${tenantId}/`;
}

function validArtifactKey(tenantId: string, key: unknown): key is string {
  return (
    typeof key === "string" &&
    key.length <= 512 &&
    !key.includes("://") &&
    !key.includes("..") &&
    key.startsWith(evidenceKeyPrefix(tenantId))
  );
}

export function registerDistrictComplianceRoutes(app: FastifyInstance, db: any) {
  const audit = async (
    actor: Actor,
    action: string,
    resourceId: string,
    details: Record<string, unknown>,
  ) => {
    try {
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action,
        actorId: actor.impersonatedBy || actor.sub,
        actorEmail: actor.email || "",
        actorRole: actor.role,
        onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
        resourceType: "district_compliance",
        resourceId,
        details,
        ipAddress: null,
        userAgent: null,
        tenantId: actor.tenantId ?? null,
      });
    } catch {
      /* mutation already durable; audit failure must not 500 the console */
    }
  };

  const recalculate = async (tenantId: string) => {
    const read = await readDistrictCompliance(db, tenantId, new Date());
    await writeComplianceScoreSnapshot(db, tenantId, read);
    return read;
  };

  // ── Drawer read: controls + bounded evidence metadata ────────────────────
  app.get<{ Params: { districtId: string } }>(
    "/admin/districts/:districtId/compliance",
    async (req, reply) => {
      const actor = await requireComplianceRead(req, reply, req.params.districtId);
      if (!actor) return;
      const tenantId = req.params.districtId;
      const read = await readDistrictCompliance(db, tenantId, new Date());
      // Bounded metadata: newest 10 evidence rows per control, no keys.
      const res: any = await db.execute(sql`
        SELECT id, control_id, title, owner_name, evidence_date, expires_at,
               review_due_at, source, status, reviewed_at, artifact_sha256,
               (artifact_key IS NOT NULL) AS has_artifact
        FROM (
          SELECT e.*, row_number() OVER (
                   PARTITION BY control_id ORDER BY evidence_date DESC, id DESC
                 ) AS rn
          FROM district_compliance_evidence e
          WHERE tenant_id = ${tenantId} AND deleted_at IS NULL
        ) ranked
        WHERE rn <= 10
        ORDER BY control_id, rn
      `);
      const evidenceByControl: Record<string, unknown[]> = {};
      for (const row of (res.rows ?? res) as any[]) {
        const list = (evidenceByControl[row.control_id] ??= []);
        list.push({
          id: row.id,
          title: row.title,
          owner: row.owner_name ?? null,
          evidenceDate: new Date(row.evidence_date).toISOString(),
          expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
          reviewDueAt: row.review_due_at ? new Date(row.review_due_at).toISOString() : null,
          source: row.source,
          status: row.status,
          reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
          hasArtifact: Boolean(row.has_artifact),
          artifactSha256: row.artifact_sha256 ?? null,
        });
      }
      return {
        districtId: tenantId,
        configured: read.configured,
        score: read.score,
        calculationVersion: read.calculationVersion,
        controlModel: [...DISTRICT_CONTROLS],
        controls: read.controls,
        includedControls: read.includedControls,
        excludedControls: read.excludedControls,
        weights: read.weights,
        missingEvidence: read.missingEvidence,
        evidenceByControl,
        computedAt: read.computedAt,
      };
    },
  );

  // ── Control settings / remediation ───────────────────────────────────────
  app.put<{
    Params: { districtId: string; controlId: string };
    Body: {
      status?: string;
      weight?: number;
      excludedReason?: string | null;
      remediationHref?: string | null;
    };
  }>("/admin/districts/:districtId/compliance/controls/:controlId", async (req, reply) => {
    const actor = await requireComplianceWrite(req, reply, req.params.districtId);
    if (!actor) return;
    const { districtId, controlId } = req.params;
    if (!CONTROL_IDS.has(controlId)) {
      return reply.code(400).send({ error: "unknown_control", controlModel: [...DISTRICT_CONTROLS] });
    }
    const body = req.body ?? {};
    const status = body.status ?? "missing";
    if (!CONTROL_STATUSES.has(status)) {
      return reply.code(400).send({ error: "invalid_status" });
    }
    if (status === "excluded" && !body.excludedReason) {
      // An exclusion is rendered in the drawer, never hidden — it must say why.
      return reply.code(400).send({ error: "excluded_reason_required" });
    }
    const weight = Number.isInteger(body.weight) && (body.weight as number) >= 0 ? body.weight : 1;
    await db.execute(sql`
      INSERT INTO district_compliance_controls
        (tenant_id, control_id, status, weight, excluded_reason, remediation_href, updated_by)
      VALUES (${districtId}, ${controlId}, ${status}, ${weight},
              ${body.excludedReason ?? null}, ${body.remediationHref ?? null}, ${actor.sub})
      ON CONFLICT (tenant_id, control_id) DO UPDATE SET
        status = EXCLUDED.status,
        weight = EXCLUDED.weight,
        excluded_reason = EXCLUDED.excluded_reason,
        remediation_href = EXCLUDED.remediation_href,
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
    `);
    await audit(actor, "district_compliance.control_updated", controlId, {
      controlId,
      status,
      weight,
      excluded: status === "excluded",
    });
    const read = await recalculate(districtId);
    return { controlId, status, score: read.score, calculationVersion: read.calculationVersion };
  });

  // ── Evidence lifecycle: add ──────────────────────────────────────────────
  app.post<{
    Params: { districtId: string };
    Body: {
      controlId: string;
      title: string;
      evidenceDate: string;
      expiresAt?: string | null;
      reviewDueAt?: string | null;
      source?: string;
      ownerName?: string | null;
      artifactKey?: string | null;
      artifactSha256?: string | null;
    };
  }>("/admin/districts/:districtId/compliance/evidence", async (req, reply) => {
    const actor = await requireComplianceWrite(req, reply, req.params.districtId);
    if (!actor) return;
    const tenantId = req.params.districtId;
    const body = req.body ?? ({} as any);
    if (!CONTROL_IDS.has(body.controlId)) return reply.code(400).send({ error: "unknown_control" });
    if (!body.title || typeof body.title !== "string" || body.title.length > 200) {
      return reply.code(400).send({ error: "invalid_title" });
    }
    const evidenceDate = new Date(body.evidenceDate ?? "");
    if (Number.isNaN(evidenceDate.getTime())) return reply.code(400).send({ error: "invalid_evidence_date" });
    const source = body.source ?? "manual_upload";
    if (!EVIDENCE_SOURCES.has(source)) return reply.code(400).send({ error: "invalid_source" });
    if (body.artifactKey != null && !validArtifactKey(tenantId, body.artifactKey)) {
      // The approved object-storage pattern: tenant-prefixed key inside the
      // evidence bucket — never absolute URLs, never another tenant's prefix.
      return reply.code(400).send({ error: "invalid_artifact_reference", expectedPrefix: evidenceKeyPrefix(tenantId) });
    }
    const res: any = await db.execute(sql`
      INSERT INTO district_compliance_evidence
        (tenant_id, control_id, title, owner_user_id, owner_name, evidence_date,
         expires_at, review_due_at, source, artifact_key, artifact_sha256, status)
      VALUES (${tenantId}, ${body.controlId}, ${body.title}, ${actor.sub},
              ${body.ownerName ?? actor.email ?? null}, ${evidenceDate.toISOString()}::timestamp,
              ${body.expiresAt ? new Date(body.expiresAt).toISOString() : null}::timestamp,
              ${body.reviewDueAt ? new Date(body.reviewDueAt).toISOString() : null}::timestamp,
              ${source}, ${body.artifactKey ?? null}, ${body.artifactSha256 ?? null}, 'submitted')
      RETURNING id
    `);
    const id = ((res.rows ?? res)[0] as any)?.id;
    await audit(actor, "district_compliance.evidence_added", String(id), {
      controlId: body.controlId,
      source,
      hasArtifact: body.artifactKey != null,
    });
    const read = await recalculate(tenantId);
    return reply.code(201).send({ id, status: "submitted", score: read.score });
  });

  // ── Evidence lifecycle: review (accept/reject) ───────────────────────────
  app.post<{
    Params: { districtId: string; evidenceId: string };
    Body: { decision: string; note?: string };
  }>(
    "/admin/districts/:districtId/compliance/evidence/:evidenceId/review",
    async (req, reply) => {
      const actor = await requireComplianceWrite(req, reply, req.params.districtId);
      if (!actor) return;
      const { districtId, evidenceId } = req.params;
      const decision = req.body?.decision;
      if (decision !== "accepted" && decision !== "rejected") {
        return reply.code(400).send({ error: "invalid_decision" });
      }
      const res: any = await db.execute(sql`
        UPDATE district_compliance_evidence
        SET status = ${decision}, review_note = ${req.body?.note ?? null},
            reviewed_by = ${actor.sub}, reviewed_at = now(), updated_at = now()
        WHERE id = ${evidenceId} AND tenant_id = ${districtId}
          AND deleted_at IS NULL AND status IN ('submitted', 'accepted', 'rejected')
        RETURNING id, control_id
      `);
      const row = (res.rows ?? res)[0] as any;
      if (!row) return reply.code(404).send({ error: "evidence_not_found" });
      await audit(actor, "district_compliance.evidence_reviewed", evidenceId, {
        controlId: row.control_id,
        decision,
      });
      const read = await recalculate(districtId);
      return { id: evidenceId, status: decision, score: read.score };
    },
  );

  // ── Evidence lifecycle: replace ──────────────────────────────────────────
  app.post<{
    Params: { districtId: string; evidenceId: string };
    Body: {
      title: string;
      evidenceDate: string;
      expiresAt?: string | null;
      artifactKey?: string | null;
      artifactSha256?: string | null;
    };
  }>(
    "/admin/districts/:districtId/compliance/evidence/:evidenceId/replace",
    async (req, reply) => {
      const actor = await requireComplianceWrite(req, reply, req.params.districtId);
      if (!actor) return;
      const { districtId, evidenceId } = req.params;
      const body = req.body ?? ({} as any);
      if (body.artifactKey != null && !validArtifactKey(districtId, body.artifactKey)) {
        return reply.code(400).send({ error: "invalid_artifact_reference" });
      }
      const oldRes: any = await db.execute(sql`
        SELECT id, control_id FROM district_compliance_evidence
        WHERE id = ${evidenceId} AND tenant_id = ${districtId} AND deleted_at IS NULL
          AND status <> 'replaced'
      `);
      const old = (oldRes.rows ?? oldRes)[0] as any;
      if (!old) return reply.code(404).send({ error: "evidence_not_found" });
      const evidenceDate = new Date(body.evidenceDate ?? "");
      if (!body.title || Number.isNaN(evidenceDate.getTime())) {
        return reply.code(400).send({ error: "invalid_replacement" });
      }
      const created: any = await db.execute(sql`
        INSERT INTO district_compliance_evidence
          (tenant_id, control_id, title, owner_user_id, owner_name, evidence_date,
           expires_at, source, artifact_key, artifact_sha256, status)
        VALUES (${districtId}, ${old.control_id}, ${body.title}, ${actor.sub},
                ${actor.email ?? null}, ${evidenceDate.toISOString()}::timestamp,
                ${body.expiresAt ? new Date(body.expiresAt).toISOString() : null}::timestamp,
                'manual_upload', ${body.artifactKey ?? null}, ${body.artifactSha256 ?? null},
                'submitted')
        RETURNING id
      `);
      const newId = ((created.rows ?? created)[0] as any)?.id;
      await db.execute(sql`
        UPDATE district_compliance_evidence
        SET status = 'replaced', replaced_by_id = ${newId}, updated_at = now()
        WHERE id = ${evidenceId} AND tenant_id = ${districtId}
      `);
      await audit(actor, "district_compliance.evidence_replaced", evidenceId, {
        controlId: old.control_id,
        replacedBy: newId,
      });
      const read = await recalculate(districtId);
      return reply.code(201).send({ id: newId, replaced: evidenceId, score: read.score });
    },
  );

  // ── Evidence lifecycle: delete (soft) ────────────────────────────────────
  app.delete<{ Params: { districtId: string; evidenceId: string } }>(
    "/admin/districts/:districtId/compliance/evidence/:evidenceId",
    async (req, reply) => {
      const actor = await requireComplianceWrite(req, reply, req.params.districtId);
      if (!actor) return;
      const { districtId, evidenceId } = req.params;
      const res: any = await db.execute(sql`
        UPDATE district_compliance_evidence
        SET status = 'deleted', deleted_at = now(), updated_at = now()
        WHERE id = ${evidenceId} AND tenant_id = ${districtId} AND deleted_at IS NULL
        RETURNING id, control_id
      `);
      const row = (res.rows ?? res)[0] as any;
      if (!row) return reply.code(404).send({ error: "evidence_not_found" });
      await audit(actor, "district_compliance.evidence_deleted", evidenceId, {
        controlId: row.control_id,
      });
      const read = await recalculate(districtId);
      return { id: evidenceId, status: "deleted", score: read.score };
    },
  );

  // ── Recalculate (operator/runbook entry point) ───────────────────────────
  app.post<{ Params: { districtId: string } }>(
    "/admin/districts/:districtId/compliance/recalculate",
    async (req, reply) => {
      const actor = await requireComplianceWrite(req, reply, req.params.districtId);
      if (!actor) return;
      const read = await recalculate(req.params.districtId);
      await audit(actor, "district_compliance.recalculated", req.params.districtId, {
        score: read.score,
        calculationVersion: DISTRICT_COMPLIANCE_CALC_VERSION,
      });
      return {
        score: read.score,
        calculationVersion: read.calculationVersion,
        includedControls: read.includedControls,
        missingEvidence: read.missingEvidence,
        computedAt: read.computedAt,
      };
    },
  );
}

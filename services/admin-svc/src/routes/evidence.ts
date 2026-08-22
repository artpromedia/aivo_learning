/**
 * Sprint 11 — `/api/admin-svc/compliance/evidence` endpoints.
 *
 * - `GET  /api/admin-svc/compliance/evidence`        — list last 30 days
 * - `GET  /api/admin-svc/compliance/evidence/:date`  — download tar.gz
 *                                                      (step-up `data:export`)
 * - `POST /api/admin-svc/compliance/evidence/run`    — trigger an
 *                                                      ad-hoc bundle now
 *                                                      (compliance manager +
 *                                                      step-up only)
 *
 * Downloads emit `Content-Disposition` with the bundle filename; the
 * sha256 is also returned in the `X-Evidence-Sha256` header so the UI
 * can verify the file the user just downloaded matches what we record.
 */
import { FastifyInstance } from "fastify";
import nodeCrypto from "node:crypto";
import { promises as fs } from "fs";
import path from "path";
import { evidenceBundles } from "@aivo/db";
import { Permission } from "@aivo/security";
import { desc, eq } from "drizzle-orm";
import { requirePermission } from "../lib/permissions.js";
import { EVIDENCE_DIR, generateEvidenceBundle } from "../lib/soc2-evidence.js";
import { logAuditEvent } from "./audit.js";
import {
  getAdminSvcComplianceEvidenceSchema,
  getAdminSvcComplianceEvidenceByDateSchema,
  adminSvcComplianceEvidenceRunSchema,
} from "./schemas.js";

/**
 * Compliance-manager gate via the canonical effective-permission check
 * (lib/permissions.ts): the VERIFIED token's explicit permission bag is
 * authoritative — a narrowed SECURITY operator whose bag omits
 * `compliance:manage`, or a fully revoked one (`permissions: []`), is 403'd
 * even though the role baseline would pass. `ComplianceManage`'s role
 * baselines are exactly PLATFORM_ADMIN (wildcard) + SECURITY — the published
 * doc-03 compliance-manage row — so this is the role gate AND the narrowing
 * gate in one, using the same helper every other permission-checked
 * admin-svc route uses. (Previously this file hand-rolled a role-string-only
 * check accepting PLATFORM_ADMIN alone: narrower than doc-03 for roles, and
 * blind to narrowing — the exact gap lib/permissions.ts exists to close.)
 */

/** sha256 hex of the raw bearer (round 8 step-up session binding). */
function sha256OfBearer(authorizationHeader: unknown): string {
  const raw = String(authorizationHeader || "");
  const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
  return nodeCrypto.createHash("sha256").update(token).digest("hex");
}

async function requireComplianceManager(req: any, reply: any) {
  await requirePermission(req, reply, Permission.ComplianceManage);
}

/**
 * Step-up gate for `data:export`. We delegate verification to identity-svc
 * (`POST /api/auth/step-up/verify-internal`) so the same single-use jti
 * store gates both services — preventing replay of a step-up token here
 * after it was already consumed there (or vice versa).
 */
const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`admin-svc: ${name} must be set in production`);
  return devDefault;
}
const IDENTITY_URL = requireUrl("IDENTITY_SVC_URL", "http://localhost:3001");
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");

async function requireDataExportStepUp(req: any, reply: any) {
  // Always delegate to identity-svc — including the missing-token case —
  // so the flag-off semantics (`{ valid:true, skipped:true }`) match
  // identity's in-process `requireStepUp` no-op behavior. Identity will
  // 400 on missing fields when the flag is on, which we surface as 401.
  const token = (req.headers["x-step-up-token"] as string) || "";
  let res: Response;
  try {
    res = await fetch(`${IDENTITY_URL}/api/auth/step-up/verify-internal`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({
        token,
        scope: "data:export",
        callerSub: req.user?.sub,
        // Round 8: the step-up token is valid only for the exact
        // tenant/role context and bearer session that completed it.
        callerTenantId: req.user?.tenantId,
        callerRole: req.user?.role,
        callerBearerSha256: sha256OfBearer(req.headers.authorization),
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return reply.status(502).send({ error: "Step-up verifier unavailable" });
  }
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* ignored */
  }
  if (res.ok && body?.valid) return; // includes flag-off skipped:true
  // Map identity's response back to client-facing status codes. The marker is
  // lowercase `step_up_required` in BOTH `error` and `code` — the fleet
  // convention every other admin-svc route follows, and what the platform-admin
  // BFF client matches to open the StepUpDialog.
  const reason = body?.reason || "unknown";
  const status = res.status === 401 ? 401 : reason === "missing-fields" ? 401 : 403;
  return reply.status(status).send({
    error: "step_up_required",
    code: "step_up_required",
    scope: "data:export",
    reason,
  });
}

export function registerEvidenceRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/admin-svc/compliance/evidence",
    { schema: getAdminSvcComplianceEvidenceSchema, preHandler: requireComplianceManager },
    async () => {
      const rows = await db
        .select()
        .from(evidenceBundles)
        .orderBy(desc(evidenceBundles.bundleDate))
        .limit(30);
      return { bundles: rows };
    },
  );

  app.get(
    "/api/admin-svc/compliance/evidence/:date",
    {
      schema: getAdminSvcComplianceEvidenceByDateSchema,
      preHandler: [requireComplianceManager, requireDataExportStepUp],
    },
    async (req: any, reply) => {
      const { date } = req.params as { date: string };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        return reply.status(400).send({ error: "Invalid date" });

      const [row] = await db
        .select()
        .from(evidenceBundles)
        .where(eq(evidenceBundles.bundleDate, date))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "No bundle for that date" });

      const filepath = path.join(EVIDENCE_DIR, row.filename);
      let buf: Buffer;
      try {
        buf = await fs.readFile(filepath);
      } catch {
        return reply
          .status(410)
          .send({ error: "Bundle file missing on disk", filename: row.filename });
      }

      await logAuditEvent(db, {
        action: "EVIDENCE_DOWNLOADED",
        actorId: req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role || "",
        resourceType: "evidence_bundle",
        resourceId: row.id,
        details: { bundleDate: row.bundleDate, sha256: row.sha256 },
      });

      reply.header("content-type", "application/gzip");
      reply.header("content-disposition", `attachment; filename="${row.filename}"`);
      reply.header("x-evidence-sha256", row.sha256);
      return reply.send(buf);
    },
  );

  app.post(
    "/api/admin-svc/compliance/evidence/run",
    {
      schema: adminSvcComplianceEvidenceRunSchema,
      preHandler: [requireComplianceManager, requireDataExportStepUp],
    },
    async (req: any) => {
      const result = await generateEvidenceBundle(db);
      await logAuditEvent(db, {
        action: "EVIDENCE_GENERATED",
        actorId: req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role || "",
        resourceType: "evidence_bundle",
        resourceId: result.bundleDate,
        details: { triggered: "manual", sha256: result.sha256, sizeBytes: result.sizeBytes },
      });
      return { status: "generated", ...result };
    },
  );
}

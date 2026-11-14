/**
 * District whole-learner (health & SEL) policy — the district half of
 * `docs/redesign/whole-learner-district-policy.md` §5/§6 (plan WP1).
 *
 *   GET  /api/district/whole-learner/policy                 the view the admin screen renders
 *   GET  /api/district/whole-learner/policy/history         every version, newest first, with citations
 *   POST /api/district/whole-learner/policy/proposals       propose a version (step-up)
 *   POST /api/district/whole-learner/policy/proposals/:id/approve   second person activates (step-up + grant)
 *   POST /api/district/whole-learner/policy/proposals/:id/reject    second person rejects (step-up + grant)
 *   POST /api/district/whole-learner/policy/revoke          one person turns it off (step-up)
 *
 * Every route inherits `requireDistrictAdmin` from the /api/district/* tenant
 * scope hook. The server is the authority on every legal rule: floors come
 * from the jurisdiction's ACTIVE packs through `@aivo/db`'s pure resolver,
 * a proposal may only tighten them (`validateProposal`), and approval is a
 * two-person rule — the approver must hold `whole_learner_policy:approve`
 * through `requestPermissionForScope` (the delegated-grants table, never
 * the flag-open `hasDistrictPermission`) and must not be the proposer.
 * Impersonated operators may not propose, decide or revoke (D3).
 *
 * Errors: every `policy.*` code uses the NESTED envelope
 * `{ error: { code, message, …fields } }` the web transport recognises
 * with `contractErrors: true`; `STEP_UP_REQUIRED` keeps the flat shape
 * `requireStepUp` emits and `permission_denied` keeps its flat shape. The
 * GET routes never 404 for "not configured" — the screens read a 404 as
 * "service not live".
 *
 * `district_whole_learner_policies` is RLS-protected per tenant, so every
 * read runs under `withTenantContext` and every write sets `app.tenant_id`
 * inside the operation's transaction. The release flag
 * AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF; nothing here reads it.
 */
import { FastifyInstance } from "fastify";
import { and, eq, ne, sql } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  districtActivityLog,
  districtWholeLearnerPolicies,
  isTenantContextId,
  loadActiveDistrictPolicy,
  loadDistrictJurisdiction,
  loadDistrictPolicyHistory,
  loadPendingDistrictProposal,
  loadWholeLearnerPacks,
  OperationConflictError,
  resolvePrincipalDisplayNames,
  resolveWholeLearnerFloors,
  runAdminOperation,
  selectServingPacks,
  toOperationReceiptWire,
  validateProposal,
  withTenantContext,
  type DistrictWholeLearnerPolicyRow,
  type WholeLearnerCitation,
  type WholeLearnerTopicFloor,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { requireDistrictAdmin } from "../hooks/require-district-admin.js";
import { requireStepUp } from "./step-up.js";
import { requestPermissionForScope } from "../lib/permissions.js";
import { districtOperationActors, idempotencyKeyFrom, replayWithFlag } from "../lib/district-operations.js";
import { IDENTITY_SOURCE } from "../lib/staff-invite-operations.js";
import { jurisdictionWire } from "../lib/whole-learner-jurisdiction.js";
import { policyPackView } from "../lib/whole-learner-packs.js";
import {
  getDistrictWholeLearnerPolicySchema,
  getDistrictWholeLearnerPolicyHistorySchema,
  postDistrictWholeLearnerPolicyProposalSchema,
  postDistrictWholeLearnerPolicyDecisionSchema,
  postDistrictWholeLearnerPolicyRevokeSchema,
} from "./schemas.js";

export const WHOLE_LEARNER_POLICY_STEP_UP_SCOPE = "config:update" as const;
export const WHOLE_LEARNER_POLICY_RESOURCE = "district_whole_learner_policy";

/** The approver attestation every version records (design §5). */
export const WHOLE_LEARNER_ATTESTATION = {
  text: "I am authorized to adopt this policy on behalf of the district.",
  version: "2026-11",
} as const;

const POLICY_PATH = "/api/district/whole-learner/policy";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type DistrictUser = {
  sub: string;
  role: string;
  email?: string;
  name?: string;
  impersonatedBy?: string;
};

function policyError(reply: any, status: number, code: string, message: string, fields: Record<string, unknown> = {}) {
  return reply.status(status).send({ error: { code, message, ...fields } });
}

function iso(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function actorWire(id: string | null | undefined, name: string | null | undefined, names?: Map<string, string>) {
  if (!id) return null;
  return { id, name: name ?? names?.get(id) ?? "" };
}

/** The citations a version was proposed under — the union of its floor snapshot's citations. */
export function versionCitations(snapshot: readonly WholeLearnerTopicFloor[] | null | undefined): WholeLearnerCitation[] {
  const out: WholeLearnerCitation[] = [];
  const seen = new Set<string>();
  for (const floor of snapshot ?? []) {
    for (const c of floor.citations ?? []) {
      const key = `${c.authority}\u0000${c.citation}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ authority: c.authority, citation: c.citation, ...(c.url != null ? { url: c.url } : {}) });
    }
  }
  return out;
}

/** `WholeLearnerPolicyVersion` (client wire shape) plus additive audit fields. */
export function versionWire(row: DistrictWholeLearnerPolicyRow, names?: Map<string, string>) {
  return {
    id: row.id,
    version: row.version,
    state: row.state,
    topics: Array.isArray(row.topics) ? row.topics : [],
    crisisProtocol: row.crisisProtocol ?? null,
    boardPolicyRef: row.boardPolicyRef ?? null,
    proposedBy: actorWire(row.proposedBy, row.proposedByName, names)!,
    proposedAt: iso(row.proposedAt)!,
    decidedBy: actorWire(row.decidedBy, row.decidedByName, names),
    decidedAt: iso(row.decidedAt),
    effectiveFrom: iso(row.effectiveFrom),
    // Additive: the audit export's facts (design §5), never required by the screen.
    titleIvFunded: row.titleIvFunded,
    dpiaOnFile: row.dpiaOnFile,
    decision: row.decision ?? null,
    rejectionReason: row.rejectionReason ?? null,
    supersededAt: iso(row.supersededAt),
    revokedAt: iso(row.revokedAt),
    revokedBy: actorWire(row.revokedBy, null, names),
    jurisdiction: { country: row.jurisdictionCountry, subdivision: row.jurisdictionSubdivision ?? null },
    packIds: Array.isArray(row.packIds) ? row.packIds : [],
  };
}

/** Hash-chained district activity row (the second ledger, next to admin_audit_log). */
async function logPolicyActivity(
  db: any,
  tenantId: string,
  action: string,
  user: DistrictUser,
  resourceId: string,
  details: Record<string, unknown>,
) {
  await appendAudit(db, "district_activity_log", districtActivityLog, {
    tenantId,
    action,
    actorId: user.sub,
    actorName: user.name || user.email || null,
    onBehalfOfId: null,
    resourceType: WHOLE_LEARNER_POLICY_RESOURCE,
    resourceId,
    details,
  });
}

/** Best-effort sensitive-read audit, like the other district reads (a failed audit never blocks the read). */
async function auditPolicyRead(db: any, req: any, action: string, details: Record<string, unknown>) {
  try {
    const actor = req.user as DistrictUser;
    await appendAudit(db, "admin_audit_log", adminAuditLog, {
      action,
      actorId: actor.impersonatedBy || actor.sub,
      actorEmail: actor.email || "",
      actorRole: actor.role,
      onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
      resourceType: WHOLE_LEARNER_POLICY_RESOURCE,
      resourceId: req.tenantId,
      details,
      ipAddress: null,
      userAgent: null,
      tenantId: req.tenantId ?? null,
    });
  } catch {
    /* best-effort */
  }
}

function isUniqueViolation(err: unknown): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    const e = cursor as { code?: string; cause?: unknown };
    if (e.code === "23505") return true;
    cursor = e.cause;
  }
  return false;
}

/** Refuse principals that may never decide policy: service tokens and impersonated operators (D3). */
function refusePrincipal(req: any, reply: any): boolean {
  const user = req.user as DistrictUser;
  if (user.sub === "service") {
    policyError(reply, 403, "policy.service_principal_not_allowed", "A service principal cannot change the district's whole-learner policy");
    return true;
  }
  if (user.impersonatedBy) {
    policyError(reply, 403, "policy.impersonation_not_allowed", "An impersonated session cannot change the district's whole-learner policy");
    return true;
  }
  return false;
}

export async function registerDistrictWholeLearnerPolicyRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  const setTenant = (tx: any, tenantId: string) => tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${tenantId}'`));

  async function loadProposal(tenantId: string, id: string): Promise<DistrictWholeLearnerPolicyRow | null> {
    if (!UUID_RE.test(id)) return null;
    return withTenantContext(db, tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(districtWholeLearnerPolicies)
        .where(and(eq(districtWholeLearnerPolicies.id, id), eq(districtWholeLearnerPolicies.tenantId, tenantId)))
        .limit(1);
      return row ?? null;
    });
  }

  // ── GET the view ────────────────────────────────────────────────────────
  app.get(POLICY_PATH, { schema: getDistrictWholeLearnerPolicySchema, preHandler: requireDistrictAdmin }, async (req: any) => {
    const tid: string = req.tenantId;
    const jurisdiction = await loadDistrictJurisdiction(db, tid);

    let pack = null;
    let floors: WholeLearnerTopicFloor[] = [];
    let packStatus: string = "jurisdiction_unknown";
    if (jurisdiction) {
      const rows = await loadWholeLearnerPacks(db, jurisdiction);
      const resolution = selectServingPacks(rows, jurisdiction);
      pack = policyPackView(rows, resolution, jurisdiction);
      if (resolution.status === "active") {
        floors = resolveWholeLearnerFloors(resolution.layers).floors;
        packStatus = "active";
      } else {
        packStatus = resolution.blocking.state;
      }
    }

    const [active, pending] = isTenantContextId(tid)
      ? await withTenantContext(db, tid, (tx) => Promise.all([loadActiveDistrictPolicy(tx, tid), loadPendingDistrictProposal(tx, tid)]))
      : [null, null];

    await auditPolicyRead(db, req, "district_whole_learner_policy_view", {
      jurisdictionKnown: !!jurisdiction,
      packStatus,
      floors: floors.length,
      activeVersion: active?.version ?? null,
      pendingVersion: pending?.version ?? null,
    });

    return {
      jurisdiction: jurisdictionWire(jurisdiction),
      pack,
      floors,
      active: active ? versionWire(active) : null,
      pending: pending ? versionWire(pending) : null,
      viewerId: req.user.sub,
    };
  });

  // ── GET history ─────────────────────────────────────────────────────────
  app.get(`${POLICY_PATH}/history`, { schema: getDistrictWholeLearnerPolicyHistorySchema, preHandler: requireDistrictAdmin }, async (req: any) => {
    const tid: string = req.tenantId;
    const rows = isTenantContextId(tid) ? await withTenantContext(db, tid, (tx) => loadDistrictPolicyHistory(tx, tid)) : [];
    const names = await resolvePrincipalDisplayNames(
      db,
      rows.flatMap((r) => [r.proposedBy, r.decidedBy, r.revokedBy]),
    );
    await auditPolicyRead(db, req, "district_whole_learner_policy_history_view", { versions: rows.length });
    return {
      versions: rows.map((row) => ({ ...versionWire(row, names), citations: versionCitations(row.floorSnapshot) })),
    };
  });

  // ── POST propose ────────────────────────────────────────────────────────
  app.post(
    `${POLICY_PATH}/proposals`,
    {
      schema: postDistrictWholeLearnerPolicyProposalSchema,
      preHandler: [requireDistrictAdmin, requireStepUp(WHOLE_LEARNER_POLICY_STEP_UP_SCOPE)],
    },
    async (req: any, reply: any) => {
      if (refusePrincipal(req, reply)) return;
      const tid: string = req.tenantId;
      const user = req.user as DistrictUser;
      if (!isTenantContextId(tid)) return policyError(reply, 409, "policy.jurisdiction_unknown", "The district's jurisdiction is not on record");

      const jurisdiction = await loadDistrictJurisdiction(db, tid);
      if (!jurisdiction) {
        return policyError(reply, 409, "policy.jurisdiction_unknown", "Set the district's jurisdiction in settings before proposing a policy");
      }
      const rows = await loadWholeLearnerPacks(db, jurisdiction);
      const resolution = selectServingPacks(rows, jurisdiction);
      if (resolution.status !== "active") {
        return policyError(reply, 409, "policy.pack_not_active", "The jurisdiction's policy pack is not active yet", {
          blocking: resolution.blocking,
        });
      }
      const floors = resolveWholeLearnerFloors(resolution.layers);
      const validation = validateProposal(req.body, floors);
      if (!validation.ok) {
        switch (validation.code) {
          case "policy.looser_than_floor":
            return policyError(reply, 422, validation.code, validation.message, {
              topic: validation.topic,
              field: validation.field,
              ruleId: validation.ruleId,
              citation: validation.citation,
            });
          case "policy.crisis_protocol_required":
          case "policy.dpia_required":
            return policyError(reply, 422, validation.code, validation.message, { topics: validation.topics });
          default:
            return policyError(reply, 400, validation.code, validation.message, { detail: validation.detail });
        }
      }

      const pending = await withTenantContext(db, tid, (tx) => loadPendingDistrictProposal(tx, tid));
      if (pending) {
        return policyError(reply, 409, "policy.version_conflict", "A proposal is already awaiting a decision", {
          currentVersion: pending.id,
          pendingVersion: pending.version,
        });
      }

      const { proposal, enabledTopics } = validation;
      const packIds = resolution.layers.map((l) => l.packId).filter((id): id is string => !!id);
      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const proposedAt = new Date();
      const consentModes = Object.fromEntries(proposal.topics.map((t) => [t.topic, t.consentMode]));

      const op = await runAdminOperation<DistrictWholeLearnerPolicyRow>(db, {
        ...districtOperationActors(user),
        tenantId: tid,
        capability: "district.whole_learner_policy.propose",
        resourceType: WHOLE_LEARNER_POLICY_RESOURCE,
        resourceIdOf: (row) => row.id,
        resourceNameOf: (row) => `Whole-learner policy v${row.version}`,
        sourceService: IDENTITY_SOURCE,
        requestedAt: proposedAt,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          await setTenant(tx, tid);
          const [{ max }] = await tx
            .select({ max: sql<number>`coalesce(max(${districtWholeLearnerPolicies.version}), 0)` })
            .from(districtWholeLearnerPolicies)
            .where(eq(districtWholeLearnerPolicies.tenantId, tid));
          const version = Number(max) + 1;
          try {
            const [row] = await tx
              .insert(districtWholeLearnerPolicies)
              .values({
                tenantId: tid,
                version,
                state: "proposed",
                jurisdictionCountry: jurisdiction.country,
                jurisdictionSubdivision: jurisdiction.subdivision,
                packIds,
                floorSnapshot: floors.floors,
                topics: proposal.topics,
                crisisProtocol: proposal.crisisProtocol,
                boardPolicyRef: proposal.boardPolicyRef,
                titleIvFunded: proposal.titleIvFunded,
                dpiaOnFile: proposal.dpiaOnFile,
                attestation: { ...WHOLE_LEARNER_ATTESTATION, acceptedAt: proposedAt.toISOString() },
                proposedBy: user.sub,
                proposedByName: user.name || names.get(user.sub) || user.email || null,
                proposedAt,
                updatedAt: proposedAt,
              })
              .returning();
            return row as DistrictWholeLearnerPolicyRow;
          } catch (err) {
            // The partial unique index (one `proposed` row per tenant) or a
            // version race: nothing durable is written.
            if (isUniqueViolation(err)) {
              throw new OperationConflictError("A proposal is already awaiting a decision", { code: "policy.version_conflict" });
            }
            throw err;
          }
        },
        audit: (row) => ({
          action: "whole_learner_policy.proposed",
          details: {
            policyId: row.id,
            version: row.version,
            jurisdiction: `${jurisdiction.country}${jurisdiction.subdivision ? `-${jurisdiction.subdivision}` : ""}`,
            packIds,
            enabledTopics,
            consentModes,
            boardPolicyRef: proposal.boardPolicyRef,
            titleIvFunded: proposal.titleIvFunded,
            dpiaOnFile: proposal.dpiaOnFile,
            crisisProtocolOnFile: proposal.crisisProtocol !== null,
            attestationVersion: WHOLE_LEARNER_ATTESTATION.version,
          },
        }),
        receipt: (row) => ({ actionLabel: "Propose whole-learner policy", resourceName: `Whole-learner policy v${row.version}` }),
        idempotency: {
          route: "identity.district.whole_learner_policy.propose",
          key: idempotencyKeyFrom(req),
          response: (row, operation, receipt) => ({
            status: 201,
            body: { ...versionWire(row, names), operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) {
        return policyError(reply, 409, "policy.version_conflict", op.conflict.message);
      }
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));

      await logPolicyActivity(db, tid, "whole_learner_policy.proposed", user, op.result.id, {
        version: op.result.version,
        enabledTopics,
        boardPolicyRef: proposal.boardPolicyRef,
      });
      return reply.status(201).send({
        ...versionWire(op.result, names),
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      });
    },
  );

  // ── POST approve / reject (two-person rule) ────────────────────────────
  for (const decision of ["approve", "reject"] as const) {
    app.post(
      `${POLICY_PATH}/proposals/:id/${decision}`,
      {
        // One operation id per path: approve and reject share a schema, and a
        // shared id emits a duplicate key in the generated client types.
        schema: {
          ...postDistrictWholeLearnerPolicyDecisionSchema,
          operationId: decision === "approve" ? "postDistrictWholeLearnerPolicyProposalApprove" : "postDistrictWholeLearnerPolicyProposalReject",
        },
        preHandler: [requireDistrictAdmin, requireStepUp(WHOLE_LEARNER_POLICY_STEP_UP_SCOPE)],
      },
      async (req: any, reply: any) => {
        if (refusePrincipal(req, reply)) return;
        const tid: string = req.tenantId;
        const user = req.user as DistrictUser;
        const { id } = req.params as { id: string };

        // The grant table directly (never the flag-open hasDistrictPermission).
        const allowed = await requestPermissionForScope(req, db, Permission.WholeLearnerPolicyApprove, {
          scopeType: "district",
          scopeId: tid,
        });
        if (!allowed) return reply.status(403).send({ error: "Forbidden", code: "permission_denied" });

        const body = (req.body ?? {}) as { approverName?: unknown; rejectionReason?: unknown };
        const approverName = typeof body.approverName === "string" ? body.approverName.trim() : "";
        if (approverName.length < 2 || approverName.length > 255) {
          return policyError(reply, 400, "policy.approver_name_required", "Type your full name to record the decision");
        }
        const rejectionReason =
          decision === "reject" && typeof body.rejectionReason === "string" ? body.rejectionReason.trim().slice(0, 2000) || null : null;

        if (!isTenantContextId(tid)) return policyError(reply, 404, "policy.proposal_not_found", "Proposal not found");
        const proposal = await loadProposal(tid, id);
        if (!proposal) return policyError(reply, 404, "policy.proposal_not_found", "Proposal not found");
        if (proposal.proposedBy === user.sub) {
          return policyError(reply, 403, "policy.same_approver", "The person who proposed a policy cannot decide it; a different approver must");
        }
        if (proposal.state !== "proposed") {
          return policyError(reply, 409, "policy.version_conflict", `Version ${proposal.version} is ${proposal.state}, not awaiting a decision`, {
            currentState: proposal.state,
          });
        }

        const names = await resolvePrincipalDisplayNames(db, [user.sub, proposal.proposedBy]);
        const decidedAt = new Date();
        const op = await runAdminOperation<{ row: DistrictWholeLearnerPolicyRow; superseded: { id: string; version: number }[] }>(db, {
          ...districtOperationActors(user),
          tenantId: tid,
          capability: `district.whole_learner_policy.${decision}`,
          resourceType: WHOLE_LEARNER_POLICY_RESOURCE,
          resourceId: proposal.id,
          resourceNameOf: () => `Whole-learner policy v${proposal.version}`,
          sourceService: IDENTITY_SOURCE,
          requestedAt: decidedAt,
          reason: rejectionReason,
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
          mutate: async (tx: any) => {
            await setTenant(tx, tid);
            let superseded: { id: string; version: number }[] = [];
            if (decision === "approve") {
              // The previous active version is superseded FIRST so the
              // one-active-per-tenant index admits the new one.
              superseded = await tx
                .update(districtWholeLearnerPolicies)
                .set({ state: "superseded", supersededAt: decidedAt, updatedAt: decidedAt })
                .where(
                  and(
                    eq(districtWholeLearnerPolicies.tenantId, tid),
                    eq(districtWholeLearnerPolicies.state, "active"),
                    ne(districtWholeLearnerPolicies.id, proposal.id),
                  ),
                )
                .returning({ id: districtWholeLearnerPolicies.id, version: districtWholeLearnerPolicies.version });
            }
            const [row] = await tx
              .update(districtWholeLearnerPolicies)
              .set(
                decision === "approve"
                  ? {
                      state: "active",
                      decidedBy: user.sub,
                      decidedByName: approverName,
                      decidedAt,
                      decision: "approve",
                      effectiveFrom: decidedAt,
                      updatedAt: decidedAt,
                    }
                  : {
                      state: "rejected",
                      decidedBy: user.sub,
                      decidedByName: approverName,
                      decidedAt,
                      decision: "reject",
                      rejectionReason,
                      updatedAt: decidedAt,
                    },
              )
              .where(
                and(
                  eq(districtWholeLearnerPolicies.id, proposal.id),
                  eq(districtWholeLearnerPolicies.tenantId, tid),
                  eq(districtWholeLearnerPolicies.state, "proposed"),
                ),
              )
              .returning();
            if (!row) {
              throw new OperationConflictError("The proposal is no longer awaiting a decision", { code: "policy.version_conflict" });
            }
            return { row: row as DistrictWholeLearnerPolicyRow, superseded };
          },
          audit: (r) => ({
            action: decision === "approve" ? "whole_learner_policy.approved" : "whole_learner_policy.rejected",
            details: {
              policyId: r.row.id,
              version: r.row.version,
              proposerId: proposal.proposedBy,
              approverName,
              citations: versionCitations(proposal.floorSnapshot).length,
              enabledTopics: (proposal.topics ?? []).filter((t) => t.enabled).map((t) => t.topic),
              ...(decision === "approve" ? { supersededVersions: r.superseded.map((s) => s.version) } : { rejectionReason }),
            },
          }),
          receipt: () => ({
            actionLabel: decision === "approve" ? "Approve whole-learner policy" : "Reject whole-learner policy",
            resourceName: `Whole-learner policy v${proposal.version}`,
          }),
          idempotency: {
            route: `identity.district.whole_learner_policy.${decision}`,
            key: idempotencyKeyFrom(req),
            response: (r, operation, receipt) => ({
              status: 200,
              body: { ...versionWire(r.row, names), operation, receipt: toOperationReceiptWire(receipt, names) },
            }),
          },
        }).catch((err: unknown) => {
          if (err instanceof OperationConflictError) return { conflict: err } as const;
          throw err;
        });
        if ("conflict" in op) return policyError(reply, 409, "policy.version_conflict", op.conflict.message);
        if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));

        await logPolicyActivity(db, tid, decision === "approve" ? "whole_learner_policy.approved" : "whole_learner_policy.rejected", user, proposal.id, {
          version: proposal.version,
          proposerId: proposal.proposedBy,
          ...(decision === "approve" ? { supersededVersions: op.result.superseded.map((s) => s.version) } : {}),
        });
        return reply.status(200).send({
          ...versionWire(op.result.row, names),
          operation: op.operation,
          receipt: toOperationReceiptWire(op.receipt, names),
        });
      },
    );
  }

  // ── POST revoke (one person; turning off is always allowed) ────────────
  app.post(
    `${POLICY_PATH}/revoke`,
    {
      schema: postDistrictWholeLearnerPolicyRevokeSchema,
      preHandler: [requireDistrictAdmin, requireStepUp(WHOLE_LEARNER_POLICY_STEP_UP_SCOPE)],
    },
    async (req: any, reply: any) => {
      if (refusePrincipal(req, reply)) return;
      const tid: string = req.tenantId;
      const user = req.user as DistrictUser;
      if (!isTenantContextId(tid)) return policyError(reply, 409, "policy.nothing_active", "No active whole-learner policy to revoke");
      const body = (req.body ?? {}) as { reason?: unknown };
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 2000) || null : null;

      const names = await resolvePrincipalDisplayNames(db, [user.sub]);
      const revokedAt = new Date();
      const op = await runAdminOperation<DistrictWholeLearnerPolicyRow>(db, {
        ...districtOperationActors(user),
        tenantId: tid,
        capability: "district.whole_learner_policy.revoke",
        resourceType: WHOLE_LEARNER_POLICY_RESOURCE,
        resourceIdOf: (row) => row.id,
        resourceNameOf: (row) => `Whole-learner policy v${row.version}`,
        sourceService: IDENTITY_SOURCE,
        requestedAt: revokedAt,
        reason,
        ipAddress: req.ip ?? null,
        userAgent: (req.headers["user-agent"] as string) ?? null,
        mutate: async (tx: any) => {
          await setTenant(tx, tid);
          const [row] = await tx
            .update(districtWholeLearnerPolicies)
            .set({ state: "revoked", revokedAt, revokedBy: user.sub, updatedAt: revokedAt })
            .where(and(eq(districtWholeLearnerPolicies.tenantId, tid), eq(districtWholeLearnerPolicies.state, "active")))
            .returning();
          if (!row) throw new OperationConflictError("No active whole-learner policy to revoke", { code: "policy.nothing_active" });
          return row as DistrictWholeLearnerPolicyRow;
        },
        audit: (row) => ({
          action: "whole_learner_policy.revoked",
          details: { policyId: row.id, version: row.version, reason },
        }),
        receipt: (row) => ({ actionLabel: "Revoke whole-learner policy", resourceName: `Whole-learner policy v${row.version}` }),
        idempotency: {
          route: "identity.district.whole_learner_policy.revoke",
          key: idempotencyKeyFrom(req),
          response: (row, operation, receipt) => ({
            status: 200,
            body: { ...versionWire(row, names), operation, receipt: toOperationReceiptWire(receipt, names) },
          }),
        },
      }).catch((err: unknown) => {
        if (err instanceof OperationConflictError) return { conflict: err } as const;
        throw err;
      });
      if ("conflict" in op) return policyError(reply, 409, "policy.nothing_active", op.conflict.message);
      if (op.replayed) return reply.status(op.status).send(replayWithFlag(op.body));

      await logPolicyActivity(db, tid, "whole_learner_policy.revoked", user, op.result.id, { version: op.result.version, reason });
      return reply.status(200).send({
        ...versionWire(op.result, names),
        operation: op.operation,
        receipt: toOperationReceiptWire(op.receipt, names),
      });
    },
  );
}

/**
 * Internal roster endpoints (Sprint B5) — the identity-svc half of the
 * SIS pipeline's RosterWriter contract. integration-svc's HttpRosterWriter
 * has POSTed canonical user upserts/deactivates to these paths since the
 * roster-sync sprint, but the endpoints were never implemented — every
 * CSV/SIS apply run dead-ended with a 404. They now exist, applying
 * through the SAME roster core the SCIM routes use, so both producers
 * converge on one set of provisioning semantics.
 *
 * Auth: service-to-service only — the static INTERNAL_SERVICE_TOKEN as
 * the bearer.
 *
 * Students (IX04 §B2): `primaryRole: "student"` creates/updates a LEARNER
 * (placeholder parent + learner user + learners row, keyed by the SIS
 * sourcedId) — but ONLY under the district's live student-data consent
 * basis. Without one the record is skipped with a 200 (a 4xx would make
 * HttpRosterWriter abort the whole run and block staff sync) and audited.
 */
import { matchesLegacyInternalSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { auditEvents, appendAudit, rosterEntityLinks, users } from "@aivo/db";
import {
  applyUserUpsert,
  applyUserDeactivate,
  applyLearnerUpsert,
  hasLiveStudentDataConsent,
  CHILD_ACCOUNT_ROLES,
  ONEROSTER_ROLE_MAP,
} from "../services/roster-core.js";
import {
  internalRosterUsersUpsertSchema,
  internalRosterUsersDeactivateSchema,
} from "./schemas.js";
import { createCounter, createLogger } from "@aivo/observability";
import { describeScimUserWriteFailure } from "../lib/scim-user-write.js";

// Fastify runs with `logger: false` in this service and these routes answer
// a failed write themselves (500 roster_write_failed), so the service's error
// handler never sees it. This logger and counter are the only place such a
// failure is visible to operators.
const rosterLogger = createLogger("identity-svc.internal-roster");
const rosterWriteFailed = createCounter("identity_roster_write_failed_total", ["operation", "sqlstate"]);

interface CanonicalUserRecord {
  sourcedId: string;
  enabled?: boolean;
  givenName?: string;
  familyName?: string;
  email?: string;
  username?: string;
  primaryRole?: string;
  grades?: string[];
  orgSourcedIds?: string[];
  zipCode?: string;
  country?: string;
  region?: string;
}

/** Constant time over SHA-256 digests, so the secret's length is not revealed either. */
function bearerMatches(presented: string, expected: string): boolean {
  return matchesLegacyInternalSecret(presented, expected);
}

/**
 * Service-token gate shared by every identity-svc `/internal/*` roster/LMS
 * route: 503 when INTERNAL_SERVICE_TOKEN is not configured (fail closed —
 * no dev fallback is accepted on this surface), 401 on a missing or
 * mismatched bearer (constant-time compare).
 */
export async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    // Fail closed: without a configured token nothing may use this surface.
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ") || !bearerMatches(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

/**
 * The service-token internal surfaces integration-svc calls on the launch /
 * SIS hot path (IX04). identity-svc's global per-IP limiter (300/min) keys
 * every in-cluster call from one integration-svc pod into ONE bucket, so a
 * class-start launch burst or a SIS run with thousands of students would
 * 429. A request to these prefixes that presents the VALID service bearer is
 * exempt from that limiter (index.ts allowList); anything else — no token,
 * a wrong token, any other path — stays limited exactly as before.
 */
export const SERVICE_TOKEN_RATE_LIMIT_EXEMPT_PREFIXES = ["/internal/lms/", "/internal/roster/"] as const;

export function isRateLimitExemptServiceCall(req: any): boolean {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) return false;
  const path = String(req?.url ?? "").split("?")[0];
  if (!SERVICE_TOKEN_RATE_LIMIT_EXEMPT_PREFIXES.some((p) => path.startsWith(p))) return false;
  const auth = req?.headers?.authorization;
  return typeof auth === "string" && auth.startsWith("Bearer ") && bearerMatches(auth.slice(7), expected);
}

function requestIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

/**
 * The AIVO school a SIS student belongs to: the first of the record's org
 * sourcedIds that tenant-svc's roster load already mapped to a school
 * (roster_entity_links kind 'orgs', same tenant + provider). Null when none.
 */
async function resolveRosterSchoolId(
  db: any,
  tenantId: string,
  provider: string | undefined,
  orgSourcedIds: unknown,
): Promise<string | null> {
  if (!provider || !Array.isArray(orgSourcedIds)) return null;
  const ids = orgSourcedIds.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 255);
  if (ids.length === 0) return null;
  const rows: Array<{ sourcedId: string; schoolId: string | null }> = await db
    .select({ sourcedId: rosterEntityLinks.sourcedId, schoolId: rosterEntityLinks.schoolId })
    .from(rosterEntityLinks)
    .where(
      and(
        eq(rosterEntityLinks.tenantId, tenantId),
        eq(rosterEntityLinks.provider, provider),
        eq(rosterEntityLinks.entityKind, "orgs"),
        inArray(rosterEntityLinks.sourcedId, ids),
        isNotNull(rosterEntityLinks.schoolId),
      ),
    );
  for (const id of ids) {
    const hit = rows.find((r) => r.sourcedId === id && r.schoolId);
    if (hit) return hit.schoolId;
  }
  return null;
}

/**
 * X24: a roster write and its audit row commit in ONE transaction. The
 * roster core opens a savepoint inside the caller's transaction, so an audit
 * append that fails rolls the account change (and its session revocation)
 * back, and the request fails with a generic 500 that carries no query text.
 * A refusal decided by the core writes nothing and keeps its own status.
 */
class RosterAuditedWriteFailed extends Error {}

type RosterWriteOperation =
  | "student_deactivate"
  | "student_upsert"
  | "staff_deactivate"
  | "staff_upsert"
  | "deactivate";

async function auditedRosterWrite<T>(db: any, write: (tx: any) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(write);
  } catch (err) {
    throw new RosterAuditedWriteFailed("roster write failed; no change was applied", { cause: err });
  }
}

function rosterWriteFailure(reply: any, err: unknown, operation: RosterWriteOperation) {
  if (err instanceof RosterAuditedWriteFailed) {
    // Reported with shape-checked fields only: a driver error's message quotes
    // the statement and the roster row (emails, names), so it is never read.
    const fields = describeScimUserWriteFailure(err.cause);
    rosterWriteFailed.increment(1, { operation, sqlstate: fields.sqlstate });
    rosterLogger.error("roster write failed; transaction rolled back", {
      operation,
      ...fields,
      request_id: typeof reply.request?.id === "string" ? reply.request.id : null,
    });
    return reply.status(500).send({ error: "roster write failed; no change was applied", code: "roster_write_failed" });
  }
  throw err;
}

/** IX04 §B2 — one SIS student record. */
async function upsertStudentRecord(
  db: any,
  req: any,
  reply: any,
  tenantId: string,
  provider: string | undefined,
  record: CanonicalUserRecord,
) {
  // OneRoster `enabled:false` = deactivate. Removing access never needs a
  // consent basis (it matters MOST once a basis is revoked), so this runs
  // before the gate. Only a LEARNER account is ever deactivated from a
  // student record; an unknown student (e.g. one skipped for missing
  // consent) is a 200 skip, not a run-aborting 404.
  if (record.enabled === false) {
    const [row] = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.externalId, record.sourcedId)))
      .limit(1);
    if (!row) return { ok: true, skipped: "learner_unresolved" };
    if (row.role !== "LEARNER") return reply.status(409).send({ error: "role_conflict" });
    let result: Awaited<ReturnType<typeof applyUserDeactivate>>;
    try {
      result = await auditedRosterWrite(db, async (tx) => {
        const applied = await applyUserDeactivate(tx, { tenantId, userId: row.id });
        if (applied.ok) {
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId,
            userId: applied.user.id,
            eventType: "ROSTER_USER_DEACTIVATED",
            resourceType: "user",
            resourceId: applied.user.id,
            details: { externalId: record.sourcedId, provider: provider ?? null, via: "upsert", role: "LEARNER" },
            ipAddress: requestIp(req),
            userAgent: (req.headers["user-agent"] as string) || null,
          });
        }
        return applied;
      });
    } catch (err) {
      return rosterWriteFailure(reply, err, "student_deactivate");
    }
    if (!result.ok) {
      return reply.status(result.error.status).send({ error: result.error.message });
    }
    return { ok: true, userId: result.user.id, deactivated: true };
  }

  if (!(await hasLiveStudentDataConsent(db, tenantId))) {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId,
      userId: null,
      eventType: "ROSTER_STUDENT_SKIPPED_NO_CONSENT",
      resourceType: "user",
      resourceId: null,
      details: { provider: provider ?? null },
      ipAddress: requestIp(req),
      userAgent: (req.headers["user-agent"] as string) || null,
    });
    return { ok: true, skipped: "consent_basis_missing" };
  }

  const name = [record.givenName, record.familyName].filter(Boolean).join(" ").trim() || "Student";
  const firstGrade = Array.isArray(record.grades)
    ? record.grades.find((g) => typeof g === "string" && g.trim().length > 0 && g.length <= 20)
    : undefined;
  const email = typeof record.email === "string" && record.email.includes("@") ? record.email : null;
  const schoolId = await resolveRosterSchoolId(db, tenantId, provider, record.orgSourcedIds);
  const address = (record as any).addresses?.[0] ?? {};
  const boundedLocation = (value: unknown, max: number): string | null | undefined => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value !== "string" || value.length > max) return null;
    const normalized = value.trim();
    return normalized || undefined;
  };
  const zipCode = boundedLocation(record.zipCode ?? (record as any).postalCode ?? address.postalCode, 20);
  const country = boundedLocation(record.country ?? address.country, 10);
  const region = boundedLocation(record.region ?? address.region, 100);
  const invalidLocation = [
    ["zipCode", zipCode],
    ["country", country],
    ["region", region],
  ].find(([, value]) => value === null);
  if (invalidLocation) return reply.status(400).send({ error: "invalid_location", field: invalidLocation[0] });
  if (region && /[\u0000-\u001f\u007f]/.test(region)) {
    return reply.status(400).send({ error: "invalid_location", field: "region" });
  }
  let result: Awaited<ReturnType<typeof applyLearnerUpsert>>;
  try {
    result = await auditedRosterWrite(db, async (tx) => {
      const applied = await applyLearnerUpsert(tx, {
        tenantId,
        externalId: record.sourcedId,
        name,
        email,
        gradeLevel: firstGrade ?? null,
        schoolId,
        zipCode,
        country: country?.toUpperCase(),
        region,
        provisionedBy: provider === "csv" ? "csv" : "sis",
      });
      if (applied.ok) {
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId,
          userId: applied.user.id,
          eventType: applied.created ? "ROSTER_USER_CREATED" : "ROSTER_USER_UPDATED",
          resourceType: "user",
          resourceId: applied.user.id,
          details: { externalId: record.sourcedId, role: "LEARNER", provider: provider ?? null },
          ipAddress: requestIp(req),
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      }
      return applied;
    });
  } catch (err) {
    return rosterWriteFailure(reply, err, "student_upsert");
  }
  if (!result.ok) {
    return reply.status(result.error.status).send({ error: result.error.code });
  }
  // D-13: report the learner's seat so a CSV or SIS import can show a
  // learner rostered without one instead of counting it as fully imported.
  const seat = result.seat ?? null;
  if (seat && !seat.assigned) {
    rosterLogger.warn("roster learner has no contract seat", {
      tenantId,
      learnerId: result.learner.id,
      reason: seat.reason,
    });
  }
  return { ok: true, userId: result.user.id, learnerId: result.learner.id, created: result.created, seat };
}

export function registerInternalRosterRoutes(app: FastifyInstance, db: any) {
  app.post(
    "/internal/roster/users/upsert",
    { schema: internalRosterUsersUpsertSchema, preHandler: requireServiceToken },
    async (req: any, reply: any) => {
      const { tenantId, provider, record } = (req.body ?? {}) as {
        tenantId?: string;
        provider?: string;
        record?: CanonicalUserRecord;
      };
      if (!tenantId || !record?.sourcedId) {
        return reply.status(400).send({ error: "tenantId and record.sourcedId are required" });
      }
      const primaryRole = String(record.primaryRole ?? "").toLowerCase();
      if (primaryRole === "student") {
        return upsertStudentRecord(db, req, reply, tenantId, provider, record);
      }
      const role = ONEROSTER_ROLE_MAP[primaryRole];
      if (!role) {
        return reply
          .status(422)
          .send({ error: `Unsupported primaryRole: ${record.primaryRole}`, code: "invalidRole" });
      }
      const email = record.email || record.username;
      if (!email) {
        return reply.status(400).send({ error: "record.email (or username) is required" });
      }
      const name =
        [record.givenName, record.familyName].filter(Boolean).join(" ").trim() || email;

      // OneRoster `enabled:false` arriving through upsert = deactivate.
      if (record.enabled === false) {
        // A staff record can never switch off a child's / family's
        // account it happens to collide with (409 role_conflict).
        let result: Awaited<ReturnType<typeof applyUserDeactivate>>;
        try {
          result = await auditedRosterWrite(db, async (tx) => {
            const applied = await applyUserDeactivate(tx, {
              tenantId,
              externalId: record.sourcedId,
              email,
              refuseRoles: CHILD_ACCOUNT_ROLES,
              // …nor an account whose role is outside the provisionable set.
              staffRecord: true,
            });
            if (applied.ok) {
              await appendAudit(tx, "audit_events", auditEvents, {
                tenantId,
                userId: applied.user.id,
                eventType: "ROSTER_USER_DEACTIVATED",
                resourceType: "user",
                resourceId: applied.user.id,
                details: { externalId: record.sourcedId, provider: provider ?? null, via: "upsert" },
                ipAddress:
                  req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
                userAgent: (req.headers["user-agent"] as string) || null,
              });
            }
            return applied;
          });
        } catch (err) {
          return rosterWriteFailure(reply, err, "staff_deactivate");
        }
        if (!result.ok) {
          return reply.status(result.error.status).send({ error: result.error.message });
        }
        return { ok: true, userId: result.user.id, deactivated: true };
      }

      // applyUserUpsert refuses 409 role_conflict when the (tenant,
      // externalId) / (tenant, email) match is a LEARNER or PARENT account.
      let result: Awaited<ReturnType<typeof applyUserUpsert>>;
      try {
        result = await auditedRosterWrite(db, async (tx) => {
          const applied = await applyUserUpsert(tx, {
            tenantId,
            email,
            name,
            role,
            externalId: record.sourcedId,
            provisionedBy: provider === "csv" ? "csv" : "sis",
          });
          if (applied.ok) {
            await appendAudit(tx, "audit_events", auditEvents, {
              tenantId,
              userId: applied.user.id,
              eventType: applied.created ? "ROSTER_USER_CREATED" : "ROSTER_USER_UPDATED",
              resourceType: "user",
              resourceId: applied.user.id,
              details: { externalId: record.sourcedId, role, provider: provider ?? null },
              ipAddress:
                req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
              userAgent: (req.headers["user-agent"] as string) || null,
            });
          }
          return applied;
        });
      } catch (err) {
        return rosterWriteFailure(reply, err, "staff_upsert");
      }
      if (!result.ok) {
        return reply.status(result.error.status).send({ error: result.error.message });
      }
      return { ok: true, userId: result.user.id, created: result.created };
    },
  );

  app.post(
    "/internal/roster/users/deactivate",
    { schema: internalRosterUsersDeactivateSchema, preHandler: requireServiceToken },
    async (req: any, reply: any) => {
      const { tenantId, sourcedId } = (req.body ?? {}) as {
        tenantId?: string;
        sourcedId?: string;
      };
      if (!tenantId || !sourcedId) {
        return reply.status(400).send({ error: "tenantId and sourcedId are required" });
      }
      let result: Awaited<ReturnType<typeof applyUserDeactivate>>;
      try {
        result = await auditedRosterWrite(db, async (tx) => {
          const applied = await applyUserDeactivate(tx, { tenantId, externalId: sourcedId });
          if (applied.ok) {
            await appendAudit(tx, "audit_events", auditEvents, {
              tenantId,
              userId: applied.user.id,
              eventType: "ROSTER_USER_DEACTIVATED",
              resourceType: "user",
              resourceId: applied.user.id,
              details: { externalId: sourcedId, via: "deactivate" },
              ipAddress:
                req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
              userAgent: (req.headers["user-agent"] as string) || null,
            });
          }
          return applied;
        });
      } catch (err) {
        return rosterWriteFailure(reply, err, "deactivate");
      }
      if (!result.ok) {
        return reply.status(result.error.status).send({ error: result.error.message });
      }
      return { ok: true, userId: result.user.id };
    },
  );
}

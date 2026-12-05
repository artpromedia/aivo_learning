/**
 * IX04 §B1 — POST /internal/lms/link-user.
 *
 * Called by integration-svc after a VERIFIED LTI launch (and by API-provider
 * flows): links the LMS identity (tenant, provider, issuer, externalUserId)
 * to an AIVO teacher or learner IN THE DISTRICT TENANT, creating the AIVO
 * account just in time when nothing matches.
 *
 *   0. an existing lms_user_links row        → reuse (idempotent re-launch)
 *   1. roster: users.external_id = rosterSourcedId (same tenant)
 *   2. email (case-insensitive, same tenant) — an email that only exists in
 *      ANOTHER tenant is refused 409 (never link or re-home across tenants)
 *   3. create (teacher; or placeholder parent + learner user + learners row)
 *
 * Learners require the district's live student-data consent basis
 * (tenant_student_data_consent) — checked BEFORE any read-link or write: no
 * basis ⇒ 403 consent_basis_missing and nothing happens, even for a learner
 * already linked. An account is never re-roled (409 role_conflict).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer (requireServiceToken: 503 unset, 401
 * mismatch). The tenant comes from the calling service, which resolved it
 * from the verified registration; every lookup here is scoped by it.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  LMS_PROVIDERS,
  lmsUserLinks,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { requireServiceToken } from "./internal-roster.js";
import { decideTenantSessionAccess, tenantSessionRefusalBody } from "../lib/released-family.js";
import {
  createRosterLearner,
  findLearnerRowForUser,
  hasLiveStudentDataConsent,
} from "../services/roster-core.js";
import { identityRouteLog } from "../lib/route-log.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINKABLE_ROLES = new Set(["TEACHER", "LEARNER"]);

export const INTERNAL_LMS_LINK_USER_PATH = "/internal/lms/link-user";

export interface LinkUserBody {
  tenantId: string;
  provider: (typeof LMS_PROVIDERS)[number];
  issuer: string;
  externalUserId: string;
  role: "TEACHER" | "LEARNER";
  email?: string;
  name?: string;
  rosterSourcedId?: string;
  gradeLevel?: string;
  schoolId?: string;
  zipCode?: string;
  country?: string;
  region?: string;
}

type Parsed =
  | { ok: true; body: LinkUserBody }
  | { ok: false; status: number; error: string; field?: string };

function optionalString(raw: Record<string, unknown>, key: string, max: number): string | undefined | null {
  const v = raw[key];
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) return null;
  return v.trim() || undefined;
}

export function parseLinkUserBody(input: unknown): Parsed {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, status: 400, error: "invalid_request", field: "body" };
  }
  const raw = input as Record<string, unknown>;
  const bad = (field: string): Parsed => ({ ok: false, status: 400, error: "invalid_request", field });
  if (typeof raw.tenantId !== "string" || !UUID.test(raw.tenantId)) return bad("tenantId");
  if (typeof raw.provider !== "string" || !(LMS_PROVIDERS as readonly string[]).includes(raw.provider)) {
    return bad("provider");
  }
  if (typeof raw.issuer !== "string" || raw.issuer.length > 2048) return bad("issuer");
  if (
    typeof raw.externalUserId !== "string" ||
    raw.externalUserId.length < 1 ||
    raw.externalUserId.length > 255
  ) {
    return bad("externalUserId");
  }
  if (typeof raw.role !== "string" || raw.role.length === 0) return bad("role");
  const email = optionalString(raw, "email", 255);
  if (email === null) return bad("email");
  const name = optionalString(raw, "name", 255);
  if (name === null) return bad("name");
  const rosterSourcedId = optionalString(raw, "rosterSourcedId", 255);
  if (rosterSourcedId === null) return bad("rosterSourcedId");
  const gradeLevel = optionalString(raw, "gradeLevel", 20);
  if (gradeLevel === null) return bad("gradeLevel");
  const schoolId = optionalString(raw, "schoolId", 36);
  if (schoolId === null || (schoolId !== undefined && !UUID.test(schoolId))) return bad("schoolId");
  const zipCode = optionalString(raw, "zipCode", 20);
  if (zipCode === null) return bad("zipCode");
  const country = optionalString(raw, "country", 10);
  if (country === null) return bad("country");
  const region = optionalString(raw, "region", 100);
  if (region === null || (region && /[\u0000-\u001f\u007f]/.test(region))) return bad("region");
  if (!LINKABLE_ROLES.has(raw.role)) {
    return { ok: false, status: 422, error: "role_not_provisionable" };
  }
  return {
    ok: true,
    body: {
      tenantId: raw.tenantId,
      provider: raw.provider as LinkUserBody["provider"],
      issuer: raw.issuer,
      externalUserId: raw.externalUserId,
      role: raw.role as LinkUserBody["role"],
      email: email ? email.toLowerCase() : undefined,
      name,
      rosterSourcedId,
      gradeLevel,
      schoolId,
      zipCode,
      country: country?.toUpperCase(),
      region,
    },
  };
}

class LinkRefusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** The unique constraint a Postgres error violated (drizzle wraps the driver error). */
function violatedConstraint(err: unknown): string | null {
  let cur: any = err;
  for (let i = 0; i < 4 && cur; i += 1) {
    if (cur.code === "23505") return String(cur.constraint_name ?? cur.constraint ?? "");
    cur = cur.cause;
  }
  return null;
}

export interface LinkUserResult {
  userId: string;
  learnerId: string | null;
  matchedBy: "roster" | "email" | "created";
  created: boolean;
}

async function findExistingLink(db: any, b: LinkUserBody) {
  const [link] = await db
    .select()
    .from(lmsUserLinks)
    .where(
      and(
        eq(lmsUserLinks.tenantId, b.tenantId),
        eq(lmsUserLinks.provider, b.provider),
        eq(lmsUserLinks.issuer, b.issuer),
        eq(lmsUserLinks.externalUserId, b.externalUserId),
      ),
    )
    .limit(1);
  return link as any | undefined;
}

async function reuseLink(db: any, link: any, b: LinkUserBody): Promise<LinkUserResult> {
  if (link.aivoRole !== b.role) throw new LinkRefusal(409, "role_conflict");
  const [user] = await db
    .select({ id: users.id, deactivatedAt: users.deactivatedAt, tenantId: users.tenantId })
    .from(users)
    .where(and(eq(users.id, link.aivoUserId), eq(users.tenantId, b.tenantId)))
    .limit(1);
  // A district-deactivated account is never resurrected by an LMS launch.
  if (!user) throw new LinkRefusal(409, "linked_user_not_in_tenant");
  if (user.deactivatedAt) throw new LinkRefusal(409, "user_deactivated");
  await db
    .update(lmsUserLinks)
    .set({ lastSeenAt: new Date(), updatedAt: new Date() })
    .where(eq(lmsUserLinks.id, link.id));
  return {
    userId: link.aivoUserId,
    learnerId: link.aivoLearnerId ?? null,
    matchedBy: link.matchedBy,
    created: false,
  };
}

/** Steps 1–2: a same-tenant account to adopt, or null. */
async function matchExistingUser(
  db: any,
  b: LinkUserBody,
): Promise<{ user: any; matchedBy: "roster" | "email" } | null> {
  if (b.rosterSourcedId) {
    const [hit] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, b.tenantId), eq(users.externalId, b.rosterSourcedId)))
      .limit(1);
    if (hit) return { user: hit, matchedBy: "roster" };
  }
  if (b.email) {
    const [hit] = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, b.tenantId), sql`lower(${users.email}) = ${b.email}`))
      .limit(1);
    if (hit) return { user: hit, matchedBy: "email" };
    const [elsewhere] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          sql`lower(${users.email}) = ${b.email}`,
          or(isNull(users.tenantId), ne(users.tenantId, b.tenantId)),
        ),
      )
      .limit(1);
    if (elsewhere) throw new LinkRefusal(409, "email_in_other_tenant");
  }
  return null;
}

async function insertLink(
  tx: any,
  b: LinkUserBody,
  userId: string,
  learnerId: string | null,
  matchedBy: "roster" | "email" | "created",
): Promise<boolean> {
  const inserted = await tx
    .insert(lmsUserLinks)
    .values({
      tenantId: b.tenantId,
      provider: b.provider,
      issuer: b.issuer,
      externalUserId: b.externalUserId,
      aivoUserId: userId,
      aivoLearnerId: b.role === "LEARNER" ? learnerId : null,
      aivoRole: b.role,
      matchedBy,
    })
    .onConflictDoNothing({
      target: [lmsUserLinks.tenantId, lmsUserLinks.provider, lmsUserLinks.issuer, lmsUserLinks.externalUserId],
    })
    .returning({ id: lmsUserLinks.id });
  return inserted.length > 0;
}

class ConcurrentLink extends Error {}

/**
 * The B1 algorithm, transport-free (the route and tests call it). Throws
 * LinkRefusal for every typed refusal.
 */
export async function linkLmsUser(db: any, b: LinkUserBody): Promise<LinkUserResult & { linked: boolean }> {
  const [tenant] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, b.tenantId)).limit(1);
  if (!tenant) throw new LinkRefusal(404, "tenant_not_found");
  if (b.schoolId) {
    const [school] = await db
      .select({ id: schools.id })
      .from(schools)
      .where(and(eq(schools.id, b.schoolId), eq(schools.tenantId, b.tenantId)))
      .limit(1);
    if (!school) throw new LinkRefusal(422, "school_not_in_tenant");
  }
  // Consent gate FIRST — before any read-link or write (an existing learner
  // link is refused too once the basis is missing or revoked).
  if (b.role === "LEARNER" && !(await hasLiveStudentDataConsent(db, b.tenantId))) {
    throw new LinkRefusal(403, "consent_basis_missing");
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const existing = await findExistingLink(db, b);
    if (existing) return { ...(await reuseLink(db, existing, b)), linked: false };

    const match = await matchExistingUser(db, b);
    try {
      if (match) {
        const { user, matchedBy } = match;
        if (user.role !== b.role) throw new LinkRefusal(409, "role_conflict");
        if (user.deactivatedAt) throw new LinkRefusal(409, "user_deactivated");
        let learnerId: string | null = null;
        if (b.role === "LEARNER") {
          const learner = await findLearnerRowForUser(db, b.tenantId, user.id);
          if (!learner) throw new LinkRefusal(409, "learner_row_missing");
          learnerId = learner.id;
        }
        const linked = await db.transaction(async (tx: any) => insertLink(tx, b, user.id, learnerId, matchedBy));
        if (!linked) throw new ConcurrentLink();
        return { userId: user.id, learnerId, matchedBy, created: false, linked: true };
      }

      const created = await db.transaction(async (tx: any) => {
        let userId: string;
        let learnerId: string | null = null;
        if (b.role === "TEACHER") {
          const [teacher] = await tx
            .insert(users)
            .values({
              tenantId: b.tenantId,
              role: "TEACHER",
              name: (b.name || b.email || "Teacher").slice(0, 255),
              email: b.email ?? null,
              externalId: b.rosterSourcedId ?? null,
              schoolId: b.schoolId ?? null,
              provisionedBy: "lms",
            } as any)
            .returning({ id: users.id });
          userId = teacher.id;
        } else {
          const { user, learner } = await createRosterLearner(tx, {
            tenantId: b.tenantId,
            name: b.name ?? "",
            email: b.email ?? null,
            externalId: b.rosterSourcedId ?? null,
            schoolId: b.schoolId ?? null,
            gradeLevel: b.gradeLevel ?? null,
            zipCode: b.zipCode ?? null,
            country: b.country ?? null,
            region: b.region ?? null,
            provisionedBy: "lms",
          });
          userId = user.id;
          learnerId = learner.id;
        }
        // Lost a race with a concurrent launch of the same identity: roll
        // the just-created account back and reuse the winner's link.
        if (!(await insertLink(tx, b, userId, learnerId, "created"))) throw new ConcurrentLink();
        return { userId, learnerId };
      });
      return { ...created, matchedBy: "created", created: true, linked: true };
    } catch (err) {
      if (err instanceof ConcurrentLink) continue;
      if (violatedConstraint(err) === "lms_user_links_user_uq") {
        throw new LinkRefusal(409, "identity_already_linked");
      }
      throw err;
    }
  }
  throw new LinkRefusal(409, "identity_already_linked");
}

export function registerInternalLmsRoutes(app: FastifyInstance, db: any) {
  app.post(INTERNAL_LMS_LINK_USER_PATH, { preHandler: requireServiceToken }, async (req: any, reply: any) => {
    const parsed = parseLinkUserBody(req.body);
    if (!parsed.ok) {
      return reply
        .status(parsed.status)
        .send(parsed.field ? { error: parsed.error, field: parsed.field } : { error: parsed.error });
    }
    const b = parsed.body;
    const headerTenant = req.headers["x-tenant-id"];
    if (typeof headerTenant === "string" && headerTenant.length > 0 && headerTenant !== b.tenantId) {
      return reply.status(400).send({ error: "tenant_mismatch" });
    }
    // Round 2 suspension enforcement (shared decision): integration-svc mints
    // the LTI launch session only from a successful link, so this is the
    // identity door for an LMS launch. A suspended district refuses BEFORE
    // any lookup or write; the subject is the launching LMS identity, not a
    // known account, so no released-family exemption applies (a launch from
    // the district's own LMS is a district session, not a family door).
    // integration-svc relays the 403 machine code to the launch. An unknown
    // tenant keeps its existing, more specific 404 tenant_not_found below.
    const tenantAccess = await decideTenantSessionAccess(db, {
      id: null,
      role: b.role,
      tenantId: b.tenantId,
    });
    if (!tenantAccess.allowed && tenantAccess.tenantStatus !== "missing") {
      return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
    }
    let result: LinkUserResult & { linked: boolean };
    try {
      result = await linkLmsUser(db, b);
    } catch (err) {
      if (err instanceof LinkRefusal) return reply.status(err.status).send({ error: err.code });
      identityRouteLog.logger.error({ err: String(err) }, "lms link-user failed");
      return reply.status(500).send({ error: "link_user_failed" });
    }
    if (result.linked) {
      // No email / name in the audit details — ids and enums only.
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: b.tenantId,
        userId: result.userId,
        eventType: "LMS_USER_LINKED",
        resourceType: "user",
        resourceId: result.userId,
        details: { provider: b.provider, matchedBy: result.matchedBy, created: result.created, role: b.role },
        ipAddress: req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });
    }
    return reply.status(200).send({
      userId: result.userId,
      learnerId: result.learnerId,
      matchedBy: result.matchedBy,
      created: result.created,
    });
  });
}

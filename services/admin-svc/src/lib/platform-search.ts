import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  Permission,
  staffRoleScope,
  decideStaffAccess,
  type WorkforceContext,
  type StaffPermission,
} from "@aivo/security";
import {
  recordHref,
  platformSearchResultFor,
  type PlatformSearchBody,
  type PlatformSearchResult,
} from "@aivo/admin-contracts";

type Query = PlatformSearchBody;
type Hit = NonNullable<PlatformSearchResult["groups"][number]["result"]["data"]>[number];
export type SearchActor = {
  sub: string;
  role: string;
  tenantId: string | null;
  permissions: readonly string[] | null;
  has: (p: Permission) => boolean;
};
type Kind = "case" | "tenant";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const targets = {
  case: {
    path: "/platform/support",
    prefix: "case:",
    action: "supportCases.view",
    scope: "C",
    roles: ["PLATFORM_ADMIN", "SUPPORT", "CUSTOMER_CARE"],
    permission: Permission.SupportRead,
  },
  tenant: {
    path: "/platform/tenants",
    prefix: "district:",
    action: "districts.view",
    scope: "D",
    roles: ["PLATFORM_ADMIN", "SALES", "MARKETING", "FINANCE", "SUPPORT", "CUSTOMER_CARE"],
    permission: Permission.TenantRead,
  },
} satisfies Record<
  Kind,
  {
    path: string;
    prefix: string;
    action: StaffPermission;
    scope: "C" | "D";
    roles: string[];
    permission: Permission;
  }
>;

// Case scope cannot be promoted to a tenant grant. Finance book, school and
// family keys require different owner predicates and must not match here.
export function searchScopes(actor: SearchActor, context: WorkforceContext, query: Query, now = Date.now()) {
  const { principal, assignment, scopeKeys } = context;
  const result: Partial<Record<Kind, string[]>> = {};
  if (
    !actor.has(Permission.PlatformRead) ||
    !uuid.test(actor.sub) ||
    actor.sub !== principal.staffId ||
    assignment.kind === "emergency" ||
    actor.tenantId ||
    JSON.stringify(scopeKeys) !== JSON.stringify(assignment.scopeKeys)
  )
    return result;
  for (const kind of ["case", "tenant"] as const) {
    const target = targets[kind];
    if (
      !query.kinds.includes(kind) ||
      !target.roles.includes(actor.role) ||
      !actor.has(target.permission) ||
      staffRoleScope(assignment.role, target.action) !== target.scope
    )
      continue;
    const refs = scopeKeys.flatMap((key) => {
      if (!key.startsWith(target.prefix)) return [];
      const id = key.slice(target.prefix.length);
      if (!uuid.test(id) || id !== id.toLowerCase()) return [];
      const action = target.action,
        purpose = "platform.search.read";
      const decision = decideStaffAccess({
        nowMs: now,
        principal,
        assignment,
        action,
        resource: {
          id,
          scopeKey: key,
          purpose,
          subjectId: null,
          evidence: {
            scope: target.scope,
            scopeKey: key,
            assignmentId: assignment.id,
            staffId: principal.staffId,
            epoch: principal.epoch,
            action,
            resourceId: id,
            purpose,
            subjectId: null,
            checkedAtMs: now,
            expiresAtMs: now + 1200,
            allowedFields: ["ref"],
          },
        },
      });
      return decision.allowed ? [id] : [];
    });
    if (refs.length) result[kind] = [...new Set(refs)].sort();
  }
  return result;
}

export function searchBinding(actor: SearchActor, context: WorkforceContext, query: Query) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        "platform.search.v1",
        process.env.AIVO_DEPLOYMENT_ENV,
        process.env.AIVO_ENV,
        process.env.NODE_ENV,
        actor.sub,
        actor.role,
        actor.tenantId,
        actor.permissions && [...actor.permissions].sort(),
        context.principal.sessionId,
        context.assignment.id,
        context.principal.epoch,
        context.assignment.role,
        [...context.assignment.permissions].sort(),
        [...context.scopeKeys].sort(),
        query.q,
        query.kinds,
        query.tenantId,
        query.limit,
      ]),
    )
    .digest("base64url");
}
export type Position = { kind: Kind; rank: 0 | 1; id: string };
export function decodePosition(token: unknown, binding: string, now = Date.now()): Position | null {
  if (!token || typeof token !== "object") return null;
  const p = token as Record<string, unknown>;
  if (
    p.binding !== binding ||
    typeof p.expires !== "number" ||
    !Number.isSafeInteger(p.expires) ||
    p.expires <= now ||
    (p.kind !== "tenant" && p.kind !== "case") ||
    (p.rank !== 0 && p.rank !== 1) ||
    typeof p.id !== "string" ||
    !uuid.test(p.id)
  )
    return null;
  return { kind: p.kind, rank: p.rank, id: p.id };
}
export function prefixPattern(q: string) {
  return q.replace(/[!%_]/g, (s) => "!" + s) + "%";
}

export function searchStatement(
  kind: Kind,
  ids: string[],
  query: Query,
  actorId: string,
  after: Position | null,
) {
  const q = query.q;
  const exact = uuid.test(q) ? q.toLowerCase() : null;
  const canHave = sql`SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::uuid`;
  // Use an explicit escape character so backslashes also remain literal.
  const source =
    kind === "case"
      ? sql`
    SELECT id, 0 AS rank FROM support_tickets
    WHERE id IN (${canHave}) AND id=${exact}::uuid AND assignee_id=${actorId}::uuid
      AND status IN ('open','in_progress','escalated')
      ${query.tenantId ? sql`AND tenant_id=${query.tenantId}::uuid` : sql``}`
      : sql`
    SELECT id, CASE WHEN id=${exact}::uuid OR lower(name)=lower(${q}) THEN 0 ELSE 1 END AS rank
    FROM tenants WHERE id IN (${canHave}) AND type='B2B_DISTRICT'
      AND ${exact ? sql`id=${exact}::uuid` : sql`name ILIKE ${prefixPattern(q)} ESCAPE '!'`}
      ${query.tenantId ? sql`AND id=${query.tenantId}::uuid` : sql``}`;
  return sql`SELECT id, rank FROM (${source}) AS eligible
    ${after ? sql`WHERE (rank,${kind}::text,id) > (${after.rank},${after.kind}::text,${after.id}::uuid)` : sql``}
    ORDER BY rank,id LIMIT ${query.limit + 1}`;
}

export async function searchPage(
  db: Pick<Database, "execute">,
  kind: Kind,
  ids: string[],
  query: Query,
  actor: string,
  after: Position | null,
) {
  if (!ids.length || (kind === "case" && !uuid.test(query.q))) return [];
  const raw = await db.execute(searchStatement(kind, ids, query, actor, after));
  const records = (Array.isArray(raw) ? raw : (raw as { rows: unknown[] }).rows) as Array<{
    id: string;
    rank: number;
  }>;
  return records.map(({ id, rank }): Position => {
    if (
      !uuid.test(id) ||
      !ids.includes(id) ||
      (rank !== 0 && rank !== 1) ||
      (uuid.test(query.q) && id !== query.q.toLowerCase()) ||
      (kind === "tenant" && query.tenantId && query.tenantId.toLowerCase() !== id)
    )
      throw new Error("invalid_search_projection");
    return { id, rank, kind };
  });
}

export type SearchRead = { kind: Kind; rows: Position[] | null; readAt: string };
export function searchResult(
  query: Query,
  reads: SearchRead[],
  cursor: (after: Position) => string,
): PlatformSearchResult {
  const ordered = reads
    .flatMap((read) => read.rows ?? [])
    .sort(
      (a, b) =>
        a.rank - b.rank || (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === "case" ? -1 : 1),
    );
  const page = ordered.slice(0, query.limit);
  const last = page.at(-1);
  const groups = reads.flatMap(({ kind, rows, readAt }) => {
    const data =
      rows === null
        ? null
        : page
            .filter((r) => r.kind === kind)
            .map(({ id }): Hit => ({
              ref: id,
              label: id,
              href: recordHref(targets[kind].path, id)!,
            }));
    if (rows?.length && !data?.length) return [];
    return [
      {
        kind,
        result: {
          state: data === null ? "unavailable" : data.length ? "ok" : "empty",
          data,
          source: kind === "case" ? "admin-svc.support" : "admin-svc.tenants",
          readAt,
          sourceAsOf: null,
          missingSources: [],
          reasonCode: data === null ? "search_owner_unavailable" : null,
        },
      },
    ];
  });
  const more = last && page.length < ordered.length && reads.every((r) => r.rows !== null);
  return platformSearchResultFor(
    query,
    reads.map((r) => r.kind),
  ).parse({ groups, nextCursor: more ? cursor(last) : null });
}

// Do not expose any projection until the owner has durably recorded the
// decision, including zero matches and incomplete reads.
export async function auditedSearch(
  query: Query,
  reads: SearchRead[],
  cursor: (after: Position) => string,
  audit: (decision: string, outcome: string, refs: string[]) => Promise<void>,
) {
  const result = searchResult(query, reads, cursor);
  const refs = result.groups.flatMap(
    (group) => group.result.data?.map((hit) => group.kind + ":" + hit.ref) ?? [],
  );
  const failed = reads.filter((r) => !r.rows).length;
  await audit(
    failed ? "source_unavailable" : refs.length ? "allowed" : "empty",
    failed === reads.length ? "failure" : failed ? "partial" : "success",
    refs,
  );
  return result;
}

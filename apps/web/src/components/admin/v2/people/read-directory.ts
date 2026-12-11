import "server-only";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { hasEffectivePermission, Permission } from "@aivo/security/permissions";
import { z } from "zod";
import type { SessionData } from "@/lib/auth/session";
import { readService } from "@/lib/admin-dashboard/sources/server";

const limit = 25;
const cursor = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);
const query = z
  .object({
    search: z.string().trim().max(120),
    page: z.number().int().min(1).max(100000),
    cursor: cursor.nullable(),
  })
  .strict();
export type DirectoryQuery = z.infer<typeof query>;

const timestamp = z.string().datetime({ offset: true });
const row = z.object({
  id: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().nullable(),
  email: z.string().nullable(),
  lastLoginAt: timestamp.nullable(),
});
const common = z.object({
  state: z.enum(["ready", "empty"]),
  readAt: timestamp,
  total: z.number().int().nonnegative(),
});
const district = common.extend({
  staff: z.array(row).max(limit),
  page: z.number().int().positive(),
  pageSize: z.literal(limit),
  status: z.literal("active"),
});
const campus = common.extend({
  school: z.object({ id: z.string().min(1) }),
  rows: z.array(row.extend({ deactivatedAt: timestamp.nullable() })).max(limit),
  offset: z.number().int().nonnegative(),
  nextCursor: cursor.nullable(),
  prevCursor: cursor.nullable(),
  serverSearched: z.literal(true),
});

export type DirectoryResult =
  | { state: "permission_limited" | "not_configured" | "unavailable" }
  | {
      state: "ready" | "empty";
      rows: Array<z.infer<typeof row> & { active: boolean }>;
      total: number;
      pageCount: number;
      readAt: string;
      previous: DirectoryQuery | null;
      next: DirectoryQuery | null;
    };

/** Scope is derived again for every request. The service rechecks durable assignments. */
export function staffScope(session: SessionData, role: string, school?: string) {
  if (
    !session.tenantId ||
    !session.userId ||
    session.role !== role ||
    (role !== "district_admin" && role !== "school_admin") ||
    !hasEffectivePermission(role.toUpperCase(), session.permissions, Permission.StaffRead)
  )
    return null;
  const actor = {
    userId: session.userId,
    tenant: session.tenantId,
    role,
    impersonation: session.impSessionId,
  };
  if (role === "district_admin") return { ...actor, campus: null, alias: false };
  const resolved = selectSchoolForScope({
    tenantId: session.tenantId,
    primarySchoolId: session.schoolId,
    availableSchoolIds: session.availableSchoolIds,
    requestedSchoolId: school,
    allowLegacyTenantAlias: true,
  });
  if (!resolved.ok) return null;
  return { ...actor, campus: resolved.schoolId, alias: resolved.source === "legacy_tenant_alias" };
}
type Scope = NonNullable<ReturnType<typeof staffScope>>;
const denied = { state: "permission_limited" } as const;
const failed = { state: "unavailable" } as const;

/** Do not send a raw staff, invitation, security or membership payload to a client. */
export async function readDirectory(
  session: SessionData,
  bound: Scope,
  input: unknown,
): Promise<DirectoryResult> {
  const current = staffScope(session, bound.role, bound.campus ?? undefined);
  if (
    !current ||
    current.userId !== bound.userId ||
    current.tenant !== bound.tenant ||
    current.campus !== bound.campus ||
    current.alias !== bound.alias ||
    current.impersonation !== bound.impersonation
  )
    return denied;
  const parsed = query.safeParse(input);
  if (!parsed.success) return failed;
  const { search, page, cursor: token } = parsed.data;
  const school = current.campus;
  if (school ? (page === 1) !== (token === null) : token !== null) return failed;
  const params = school
    ? new URLSearchParams({ schoolId: school, limit: String(limit) })
    : new URLSearchParams({ page: String(page), pageSize: String(limit) });
  if (search) params.set(school ? "q" : "search", search);
  if (token) params.set("cursor", token);
  const path = school ? "/api/school/teachers" : "/api/district/staff";
  const result = await readService<unknown>("identity", path + "?" + params.toString(), session);
  if (result.kind === "failed") return { state: result.state };
  if (z.object({ state: z.literal("not_configured") }).safeParse(result.body).success)
    return { state: "not_configured" };

  const offset = (page - 1) * limit;
  const data = (school ? campus : district).safeParse(result.body);
  if (!data.success) return failed;
  const value = data.data;
  if ("school" in value) {
    if (!school || (!current.alias && value.school.id !== school)) return denied;
    const hasNext = offset + limit < value.total;
    const hasPrevious = offset > 0;
    if (
      value.offset !== offset ||
      Boolean(value.nextCursor) !== hasNext ||
      Boolean(value.prevCursor) !== hasPrevious
    )
      return failed;
  } else if (value.page !== page) return failed;

  const rows =
    "rows" in value
      ? value.rows.map(({ deactivatedAt, ...r }) => ({ ...r, active: deactivatedAt === null }))
      : value.staff.map((r) => ({ ...r, active: true }));
  const { state, total, readAt } = value;
  // A broken projection, duplicate row, or stale page cannot establish an empty directory.
  if (
    new Set(rows.map((r) => r.id)).size !== rows.length ||
    (state === "empty") !== (total === 0) ||
    (offset > 0 && offset >= total) ||
    rows.length !== Math.min(limit, total - offset)
  )
    return failed;
  return {
    state,
    rows,
    total,
    readAt,
    pageCount: Math.ceil(total / limit),
    previous:
      page > 1
        ? {
            search,
            page: page - 1,
            cursor: page > 2 && "prevCursor" in value ? value.prevCursor : null,
          }
        : null,
    next:
      offset + limit < total
        ? { search, page: page + 1, cursor: "nextCursor" in value ? value.nextCursor : null }
        : null,
  };
}

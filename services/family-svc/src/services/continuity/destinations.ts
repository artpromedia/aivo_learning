/**
 * B16 — destination-school lookup for `family_to_school_link` and
 * `school_change` drafts.
 *
 * A guardian has no other way to learn a destination tenant / school id, so
 * this is the ONLY read the continuity surface offers over other tenants'
 * rows. It is therefore deliberately narrow:
 *   - only tenants that may RECEIVE a programme link (B2B_SCHOOL /
 *     B2B_DISTRICT, active) are listed; family (B2C) and sponsor tenants never
 *     appear;
 *   - the result carries display fields only (tenant name, school name /
 *     city / state) — never admin names or e-mails, enrolment counts, seat
 *     limits, settings, or any learner data;
 *   - a query is at least 2 characters, a page is at most 20 tenants, and
 *     each tenant lists at most 10 schools, so the endpoint cannot be used to
 *     enumerate the directory in one call;
 *   - for `family_to_school_link` the learner's CURRENT tenant is excluded (a
 *     link is to another programme); for `school_change` it is included and
 *     flagged `current: true` so the client can require a school id for a
 *     same-tenant change.
 *
 * Authorization (who may call) lives in the route; this module only answers
 * the directory question for an already-authorized caller.
 */
import { and, asc, eq, exists, inArray, isNull, or, sql } from "drizzle-orm";
import { schools, tenants } from "@aivo/db";
import type { Db } from "./context.js";

export const DESTINATION_LOOKUP_KINDS = ["family_to_school_link", "school_change"] as const;
export type DestinationLookupKind = (typeof DESTINATION_LOOKUP_KINDS)[number];

/** Tenant types that can receive a learner programme link. */
export const LINKABLE_TENANT_TYPES = ["B2B_SCHOOL", "B2B_DISTRICT"] as const;

export const DESTINATION_QUERY_MIN = 2;
export const DESTINATION_QUERY_MAX = 120;
export const DESTINATION_PAGE_MAX = 20;
export const DESTINATION_SCHOOLS_PER_TENANT = 10;

export interface DestinationSchool {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
}

export interface DestinationTenant {
  tenantId: string;
  name: string;
  kind: "district" | "school";
  /** The learner's current tenant (school_change only; never true for family_to_school_link). */
  current: boolean;
  schools: DestinationSchool[];
}

export interface DestinationPage {
  destinations: DestinationTenant[];
  hasMore: boolean;
  nextCursor: string | null;
}

export function isDestinationLookupKind(value: unknown): value is DestinationLookupKind {
  return typeof value === "string" && (DESTINATION_LOOKUP_KINDS as readonly string[]).includes(value);
}

/** Opaque offset cursor; `null` when the value is not one this module minted. */
export function decodeDestinationCursor(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return 0;
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { o?: unknown };
    const offset = Number(parsed?.o);
    return Number.isInteger(offset) && offset >= 0 && offset <= 10_000 ? offset : null;
  } catch {
    return null;
  }
}

export function encodeDestinationCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");
}

/** ILIKE pattern with the user's `%`, `_` and `\` treated literally. */
export function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function tenantKind(type: string): "district" | "school" {
  return type === "B2B_DISTRICT" ? "district" : "school";
}

export async function searchDestinations(
  db: Db,
  input: {
    kind: DestinationLookupKind;
    query: string;
    learnerTenantId: string;
    limit: number;
    offset: number;
  },
): Promise<DestinationPage> {
  const limit = Math.min(DESTINATION_PAGE_MAX, Math.max(1, input.limit));
  const pattern = likePattern(input.query.trim());
  const activeTenant = or(eq(tenants.status, "active"), isNull(tenants.status));
  const activeSchool = or(eq(schools.status, "active"), isNull(schools.status));
  const schoolMatches = exists(
    db
      .select({ one: sql`1` })
      .from(schools)
      .where(and(eq(schools.tenantId, tenants.id), activeSchool, sql`${schools.name} ILIKE ${pattern}`)),
  );
  const conditions = [
    inArray(tenants.type, [...LINKABLE_TENANT_TYPES]),
    activeTenant,
    or(sql`${tenants.name} ILIKE ${pattern}`, schoolMatches),
  ];
  if (input.kind === "family_to_school_link") {
    conditions.push(sql`${tenants.id} <> ${input.learnerTenantId}`);
  }

  const rows: Array<{ id: string; name: string; type: string }> = await db
    .select({ id: tenants.id, name: tenants.name, type: tenants.type })
    .from(tenants)
    .where(and(...conditions))
    .orderBy(asc(tenants.name), asc(tenants.id))
    .limit(limit + 1)
    .offset(input.offset);

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  if (page.length === 0) return { destinations: [], hasMore: false, nextCursor: null };

  const tenantIds = page.map((r) => r.id);
  // Matching schools first; a tenant whose own name matched but has no
  // matching school lists its first schools alphabetically instead.
  const matched: Array<DestinationSchool & { tenantId: string }> = await db
    .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name, city: schools.city, state: schools.state })
    .from(schools)
    .where(and(inArray(schools.tenantId, tenantIds), activeSchool, sql`${schools.name} ILIKE ${pattern}`))
    .orderBy(asc(schools.name), asc(schools.id));
  const byTenant = new Map<string, DestinationSchool[]>();
  for (const s of matched) {
    const list = byTenant.get(s.tenantId) ?? [];
    if (list.length < DESTINATION_SCHOOLS_PER_TENANT) list.push({ id: s.id, name: s.name, city: s.city ?? null, state: s.state ?? null });
    byTenant.set(s.tenantId, list);
  }
  const withoutMatch = tenantIds.filter((id) => !byTenant.has(id));
  if (withoutMatch.length > 0) {
    const fallback: Array<DestinationSchool & { tenantId: string }> = await db
      .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name, city: schools.city, state: schools.state })
      .from(schools)
      .where(and(inArray(schools.tenantId, withoutMatch), activeSchool))
      .orderBy(asc(schools.name), asc(schools.id));
    for (const s of fallback) {
      const list = byTenant.get(s.tenantId) ?? [];
      if (list.length < DESTINATION_SCHOOLS_PER_TENANT) list.push({ id: s.id, name: s.name, city: s.city ?? null, state: s.state ?? null });
      byTenant.set(s.tenantId, list);
    }
  }

  return {
    destinations: page.map((r) => ({
      tenantId: r.id,
      name: r.name,
      kind: tenantKind(String(r.type)),
      current: input.kind === "school_change" && r.id === input.learnerTenantId,
      schools: byTenant.get(r.id) ?? [],
    })),
    hasMore,
    nextCursor: hasMore ? encodeDestinationCursor(input.offset + limit) : null,
  };
}

import "server-only";
import { z } from "zod";
import { hasPermission } from "@aivo/security/permissions";
import { platformCaseContextSchema, platformTenantParamsSchema, platformTenantQuerySchema, platformTenantSectionFor, type PlatformSource, type PlatformTenantSection, type PlatformTenantQuery } from "@aivo/admin-contracts";
import { readRecordParam } from "@aivo/admin-contracts/record-links";
import type { PlatformSessionView } from "@/lib/auth/console";
import { readPlatformSession } from "@/lib/auth/session";
import { canSee, NAV_PERMISSION } from "@/lib/rbac/roles";
import { isAllowed } from "./bff-allowlist";
import { svcJsonMeta } from "./server";

export type RecordQuery = Record<string, string | string[] | undefined>;
export type Directory = "access" | "tenants";
const id = z.string().uuid();
const cursor = z.string().regex(/^[a-zA-Z0-9_-]{1,512}={0,2}$/);
const code = z.string().regex(/^[a-zA-Z0-9_.:/-]{1,128}$/);
const instant = z.string().datetime({ offset: true });
const tenant = z.object({ id, name: z.string().min(1).max(255), type: code, status: code.nullable(), licensingTier: code.nullish() });
const operator = z.object({ id, name: z.string().max(255).nullable(), role: code, active: z.boolean() });
const page = { nextCursor: cursor.nullable(), asOf: instant };
const deployment = z.object({ id, tenantId: id, status: code });
const milestone = z.object({
  key: z.enum(["roster_ready", "devices_ready", "teachers_prepared", "guardians_onboarded",
    "first_assignment", "first_completed_learning", "review_scheduled"]),
  status: z.enum(["not_started", "observed", "attested", "blocked"]),
  observed: z.object({ at: instant.nullish() }).nullish(),
  attested: z.object({ at: instant.nullish() }).nullish(),
  blockerSince: instant.nullish(),
});
const ticket = z.object({
  id, tenantId: id, assigneeId: id.nullable(), priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["open", "in_progress", "escalated", "resolved", "closed"]),
});
const connection = z.object({
  tenantId: id, tenantResolution: z.enum(["tenant", "district"]), providerId: code,
  health: z.enum(["connected", "disconnected", "error", "unknown"]),
  freshness: z.enum(["fresh", "stale", "not_tracked", "not_applicable", "never_synced"]),
});
const event = z.object({
  action: code, createdAt: instant, outcome: z.enum(["success", "failure", "partial"]),
  outcomeSource: z.enum(["receipt", "action", "details", "recorded"]),
});

export type Entry = z.infer<typeof tenant> | z.infer<typeof operator>;
type SupportSummary = Omit<z.infer<typeof ticket>, "assigneeId"> & { assigned: boolean };
type SectionData<K extends PlatformTenantSection["section"]> = NonNullable<
  Extract<PlatformTenantSection, { section: K }>["result"]["data"]
>;
const limit = z.number().int().nonnegative().safe().nullable();
const limits = z.object({
  parentsPerLearner: limit, caregiversPerLearner: limit, parentInvitedTherapistsPerLearner: limit,
  parentInvitedTeachersPerLearner: limit, districtAssignedTeachers: limit, districtAssignedTherapists: limit,
});
const limitDetails = z.object({
  contractId: id, collaborationLimitsProvisioned: z.boolean(), limits, readAt: instant,
});

type Panel =
  | { kind: "seats"; items: SectionData<"seats">[] }
  | { kind: "billing"; items: SectionData<"billing">[] }
  | ({ kind: "contracts"; cursor?: string } & SectionData<"contracts">)
  | { kind: "limits"; items: z.infer<typeof limitDetails>[] }
  | { kind: "directory"; items: Entry[]; nextCursor: string | null; prevCursor: string | null }
  | { kind: "deployments"; items: z.infer<typeof deployment>[] }
  | { kind: "milestones"; items: z.infer<typeof milestone>[] }
  | { kind: "integrations"; items: z.infer<typeof connection>[] }
  | { kind: "support"; items: SupportSummary[] }
  | { kind: "audit"; items: z.infer<typeof event>[] }
  | { kind: "pilots"; items: never[] };
export type RecordSource = PlatformSource<Panel>;

export function sourceAge(result: RecordSource, locale: string) {
  if (!result.sourceAsOf) return null;
  const seconds = (Date.parse(result.readAt) - Date.parse(result.sourceAsOf)) / 1000;
  const relative = new Intl.RelativeTimeFormat(locale);
  if (seconds >= 86400) return relative.format(-Math.floor(seconds / 86400), "day");
  if (seconds >= 3600) return relative.format(-Math.floor(seconds / 3600), "hour");
  if (seconds >= 60) return relative.format(-Math.floor(seconds / 60), "minute");
  return relative.format(-Math.floor(seconds), "second");
}
const paneKeys = {
  overview: "tenants", seats: "seats", billing: "billing", pilots: "pilots",
  deployments: "tenants", learners: "learners", support: "support", integrations: "integrations",
  contracts: "collaboration-limits", audit: "audit",
} as const;
type Pane = keyof typeof paneKeys;
function allowed(session: PlatformSessionView, key: string) {
  const grant = NAV_PERMISSION[key];
  return !!grant && canSee(session.role, key) && hasPermission(session.permissions, grant);
}
export function recordPanes(session: PlatformSessionView, owner: Directory): Pane[] {
  if (!allowed(session, owner)) return [];
  if (owner === "access") return allowed(session, "audit") ? ["overview", "audit"] : ["overview"];
  return (Object.keys(paneKeys) as Pane[]).filter(key => allowed(session, paneKeys[key]) &&
    (key !== "contracts" || allowed(session, "billing")));
}

function closed(source: string, state: "not_configured" | "permission_limited" | "unavailable", reasonCode: string): RecordSource {
  return { source, state, data: null, readAt: new Date().toISOString(), sourceAsOf: null, reasonCode, missingSources: [] };
}
export function caseUnavailable(): RecordSource {
  const result = closed("identity-svc.B4.caseContext", "not_configured", "verified_case_link_required");
  platformCaseContextSchema.parse(result);
  return result;
}
function observed(data: Panel, sourceAsOf: string | null, missing?: string) {
  return { data, sourceAsOf, missingSources: missing ? [missing] : [] };
}

// Only the owner-specific, allowlisted projections below cross this boundary.
// Unknown responses may never turn into an empty collection or a green status.
async function read(
  service: "admin" | "integration" | "billing" | "identity",
  path: string, source: string, project: (raw: unknown) => ReturnType<typeof observed>,
): Promise<RecordSource> {
  if (!isAllowed(service, "GET", path.split("?")[0].split("/"))) {
    return closed(source, "not_configured", "route_unregistered");
  }
  try {
    const response = await svcJsonMeta(service, path);
    if (!response.ok) {
      const denied = ["no_session", "forbidden", "http_401", "http_403"].includes(response.reason);
      return closed(source, denied ? "permission_limited" : response.reason === "unconfigured" ? "not_configured" : "unavailable", response.reason);
    }
    const result = project(response.body);
    const readAt = new Date().toISOString();
    if (result.sourceAsOf && Date.parse(result.sourceAsOf) > Date.parse(readAt)) throw new Error();
    return { ...result, readAt, source, reasonCode: null,
      state: result.missingSources.length ? "partial" : result.data.items.length ? "ok" : "empty" };
  } catch {
    return closed(source, "unavailable", "record_unverified");
  }
}

async function directory(owner: Directory, query: RecordQuery, position?: string) {
  if (owner === "access") return read("identity", "/api/admin/staff", "identity-svc.staff", raw => {
    const { staff } = z.object({ staff: z.array(operator) }).parse(raw);
    return observed({ kind: "directory", items: staff, nextCursor: null, prevCursor: null }, null);
  });
  // Use creation time, never name, in the keyset. Never scan other pages to find a target.
  const size = query.size === "100" ? 100 : query.size === "50" ? 50 : 25;
  const direction = query.order === "oldest" ? "asc" : "desc";
  const path = "/api/admin-svc/tenants?sort=created:" + direction + "&size=" + size + (position ? "&cursor=" + encodeURIComponent(position) : "");
  return read("admin", path, "admin-svc.tenants", raw => {
    const { rows, nextCursor, prevCursor, asOf } = z.object({ ...page, prevCursor: cursor.nullable(), rows: z.array(tenant).max(size) }).parse(raw);
    return observed({ kind: "directory", items: rows, nextCursor, prevCursor }, asOf);
  });
}

// B2 is the sole authority for a selected tenant. A directory page can
// initiate a selection, but its labels, filters and cursor never prove identity.
async function tenantSection(target: string, section: PlatformTenantQuery["section"], after?: unknown): Promise<RecordSource> {
  const source = "admin-svc.tenant." + section;
  const params = platformTenantParamsSchema.parse({ tenantId: target });
  const parsed = platformTenantQuerySchema.safeParse(section === "contracts" ? { section, cursor: after } : { section });
  if (!parsed.success) return closed(source, "unavailable", "invalid_query");
  const query = parsed.data;
  const path = "/api/admin-svc/platform/tenants/" + target + "/summary";
  if (!isAllowed("admin", "GET", path.split("/"))) return closed(source, "not_configured", "route_unregistered");
  const search = new URLSearchParams({ section });
  if (query.section === "contracts" && query.cursor) search.set("cursor", query.cursor);
  try {
    const response = await svcJsonMeta("admin", path + "?" + search.toString());
    if (!response.ok) {
      const denied = ["no_session", "forbidden", "http_401", "http_403"].includes(response.reason);
      return closed(source, denied ? "permission_limited" :
        response.reason === "unconfigured" || response.reason === "http_404" ? "not_configured" : "unavailable", response.reason);
    }
    const wire = platformTenantSectionFor(params, query).parse(response.body);
    if (wire.result.source !== source) throw new Error();
    if (!wire.result.data) return { ...wire.result, data: null };
    switch (wire.section) {
      case "overview":
        return { ...wire.result, data: { kind: "directory", items: [wire.result.data!], nextCursor: null, prevCursor: null } };
      case "seats":
        return { ...wire.result, data: { kind: "seats", items: [wire.result.data!] } };
      case "billing":
        return { ...wire.result, data: { kind: "billing", items: [wire.result.data!] } };
      case "contracts": {
        const { items, nextCursor } = wire.result.data!;
        if (items.some((item, index) => index > 0 && items[index - 1].id >= item.id)) throw new Error();
        return { ...wire.result, data: { kind: "contracts", items, nextCursor,
          cursor: query.section === "contracts" ? query.cursor : undefined } };
      }
    }
  } catch {
    return closed(source, "unavailable", "record_unverified");
  }
}

async function contractLimits(target: string, list: RecordSource, selected: unknown): Promise<RecordSource | null> {
  if (list.data?.kind !== "contracts" || selected === undefined) return null;
  const source = "admin-svc.collaboration-limits";
  const match = list.data.items.find(item => item.id === selected);
  if (!match) return closed(source, "unavailable", "record_unverified");
  const detail = await read("admin", "/api/admin-svc/enterprise-contracts/" + match.id + "/collaboration-limits", source, raw => {
    const row = limitDetails.extend({ contractId: z.literal(match.id) }).parse(raw);
    return observed({ kind: "limits", items: [row] }, row.readAt);
  });
  if (!detail.data) return detail;
  // The original limits wire has no tenantId. Revalidate membership after the
  // read as well, so a transfer or revocation during the request drops the data.
  const current = await tenantSection(target, "contracts", list.data.cursor);
  if (current.data?.kind !== "contracts" || !current.data.items.some(item => item.id === match.id)) {
    return closed(source, current.state === "permission_limited" ? "permission_limited" : "unavailable", "record_unverified");
  }
  return detail;
}

async function panel(owner: Directory, target: string, pane: Pane, selected?: string, contractCursor?: unknown): Promise<RecordSource> {
  const scope = z.literal(target);
  switch (pane) {
    case "audit": {
      const key = owner === "tenants" ? "tenantId" : "actorId";
      return read("admin", "/api/admin-svc/audit-log?" + key + "=" + target, "admin-svc.audit-log", raw => {
        const body = z.object({ ...page, rows: z.array(event.extend({ [key]: scope })) }).parse(raw);
        return observed({ kind: "audit", items: body.rows.map(row => event.parse(row)) }, body.asOf,
          body.nextCursor ? "audit.nextPage" : undefined);
      });
    }
    case "support":
      return read("admin", "/api/admin-svc/support/tickets?tenantId=" + target, "admin-svc.support", raw => {
        const body = z.object({ ...page, tickets: z.array(ticket.extend({ tenantId: scope })) }).parse(raw);
        return observed({ kind: "support", items: body.tickets.map(({ assigneeId, ...item }) => ({ ...item, assigned: assigneeId !== null })) }, body.asOf, body.nextCursor ? "support.nextPage" : undefined);
      });
    case "integrations":
      return read("integration", "/api/platform/integrations/tenants/" + target, "integration-svc.tenant", raw => {
        const body = z.object({
          contract: z.literal("integration-tenant-detail/v1"), tenant: z.object({ id: scope }),
          items: z.array(connection.extend({ tenantId: scope })), sourceAsOf: instant.nullable(),
          nextCursor: z.string().nullable(), truncated: z.boolean(),
        }).parse(raw);
        return observed({ kind: "integrations", items: body.items }, body.sourceAsOf,
          body.truncated || body.nextCursor ? "connections.truncated" : undefined);
      });
    case "pilots":
      // Never invent a support reason or infer a pilot from an active subscription.
      return read("billing", "/api/billing/admin/pilots/" + target, "billing-svc.pilots", raw => {
        z.object({ pilot: z.object({ tenantId: scope }) }).parse(raw);
        return observed({ kind: "pilots", items: [] }, null, "pilot.agreement");
      });
    case "deployments": {
      const path = "/api/admin-svc/platform/deployments";
      const list = await read("admin", path + "?tenantId=" + target, "admin-svc.deployments", raw => {
        const body = z.object({ ...page, filters: z.object({ tenantId: scope }),
          deployments: z.array(deployment.extend({ tenantId: scope })) }).parse(raw);
        return observed({ kind: "deployments", items: body.deployments }, body.asOf,
          body.nextCursor ? "deployments.nextPage" : undefined);
      });
      if (!selected || list.data?.kind !== "deployments") return list;
      if (!list.data.items.some(item => item.id === selected)) return closed(list.source, "unavailable", "record_unverified");
      return read("admin", path + "/" + selected, "admin-svc.milestones", raw => {
        const body = z.object({ deployment: deployment.extend({ tenantId: scope, id: z.literal(selected) }),
          milestones: z.array(milestone), asOf: instant }).parse(raw);
        if (new Set(body.milestones.map(item => item.key)).size !== body.milestones.length) throw new Error();
        return observed({ kind: "milestones", items: body.milestones }, body.asOf);
      });
    }
    case "learners": return caseUnavailable();
    default: return tenantSection(target, pane, contractCursor);
  }
}

export async function readControlRecord(session: PlatformSessionView, owner: Directory, query: RecordQuery) {
  const panes = recordPanes(session, owner);
  const cookie = await readPlatformSession();
  const failure = (source: RecordSource) => ({ source, entry: null, panes: [], active: null, detail: null, limits: null, cursor: undefined });
  const name = owner === "tenants" ? "admin-svc.tenants" : "identity-svc.staff";
  const target = readRecordParam(query);
  if (!cookie || !panes.length || !session.mfaVerified || cookie.userId !== session.operatorId ||
    cookie.role !== session.wireRole || cookie.impersonator || cookie.impSessionId ||
    (cookie.tenantId && (owner !== "tenants" || cookie.tenantId !== target)) ||
    (query.record !== undefined && (typeof query.record !== "string" || !id.safeParse(target).success))) {
    return failure(closed(name, "unavailable", "record_unverified"));
  }
  const position = cursor.safeParse(query.cursor);
  const at = owner === "tenants" && position.success ? position.data : undefined;
  const source = target && owner === "tenants" ? await tenantSection(target, "overview") : await directory(owner, query, at);
  if (target && source.state === "empty") return failure(closed(name, "unavailable", "record_unverified"));
  if (!target || source.data?.kind !== "directory") return { ...failure(source), cursor: at };
  const matches = source.data.items.filter(entry => entry.id === target);
  if (matches.length !== 1) return failure(closed(name, "unavailable", "record_unverified"));
  const active = panes.find(key => key === query.pane) ?? "overview";
  const selected = id.safeParse(query.deployment);
  const detail = active === "overview" ? null :
    await panel(owner, target, active, selected.success ? selected.data : undefined, query.contractCursor);
  const limits = detail && active === "contracts" ? await contractLimits(target, detail, query.contract) : null;
  // Keep only the verified row, never the rest of the directory on a detail page.
  return { source: { ...source, data: { ...source.data, items: matches, nextCursor: null, prevCursor: null } },
    entry: matches[0], panes, active, detail, limits, cursor: at };
}

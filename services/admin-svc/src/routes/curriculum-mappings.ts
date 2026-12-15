/**
 * Platform-admin curriculum-mapping (jurisdiction) management.
 *
 * curriculum-svc owns the curriculum catalogue (ADR 0040) — districts /
 * jurisdictions, skills, frameworks — and all the validation, persistence, and
 * read-model rebuild. admin-svc is the BFF the platform-admin app talks to, so
 * these routes forward jurisdiction CRUD to curriculum-svc's authoring API and
 * the resolver, keeping a single source of truth: no catalogue logic lives here.
 *
 *   GET    /api/admin-svc/curriculum/jurisdictions          -> list (read model)
 *   POST   /api/admin-svc/curriculum/jurisdictions          -> create + reload
 *   PATCH  /api/admin-svc/curriculum/jurisdictions/:id        -> update + reload
 *   DELETE /api/admin-svc/curriculum/jurisdictions/:id        -> delete + reload
 *   POST   /api/admin-svc/curriculum/jurisdictions/preview    -> resolve preview
 *
 * Every route requires the content.manage capability (canonical platform
 * policy — Marketing and the super admin hold it). Calls to
 * curriculum-svc authenticate with the shared internal service token (service
 * mode). After each write we trigger curriculum-svc's `/admin/reload` so the
 * change takes effect immediately, and we record the platform-admin actor on
 * admin_audit_log for the SOC2 trail.
 *
 * IMPORTANT (operational caveat): curriculum-svc only persists authoring writes
 * — and therefore only lets them drive learner curriculum resolution — when it
 * runs with CURRICULUM_PERSISTENCE=postgres (or memory for dev). In the default
 * `snapshot` mode authoring returns 503; this route passes that 503 through
 * verbatim so the console surfaces it honestly rather than pretending the write
 * succeeded.
 */
import { internalServiceToken } from "@aivo/security/internal-service-token";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireAnyCapability, requireCapability } from "../lib/auth.js";
import { logAuditEvent } from "./audit.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

const IS_PROD = process.env.NODE_ENV === "production";

function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`admin-svc: ${name} must be set in production`);
  return devDefault;
}

// Resolved at call time (not import time) so the value tracks env changes and
// stays testable; requireUrl still fails closed in production when unset.
const curriculumBase = (): string => requireUrl("CURRICULUM_SVC_URL", "http://localhost:3013");
// INTERNAL_SERVICE_TOKEN, then INTERNAL_SERVICE_KEY, then the public dev
// token in local development only (never in production or staging: X9).
const serviceToken = (): string => internalServiceToken();

type Method = "GET" | "POST" | "PUT" | "DELETE";

/** Call curriculum-svc as an internal service. Returns the parsed JSON + status,
 *  or a 502 marker when the upstream is unreachable. */
async function callCurriculum(
  path: string,
  method: Method,
  body?: unknown,
): Promise<{ status: number; json: any }> {
  const url = new URL(path, curriculumBase());
  const headers: Record<string, string> = { "X-Service-Token": serviceToken() };
  // Only advertise a JSON body when we actually send one — a bodyless POST with
  // content-type: application/json is rejected (400) by strict JSON parsers.
  if (body !== undefined) headers["content-type"] = "application/json";
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } catch {
    return { status: 502, json: { error: "upstream_unavailable" } };
  }
}

/** Trigger a catalogue reload so a write takes effect immediately. Best-effort:
 *  a reload failure is logged in the response but never masks a successful write. */
async function reloadCatalogue(): Promise<{ ok: boolean; status: number }> {
  const r = await callCurriculum("/api/curriculum/admin/reload", "POST");
  return { ok: r.status >= 200 && r.status < 300, status: r.status };
}

/** Validate + normalise a jurisdiction payload into curriculum-svc's DistrictIn. */
function toDistrictIn(body: Record<string, unknown>, id?: string) {
  const out: Record<string, unknown> = {
    id: id ?? (typeof body.id === "string" ? body.id.trim() : ""),
    name: typeof body.name === "string" ? body.name.trim() : "",
    state: typeof body.state === "string" ? body.state.trim() : "",
    country: typeof body.country === "string" && body.country.trim() ? body.country.trim().toUpperCase() : "US",
    region: typeof body.region === "string" && body.region.trim() ? body.region.trim() : null,
    zipCodes: Array.isArray(body.zipCodes)
      ? body.zipCodes.map((z) => String(z).trim()).filter(Boolean)
      : [],
  };
  return out;
}

export function registerCurriculumMappingRoutes(app: FastifyInstance, db: any): void {
  const CONTENT_READ = ["content.read", "content.manage"] as const;

  // ── List ────────────────────────────────────────────────────────────────
  app.get("/api/admin-svc/curriculum/jurisdictions", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
    const r = await callCurriculum("/api/curriculum/admin/districts", "GET");
    reply.status(r.status === 502 ? 502 : r.status);
    return reply.send(r.json ?? { error: "no_body" });
  });

  // ── Create ──────────────────────────────────────────────────────────────
  app.post("/api/admin-svc/curriculum/jurisdictions", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "content.manage");
    if (!me) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const district = toDistrictIn(body);
    if (!district.id || !district.name) {
      return reply.status(400).send({ error: "id_and_name_required" });
    }
    const r = await callCurriculum("/api/curriculum/admin/districts", "POST", district);
    const ok = r.status >= 200 && r.status < 300;
    const reload = ok ? await reloadCatalogue() : { ok: false, status: 0 };
    await logAuditEvent(db, {
      action: "curriculum.jurisdiction.created",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "curriculum_jurisdiction",
      resourceId: String(district.id),
      details: { id: district.id, country: district.country, region: district.region, upstreamStatus: r.status, reloaded: reload.ok },
    });
    reply.status(r.status === 502 ? 502 : r.status);
    return reply.send(ok ? { ...r.json, reloaded: reload.ok } : (r.json ?? { error: "upstream_error" }));
  });

  // ── Update ──────────────────────────────────────────────────────────────
  app.patch("/api/admin-svc/curriculum/jurisdictions/:id", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "content.manage");
    if (!me) return;
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as Record<string, unknown>;
    const district = toDistrictIn(body, id);
    if (!district.name) {
      return reply.status(400).send({ error: "name_required" });
    }
    const r = await callCurriculum(
      `/api/curriculum/admin/districts/${encodeURIComponent(id)}`,
      "PUT",
      district,
    );
    const ok = r.status >= 200 && r.status < 300;
    const reload = ok ? await reloadCatalogue() : { ok: false, status: 0 };
    await logAuditEvent(db, {
      action: "curriculum.jurisdiction.updated",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "curriculum_jurisdiction",
      resourceId: id,
      details: { id, country: district.country, region: district.region, upstreamStatus: r.status, reloaded: reload.ok },
    });
    reply.status(r.status === 502 ? 502 : r.status);
    return reply.send(ok ? { ...r.json, reloaded: reload.ok } : (r.json ?? { error: "upstream_error" }));
  });

  // ── Delete ──────────────────────────────────────────────────────────────
  app.delete("/api/admin-svc/curriculum/jurisdictions/:id", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    const me = await requireCapability(req, reply, "content.manage");
    if (!me) return;
    const { id } = req.params as { id: string };
    const r = await callCurriculum(
      `/api/curriculum/admin/districts/${encodeURIComponent(id)}`,
      "DELETE",
    );
    const ok = r.status >= 200 && r.status < 300;
    const reload = ok ? await reloadCatalogue() : { ok: false, status: 0 };
    await logAuditEvent(db, {
      action: "curriculum.jurisdiction.deleted",
      actorId: me.sub,
      actorEmail: me.email ?? "",
      actorRole: me.role,
      resourceType: "curriculum_jurisdiction",
      resourceId: id,
      details: { id, upstreamStatus: r.status, reloaded: reload.ok },
    });
    reply.status(r.status === 502 ? 502 : r.status);
    return reply.send(ok ? { ...r.json, reloaded: reload.ok } : (r.json ?? { error: "upstream_error" }));
  });

  // ── Preview (resolve) ─────────────────────────────────────────────────────
  // Dry-run: what district + framework does a given location resolve to today?
  app.post("/api/admin-svc/curriculum/jurisdictions/preview", { preHandler: requirePlatformCapabilityPolicy }, async (req, reply) => {
    if (!(await requireAnyCapability(req, reply, CONTENT_READ))) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "";
    if (!country) return reply.status(400).send({ error: "country_required" });
    const params = new URLSearchParams({ country });
    if (typeof body.region === "string" && body.region.trim()) params.set("region", body.region.trim());
    if (typeof body.postalCode === "string" && body.postalCode.trim()) params.set("postalCode", body.postalCode.trim());
    if (typeof body.districtId === "string" && body.districtId.trim()) params.set("districtId", body.districtId.trim());
    if (typeof body.language === "string" && body.language.trim()) params.set("language", body.language.trim());
    const r = await callCurriculum(
      `/api/curriculum/jurisdictions/resolve?${params.toString()}`,
      "GET",
    );
    // CC-12: curriculum-svc answers EXACT pins (200, `status: "resolved"`, with
    // `authority` / `coverage`; `districtId` is nullable — a resolved authority
    // with no seeded district scope is a real answer) or an explicit
    // `status: "unresolved"` verdict — `reason`, `message`, `availableLanguages`,
    // `candidates` — carried as the HTTP error `detail` (409 when a selection
    // is required, 404 when the country / district is unknown). A preview is a
    // dry-run of that verdict, so an unresolved verdict is unwrapped and
    // answered as 200 with its fields at the top level (the browser wrapper
    // discards non-2xx bodies) and the upstream status kept in
    // `upstreamStatus`. Everything else — auth failures, 5xx, non-verdict
    // errors, upstream unreachable — passes through verbatim as before.
    const verdict = unresolvedVerdict(r.json);
    if (r.status >= 400 && r.status !== 502 && verdict) {
      return reply.status(200).send({ ...verdict, upstreamStatus: r.status });
    }
    reply.status(r.status === 502 ? 502 : r.status);
    return reply.send(r.json ?? { error: "no_body" });
  });
}

/**
 * The explicit unresolved verdict curriculum-svc wraps in the error `detail`
 * (or, defensively, at the top level), normalised to the fields the console
 * renders. Null for anything that is not such a verdict.
 */
export function unresolvedVerdict(json: unknown): Record<string, unknown> | null {
  const outer = json as { detail?: unknown } | null;
  const inner =
    outer && typeof outer === "object" && outer.detail && typeof outer.detail === "object"
      ? (outer.detail as Record<string, unknown>)
      : (outer as Record<string, unknown> | null);
  if (!inner || inner.status !== "unresolved" || typeof inner.reason !== "string") return null;
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return {
    status: "unresolved",
    reason: inner.reason,
    message: typeof inner.message === "string" ? inner.message : null,
    selectionRequired: inner.selectionRequired === true,
    candidates: Array.isArray(inner.candidates) ? inner.candidates : [],
    availableLanguages: strings(inner.availableLanguages),
    warnings: strings(inner.warnings),
    graphVersion: typeof inner.graphVersion === "string" ? inner.graphVersion : null,
    // Explicit nulls: nothing resolved, so the console never reads a stale pin.
    districtId: null,
    districtName: null,
    authority: null,
    coverage: null,
  };
}

import { defaultFilters, parseSnapshot, type InsightFilters, type InsightScope } from "./InsightsContract";

interface SessionView { role: string; userId: string; tenantId?: string; }
type SourceResult = { kind: "ok"; body: unknown } | { kind: "failed"; state: string; status?: number };
export interface InsightsBridgeDeps<S extends SessionView> {
  getSession(): Promise<S | null>;
  resolveCampus(requested: string | undefined): Promise<{ schoolId: string | null; session: S | null; tenantId: string | null }>;
  read(path: string, session: S, signal: AbortSignal): Promise<SourceResult>;
  boardTransportReady(): boolean;
}
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: {
  "Cache-Control": "private, no-store", Vary: "Cookie, Authorization", "X-Content-Type-Options": "nosniff",
} });
const fail = (status: number) => response({ error: status === 403 ? "permission_limited" : status === 400 ? "invalid_filters" : "report_unavailable" }, status);
const keys = new Set(["view","campus","school","grade","subject","window","snapshotId","audience"]);
const acceptable = (value: string) => value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
function isoPair(range: string) {
  const parts = range.split("/");
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  return parts.length === 2 && parts.every(p => iso.test(p) && Number.isFinite(Date.parse(p))) && Date.parse(parts[0]) < Date.parse(parts[1]) ? parts : null;
}
export async function readProtectedInsights<S extends SessionView>(request: Request, deps: InsightsBridgeDeps<S>): Promise<Response> {
  const params = new URL(request.url).searchParams;
  for (const [k, v] of params) if (!keys.has(k) || params.getAll(k).length !== 1 || !acceptable(v)) return fail(400);
  const view = params.get("view");
  if (view !== "district" && view !== "school") return fail(400);
  const audience = params.get("audience") || "staff";
  if ((audience !== "staff" && audience !== "board") || (audience === "board" && view !== "district")) return fail(400);
  const frozen = params.get("snapshotId");
  const filters: InsightFilters = { ...defaultFilters };
  for (const key of Object.keys(defaultFilters) as (keyof InsightFilters)[]) filters[key] = params.get(key) || "";
  if ((frozen && Object.values(filters).some(Boolean)) || (view === "district" && params.has("campus")) ||
      (view === "school" && (params.has("school") || params.has("snapshotId")))) return fail(400);
  const bounds = filters.window ? isoPair(filters.window) : null;
  if (filters.window && !bounds) return fail(400);
  try {
    const session = await deps.getSession();
    if (!session) return fail(401);
    if (session.role !== (view === "district" ? "district_admin" : "school_admin") || !session.tenantId) return fail(403);
    let scope: InsightScope = { kind: "district", id: session.tenantId };
    if (view === "school") {
      const campus = await deps.resolveCampus(params.get("campus") || undefined);
      if (!campus.schoolId || campus.session?.userId !== session.userId || campus.tenantId !== session.tenantId) return fail(403);
      scope = { kind: "school", id: campus.schoolId };
    }
    // Scope comes from verified session grants. A district administrator's optional schoolId is
    // a requested filter. reports-svc must intersect it with dated, authorized membership.
    const query = new URLSearchParams();
    if (audience === "board") query.set("audience", "board");
    if (frozen) query.set("snapshotId", frozen);
    if (filters.school) query.set("schoolId", filters.school);
    if (filters.grade) query.set("grade", filters.grade);
    if (filters.subject) query.set("subject", filters.subject);
    if (bounds) { query.set("from", bounds[0]); query.set("to", bounds[1]); }
    const source = await deps.read(`/api/reports/${view === "school" ? "schools" : "districts"}/${encodeURIComponent(scope.id)}/insights?${query}`, session, request.signal);
    if (source.kind === "failed") return fail(source.state === "permission_limited" ? 403 : source.status === 410 ? 410 : 503);
    const raw = source.body;
    if (typeof raw !== "object" || !raw || !("issuer" in raw) || raw.issuer !== "reports-svc" ||
        !("tenantId" in raw) || raw.tenantId !== session.tenantId || !("disclosure" in raw) || typeof raw.disclosure !== "object" || !raw.disclosure) return fail(503);
    const policy = raw.disclosure as Record<string, unknown>;
    if (policy.released !== true || policy.complementarySuppression !== true ||
        !Number.isInteger(policy.minimumContributors) || Number(policy.minimumContributors) < 10 ||
        typeof policy.version !== "string" || !policy.version.trim()) return fail(503);
    // District staff may have broader disclosure than a school-board audience. Require a
    // separate release bound to this exact frozen source, even when no file is being created.
    if (audience === "board" && (policy.boardReleased !== true || !("snapshotId" in raw) ||
        !raw.snapshotId || policy.boardSnapshotId !== raw.snapshotId)) return fail(403);
    const snapshot = parseSnapshot(raw, scope, filters, frozen);
    // Only the allowlisted aggregate DTO crosses into browser memory. A stale producer cannot
    // insert child rows into options, raw evidence arrays or an export job.
    return response({ contract: "district-insights.v1", ...snapshot,
      boardExportAllowed: audience === "board" && snapshot.boardExportAllowed && deps.boardTransportReady() });
  } catch {
    return fail(503);
  }
}

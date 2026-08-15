/**
 * Public status page read model (WS5) — wire types + pure adapters over
 * status-page-svc's /api/statuspage store: components, incidents (with their
 * lifecycle), and maintenance windows. This is the SAME store the public
 * status page renders, so what the operator changes here is what families see.
 *
 * Honesty rules (mirrors model-readiness.ts):
 *  - a wire document that does not look like the expected list THROWS, so the
 *    source resolves to `unavailable` (adapter_error) instead of an
 *    empty-but-plausible console. Unknown must stay distinct from empty;
 *  - enum-ish fields are passed through as strings (badges render the
 *    backend's own words), never invented client-side.
 */

export const COMPONENT_STATUSES = [
  "operational",
  "degraded_performance",
  "partial_outage",
  "major_outage",
  "under_maintenance",
] as const;
export type StatusComponentStatus = (typeof COMPONENT_STATUSES)[number];

export const INCIDENT_LIFECYCLES = ["investigating", "identified", "monitoring", "resolved"] as const;
export type StatusIncidentLifecycle = (typeof INCIDENT_LIFECYCLES)[number];

export const INCIDENT_IMPACTS = ["none", "minor", "major", "critical"] as const;
export type StatusIncidentImpact = (typeof INCIDENT_IMPACTS)[number];

export interface StatusComponentRow {
  id: string;
  name: string;
  description: string;
  group: string;
  status: string;
  /** Status after dependency rollup — what the public page shows. */
  effectiveStatus: string;
  order: number;
  updatedAt: string;
}

export interface StatusIncidentRow {
  id: string;
  title: string;
  lifecycle: string;
  impact: string;
  affectedComponentIds: string[];
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface StatusMaintenanceRow {
  id: string;
  title: string;
  description: string;
  componentIds: string[];
  state: string;
  scheduledStart: string;
  scheduledEnd: string;
}

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function adaptStatusComponents(w: unknown): StatusComponentRow[] {
  const wire = w as { components?: unknown } | null | undefined;
  if (!wire || !Array.isArray(wire.components)) {
    throw new Error("status components wire shape unrecognized");
  }
  return wire.components.map((raw) => {
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.name !== "string") {
      throw new Error("status component row shape unrecognized");
    }
    return {
      id: r.id,
      name: r.name,
      description: str(r.description),
      group: str(r.group),
      status: str(r.status),
      effectiveStatus: str(r.effectiveStatus, str(r.status)),
      order: Number(r.order ?? 0),
      updatedAt: str(r.updatedAt),
    };
  });
}

export function adaptStatusIncidents(w: unknown): StatusIncidentRow[] {
  const wire = w as { incidents?: unknown } | null | undefined;
  if (!wire || !Array.isArray(wire.incidents)) {
    throw new Error("status incidents wire shape unrecognized");
  }
  return wire.incidents.map((raw) => {
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.title !== "string") {
      throw new Error("status incident row shape unrecognized");
    }
    return {
      id: r.id,
      title: r.title,
      lifecycle: str(r.lifecycle),
      impact: str(r.impact),
      affectedComponentIds: strArr(r.affectedComponentIds),
      createdAt: str(r.createdAt),
      updatedAt: str(r.updatedAt),
      resolvedAt: r.resolvedAt == null ? null : String(r.resolvedAt),
    };
  });
}

export function adaptStatusMaintenances(w: unknown): StatusMaintenanceRow[] {
  const wire = w as { maintenances?: unknown } | null | undefined;
  if (!wire || !Array.isArray(wire.maintenances)) {
    throw new Error("status maintenances wire shape unrecognized");
  }
  return wire.maintenances.map((raw) => {
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.title !== "string") {
      throw new Error("status maintenance row shape unrecognized");
    }
    return {
      id: r.id,
      title: r.title,
      description: str(r.description),
      componentIds: strArr(r.componentIds),
      state: str(r.state),
      scheduledStart: str(r.scheduledStart),
      scheduledEnd: str(r.scheduledEnd),
    };
  });
}

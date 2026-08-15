/**
 * Live system status (WS5). The single source of truth is status-page-svc's
 * public summary (`GET /api/statuspage/public/summary`) — the same repository
 * rows the platform operators manage. This module fetches and defensively
 * adapts that document for the /status page.
 *
 * Honesty rules:
 *  - STATUS_PAGE_SVC_URL unset, service unreachable, or an unrecognized wire
 *    shape all resolve to `null` — the page then renders an explicit
 *    "temporarily unavailable" state. It NEVER falls back to a hardcoded
 *    "all systems operational".
 *  - A wire document that does not look like the summary THROWS inside the
 *    adapter (caught → null) so a wrong-but-plausible page can't render as
 *    healthy.
 */

export type ComponentStatus =
  | "operational"
  | "degraded_performance"
  | "partial_outage"
  | "major_outage"
  | "under_maintenance";

export interface StatusSummaryComponent {
  id: string;
  name: string;
  group: string;
  status: ComponentStatus;
}

export interface StatusIncidentUpdate {
  id: string;
  lifecycle: string;
  body: string;
  createdAt: string;
}

export interface StatusActiveIncident {
  id: string;
  title: string;
  lifecycle: string;
  impact: string;
  updatedAt: string;
  updates: StatusIncidentUpdate[];
}

export interface StatusMaintenance {
  id: string;
  title: string;
  state: string;
  scheduledStart: string;
  scheduledEnd: string;
}

export interface StatusSummary {
  overall: ComponentStatus;
  components: StatusSummaryComponent[];
  activeIncidents: StatusActiveIncident[];
  upcomingMaintenances: StatusMaintenance[];
  generatedAt: string;
}

const COMPONENT_STATUSES: ComponentStatus[] = [
  "operational",
  "degraded_performance",
  "partial_outage",
  "major_outage",
  "under_maintenance",
];

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);

// Wire enums are coerced onto the label sets the page can translate; an
// unknown value maps to the most cautious known one, never to "operational".
const coerceStatus = (v: unknown): ComponentStatus =>
  COMPONENT_STATUSES.includes(v as ComponentStatus) ? (v as ComponentStatus) : "partial_outage";
const LIFECYCLES = ["investigating", "identified", "monitoring", "resolved"];
const coerceLifecycle = (v: unknown): string =>
  LIFECYCLES.includes(v as string) ? (v as string) : "investigating";
const IMPACTS = ["none", "minor", "major", "critical"];
const coerceImpact = (v: unknown): string => (IMPACTS.includes(v as string) ? (v as string) : "minor");

/**
 * Adapt the public-summary wire document. Throws on anything that does not
 * look like the summary — unknown must stay distinct from empty.
 */
export function adaptStatusSummary(w: unknown): StatusSummary {
  const wire = w as Record<string, unknown> | null | undefined;
  if (
    !wire ||
    typeof wire.overall !== "string" ||
    !Array.isArray(wire.components) ||
    !Array.isArray(wire.activeIncidents)
  ) {
    throw new Error("status summary wire shape unrecognized");
  }
  return {
    overall: coerceStatus(wire.overall),
    components: wire.components.map((raw) => {
      const c = raw as Record<string, unknown>;
      if (typeof c.id !== "string" || typeof c.name !== "string") {
        throw new Error("status component wire shape unrecognized");
      }
      return {
        id: c.id,
        name: c.name,
        group: str(c.group),
        status: coerceStatus(c.status),
      };
    }),
    activeIncidents: wire.activeIncidents.map((raw) => {
      const i = raw as Record<string, unknown>;
      if (typeof i.id !== "string" || typeof i.title !== "string") {
        throw new Error("status incident wire shape unrecognized");
      }
      return {
        id: i.id,
        title: i.title,
        lifecycle: coerceLifecycle(i.lifecycle),
        impact: coerceImpact(i.impact),
        updatedAt: str(i.updatedAt),
        updates: [],
      };
    }),
    upcomingMaintenances: (Array.isArray(wire.upcomingMaintenances)
      ? wire.upcomingMaintenances
      : []
    ).map((raw) => {
      const m = raw as Record<string, unknown>;
      return {
        id: str(m.id),
        title: str(m.title),
        state: str(m.state, "scheduled"),
        scheduledStart: str(m.scheduledStart),
        scheduledEnd: str(m.scheduledEnd),
      };
    }),
    generatedAt: str(wire.generatedAt),
  };
}

/** Adapt the public updates feed for one incident (newest first on the wire). */
export function adaptIncidentUpdates(w: unknown): StatusIncidentUpdate[] {
  const wire = w as { updates?: unknown } | null | undefined;
  if (!wire || !Array.isArray(wire.updates)) return [];
  return wire.updates.map((raw) => {
    const u = raw as Record<string, unknown>;
    return {
      id: str(u.id),
      lifecycle: coerceLifecycle(u.lifecycle),
      body: str(u.body),
      createdAt: str(u.createdAt),
    };
  });
}

function baseUrl(): string | null {
  const raw = process.env.STATUS_PAGE_SVC_URL;
  return raw ? raw.replace(/\/$/, "") : null;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    // The page exports revalidate=60; keep the upstream fetch on the same
    // cadence so a stale summary is at most a minute old.
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(5000),
  } as RequestInit);
  if (!res.ok) throw new Error(`status summary HTTP ${res.status}`);
  return res.json();
}

/**
 * Fetch the live summary, hydrating each active incident with its public
 * updates feed (best-effort: a failed updates read leaves the incident with
 * an empty feed rather than failing the whole page).
 * Returns `null` when the env is unset, the service is unreachable, or the
 * wire shape is unrecognized.
 */
export async function fetchStatusSummary(): Promise<StatusSummary | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const summary = adaptStatusSummary(await getJson(`${base}/api/statuspage/public/summary`));
    await Promise.all(
      summary.activeIncidents.map(async (incident) => {
        try {
          incident.updates = adaptIncidentUpdates(
            await getJson(`${base}/api/statuspage/updates?incidentId=${encodeURIComponent(incident.id)}`),
          );
        } catch {
          incident.updates = [];
        }
      }),
    );
    return summary;
  } catch {
    return null;
  }
}

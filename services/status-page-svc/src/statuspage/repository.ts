/**
 * StatusPageRepository — the persistence seam for components, incidents,
 * incident updates, maintenances, and subscribers.
 *
 * Production uses DrizzleStatusPageRepository (./db-repository.ts) over
 * Postgres: one row per entity, optimistic locking on component/incident/
 * maintenance updates, and a unique (channel, target, tenant) constraint that
 * makes re-subscribing idempotent. index.ts wires it at boot and refuses to
 * start production without a DATABASE_URL.
 *
 * InMemoryStatusPageRepository exists ONLY for the db-less dev/test seam; it
 * is seeded with the deterministic local fixture set outside production.
 */
import { randomUUID } from "node:crypto";
import type {
  ComponentStatus,
  IncidentUpdate,
  Maintenance,
  StatusComponent,
  StatusIncident,
  Subscriber,
} from "./types.js";

export function spId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 12)}`;
}

/** Thrown when an optimistic-locked update loses the race (HTTP 409 shape). */
export class OptimisticLockError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "OptimisticLockError";
  }
}

export interface Versioned<T> {
  record: T;
  version: number;
}

export interface SetComponentStatusOptions {
  /** Only transition when the component currently has this status. */
  onlyIfStatus?: ComponentStatus;
  /** Only transition when the component does NOT currently have this status. */
  notIfStatus?: ComponentStatus;
}

export interface StatusPageRepository {
  // ── Components ──────────────────────────────────────────────────────
  listComponents(): Promise<StatusComponent[]>;
  getComponent(id: string): Promise<StatusComponent | null>;
  getComponentWithVersion(id: string): Promise<Versioned<StatusComponent> | null>;
  createComponent(component: StatusComponent): Promise<void>;
  /**
   * Optimistic replace: applies only when the stored version matches
   * (SQL: WHERE id = ? AND version = ?). Throws OptimisticLockError when a
   * concurrent writer won.
   */
  updateComponent(
    id: string,
    expectedVersion: number,
    record: StatusComponent,
  ): Promise<StatusComponent>;
  /**
   * Targeted, atomic status transition (single conditional UPDATE) used by
   * incident/maintenance lifecycles to flip component states server-side.
   */
  setComponentStatus(
    id: string,
    status: ComponentStatus,
    updatedAt: string,
    opts?: SetComponentStatusOptions,
  ): Promise<void>;
  deleteComponent(id: string): Promise<boolean>;
  countComponents(): Promise<number>;

  // ── Incidents ───────────────────────────────────────────────────────
  listIncidents(): Promise<StatusIncident[]>;
  getIncident(id: string): Promise<StatusIncident | null>;
  getIncidentWithVersion(id: string): Promise<Versioned<StatusIncident> | null>;
  createIncident(incident: StatusIncident): Promise<void>;
  updateIncident(
    id: string,
    expectedVersion: number,
    record: StatusIncident,
  ): Promise<StatusIncident>;

  // ── Incident updates feed (append-only) ─────────────────────────────
  listUpdates(incidentId?: string): Promise<IncidentUpdate[]>;
  addUpdate(update: IncidentUpdate): Promise<void>;

  // ── Maintenances ────────────────────────────────────────────────────
  listMaintenances(): Promise<Maintenance[]>;
  getMaintenance(id: string): Promise<Maintenance | null>;
  getMaintenanceWithVersion(id: string): Promise<Versioned<Maintenance> | null>;
  createMaintenance(maintenance: Maintenance): Promise<void>;
  updateMaintenance(
    id: string,
    expectedVersion: number,
    record: Maintenance,
  ): Promise<Maintenance>;

  // ── Subscribers ─────────────────────────────────────────────────────
  listSubscribers(): Promise<Subscriber[]>;
  /** Idempotent on (channel, target, tenantId): re-subscribing returns the
   *  existing subscriber (with refreshed component filter), never a dupe. */
  upsertSubscriber(subscriber: Subscriber): Promise<Subscriber>;
  deleteSubscriber(id: string): Promise<boolean>;
}

// ─────────────────────────────────────────────────────────────────────────
// Status rollup — pure helpers over a component snapshot.
// ─────────────────────────────────────────────────────────────────────────

const STATUS_RANK: Record<string, number> = {
  operational: 0,
  under_maintenance: 1,
  degraded_performance: 2,
  partial_outage: 3,
  major_outage: 4,
};

export function componentsById(components: StatusComponent[]): Map<string, StatusComponent> {
  return new Map(components.map((c) => [c.id, c]));
}

/**
 * Roll a component's effective status up through its dependencies: a
 * component is at least as degraded as its worst dependency.
 */
export function effectiveComponentStatus(
  byId: Map<string, StatusComponent>,
  componentId: string,
  seen = new Set<string>(),
): string {
  const c = byId.get(componentId);
  if (!c || seen.has(componentId)) return "operational";
  seen.add(componentId);
  let worst = c.status as string;
  for (const dep of c.dependsOn) {
    const depStatus = effectiveComponentStatus(byId, dep, seen);
    if ((STATUS_RANK[depStatus] ?? 0) > (STATUS_RANK[worst] ?? 0)) worst = depStatus;
  }
  return worst;
}

export function overallStatus(components: StatusComponent[]): string {
  const byId = componentsById(components);
  let worst = "operational";
  for (const c of components) {
    const s = effectiveComponentStatus(byId, c.id);
    if ((STATUS_RANK[s] ?? 0) > (STATUS_RANK[worst] ?? 0)) worst = s;
  }
  return worst;
}

// ─────────────────────────────────────────────────────────────────────────
// Deterministic dev/test seed (never used in production).
// ─────────────────────────────────────────────────────────────────────────

function ago(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}
function ahead(mins: number): string {
  return new Date(Date.now() + mins * 60_000).toISOString();
}

export interface StatusPageSeed {
  components: StatusComponent[];
  incidents: StatusIncident[];
  updates: IncidentUpdate[];
  maintenances: Maintenance[];
  subscribers: Subscriber[];
}

export function createStatusPageSeed(): StatusPageSeed {
  const components: StatusComponent[] = [
    {
      id: "comp-api",
      name: "API Gateway",
      description: "Public BFF + API edge",
      group: "Core",
      status: "operational",
      dependsOn: [],
      affectedTenants: [],
      order: 1,
      updatedAt: ago(120),
    },
    {
      id: "comp-identity",
      name: "Identity & SSO",
      description: "Auth, SSO, SCIM",
      group: "Core",
      status: "operational",
      dependsOn: ["comp-api"],
      affectedTenants: [],
      order: 2,
      updatedAt: ago(120),
    },
    {
      id: "comp-tutor",
      name: "AI Tutor",
      description: "Conversational tutoring",
      group: "Learning",
      status: "operational",
      dependsOn: ["comp-api", "comp-identity"],
      affectedTenants: [],
      order: 3,
      updatedAt: ago(30),
    },
    {
      id: "comp-assessment",
      name: "Assessment",
      description: "Baseline + formative assessment",
      group: "Learning",
      status: "operational",
      dependsOn: ["comp-api"],
      affectedTenants: ["tenant-springfield"],
      order: 4,
      updatedAt: ago(30),
    },
    {
      id: "comp-billing",
      name: "Billing",
      description: "Subscriptions & invoicing",
      group: "Platform",
      status: "operational",
      dependsOn: ["comp-api"],
      affectedTenants: [],
      order: 5,
      updatedAt: ago(200),
    },
  ];

  // One resolved historical incident for the public timeline.
  const incident: StatusIncident = {
    id: "inc-seed-1",
    title: "Elevated tutor latency",
    lifecycle: "resolved",
    impact: "minor",
    affectedComponentIds: ["comp-tutor"],
    affectedTenants: [],
    postmortemUrl: "https://status.aivo.example/postmortems/inc-seed-1",
    createdBy: "platform_admin",
    autoCreated: false,
    createdAt: ago(2880),
    updatedAt: ago(2760),
    resolvedAt: ago(2760),
  };
  const updates: IncidentUpdate[] = (
    [
      ["investigating", "We are investigating elevated latency on the AI Tutor."],
      ["identified", "A slow downstream dependency was identified."],
      ["monitoring", "A fix has been deployed; we are monitoring."],
      ["resolved", "The incident is resolved. Postmortem to follow."],
    ] as const
  ).map((u, i) => ({
    id: spId("upd"),
    incidentId: incident.id,
    lifecycle: u[0],
    body: u[1],
    author: "platform_admin",
    createdAt: ago(2880 - i * 30),
  }));

  const maintenances: Maintenance[] = [
    {
      id: "mnt-seed-1",
      title: "Database failover drill",
      description: "Routine HA failover test; brief read-only window possible.",
      componentIds: ["comp-billing"],
      state: "scheduled",
      scheduledStart: ahead(1440),
      scheduledEnd: ahead(1500),
      notifyLeadMinutes: 60,
      createdBy: "platform_admin",
      createdAt: ago(60),
    },
  ];

  return { components, incidents: [incident], updates, maintenances, subscribers: [] };
}

// ─────────────────────────────────────────────────────────────────────────
// In-memory implementation — db-less dev/test seam only.
// ─────────────────────────────────────────────────────────────────────────

export class InMemoryStatusPageRepository implements StatusPageRepository {
  private readonly components = new Map<string, StatusComponent>();
  private readonly incidents = new Map<string, StatusIncident>();
  private readonly updates = new Map<string, IncidentUpdate>();
  private readonly maintenances = new Map<string, Maintenance>();
  private readonly subscribers = new Map<string, Subscriber>();
  private readonly versions = new Map<string, number>();

  constructor(options: { seeded?: boolean } = {}) {
    if (options.seeded) {
      const seed = createStatusPageSeed();
      for (const c of seed.components) this.components.set(c.id, c);
      for (const i of seed.incidents) this.incidents.set(i.id, i);
      for (const u of seed.updates) this.updates.set(u.id, u);
      for (const m of seed.maintenances) this.maintenances.set(m.id, m);
      for (const s of seed.subscribers) this.subscribers.set(s.id, s);
    }
  }

  private versionOf(id: string): number {
    return this.versions.get(id) ?? 1;
  }
  private bump(id: string): number {
    const next = this.versionOf(id) + 1;
    this.versions.set(id, next);
    return next;
  }

  // Components
  async listComponents(): Promise<StatusComponent[]> {
    return [...this.components.values()].map((c) => ({ ...c }));
  }
  async getComponent(id: string): Promise<StatusComponent | null> {
    const c = this.components.get(id);
    return c ? { ...c } : null;
  }
  async getComponentWithVersion(id: string): Promise<Versioned<StatusComponent> | null> {
    const c = this.components.get(id);
    return c ? { record: { ...c }, version: this.versionOf(id) } : null;
  }
  async createComponent(component: StatusComponent): Promise<void> {
    this.components.set(component.id, { ...component });
    this.versions.set(component.id, 1);
  }
  async updateComponent(
    id: string,
    expectedVersion: number,
    record: StatusComponent,
  ): Promise<StatusComponent> {
    if (!this.components.has(id) || this.versionOf(id) !== expectedVersion) {
      throw new OptimisticLockError(`component ${id} version mismatch`);
    }
    this.components.set(id, { ...record, id });
    this.bump(id);
    return { ...record, id };
  }
  async setComponentStatus(
    id: string,
    status: ComponentStatus,
    updatedAt: string,
    opts: SetComponentStatusOptions = {},
  ): Promise<void> {
    const c = this.components.get(id);
    if (!c) return;
    if (opts.onlyIfStatus && c.status !== opts.onlyIfStatus) return;
    if (opts.notIfStatus && c.status === opts.notIfStatus) return;
    this.components.set(id, { ...c, status, updatedAt });
    this.bump(id);
  }
  async deleteComponent(id: string): Promise<boolean> {
    this.versions.delete(id);
    return this.components.delete(id);
  }
  async countComponents(): Promise<number> {
    return this.components.size;
  }

  // Incidents
  async listIncidents(): Promise<StatusIncident[]> {
    return [...this.incidents.values()].map((i) => ({ ...i }));
  }
  async getIncident(id: string): Promise<StatusIncident | null> {
    const i = this.incidents.get(id);
    return i ? { ...i } : null;
  }
  async getIncidentWithVersion(id: string): Promise<Versioned<StatusIncident> | null> {
    const i = this.incidents.get(id);
    return i ? { record: { ...i }, version: this.versionOf(id) } : null;
  }
  async createIncident(incident: StatusIncident): Promise<void> {
    this.incidents.set(incident.id, { ...incident });
    this.versions.set(incident.id, 1);
  }
  async updateIncident(
    id: string,
    expectedVersion: number,
    record: StatusIncident,
  ): Promise<StatusIncident> {
    if (!this.incidents.has(id) || this.versionOf(id) !== expectedVersion) {
      throw new OptimisticLockError(`incident ${id} version mismatch`);
    }
    this.incidents.set(id, { ...record, id });
    this.bump(id);
    return { ...record, id };
  }

  // Updates
  async listUpdates(incidentId?: string): Promise<IncidentUpdate[]> {
    let all = [...this.updates.values()];
    if (incidentId) all = all.filter((u) => u.incidentId === incidentId);
    return all.map((u) => ({ ...u }));
  }
  async addUpdate(update: IncidentUpdate): Promise<void> {
    this.updates.set(update.id, { ...update });
  }

  // Maintenances
  async listMaintenances(): Promise<Maintenance[]> {
    return [...this.maintenances.values()].map((m) => ({ ...m }));
  }
  async getMaintenance(id: string): Promise<Maintenance | null> {
    const m = this.maintenances.get(id);
    return m ? { ...m } : null;
  }
  async getMaintenanceWithVersion(id: string): Promise<Versioned<Maintenance> | null> {
    const m = this.maintenances.get(id);
    return m ? { record: { ...m }, version: this.versionOf(id) } : null;
  }
  async createMaintenance(maintenance: Maintenance): Promise<void> {
    this.maintenances.set(maintenance.id, { ...maintenance });
    this.versions.set(maintenance.id, 1);
  }
  async updateMaintenance(
    id: string,
    expectedVersion: number,
    record: Maintenance,
  ): Promise<Maintenance> {
    if (!this.maintenances.has(id) || this.versionOf(id) !== expectedVersion) {
      throw new OptimisticLockError(`maintenance ${id} version mismatch`);
    }
    this.maintenances.set(id, { ...record, id });
    this.bump(id);
    return { ...record, id };
  }

  // Subscribers
  async listSubscribers(): Promise<Subscriber[]> {
    return [...this.subscribers.values()].map((s) => ({ ...s }));
  }
  async upsertSubscriber(subscriber: Subscriber): Promise<Subscriber> {
    const existing = [...this.subscribers.values()].find(
      (s) =>
        s.channel === subscriber.channel &&
        s.target === subscriber.target &&
        (s.tenantId ?? "") === (subscriber.tenantId ?? ""),
    );
    if (existing) {
      const merged: Subscriber = { ...existing, componentIds: subscriber.componentIds };
      this.subscribers.set(existing.id, merged);
      return { ...merged };
    }
    this.subscribers.set(subscriber.id, { ...subscriber });
    return { ...subscriber };
  }
  async deleteSubscriber(id: string): Promise<boolean> {
    return this.subscribers.delete(id);
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Active-repository accessor — wired by index.ts at boot.
// ─────────────────────────────────────────────────────────────────────────

let activeRepository: StatusPageRepository | null = null;

export function setStatusRepo(repo: StatusPageRepository): StatusPageRepository {
  activeRepository = repo;
  return repo;
}

export function getStatusRepo(): StatusPageRepository {
  if (!activeRepository) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "status-page-svc: getStatusRepo() called before index.ts wired persistence. " +
          "Production must construct DrizzleStatusPageRepository over DATABASE_URL at boot — " +
          "the in-memory repository is forbidden because status-page state would not survive restart.",
      );
    }
    activeRepository = new InMemoryStatusPageRepository({ seeded: true });
  }
  return activeRepository;
}

/** Test/dev helper: swap in a fresh in-memory repository. */
export function resetStatusRepo(options: { seeded?: boolean } = {}): StatusPageRepository {
  activeRepository = new InMemoryStatusPageRepository({
    seeded: options.seeded ?? process.env.NODE_ENV !== "production",
  });
  return activeRepository;
}

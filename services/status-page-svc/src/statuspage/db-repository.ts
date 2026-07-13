/**
 * Postgres-backed StatusPageRepository over drizzle. One row per entity;
 * component/incident/maintenance updates are optimistic
 * (WHERE id = ? AND version = ?); component status flips driven by
 * incident/maintenance lifecycles are single conditional UPDATEs; and
 * subscriber upserts ride the unique (channel, target, tenant_key) index so
 * re-subscribing is idempotent across replicas.
 */
import { and, desc, eq, ne, sql } from "drizzle-orm";
import {
  statusComponents,
  statusIncidents,
  statusIncidentUpdates,
  statusMaintenances,
  statusSubscribers,
} from "@aivo/db";
import type {
  ComponentStatus,
  IncidentImpact,
  IncidentLifecycle,
  Maintenance,
  MaintenanceState,
  StatusComponent,
  StatusIncident,
  IncidentUpdate,
  Subscriber,
  SubscriberChannel,
} from "./types.js";
import {
  OptimisticLockError,
  type SetComponentStatusOptions,
  type StatusPageRepository,
  type Versioned,
} from "./repository.js";

/** Any drizzle Postgres database handle (postgres-js in production). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DrizzleDb = any;

type ComponentRow = typeof statusComponents.$inferSelect;
type IncidentRow = typeof statusIncidents.$inferSelect;
type UpdateRow = typeof statusIncidentUpdates.$inferSelect;
type MaintenanceRow = typeof statusMaintenances.$inferSelect;
type SubscriberRow = typeof statusSubscribers.$inferSelect;

function iso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function componentFromRow(row: ComponentRow): StatusComponent {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    group: row.group,
    status: row.status as ComponentStatus,
    dependsOn: (row.dependsOn ?? []) as string[],
    affectedTenants: (row.affectedTenants ?? []) as string[],
    order: row.order,
    updatedAt: iso(row.updatedAt)!,
  };
}

function incidentFromRow(row: IncidentRow): StatusIncident {
  return {
    id: row.id,
    title: row.title,
    lifecycle: row.lifecycle as IncidentLifecycle,
    impact: row.impact as IncidentImpact,
    affectedComponentIds: (row.affectedComponentIds ?? []) as string[],
    affectedTenants: (row.affectedTenants ?? []) as string[],
    postmortemUrl: row.postmortemUrl ?? null,
    createdBy: row.createdBy,
    autoCreated: row.autoCreated,
    createdAt: iso(row.createdAt)!,
    updatedAt: iso(row.updatedAt)!,
    resolvedAt: iso(row.resolvedAt),
  };
}

function updateFromRow(row: UpdateRow): IncidentUpdate {
  return {
    id: row.id,
    incidentId: row.incidentId,
    lifecycle: row.lifecycle as IncidentLifecycle,
    body: row.body,
    author: row.author,
    createdAt: iso(row.createdAt)!,
  };
}

function maintenanceFromRow(row: MaintenanceRow): Maintenance {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    componentIds: (row.componentIds ?? []) as string[],
    state: row.state as MaintenanceState,
    scheduledStart: iso(row.scheduledStart)!,
    scheduledEnd: iso(row.scheduledEnd)!,
    notifyLeadMinutes: row.notifyLeadMinutes,
    createdBy: row.createdBy,
    createdAt: iso(row.createdAt)!,
  };
}

function subscriberFromRow(row: SubscriberRow): Subscriber {
  return {
    id: row.id,
    channel: row.channel as SubscriberChannel,
    target: row.target,
    componentIds: (row.componentIds ?? []) as string[],
    tenantId: row.tenantId ?? null,
    createdAt: iso(row.createdAt)!,
  };
}

export class DrizzleStatusPageRepository implements StatusPageRepository {
  constructor(private readonly db: DrizzleDb) {}

  // ── Components ──────────────────────────────────────────────────────
  async listComponents(): Promise<StatusComponent[]> {
    const rows = await this.db.select().from(statusComponents);
    return rows.map(componentFromRow);
  }

  async getComponent(id: string): Promise<StatusComponent | null> {
    const [row] = await this.db
      .select()
      .from(statusComponents)
      .where(eq(statusComponents.id, id))
      .limit(1);
    return row ? componentFromRow(row) : null;
  }

  async getComponentWithVersion(id: string): Promise<Versioned<StatusComponent> | null> {
    const [row] = await this.db
      .select()
      .from(statusComponents)
      .where(eq(statusComponents.id, id))
      .limit(1);
    return row ? { record: componentFromRow(row), version: row.version } : null;
  }

  async createComponent(component: StatusComponent): Promise<void> {
    await this.db.insert(statusComponents).values({
      id: component.id,
      name: component.name,
      description: component.description,
      group: component.group,
      status: component.status,
      dependsOn: component.dependsOn,
      affectedTenants: component.affectedTenants,
      order: component.order,
      updatedAt: new Date(component.updatedAt),
      version: 1,
    });
  }

  async updateComponent(
    id: string,
    expectedVersion: number,
    record: StatusComponent,
  ): Promise<StatusComponent> {
    const rows = await this.db
      .update(statusComponents)
      .set({
        name: record.name,
        description: record.description,
        group: record.group,
        status: record.status,
        dependsOn: record.dependsOn,
        affectedTenants: record.affectedTenants,
        order: record.order,
        updatedAt: new Date(record.updatedAt),
        version: sql`${statusComponents.version} + 1`,
      })
      .where(and(eq(statusComponents.id, id), eq(statusComponents.version, expectedVersion)))
      .returning();
    if (!rows.length) {
      throw new OptimisticLockError(`component ${id} version mismatch`);
    }
    return componentFromRow(rows[0]);
  }

  async setComponentStatus(
    id: string,
    status: ComponentStatus,
    updatedAt: string,
    opts: SetComponentStatusOptions = {},
  ): Promise<void> {
    const conditions = [eq(statusComponents.id, id)];
    if (opts.onlyIfStatus) conditions.push(eq(statusComponents.status, opts.onlyIfStatus));
    if (opts.notIfStatus) conditions.push(ne(statusComponents.status, opts.notIfStatus));
    await this.db
      .update(statusComponents)
      .set({
        status,
        updatedAt: new Date(updatedAt),
        version: sql`${statusComponents.version} + 1`,
      })
      .where(and(...conditions));
  }

  async deleteComponent(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(statusComponents)
      .where(eq(statusComponents.id, id))
      .returning({ id: statusComponents.id });
    return rows.length > 0;
  }

  async countComponents(): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(statusComponents);
    return row?.count ?? 0;
  }

  // ── Incidents ───────────────────────────────────────────────────────
  async listIncidents(): Promise<StatusIncident[]> {
    const rows = await this.db
      .select()
      .from(statusIncidents)
      .orderBy(desc(statusIncidents.createdAt));
    return rows.map(incidentFromRow);
  }

  async getIncident(id: string): Promise<StatusIncident | null> {
    const [row] = await this.db
      .select()
      .from(statusIncidents)
      .where(eq(statusIncidents.id, id))
      .limit(1);
    return row ? incidentFromRow(row) : null;
  }

  async getIncidentWithVersion(id: string): Promise<Versioned<StatusIncident> | null> {
    const [row] = await this.db
      .select()
      .from(statusIncidents)
      .where(eq(statusIncidents.id, id))
      .limit(1);
    return row ? { record: incidentFromRow(row), version: row.version } : null;
  }

  async createIncident(incident: StatusIncident): Promise<void> {
    await this.db.insert(statusIncidents).values({
      id: incident.id,
      title: incident.title,
      lifecycle: incident.lifecycle,
      impact: incident.impact,
      affectedComponentIds: incident.affectedComponentIds,
      affectedTenants: incident.affectedTenants,
      postmortemUrl: incident.postmortemUrl,
      createdBy: incident.createdBy,
      autoCreated: incident.autoCreated,
      createdAt: new Date(incident.createdAt),
      updatedAt: new Date(incident.updatedAt),
      resolvedAt: incident.resolvedAt ? new Date(incident.resolvedAt) : null,
      version: 1,
    });
  }

  async updateIncident(
    id: string,
    expectedVersion: number,
    record: StatusIncident,
  ): Promise<StatusIncident> {
    const rows = await this.db
      .update(statusIncidents)
      .set({
        title: record.title,
        lifecycle: record.lifecycle,
        impact: record.impact,
        affectedComponentIds: record.affectedComponentIds,
        affectedTenants: record.affectedTenants,
        postmortemUrl: record.postmortemUrl,
        updatedAt: new Date(record.updatedAt),
        resolvedAt: record.resolvedAt ? new Date(record.resolvedAt) : null,
        version: sql`${statusIncidents.version} + 1`,
      })
      .where(and(eq(statusIncidents.id, id), eq(statusIncidents.version, expectedVersion)))
      .returning();
    if (!rows.length) {
      throw new OptimisticLockError(`incident ${id} version mismatch`);
    }
    return incidentFromRow(rows[0]);
  }

  // ── Incident updates ────────────────────────────────────────────────
  async listUpdates(incidentId?: string): Promise<IncidentUpdate[]> {
    const query = this.db.select().from(statusIncidentUpdates);
    const rows = incidentId
      ? await query.where(eq(statusIncidentUpdates.incidentId, incidentId))
      : await query;
    return rows.map(updateFromRow);
  }

  async addUpdate(update: IncidentUpdate): Promise<void> {
    await this.db.insert(statusIncidentUpdates).values({
      id: update.id,
      incidentId: update.incidentId,
      lifecycle: update.lifecycle,
      body: update.body,
      author: update.author,
      createdAt: new Date(update.createdAt),
    });
  }

  // ── Maintenances ────────────────────────────────────────────────────
  async listMaintenances(): Promise<Maintenance[]> {
    const rows = await this.db.select().from(statusMaintenances);
    return rows.map(maintenanceFromRow);
  }

  async getMaintenance(id: string): Promise<Maintenance | null> {
    const [row] = await this.db
      .select()
      .from(statusMaintenances)
      .where(eq(statusMaintenances.id, id))
      .limit(1);
    return row ? maintenanceFromRow(row) : null;
  }

  async getMaintenanceWithVersion(id: string): Promise<Versioned<Maintenance> | null> {
    const [row] = await this.db
      .select()
      .from(statusMaintenances)
      .where(eq(statusMaintenances.id, id))
      .limit(1);
    return row ? { record: maintenanceFromRow(row), version: row.version } : null;
  }

  async createMaintenance(maintenance: Maintenance): Promise<void> {
    await this.db.insert(statusMaintenances).values({
      id: maintenance.id,
      title: maintenance.title,
      description: maintenance.description,
      componentIds: maintenance.componentIds,
      state: maintenance.state,
      scheduledStart: new Date(maintenance.scheduledStart),
      scheduledEnd: new Date(maintenance.scheduledEnd),
      notifyLeadMinutes: maintenance.notifyLeadMinutes,
      createdBy: maintenance.createdBy,
      createdAt: new Date(maintenance.createdAt),
      version: 1,
    });
  }

  async updateMaintenance(
    id: string,
    expectedVersion: number,
    record: Maintenance,
  ): Promise<Maintenance> {
    const rows = await this.db
      .update(statusMaintenances)
      .set({
        title: record.title,
        description: record.description,
        componentIds: record.componentIds,
        state: record.state,
        scheduledStart: new Date(record.scheduledStart),
        scheduledEnd: new Date(record.scheduledEnd),
        notifyLeadMinutes: record.notifyLeadMinutes,
        version: sql`${statusMaintenances.version} + 1`,
      })
      .where(and(eq(statusMaintenances.id, id), eq(statusMaintenances.version, expectedVersion)))
      .returning();
    if (!rows.length) {
      throw new OptimisticLockError(`maintenance ${id} version mismatch`);
    }
    return maintenanceFromRow(rows[0]);
  }

  // ── Subscribers ─────────────────────────────────────────────────────
  async listSubscribers(): Promise<Subscriber[]> {
    const rows = await this.db.select().from(statusSubscribers);
    return rows.map(subscriberFromRow);
  }

  async upsertSubscriber(subscriber: Subscriber): Promise<Subscriber> {
    const rows = await this.db
      .insert(statusSubscribers)
      .values({
        id: subscriber.id,
        channel: subscriber.channel,
        target: subscriber.target,
        componentIds: subscriber.componentIds,
        tenantId: subscriber.tenantId,
        createdAt: new Date(subscriber.createdAt),
        tenantKey: subscriber.tenantId ?? "",
      })
      .onConflictDoUpdate({
        target: [statusSubscribers.channel, statusSubscribers.target, statusSubscribers.tenantKey],
        set: { componentIds: subscriber.componentIds },
      })
      .returning();
    return subscriberFromRow(rows[0]);
  }

  async deleteSubscriber(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(statusSubscribers)
      .where(eq(statusSubscribers.id, id))
      .returning({ id: statusSubscribers.id });
    return rows.length > 0;
  }
}

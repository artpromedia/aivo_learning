/**
 * Managed-device fleet (S6) — enrolled tablets, policy/OTA state, and remote actions.
 * Ports the device/MDM domain model from the legacy `aivo` device-* services (enrollment, policy,
 * staged OTA rings, remote lock/wipe, Jamf/AirWatch bridges). Tenant-scoped; remote actions audited.
 */
import { pgTable, text, integer, boolean, timestamp, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const devices = pgTable(
  "devices",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    serial: text("serial").notNull(),
    assignedTo: text("assigned_to").notNull().default("Unassigned"),
    status: text("status").notNull().default("compliant"), // compliant | offline | drift | locked | wiped
    otaRing: integer("ota_ring").notNull().default(2), // 0 canary · 1 early · 2 broad
    otaUpdated: boolean("ota_updated").notNull().default(false),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("device_tenant_idx").on(t.tenantId)],
);

/**
 * MDM command log (S6 — making remote actions a real push). Every lock/locate/wipe/OTA dispatch is
 * recorded and sent through the device's MDM bridge (Jamf/AirWatch); the bridge call is env-gated
 * behind a sandbox seam. Ported from the legacy mdm-bridge-svc.
 */
export const deviceCommands = pgTable(
  "device_commands",
  {
    id: pk(),
    tenantId: tenantCol(),
    deviceId: text("device_id").notNull(),
    serial: text("serial").notNull().default(""),
    command: text("command").notNull(), // lock | locate | wipe | push_ota
    bridge: text("bridge").notNull().default("jamf"), // jamf | airwatch
    status: text("status").notNull().default("queued"), // queued | sent | acknowledged | failed
    externalRef: text("external_ref").notNull().default(""),
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [index("device_command_idx").on(t.tenantId, t.deviceId)],
);

export type DeviceRow = typeof devices.$inferSelect;
export type DeviceCommandRow = typeof deviceCommands.$inferSelect;

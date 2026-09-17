/**
 * Interoperability & analytics egress (PROMPT 3).
 *
 * Rostering (OneRoster/Clever/ClassLink/Google Classroom), SSO (SAML/OIDC/SCIM),
 * LTI 1.3 + AGS write-back, and analytics egress (Caliper 1.2 / xAPI). Ports the legacy
 * integration-svc connector model + sync-health tables; adds the missing Caliper/xAPI emitters.
 */
import { pgTable, text, timestamp, integer, boolean, jsonb, real, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt } from "./_shared";

export const rosterConnections = pgTable(
  "roster_connections",
  {
    id: pk(),
    tenantId: tenantCol(),
    provider: text("provider").notNull(), // oneroster_rest | oneroster_csv | clever | classlink | google_classroom
    name: text("name").notNull(),
    mark: text("mark").notNull().default(""),
    brand: text("brand").notNull().default("#7C3AED"),
    detail: text("detail").notNull().default(""),
    connected: boolean("connected").notNull().default(false),
    /** Canonical integration-svc connection uuid (integration_connections.id)
     *  this mirror row proxies to — set on connect; null = never linked. */
    remoteConnectionId: text("remote_connection_id"),
    records: integer("records").notNull().default(0),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("roster_conn_tenant_idx").on(t.tenantId),
    // B02: one mirror row per (tenant, provider) — the DB guarantee behind
    // the idempotent first-connect (select-then-insert raced before).
    uniqueIndex("roster_conn_tenant_provider_uq").on(t.tenantId, t.provider),
  ],
);

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: pk(),
    tenantId: tenantCol(),
    connectionId: text("connection_id").notNull(),
    type: text("type").notNull().default("full"), // full | delta
    status: text("status").notNull().default("success"), // queued | running | success | failed
    added: integer("added").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    errors: integer("errors").notNull().default(0),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("sync_run_conn_idx").on(t.connectionId)],
);

export const ssoConnections = pgTable(
  "sso_connections",
  {
    id: pk(),
    tenantId: tenantCol(),
    kind: text("kind").notNull(), // saml | oidc | scim
    provider: text("provider").notNull(), // azure_ad | google | clever | classlink | okta
    status: text("status").notNull().default("available"), // active | available
    config: jsonb("config").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("sso_conn_tenant_idx").on(t.tenantId)],
);

/** LTI 1.3 platform registrations (write-back targets). */
export const ltiPlatforms = pgTable(
  "lti_platforms",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    issuer: text("issuer").notNull(),
    clientId: text("client_id").notNull(),
    deploymentId: text("deployment_id").notNull().default(""),
    jwksUrl: text("jwks_url").notNull().default(""),
    authUrl: text("auth_url").notNull().default(""),
    tokenUrl: text("token_url").notNull().default(""),
    statusKind: text("status_kind").notNull().default("available"), // active | available
    icon: text("icon").notNull().default("📚"),
    iconBg: text("icon_bg").notNull().default("#EEF2FF"),
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("lti_platform_tenant_idx").on(t.tenantId)],
);

/** AGS line items + last passed-back score (grade write-back). */
export const ltiLineItems = pgTable(
  "lti_line_items",
  {
    id: pk(),
    tenantId: tenantCol(),
    platformId: text("platform_id").notNull(),
    resourceLinkId: text("resource_link_id").notNull(),
    lineItemUrl: text("line_item_url").notNull(),
    label: text("label").notNull().default(""),
    scoreMaximum: real("score_maximum").notNull().default(100),
    lastScore: real("last_score"),
    lastUserId: text("last_user_id").notNull().default(""),
    lastPostedAt: timestamp("last_posted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("lti_lineitem_platform_idx").on(t.platformId)],
);

/** Caliper 1.2 / xAPI egress log (the analytics emitters write here off the event spine). */
export const analyticsEgress = pgTable(
  "analytics_egress",
  {
    id: pk(),
    tenantId: tenantCol(),
    format: text("format").notNull(), // caliper | xapi
    sourceEventId: text("source_event_id").notNull().default(""),
    envelope: jsonb("envelope").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("egress_tenant_idx").on(t.tenantId, t.format)],
);

/** Cohort/subgroup outcomes (IEP/EL/FRL/504) for the analytics tab. */
export const subgroupOutcomes = pgTable(
  "subgroup_outcomes",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull(),
    growth: text("growth").notNull().default(""),
    n: integer("n").notNull().default(0),
    pct: integer("pct").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("subgroup_tenant_idx").on(t.tenantId)],
);

export type RosterConnectionRow = typeof rosterConnections.$inferSelect;
export type LtiLineItemRow = typeof ltiLineItems.$inferSelect;

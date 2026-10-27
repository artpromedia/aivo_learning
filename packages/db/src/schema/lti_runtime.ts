import {
  pgTable,
  uuid,
  text,
  timestamp,
  doublePrecision,
  uniqueIndex,
  index,
  jsonb,
  boolean,
} from "drizzle-orm/pg-core";

/**
 * Sprint 12.7 — LTI 1.3 runtime tables. Migrated via 0045_lti_13_runtime.sql.
 * OIDC login nonces/state + NRPS context memberships added via the journaled
 * migration drizzle/0154_lti_login_nrps.sql.
 */

export const ltiPlatforms = pgTable(
  "lti_platforms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    issuer: text("issuer").notNull(),
    clientId: text("client_id").notNull(),
    jwksUrl: text("jwks_url").notNull(),
    authTokenUrl: text("auth_token_url").notNull(),
    authLoginUrl: text("auth_login_url").notNull(),
    label: text("label"),
    /** Extra https origins AGS line items may live on (migration 0340). */
    agsEndpoints: jsonb("ags_endpoints").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    issuerClient: uniqueIndex("lti_platforms_issuer_client_idx").on(t.issuer, t.clientId),
  }),
);

export const ltiDeployments = pgTable(
  "lti_deployments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    platformId: uuid("platform_id")
      .notNull()
      .references(() => ltiPlatforms.id, { onDelete: "cascade" }),
    deploymentId: text("deployment_id").notNull(),
    label: text("label"),
    /**
     * BX11: true when an admin registered this deployment (platform
     * registration API); false when a launch merely recorded it. Once a
     * platform has ANY registered deployment, launches must name one.
     */
    registered: boolean("registered").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    platformDeployment: uniqueIndex("lti_deployments_unique_idx").on(t.platformId, t.deploymentId),
  }),
);

export const ltiContexts = pgTable(
  "lti_contexts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deploymentId: uuid("deployment_id")
      .notNull()
      .references(() => ltiDeployments.id, { onDelete: "cascade" }),
    ltiContextId: text("lti_context_id").notNull(),
    label: text("label"),
    title: text("title"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    byDeployment: index("lti_contexts_by_deployment").on(t.deploymentId),
    deploymentContext: uniqueIndex("lti_contexts_unique_idx").on(t.deploymentId, t.ltiContextId),
  }),
);

export const ltiResourceLinks = pgTable(
  "lti_resource_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contextId: uuid("context_id")
      .notNull()
      .references(() => ltiContexts.id, { onDelete: "cascade" }),
    resourceLinkId: text("resource_link_id").notNull(),
    title: text("title"),
    targetLinkUri: text("target_link_uri"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    byContext: index("lti_resource_links_by_context").on(t.contextId),
    contextLink: uniqueIndex("lti_resource_links_unique_idx").on(t.contextId, t.resourceLinkId),
  }),
);

export const ltiAgsLineitems = pgTable(
  "lti_ags_lineitems",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    resourceLinkId: uuid("resource_link_id")
      .notNull()
      .references(() => ltiResourceLinks.id, { onDelete: "cascade" }),
    lineitemUrl: text("lineitem_url").notNull(),
    label: text("label"),
    scoreMaximum: doublePrecision("score_maximum").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    byResource: index("lti_ags_by_resource").on(t.resourceLinkId),
  }),
);

/**
 * Single-use OIDC login secrets (LTI 1.3 third-party-initiated login).
 * One row per nonce or state id minted by GET/POST /api/lti/login; the
 * launch leg consumes the row exactly once (consumed_at set atomically) and
 * rejects unknown / already-consumed / expired values. Expired rows are
 * pruned opportunistically on issue (TTL cleanup — see
 * services/integration-svc/src/lti/persistence.ts).
 */
export const ltiOidcNonces = pgTable(
  "lti_oidc_nonces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** "nonce" (id_token replay guard) or "state" (login-leg CSRF binding). */
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    /** Platform issuer the secret was minted for — bound at consume time. */
    issuer: text("issuer").notNull(),
    clientId: text("client_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    kindValue: uniqueIndex("lti_oidc_nonces_kind_value_idx").on(t.kind, t.value),
    byExpiry: index("lti_oidc_nonces_expires_idx").on(t.expiresAt),
  }),
);

/**
 * NRPS roster — users AIVO has seen launch into an LTI context. Upserted on
 * every validated launch (keyed on the platform `sub`), and served back to
 * the platform via GET /api/lti/nrps/contexts/:contextId/memberships.
 */
export const ltiContextMemberships = pgTable(
  "lti_context_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contextId: uuid("context_id")
      .notNull()
      .references(() => ltiContexts.id, { onDelete: "cascade" }),
    /** The platform's stable user id (`sub` claim of the launch id_token). */
    ltiUserId: text("lti_user_id").notNull(),
    email: text("email"),
    name: text("name"),
    /** LIS role URIs from the launch roles claim. */
    roles: jsonb("roles").notNull().default([]),
    /** The AIVO role the launch mapped to (TEACHER / LEARNER / ...). */
    aivoRole: text("aivo_role"),
    lastLaunchAt: timestamp("last_launch_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    contextUser: uniqueIndex("lti_context_memberships_unique_idx").on(t.contextId, t.ltiUserId),
    byContext: index("lti_context_memberships_by_context").on(t.contextId),
  }),
);

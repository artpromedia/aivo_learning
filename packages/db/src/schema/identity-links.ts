/**
 * Account linking (PR3-P1-06) — external identity-provider links.
 *
 * One row per (user, provider). The IdP's stable subject (`externalId`) is
 * unique per (provider, issuer) — that uniqueness IS the takeover guard: an
 * external identity can be linked to at most one AIVO account. No tokens are
 * stored here (the link flow verifies an ID token and keeps only a small
 * non-secret profile snapshot); the legacy users.googleId/appleId columns are
 * backfilled on link so the existing social-login flow keeps resolving.
 *
 * ADR 0022: provider "clerk" rows bind an AIVO user to a Clerk account. For
 * those rows `issuer` carries the verified Clerk issuer (Frontend API origin)
 * so a subject from one Clerk instance can never resolve against another
 * instance's link. Legacy google/microsoft/apple rows keep issuer = ''.
 */
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  boolean,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const identityLinks = pgTable(
  "identity_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    /** "google" | "microsoft" | "apple" | "clerk" (see identity-svc link-providers). */
    provider: varchar("provider", { length: 32 }).notNull(),
    /**
     * Verified token issuer that scopes `externalId`. Empty string for legacy
     * single-instance providers; the Clerk instance issuer URL for "clerk".
     */
    issuer: varchar("issuer", { length: 512 }).default("").notNull(),
    /** The IdP's stable subject ("sub"). Never null. */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    /** "active" | "unlinked" | "suspended" — non-active rows never authenticate. */
    status: varchar("status", { length: 16 }).default("active").notNull(),
    /** How the link came to exist: "login" | "signup" | "migration" | "invitation" | "manual". */
    migrationSource: varchar("migration_source", { length: 32 }),
    email: varchar("email", { length: 255 }),
    emailVerified: boolean("email_verified").default(false).notNull(),
    displayName: varchar("display_name", { length: 255 }),
    /** Small non-secret profile snapshot; NO tokens stored here. */
    metadata: jsonb("metadata").default({}),
    linkedAt: timestamp("linked_at").defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    // Takeover protection: one external identity ↔ at most one AIVO user.
    // Scoped by issuer so identically-named subjects from two provider
    // instances can never collide onto one row (ADR 0022).
    uniqueIndex("identity_links_provider_issuer_external_uq").on(
      t.provider,
      t.issuer,
      t.externalId,
    ),
    // A user links each provider at most once.
    uniqueIndex("identity_links_user_provider_uq").on(t.userId, t.provider),
    index("identity_links_user_idx").on(t.userId),
  ],
);

export type IdentityLink = typeof identityLinks.$inferSelect;

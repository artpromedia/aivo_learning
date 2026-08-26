/**
 * Web-local user language preferences.
 *
 * identity-svc owns `user_language_preferences` for the microservice topology. This table is
 * the SAME record for the in-app web backend, which runs against its own database. The two
 * are never both live for one deployment: `resolveUserLanguageRepository` picks exactly one
 * implementation from configuration, so a preference has one writer at a time. Without that
 * rule this would be a dual-write path, and a parent's Spanish would depend on which tier
 * answered their last request.
 *
 * Column shapes mirror `packages/db/src/schema/language-preferences.ts` deliberately, so the
 * two implementations of `UserLanguageRepository` read back the same record and a deployment
 * can migrate between topologies without a translation layer.
 */
import { boolean, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, tenantCol, updatedAt } from "./_shared";

export const webUserLanguagePreferences = pgTable(
  "web_user_language_preferences",
  {
    /** The session actor's id. */
    userId: text("user_id").primaryKey(),
    tenantId: tenantCol(),
    /** Required — a user always has chrome to read. Supported base code, e.g. "es". */
    uiLocale: text("ui_locale").notNull(),
    /** Null means "follow uiLocale", which is NOT the same as a copy of its current value. */
    notificationLocale: text("notification_locale"),
    preferredContentLocale: text("preferred_content_locale"),
    /** 'self' | 'cascade' | 'org_policy' | 'device_hint' | 'migration'. */
    source: text("source").notNull().default("self"),
    /**
     * Whether a human actually chose this. False for a row seeded from a browser hint, which
     * the resolver ranks below an organization default — the flag is what keeps a first-run
     * `Accept-Language` guess from outranking a school's policy forever.
     */
    explicit: boolean("explicit").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => ({
    tenantUser: uniqueIndex("web_user_language_preferences_tenant_user_idx").on(
      t.tenantId,
      t.userId,
    ),
  }),
);

export type WebUserLanguagePreference = typeof webUserLanguagePreferences.$inferSelect;

import { jsonb, pgTable, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

export const lessonOverviewExtensions = pgTable(
  "lesson_overview_extensions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonContentHash: varchar("lesson_content_hash", { length: 71 }).notNull(),
    deliveryLevel: varchar("delivery_level", { length: 2 }).notNull(),
    readingDemand: varchar("reading_demand", { length: 2 }),
    locale: varchar("locale", { length: 63 }).notNull(),
    status: text("status").notNull(),
    extension: jsonb("extension"),
    leaseToken: uuid("lease_token"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("lesson_overview_extension_cell_uq")
      .on(t.lessonContentHash, t.deliveryLevel, t.readingDemand, t.locale)
      .nullsNotDistinct(),
  ],
);

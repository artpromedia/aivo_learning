// A recovery contact is never an identity or an automatic account-link candidate.
import { check, index, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users.js";

export const adultRecoveryPhones = pgTable("adult_recovery_phones", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  encryptedNumber: text("encrypted_number"),
  lastFour: varchar("last_four", { length: 4 }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  challengeId: uuid("challenge_id"),
  pendingNumber: text("pending_number"),
  pendingSession: text("pending_session"),
  providerReference: text("provider_reference"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, (t) => [
  check("recovery_phone_verified_fields", sql`(${t.encryptedNumber} IS NULL) = (${t.verifiedAt} IS NULL) AND (${t.lastFour} IS NULL) = (${t.verifiedAt} IS NULL)`),
  index("adult_recovery_phones_expiry_idx").on(t.expiresAt).where(sql`${t.expiresAt} IS NOT NULL`),
]);

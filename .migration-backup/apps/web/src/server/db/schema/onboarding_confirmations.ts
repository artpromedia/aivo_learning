import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol } from "./_shared";

/**
 * The welcome screen's confirmations (0071), the web's local mirror of
 * identity-svc `user_onboarding_confirmations`. Each consent is its OWN
 * record: accepting the terms and making the guardian attestation are two
 * rows (kind `terms` and kind `guardian_attestation`), each pinned to the
 * document version the adult saw. Re-accepting the same version is
 * idempotent; a new version is a new row. Used only when identity-svc is not
 * configured (the dev and e2e topology); otherwise identity-svc owns them.
 */
export const userOnboardingConfirmations = pgTable(
  "user_onboarding_confirmations",
  {
    id: pk(),
    tenantId: tenantCol(),
    userId: text("user_id").notNull(),
    /** terms | guardian_attestation */
    kind: text("kind").notNull(),
    documentVersion: text("document_version").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("user_onboarding_confirmations_user_kind_version_uq").on(t.tenantId, t.userId, t.kind, t.documentVersion)],
);

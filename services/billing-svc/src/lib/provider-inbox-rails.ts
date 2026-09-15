/**
 * The three rails' inbox bindings (GL-F04).
 *
 * Kept separate from provider-inbox.ts so the semantics module has no
 * schema dependency and can be unit-tested against a fake table.
 */
import {
  appleNotificationEvents,
  googlePlayNotificationEvents,
  stripeWebhookEvents,
} from "@aivo/db";
import type { InboxTable } from "./provider-inbox.js";

export const STRIPE_INBOX: InboxTable = {
  table: stripeWebhookEvents,
  keyColumn: stripeWebhookEvents.id,
  rail: "stripe",
  columns: {
    status: stripeWebhookEvents.status,
    attempts: stripeWebhookEvents.attempts,
    leaseOwner: stripeWebhookEvents.leaseOwner,
    leaseExpiresAt: stripeWebhookEvents.leaseExpiresAt,
    nextAttemptAt: stripeWebhookEvents.nextAttemptAt,
    lastError: stripeWebhookEvents.lastError,
    processedAt: stripeWebhookEvents.processedAt,
    error: stripeWebhookEvents.error,
  },
};

export const APPLE_INBOX: InboxTable = {
  table: appleNotificationEvents,
  keyColumn: appleNotificationEvents.notificationUUID,
  rail: "apple",
  columns: {
    status: appleNotificationEvents.status,
    attempts: appleNotificationEvents.attempts,
    leaseOwner: appleNotificationEvents.leaseOwner,
    leaseExpiresAt: appleNotificationEvents.leaseExpiresAt,
    nextAttemptAt: appleNotificationEvents.nextAttemptAt,
    lastError: appleNotificationEvents.lastError,
    processedAt: appleNotificationEvents.processedAt,
    error: appleNotificationEvents.error,
  },
};

export const GOOGLE_INBOX: InboxTable = {
  table: googlePlayNotificationEvents,
  keyColumn: googlePlayNotificationEvents.messageId,
  rail: "google",
  columns: {
    status: googlePlayNotificationEvents.status,
    attempts: googlePlayNotificationEvents.attempts,
    leaseOwner: googlePlayNotificationEvents.leaseOwner,
    leaseExpiresAt: googlePlayNotificationEvents.leaseExpiresAt,
    nextAttemptAt: googlePlayNotificationEvents.nextAttemptAt,
    lastError: googlePlayNotificationEvents.lastError,
    processedAt: googlePlayNotificationEvents.processedAt,
    error: googlePlayNotificationEvents.error,
  },
};

export const ALL_INBOXES = [STRIPE_INBOX, APPLE_INBOX, GOOGLE_INBOX] as const;

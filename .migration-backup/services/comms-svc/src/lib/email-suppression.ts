/**
 * Email suppression list (email_suppressions, migration 0340). Written by the
 * provider event webhook (bounces, drops, spam complaints, provider
 * unsubscribes) and the public unsubscribe route; read by the delivery policy
 * before every provider call.
 */
import { sql } from "drizzle-orm";
import { normalizedAddressHash } from "./unsubscribe.js";
import { templateUnsubscribeCategory } from "./templates.js";

/** Bounce / complaint / invalid address: every template except AUTH_ESSENTIAL_TEMPLATES. */
export const SUPPRESS_ALL = "*";
/** Opted out of every non-transactional category. */
export const SUPPRESS_OPTIONAL = "optional:*";

/**
 * Mail the recipient asked for this minute (sign-in code, reset and
 * verification links, the backup-code security notice). A bounce or complaint
 * recorded earlier must not lock someone out of their own account.
 */
export const AUTH_ESSENTIAL_TEMPLATES: readonly string[] = [
  "verify_email",
  "password_reset",
  "mfa_code",
  "mfa_recovery_used",
];

export type SuppressionReason =
  | "bounce"
  | "dropped"
  | "spam_complaint"
  | "provider_unsubscribe"
  | "unsubscribe_link";

interface ExecuteCapableDb {
  execute: (q: ReturnType<typeof sql>) => Promise<unknown>;
}

function rowsOf<R>(result: unknown): R[] {
  if (Array.isArray(result)) return result as R[];
  return ((result as { rows?: R[] } | null)?.rows ?? []) as R[];
}

/** Insert or refresh one suppression. Idempotent; returns true when the row is new. */
export async function addSuppression(
  db: ExecuteCapableDb,
  input: { addressHash: string; category: string; reason: SuppressionReason; source: string },
): Promise<boolean> {
  const result = await db.execute(sql`
    INSERT INTO email_suppressions (address_hash, category, reason, source)
    VALUES (${input.addressHash}, ${input.category}, ${input.reason}, ${input.source})
    ON CONFLICT (address_hash, category)
      DO UPDATE SET reason = EXCLUDED.reason, source = EXCLUDED.source, updated_at = now()
    RETURNING (xmax = 0) AS inserted
  `);
  return rowsOf<{ inserted: boolean }>(result)[0]?.inserted === true;
}

/**
 * The suppression that blocks sending `templateId` to `address`, or null.
 * `templateId` is the row's template alias or tag (raw rows carry the
 * template name in tag).
 */
export async function findSuppression(
  db: ExecuteCapableDb,
  address: string,
  templateId: string | null | undefined,
): Promise<{ category: string; reason: string } | null> {
  if (!address) return null;
  if (templateId && AUTH_ESSENTIAL_TEMPLATES.includes(templateId)) return null;
  const category = templateUnsubscribeCategory(templateId);
  const categories = category ? [SUPPRESS_ALL, SUPPRESS_OPTIONAL, category] : [SUPPRESS_ALL];
  const result = await db.execute(sql`
    SELECT category, reason FROM email_suppressions
    WHERE address_hash = ${normalizedAddressHash(address)}
      AND category = ANY(${`{${categories.map((c) => `"${c}"`).join(",")}}`}::text[])
    ORDER BY created_at
    LIMIT 1
  `);
  return rowsOf<{ category: string; reason: string }>(result)[0] ?? null;
}

export interface ProviderSuppression {
  /** "all": SUPPRESS_ALL; "message_category": the category of the message the event is about. */
  scope: "all" | "optional" | "message_category";
  reason: SuppressionReason;
}

/**
 * Record the suppression a provider event implies. For a provider-level
 * unsubscribe the category comes from the outbox row the event names; an
 * event about a transactional (or unknown) message opts the recipient out of
 * all optional mail instead.
 */
export async function applyProviderSuppression(
  db: ExecuteCapableDb,
  event: { provider: string; messageId: string; recipient: string; suppression?: ProviderSuppression },
): Promise<boolean> {
  const s = event.suppression;
  if (!s || !event.recipient) return false;
  let category = s.scope === "all" ? SUPPRESS_ALL : SUPPRESS_OPTIONAL;
  if (s.scope === "message_category" && event.messageId) {
    const result = await db.execute(sql`
      SELECT template_alias, tag FROM email_outbox WHERE provider_message_id = ${event.messageId} LIMIT 1
    `);
    const row = rowsOf<{ template_alias: string | null; tag: string | null }>(result)[0];
    category = templateUnsubscribeCategory(row?.template_alias ?? row?.tag) ?? SUPPRESS_OPTIONAL;
  }
  return addSuppression(db, {
    addressHash: normalizedAddressHash(event.recipient),
    category,
    reason: s.reason,
    source: event.provider,
  });
}

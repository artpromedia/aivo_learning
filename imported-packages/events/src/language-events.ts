/**
 * Language-preference event payload contracts.
 *
 * NO service consumes these events today, and none is enqueued. comms-svc has no handler
 * for them and reads no language preference at send time. tutor-svc has no route or
 * handler for `learner.language_context.updated`. The identity and family outbox drains
 * dead-lettered every such row as undeliverable. So identity-svc
 * (routes/language-preferences.ts) and family-svc (routes/language-profile.ts) keep
 * an audit row (codes only) as the durable record of a language write and enqueue no
 * outbox row. A future consumer must wire a real delivery target (audience + targetPath +
 * a drain route) before a producer enqueues one of these again.
 *
 * ONE rule governs every payload here: **ids, scope names and BCP-47 base codes only.** No
 * learner name, no message body, no free text of any kind. A language event fans out widely
 * and lands in logs and analytics sinks that are not cleared for learner content, so the
 * payloads are deliberately built so that carrying such content is not possible rather than
 * merely discouraged.
 */

/** How a language write was initiated. Mirrors `PreferenceSource` in `@aivo/i18n-contract`. */
export type LanguageChangeSource = "self" | "cascade" | "org_policy" | "device_hint" | "migration";

/** One scope that changed, with the codes before and after. */
export interface LanguageScopeChange {
  /** One of LANGUAGE_SCOPES: interface | notification | content | instructional | … */
  scope: string;
  /** Base code, or null when the scope was cleared back to inherit. */
  from: string | null;
  to: string | null;
}

/** `user.language_preferences.updated` — the account's own three scopes. */
export interface UserLanguagePreferencesUpdated {
  userId: string;
  tenantId: string | null;
  changes: LanguageScopeChange[];
  source: LanguageChangeSource;
  /** Whether the resulting record represents a real human choice. */
  explicit: boolean;
  actorId: string;
  occurredAt: string;
}

/**
 * `learner.language_context.updated` — one learner's axes changed.
 *
 * Not enqueued today (no consumer: see the module header). If it is wired up, emit it once per
 * learner ACTUALLY changed, never once per cascade: a cascade that preserves two of three learners
 * emits one event, so a consumer counting events counts real changes.
 */
export interface LearnerLanguageContextUpdated {
  learnerId: string;
  tenantId: string | null;
  changes: LanguageScopeChange[];
  source: LanguageChangeSource;
  /** Set when the change came from a family cascade, so a consumer can correlate the batch. */
  batchId: string | null;
  /**
   * True when the write replaced a value the learner already carried — i.e. a guardian
   * explicitly overrode a per-learner choice. Consumers that care about "was a child's own
   * setting replaced" read this rather than diffing `changes`.
   */
  overrodeExistingChoice: boolean;
  actorId: string;
  actorRole: string;
  occurredAt: string;
}

/** `organization.language_policy.updated` — the tenant's default / allow list / fallback. */
export interface OrganizationLanguagePolicyUpdated {
  organizationId: string;
  defaultLocale: string;
  allowedLocales: string[];
  fallbackLocale: string;
  previous: {
    defaultLocale: string;
    allowedLocales: string[];
    fallbackLocale: string;
  } | null;
  actorId: string;
  actorRole: string;
  occurredAt: string;
}

/**
 * The user's own language preferences, with one writer per deployment.
 *
 * AIVO runs two topologies. In the microservice estate identity-svc owns
 * `user_language_preferences`; in the in-app web backend the same record lives in this app's
 * own database. Rather than writing to both — which is how a parent's Spanish comes to
 * depend on which tier answered their last request — `resolveUserLanguageRepository` picks
 * exactly ONE implementation from configuration and every caller goes through it.
 *
 * This mirrors the seam the repo already uses for learner PINs
 * (`src/lib/auth/learner-pin-remote.ts`): delegate to identity-svc when `IDENTITY_SVC_URL` is
 * configured, use the local store when it is not. There is no third path where both run.
 */
import { and, arrayContains, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, webUserLanguagePreferences } from "../../db/schema";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import {
  DEFAULT_LOCALE,
  normalizeToSupported,
  type LanguagePreferenceCapabilities,
  type LocaleErrorCode,
  type LocaleOption,
  type PreferenceSource,
  type SupportedLocale,
  type UserLanguagePreferencesRecord,
} from "@aivo/i18n-contract";
import type { OrganizationLanguagePolicyInput } from "@aivo/i18n-contract/resolver";

/** The patch a caller may apply. `null` clears a field back to "follow uiLocale". */
export interface UserLanguagePatch {
  uiLocale?: SupportedLocale;
  notificationLocale?: SupportedLocale | null;
  preferredContentLocale?: SupportedLocale | null;
  /** `device_hint` records that the value came from the browser, not from a choice. */
  source?: Extract<PreferenceSource, "self" | "device_hint">;
}

/** What a read returns: the stored record (or null), plus the org policy that shapes it. */
export interface UserLanguageState {
  record: UserLanguagePreferencesRecord | null;
  policy: OrganizationLanguagePolicyInput | null;
  /** The options a switcher may offer, when the source can enumerate them. */
  options: LocaleOption[] | null;
  /**
   * What the subject may do, computed from authoritative guardianship records by whichever
   * topology answered. `null` when the source cannot say — the BFF then serves the deny-all
   * default rather than inventing a permission.
   */
  capabilities: LanguagePreferenceCapabilities | null;
}

/**
 * A write that did not happen.
 *
 * Carries the same stable codes the services return so the BFF can pass one vocabulary
 * through to the client, which renders the sentence from its own catalog in the user's
 * language. Nothing here produces user-visible English.
 */
export class UserLanguageWriteError extends Error {
  constructor(
    public readonly code: LocaleErrorCode | "NETWORK" | "UNKNOWN",
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(code);
    this.name = "UserLanguageWriteError";
  }
}

export interface UserLanguageRepository {
  get(userId: string, tenantId: string): Promise<UserLanguageState>;
  set(userId: string, tenantId: string, patch: UserLanguagePatch): Promise<UserLanguageState>;
}

/* -------------------------------------------------------------------- local (web) */

function rowToRecord(row: {
  userId: string;
  uiLocale: string;
  notificationLocale: string | null;
  preferredContentLocale: string | null;
  source: string;
  explicit: boolean;
  updatedAt: Date | string;
}): UserLanguagePreferencesRecord {
  return {
    userId: row.userId,
    uiLocale: (normalizeToSupported(row.uiLocale) ?? DEFAULT_LOCALE) as SupportedLocale,
    notificationLocale: normalizeToSupported(row.notificationLocale),
    preferredContentLocale: normalizeToSupported(row.preferredContentLocale),
    source: row.source as PreferenceSource,
    explicit: row.explicit,
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/**
 * The in-app web backend's store.
 *
 * `options` is null rather than a fabricated list: this topology has no organization language
 * policy table, so it cannot say which locales a school has enabled. Returning every locale
 * as `enabledForOrg: true` would be an assertion nothing here can support, and the switcher
 * would show a row it cannot honour.
 */
export class LocalUserLanguageRepository implements UserLanguageRepository {
  constructor(private readonly db: Db) {}

  /**
   * May this user manage a family's learning language?
   *
   * Answered from the ONLY authoritative record this topology has: guardianship rows on
   * `learners.guardian_ids`, scoped to the tenant. This is the same predicate the cascade
   * write path applies (`WebLearnerLanguageRepository.listForFamily`), so the capability the
   * payload advertises and the write the endpoint accepts can never disagree. Role strings,
   * pathnames and shells are deliberately not consulted.
   */
  private async canManageFamilyLanguage(userId: string, tenantId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.tenantId, tenantId), arrayContains(learners.guardianIds, [userId])))
      .limit(1);
    return Boolean(row);
  }

  async get(userId: string, tenantId: string): Promise<UserLanguageState> {
    const [[row], canManage] = await Promise.all([
      this.db
        .select()
        .from(webUserLanguagePreferences)
        .where(
          and(
            eq(webUserLanguagePreferences.tenantId, tenantId),
            eq(webUserLanguagePreferences.userId, userId),
          ),
        ),
      this.canManageFamilyLanguage(userId, tenantId),
    ]);
    return {
      record: row ? rowToRecord(row) : null,
      policy: null,
      options: null,
      capabilities: { canManageFamilyLanguage: canManage },
    };
  }

  async set(
    userId: string,
    tenantId: string,
    patch: UserLanguagePatch,
  ): Promise<UserLanguageState> {
    const before = (await this.get(userId, tenantId)).record;
    const requestedSource = patch.source === "device_hint" ? "device_hint" : "self";

    // `explicit` only ratchets up: a device hint written after a real choice must not demote
    // that choice below the organization default.
    const explicit = requestedSource === "self" ? true : (before?.explicit ?? false);
    const source: PreferenceSource =
      requestedSource === "self" ? "self" : before?.explicit ? before.source : "device_hint";

    const next = {
      uiLocale: patch.uiLocale ?? before?.uiLocale ?? DEFAULT_LOCALE,
      notificationLocale:
        patch.notificationLocale !== undefined
          ? patch.notificationLocale
          : (before?.notificationLocale ?? null),
      preferredContentLocale:
        patch.preferredContentLocale !== undefined
          ? patch.preferredContentLocale
          : (before?.preferredContentLocale ?? null),
    };

    await this.db
      .insert(webUserLanguagePreferences)
      .values({ userId, tenantId, ...next, source, explicit, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: webUserLanguagePreferences.userId,
        set: { ...next, source, explicit, updatedAt: new Date() },
      });

    const after = await this.get(userId, tenantId);
    if (!after.record) {
      // Never report success for a write that left nothing behind — the client's optimistic
      // update has to be reverted, and it can only do that if this throws.
      throw new UserLanguageWriteError("UNKNOWN", 500);
    }
    return after;
  }
}

/* ---------------------------------------------------------------- identity-svc */

function internalKey(): string {
  const configured =
    process.env.INTERNAL_SERVICE_TOKEN?.trim() || process.env.INTERNAL_SERVICE_KEY?.trim();
  if (configured) return configured;
  const env = String(process.env.NODE_ENV ?? "");
  return env === "production" || env === "staging" ? "" : "aivo-internal-dev-key";
}

/**
 * Delegates to identity-svc's canonical endpoints.
 *
 * The caller's own bearer token is forwarded so identity-svc authorizes the SUBJECT rather
 * than trusting the BFF's assertion about who is asking — a service token alone would let a
 * bug in this tier write any account's language.
 */
export class IdentitySvcUserLanguageRepository implements UserLanguageRepository {
  constructor(
    private readonly baseUrl: string,
    private readonly bearerToken: string,
  ) {}

  private async call(init: RequestInit & { method: string; body?: string }) {
    const url = buildUpstreamUrl(this.baseUrl, ["api", "users", "me", "language-preferences"], "");
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.bearerToken}`,
          "x-internal-key": internalKey(),
          ...(init.headers ?? {}),
        },
        cache: "no-store",
      });
    } catch {
      // A transport failure is NOT a saved preference. Surfacing it as one is the
      // "silently swallowed write" this contract forbids.
      throw new UserLanguageWriteError("NETWORK", 503);
    }
    const body = await res.json().catch(() => ({}) as Record<string, unknown>);
    if (!res.ok) {
      const code = typeof body.code === "string" ? body.code : "UNKNOWN";
      throw new UserLanguageWriteError(code as LocaleErrorCode, res.status, body.details);
    }
    return body as {
      preferences: UserLanguagePreferencesRecord & { updatedAt: string | null };
      stored: boolean;
      organizationPolicy: OrganizationLanguagePolicyInput | null;
      options: LocaleOption[];
      capabilities?: LanguagePreferenceCapabilities;
    };
  }

  async get(): Promise<UserLanguageState> {
    const body = await this.call({ method: "GET" });
    return {
      record: body.stored ? (body.preferences as UserLanguagePreferencesRecord) : null,
      policy: body.organizationPolicy,
      options: body.options,
      // identity-svc computes this from its guardianship ledger. Absent (an older service
      // build) is `null`, which the BFF serves as deny-all — never as permission.
      capabilities: body.capabilities ?? null,
    };
  }

  async set(
    _userId: string,
    _tenantId: string,
    patch: UserLanguagePatch,
  ): Promise<UserLanguageState> {
    const body = await this.call({ method: "PATCH", body: JSON.stringify(patch) });
    return {
      record: body.preferences as UserLanguagePreferencesRecord,
      policy: body.organizationPolicy,
      options: body.options,
      capabilities: body.capabilities ?? null,
    };
  }
}

/**
 * Pick the ONE repository this deployment uses.
 *
 * Configuration decides, never the request: if identity-svc is configured it is the store of
 * record and the local table is untouched; if it is not, the local table is the only store
 * present. There is deliberately no "write both" branch — the invariant this whole seam
 * exists to protect is that a preference has exactly one writer.
 */
export function resolveUserLanguageRepository(
  db: Db,
  bearerToken: string | null,
): UserLanguageRepository {
  const base = serviceBaseUrl("identity");
  if (base && bearerToken) return new IdentitySvcUserLanguageRepository(base, bearerToken);
  return new LocalUserLanguageRepository(db);
}

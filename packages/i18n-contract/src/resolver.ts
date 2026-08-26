/**
 * `EffectiveLanguageResolver` — the ONE place the platform decides which language a given
 * surface renders in. Import from `@aivo/i18n-contract/resolver`.
 *
 * Why one class rather than a helper per app: before this, the web request pipeline, the
 * mobile provider, the tutor orchestrator and every notification enqueue each had their own
 * idea of precedence, and they disagreed in exactly the place a family notices — the parent's
 * chrome would follow a cookie while the tutor followed a stored profile and the email
 * followed neither. The precedence tables live below as data so a disagreement is a failing
 * test rather than a support ticket.
 *
 * The rule that shapes every table here: **an org default fills a gap, it never overwrites a
 * choice.** `explicit` on {@link UserLanguagePreferencesRecord} is what separates the two —
 * a locale seeded from a device hint or a migration is a gap, not a choice.
 *
 * Zero-dependency on purpose (React Native and lean Node services import it directly), and
 * pure: no clock, no I/O, no `Intl`. Callers hand it resolved state; it hands back a decision
 * plus the provenance needed to emit `locale.fallback.served`.
 */
import {
  DEFAULT_LOCALE,
  dirForLocale,
  negotiateAcceptLanguage,
  normalizeToSupported,
  ASSESSMENT_READY_READINESS,
  type Direction,
  type LanguageScope,
  type LearnerLanguageAxes,
  type LocaleReadiness,
  type OrganizationLanguagePolicy,
  type SupportedLocale,
  type UserLanguagePreferencesRecord,
} from "./index.js";

/** Which input supplied the winning value. Emit as a metric dimension. */
export type LanguageResolutionSource =
  /** A per-request override — a `/<locale>` URL, or an explicit `locale` on an export job. */
  | "explicit"
  /** The learner's own stored axis. */
  | "learnerOverride"
  /** The user's saved account preference. */
  | "userPreference"
  /** The guardian's family default. */
  | "familyDefault"
  /** The organization's `defaultLocale`, filling a gap. */
  | "orgDefault"
  /** The organization's `fallbackLocale`, after a policy constraint bit. */
  | "orgFallback"
  /** The locale cookie (web) or the stored device preference (mobile). */
  | "cookie"
  /** The device/OS language on first run (mobile). */
  | "deviceHint"
  /** Negotiated from `Accept-Language`. */
  | "acceptLanguage"
  /** Nothing resolved; English. */
  | "default";

/** Why a resolved locale is not the one the inputs asked for. */
export type LanguageConstraint =
  /** The organization does not allow the requested locale. */
  | "org_allowed_locales"
  /** The requested locale is not certified for a scored assessment. */
  | "assessment_certification";

export interface ResolvedLanguage {
  scope: LanguageScope;
  locale: SupportedLocale;
  direction: Direction;
  source: LanguageResolutionSource;
  /**
   * The locale the inputs asked for, before any policy constraint. Null when no input
   * resolved at all. Compare against `locale` to detect a silent downgrade.
   */
  requestedLocale: SupportedLocale | null;
  /**
   * True when the served locale is not the requested one — including "nothing was requested
   * and we served English". This is the `locale.fallback.served` tripwire: on a certified
   * non-English journey it must be false.
   */
  fallbackApplied: boolean;
  /** Set only when a policy narrowed the choice. */
  constrainedBy?: LanguageConstraint;
}

/** The organization policy fields the resolver reads. */
export type OrganizationLanguagePolicyInput = Pick<
  OrganizationLanguagePolicy,
  "defaultLocale" | "allowedLocales" | "fallbackLocale"
>;

/**
 * Everything the resolver may consult. Every field is optional — a marketing page resolves
 * from `acceptLanguage` alone, a tutor turn resolves from `learner` and `familyDefault`.
 * Supplying a field the scope does not read is harmless; the tables decide.
 */
export interface LanguageResolutionContext {
  /** A per-request override: the `/<locale>` URL segment, or an export job's `locale`. */
  explicit?: string | null;
  /** The authenticated user's saved preferences. */
  user?: Partial<UserLanguagePreferencesRecord> | null;
  /** The organization's policy. */
  org?: OrganizationLanguagePolicyInput | null;
  /** The learner whose instruction/assessment/curriculum is being resolved. */
  learner?: LearnerLanguageAxes | null;
  /** The guardian's family default — the value a cascade wrote. */
  familyDefault?: string | null;
  /** Locale cookie (web) or stored device preference (mobile). */
  cookie?: string | null;
  /** The device/OS language (mobile first run). */
  deviceHint?: string | null;
  /** Raw `Accept-Language` header. */
  acceptLanguage?: string | null;
  /** Per-locale readiness, for the assessment constraint. Absent = unknown = not certified. */
  readiness?: Partial<Record<SupportedLocale, LocaleReadiness>> | null;
}

/** One tier of a precedence table: a name and the raw value it contributes. */
type Tier = readonly [LanguageResolutionSource, string | null | undefined];

/**
 * Whether a stored user preference counts as a CHOICE for precedence purposes.
 *
 * A record seeded from `device_hint` or backfilled by `migration` has `explicit: false`; it
 * still supplies a value, but it sits BELOW the organization default rather than above it.
 * Without this, a migration that backfilled every account from a browser header would have
 * silently pinned every user above their school's policy.
 */
function userChoiceIsExplicit(user: LanguageResolutionContext["user"]): boolean {
  // Absent `explicit` (a partial record from an older client) is treated as a choice: the
  // conservative reading is that a stored value the caller bothered to send is a real one.
  return user?.explicit !== false;
}

export class EffectiveLanguageResolver {
  constructor(private readonly ctx: LanguageResolutionContext = {}) {}

  /** A resolver over the same context plus overrides — for a per-request `explicit`. */
  with(patch: LanguageResolutionContext): EffectiveLanguageResolver {
    return new EffectiveLanguageResolver({ ...this.ctx, ...patch });
  }

  /**
   * The chrome: menus, buttons, labels. The only scope a `/<locale>` URL may steer, and the
   * only one that reads the cookie and `Accept-Language` — those are device signals, and a
   * device signal must never reach an email or a lesson.
   */
  forUI(): ResolvedLanguage {
    return this.decide("interface", [
      ["explicit", this.ctx.explicit],
      ...this.userTiers("uiLocale"),
      ["cookie", this.ctx.cookie],
      ["deviceHint", this.ctx.deviceHint],
      ["acceptLanguage", this.acceptLanguage()],
    ]);
  }

  /**
   * Email, SMS, push and the weekly report.
   *
   * Reads the account only. A URL the user happened to be on, a cookie on one browser and an
   * `Accept-Language` header are all properties of a device — a message sent tomorrow from a
   * queue has no device. Callers must snapshot the result at enqueue time, not at send time.
   */
  forNotifications(): ResolvedLanguage {
    return this.decide("notification", this.userTiers("notificationLocale", "uiLocale"));
  }

  /**
   * Which translation of an artifact to show first — a lesson, a school message, a report.
   * A `/<locale>` URL steers this alongside the chrome, so a Spanish page is Spanish
   * throughout rather than Spanish chrome around an English body.
   */
  forContent(): ResolvedLanguage {
    return this.decide("content", [
      ["explicit", this.ctx.explicit],
      ...this.userTiers("preferredContentLocale", "uiLocale"),
      ["cookie", this.ctx.cookie],
    ]);
  }

  /**
   * The language all 14 tutors teach in.
   *
   * Deliberately blind to `explicit`, the cookie and `Accept-Language`: a parent reading the
   * dashboard in Spanish must not drag their English-instructed child's lesson into Spanish,
   * and opening a `/es/` link must not re-teach a lesson. This is the second hard rule in
   * `docs/i18n/language-contexts.md`, expressed as a precedence table.
   */
  forLearnerInstruction(): ResolvedLanguage {
    return this.decide("instructional", this.learnerTiers("instructionalLocale"));
  }

  /** Which localized edition of the course graph. Falls through to the instructional axis. */
  forCurriculum(): ResolvedLanguage {
    const { learner } = this.ctx;
    return this.decide("curriculum", [
      ["learnerOverride", learner?.curriculumLocale],
      ...this.learnerTiers("instructionalLocale"),
    ]);
  }

  /**
   * A scored assessment or benchmark.
   *
   * Resolves like curriculum, then applies a hard constraint: the locale must be
   * {@link ASSESSMENT_READY_READINESS}. A locale whose source changed after approval is NOT
   * certified for scoring even though it still reads as certified elsewhere — a learner must
   * not be measured against a translation nobody has reviewed. On constraint the org
   * fallback wins, then English, and `constrainedBy` says so out loud.
   */
  forAssessment(): ResolvedLanguage {
    const { learner, org } = this.ctx;
    const resolved = this.decide("assessment", [
      ["learnerOverride", learner?.assessmentLocale],
      ...this.learnerTiers("instructionalLocale"),
    ]);
    if (this.isAssessmentReady(resolved.locale)) return resolved;

    const fallback = normalizeToSupported(org?.fallbackLocale);
    const certifiedFallback =
      fallback && this.isAssessmentReady(fallback) ? fallback : DEFAULT_LOCALE;
    return {
      ...resolved,
      locale: certifiedFallback,
      direction: dirForLocale(certifiedFallback),
      source: certifiedFallback === fallback ? "orgFallback" : "default",
      fallbackApplied: true,
      constrainedBy: "assessment_certification",
    };
  }

  /**
   * Speech, AAC board labels and the read-aloud voice. A learner axis, but an accessibility
   * accommodation rather than an academic decision — so it inherits the family default like
   * the others and is never silently pinned to the curriculum's language.
   */
  forLearnerCommunication(): ResolvedLanguage {
    const { learner } = this.ctx;
    return this.decide("communication", [
      ["learnerOverride", learner?.communicationLocale],
      ...this.learnerTiers("instructionalLocale"),
    ]);
  }

  /**
   * A generated report, export or PDF. Requester-scoped and snapshotted onto the artifact:
   * the locale is decided when the job is created, so re-reading the artifact later cannot
   * silently re-render it in a language the requester has since switched away from.
   *
   * @param requestedLocale an explicit `locale` on the job contract, when the caller has one.
   */
  forReports(requestedLocale?: string | null): ResolvedLanguage {
    return this.decide("content", [
      ["explicit", requestedLocale ?? this.ctx.explicit],
      ...this.userTiers("preferredContentLocale", "notificationLocale", "uiLocale"),
    ]);
  }

  /** Resolve any scope by id — for generic call sites (audit rendering, admin tooling). */
  forScope(scope: LanguageScope, requestedLocale?: string | null): ResolvedLanguage {
    switch (scope) {
      case "interface":
        return this.forUI();
      case "notification":
        return this.forNotifications();
      case "content":
        return this.forReports(requestedLocale);
      case "instructional":
        return this.forLearnerInstruction();
      case "communication":
        return this.forLearnerCommunication();
      case "assessment":
        return this.forAssessment();
      case "curriculum":
        return this.forCurriculum();
    }
  }

  /* ------------------------------------------------------------------ internals */

  /**
   * The user's own tiers, placed relative to the organization default by whether the record
   * represents a real choice.
   *
   * `explicit: true` (the user picked it, or a guardian's cascade did) puts every stored
   * field ABOVE the org default — that is the governance rule "an org default fills a gap,
   * it never overwrites a choice". `explicit: false` (seeded from a device hint, or
   * backfilled by a migration) puts them BELOW it: a school's policy should win over a value
   * nobody actually chose, while still beating the raw device signal underneath.
   *
   * Fields are listed most-specific first, so `forNotifications()` reads
   * `notificationLocale` then falls through to `uiLocale` within the same tier band.
   */
  private userTiers(...fields: Array<keyof UserLanguagePreferencesRecord>): Tier[] {
    const { user, org } = this.ctx;
    const stored: Tier[] = fields.map((field) => [
      "userPreference",
      user?.[field] as string | null | undefined,
    ]);
    const orgTier: Tier = ["orgDefault", org?.defaultLocale];
    return userChoiceIsExplicit(user) ? [...stored, orgTier] : [orgTier, ...stored];
  }

  /** The tiers every learner axis shares below its own override. */
  private learnerTiers(field: keyof LearnerLanguageAxes): Tier[] {
    const { learner, org } = this.ctx;
    return [
      ["learnerOverride", learner?.[field]],
      ["familyDefault", this.ctx.familyDefault],
      ["orgDefault", org?.defaultLocale],
    ];
  }

  private acceptLanguage(): SupportedLocale | null {
    return negotiateAcceptLanguage(this.ctx.acceptLanguage);
  }

  private isAssessmentReady(locale: SupportedLocale): boolean {
    const readiness = this.ctx.readiness?.[locale];
    return readiness !== undefined && ASSESSMENT_READY_READINESS.has(readiness);
  }

  /**
   * Walk a precedence table, then apply the organization's allow list.
   *
   * The allow list is the one policy that outranks a user's own choice, and only in the
   * narrow sense of substitution: a school that has not enabled Korean cannot have its
   * console render in Korean because one administrator's account still stores it. The write
   * path refuses such a value outright (`LOCALE_NOT_ENABLED_FOR_ORG`); this is the read-path
   * safety net for a value stored before the policy changed.
   */
  private decide(scope: LanguageScope, tiers: readonly Tier[]): ResolvedLanguage {
    let requested: SupportedLocale | null = null;
    let source: LanguageResolutionSource = "default";

    for (const [tierSource, raw] of tiers) {
      const match = normalizeToSupported(raw);
      if (match) {
        requested = match;
        source = tierSource;
        break;
      }
    }

    const allowed = this.ctx.org?.allowedLocales;
    const restricted = Array.isArray(allowed) && allowed.length > 0;

    if (requested === null) {
      // Nothing resolved. English is still subject to the allow list — a school whose policy
      // omits English gets its own default rather than a language it never enabled.
      const fallback = restricted && !allowed.includes(DEFAULT_LOCALE)
        ? (normalizeToSupported(this.ctx.org?.fallbackLocale) ??
           normalizeToSupported(this.ctx.org?.defaultLocale) ??
           DEFAULT_LOCALE)
        : DEFAULT_LOCALE;
      return {
        scope,
        locale: fallback,
        direction: dirForLocale(fallback),
        source: fallback === DEFAULT_LOCALE ? "default" : "orgFallback",
        requestedLocale: null,
        fallbackApplied: true,
      };
    }

    if (restricted && !allowed.includes(requested)) {
      const fallback = normalizeToSupported(this.ctx.org?.fallbackLocale);
      const served =
        fallback && allowed.includes(fallback)
          ? fallback
          : (normalizeToSupported(this.ctx.org?.defaultLocale) ?? DEFAULT_LOCALE);
      return {
        scope,
        locale: served,
        direction: dirForLocale(served),
        source: served === fallback ? "orgFallback" : "orgDefault",
        requestedLocale: requested,
        fallbackApplied: true,
        constrainedBy: "org_allowed_locales",
      };
    }

    return {
      scope,
      locale: requested,
      direction: dirForLocale(requested),
      source,
      requestedLocale: requested,
      fallbackApplied: false,
    };
  }
}

/** Convenience for a one-shot resolution without holding a resolver. */
export function resolveEffectiveLanguage(
  scope: LanguageScope,
  ctx: LanguageResolutionContext,
  requestedLocale?: string | null,
): ResolvedLanguage {
  return new EffectiveLanguageResolver(ctx).forScope(scope, requestedLocale);
}

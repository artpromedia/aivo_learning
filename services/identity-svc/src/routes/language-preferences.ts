/**
 * Canonical user language preferences and organization language policy.
 *
 *   GET   /api/users/me/language-preferences
 *   PATCH /api/users/me/language-preferences
 *   GET   /api/organizations/:organizationId/language-policy
 *   PUT   /api/organizations/:organizationId/language-policy
 *
 * This is the write path that makes a language choice a property of the ACCOUNT. Before it,
 * the only durable record of "this parent reads Spanish" was a cookie on one browser, so
 * signing out lost it and a second device never learned it. `GET` returns both the stored
 * record and the RESOLVED effective locales, computed with the same
 * `EffectiveLanguageResolver` the web request pipeline and the mobile provider use — a client
 * that re-derived precedence for itself is how the three surfaces drifted apart in the first
 * place.
 *
 * Three rules hold on every handler below:
 *   1. No locale reaches the database without passing `@aivo/i18n-contract/schema`. Free text
 *      is refused, region tags are normalized to the supported base code, and an unsupported
 *      value is an error rather than a silent coercion to English.
 *   2. A failed write is a failed request. Nothing here returns 200 on a no-op, and nothing
 *      swallows a database error into a cheerful response body.
 *   3. Errors carry a STABLE CODE, never English prose as their only representation — the
 *      client renders the message from its own catalog, so a Spanish parent does not read an
 *      English sentence explaining why their Spanish did not save.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  enqueueAdaptiveEvent,
  learnerAccessGrants,
  learnerParents,
  learners,
  organizationLanguagePolicies,
  tenants,
  userLanguagePreferences,
  users,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { EVENTS, type LanguageScopeChange } from "@aivo/events";
import {
  DEFAULT_LOCALE,
  LOCALE_NATIVE_NAMES,
  LOCALE_ENGLISH_NAMES,
  SUPPORTED_LOCALES,
  USER_SCOPE_FIELD,
  dirForLocale,
  isLocalePublished,
  readinessByLocale,
  readinessForLocale,
  type LanguagePreferenceCapabilities,
  type LocaleErrorCode,
  type LocaleOption,
  type SupportedLocale,
  type UserLanguagePreferencesRecord,
} from "@aivo/i18n-contract";
import { EffectiveLanguageResolver } from "@aivo/i18n-contract/resolver";
import {
  organizationLanguagePolicyPatchSchema,
  userLanguagePreferencesPatchSchema,
} from "@aivo/i18n-contract/schema";

/* -------------------------------------------------------------------------- */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_REGEX.test(v);

/** Roles permitted to write an organization's language policy for their OWN tenant. */
const ORG_POLICY_WRITE_ROLES = new Set(["DISTRICT_ADMIN", "PLATFORM_ADMIN"]);

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ code: "UNAUTHENTICATED", error: "Missing authorization header" });
  }
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ code: "UNAUTHENTICATED", error: "Invalid token" });
  }
}

function clientIpOf(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

/**
 * Send a stable, machine-readable failure.
 *
 * `code` is the contract; `hint` is developer-facing English for a log or an API console and
 * is never what a user sees. The client owns the human sentence, in the user's own language.
 */
function fail(reply: any, status: number, code: LocaleErrorCode, hint: string, details?: unknown) {
  return reply.status(status).send({ code, hint, ...(details ? { details } : {}) });
}

/* -------------------------------------------------------------------------- reads */

interface PolicyRow {
  defaultLocale: SupportedLocale;
  allowedLocales: SupportedLocale[];
  fallbackLocale: SupportedLocale;
}

/**
 * The tenant's policy, or null when it has none.
 *
 * A tenant WITHOUT a policy row is not the same as a tenant that allows nothing: absent means
 * unconstrained, so the resolver sees no org tier at all rather than an empty allow list that
 * would deny every locale.
 */
async function loadOrgPolicy(db: any, tenantId: string | null | undefined): Promise<PolicyRow | null> {
  if (!isUuid(tenantId)) return null;
  const [row] = await db
    .select()
    .from(organizationLanguagePolicies)
    .where(eq(organizationLanguagePolicies.organizationId, tenantId))
    .limit(1);
  if (!row) return null;
  return {
    defaultLocale: row.defaultLocale as SupportedLocale,
    allowedLocales: (row.allowedLocales ?? []) as SupportedLocale[],
    fallbackLocale: row.fallbackLocale as SupportedLocale,
  };
}

async function loadPreferences(
  db: any,
  userId: string,
): Promise<UserLanguagePreferencesRecord | null> {
  const [row] = await db
    .select()
    .from(userLanguagePreferences)
    .where(eq(userLanguagePreferences.userId, userId))
    .limit(1);
  if (!row) return null;
  return {
    userId: row.userId,
    uiLocale: row.uiLocale as SupportedLocale,
    notificationLocale: (row.notificationLocale ?? null) as SupportedLocale | null,
    preferredContentLocale: (row.preferredContentLocale ?? null) as SupportedLocale | null,
    source: row.source,
    explicit: row.explicit,
    updatedAt: (row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt)).toISOString(),
  };
}

/** The switcher's rows: every supported locale, with readiness and whether the org allows it. */
function localeOptions(policy: PolicyRow | null, displayLocale: SupportedLocale): LocaleOption[] {
  const restricted = (policy?.allowedLocales?.length ?? 0) > 0;
  // `displayName` is localized to the reader; `nativeName` never is. Intl.DisplayNames gives
  // the reader's own word for a language ("Spanish" / "español" / "Espagnol"); the English
  // registry name is the fallback when the runtime has no data for the pair.
  let display: Intl.DisplayNames | null = null;
  try {
    display = new Intl.DisplayNames([displayLocale], { type: "language" });
  } catch {
    display = null;
  }
  return SUPPORTED_LOCALES.map((tag) => {
    const enabledForOrg = !restricted || policy!.allowedLocales.includes(tag);
    return {
      tag,
      nativeName: LOCALE_NATIVE_NAMES[tag],
      displayName: display?.of(tag) ?? LOCALE_ENGLISH_NAMES[tag],
      direction: dirForLocale(tag),
      readiness: readinessForLocale(tag),
      enabledForOrg,
      // The worded reason the row renders. Org policy outranks publication: "your school
      // hasn't enabled this" is the sentence the person can act on.
      disabledReason: !enabledForOrg ? "org" : isLocalePublished(tag) ? null : "released",
    };
  });
}

/**
 * May this user manage a family's learning language?
 *
 * Computed from the authoritative guardianship ledger — the same rows
 * `packages/db/learner-access` treats as guardianship: being a learner's primary parent
 * (`learners.parent_id`), holding an ACCEPTED/ACTIVE co-parent seat (`learner_parents`), or
 * holding an ACCEPTED `guardian` access grant. Role strings are deliberately not consulted:
 * a teacher who is also a parent gets `true`, a district admin who guards nobody gets
 * `false`, and the client can neither widen nor narrow this by lying about its shell.
 */
async function canManageFamilyLanguage(db: any, userId: string): Promise<boolean> {
  const [asPrimary] = await db
    .select({ id: learners.id })
    .from(learners)
    .where(eq(learners.parentId, userId))
    .limit(1);
  if (asPrimary) return true;

  const [asSeat] = await db
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.userId, userId),
        inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
      ),
    )
    .limit(1);
  if (asSeat) return true;

  const [asGrant] = await db
    .select({ id: learnerAccessGrants.id })
    .from(learnerAccessGrants)
    .where(
      and(
        eq(learnerAccessGrants.userId, userId),
        eq(learnerAccessGrants.relationship, "guardian"),
        eq(learnerAccessGrants.status, "ACCEPTED"),
      ),
    )
    .limit(1);
  return Boolean(asGrant);
}

/**
 * The full GET body: what is stored, what it resolves to, and what may be chosen.
 *
 * Returning the RESOLVED locales alongside the raw record is deliberate. A client that owns
 * only the raw record has to re-implement precedence to know what language to render, and
 * three clients re-implementing it is how the web, mobile and tutor paths came to disagree.
 */
function preferencesResponse(
  userId: string,
  stored: UserLanguagePreferencesRecord | null,
  policy: PolicyRow | null,
  capabilities: LanguagePreferenceCapabilities,
) {
  const resolver = new EffectiveLanguageResolver({
    user: stored ?? undefined,
    org: policy ?? undefined,
    readiness: readinessByLocale(),
  });
  const ui = resolver.forUI();
  const notification = resolver.forNotifications();
  const content = resolver.forContent();
  return {
    preferences: stored ?? {
      userId,
      // No row yet. The response still resolves — through the org default, then English — so a
      // first-time client renders correctly instead of guessing, and `stored: false` tells it
      // this is a gap an org default may fill rather than a choice.
      uiLocale: ui.locale,
      notificationLocale: null,
      preferredContentLocale: null,
      source: "device_hint" as const,
      explicit: false,
      updatedAt: null,
    },
    stored: stored !== null,
    effective: {
      uiLocale: ui.locale,
      notificationLocale: notification.locale,
      preferredContentLocale: content.locale,
      direction: ui.direction,
      /** Which tier supplied each value — emit as the `locale.fallback.served` dimension. */
      sources: { ui: ui.source, notification: notification.source, content: content.source },
      fallbackApplied: ui.fallbackApplied,
    },
    organizationPolicy: policy,
    options: localeOptions(policy, ui.locale),
    // Server-computed guardianship capability. The family cascade UI renders only when this
    // is true — and the cascade endpoints re-verify guardianship regardless, so hiding the
    // UI is a courtesy, not the enforcement.
    capabilities,
  };
}

/* -------------------------------------------------------------------------- routes */

export async function registerLanguagePreferenceRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/users/me/language-preferences",
    {
      schema: { tags: ["Language"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      if (!isUuid(user?.sub)) {
        return fail(reply, 400, "LANGUAGE_PREFERENCE_FORBIDDEN", "Subject is not a user id");
      }
      const [row] = await db
        .select({ tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, user.sub))
        .limit(1);
      if (!row) {
        return fail(reply, 404, "LANGUAGE_PREFERENCES_NOT_FOUND", "User not found");
      }
      const [stored, policy, canManage] = await Promise.all([
        loadPreferences(db, user.sub),
        loadOrgPolicy(db, row.tenantId),
        canManageFamilyLanguage(db, user.sub),
      ]);
      return preferencesResponse(user.sub, stored, policy, {
        canManageFamilyLanguage: canManage,
      });
    },
  );

  app.patch(
    "/api/users/me/language-preferences",
    {
      schema: {
        tags: ["Language"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            // Type and length only. `minLength` is deliberately ABSENT: a value Fastify
            // rejects never reaches the contract, so it comes back as FST_ERR_VALIDATION —
            // an English sentence with no stable code, which is precisely what a client
            // cannot localize. Locale semantics belong to @aivo/i18n-contract/schema below.
            uiLocale: { type: "string", maxLength: 32 },
            notificationLocale: { type: ["string", "null"], maxLength: 32 },
            preferredContentLocale: { type: ["string", "null"], maxLength: 32 },
            // Lets a client record that a value came from the device rather than from a
            // deliberate choice, so a first-run hint never outranks an organization policy.
            source: { type: "string", enum: ["self", "device_hint"] },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      if (!isUuid(user?.sub)) {
        return fail(reply, 400, "LANGUAGE_PREFERENCE_FORBIDDEN", "Subject is not a user id");
      }

      const body = req.body as Record<string, unknown>;
      const requestedSource = body.source === "device_hint" ? "device_hint" : "self";
      // Zod owns the locale semantics: normalization to a base code, null-means-follow, and
      // the refusal of an empty patch. The Fastify schema above is only a shape guard.
      const parsed = userLanguagePreferencesPatchSchema.safeParse({
        ...(body.uiLocale !== undefined ? { uiLocale: body.uiLocale } : {}),
        ...(body.notificationLocale !== undefined
          ? { notificationLocale: body.notificationLocale }
          : {}),
        ...(body.preferredContentLocale !== undefined
          ? { preferredContentLocale: body.preferredContentLocale }
          : {}),
      });
      if (!parsed.success) {
        return fail(reply, 400, "LOCALE_UNSUPPORTED", "Locale failed contract validation", {
          issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
        });
      }
      const patch = parsed.data;

      const [userRow] = await db
        .select({ tenantId: users.tenantId, role: users.role })
        .from(users)
        .where(eq(users.id, user.sub))
        .limit(1);
      if (!userRow) {
        return fail(reply, 404, "LANGUAGE_PREFERENCES_NOT_FOUND", "User not found");
      }

      const policy = await loadOrgPolicy(db, userRow.tenantId);
      // An organization allow list is a hard boundary on the WRITE, not a display filter.
      // Refusing here — rather than storing the value and substituting it on every read — is
      // what lets the client show "not available for your school yet" against the row the
      // person actually clicked.
      if (policy && policy.allowedLocales.length > 0) {
        for (const field of ["uiLocale", "notificationLocale", "preferredContentLocale"] as const) {
          const value = patch[field];
          if (value && !policy.allowedLocales.includes(value)) {
            return fail(
              reply,
              409,
              "LOCALE_NOT_ENABLED_FOR_ORG",
              `Locale ${value} is not enabled for this organization`,
              { locale: value, allowedLocales: policy.allowedLocales },
            );
          }
        }
      }

      const before = await loadPreferences(db, user.sub);
      const now = new Date();

      // A row that does not exist yet needs a uiLocale, and a PATCH that only sets the
      // notification language does not supply one. Seeding from the resolver keeps the two
      // fields consistent instead of inventing English.
      const seededUi =
        patch.uiLocale ??
        before?.uiLocale ??
        new EffectiveLanguageResolver({ org: policy ?? undefined }).forUI().locale;

      const next = {
        uiLocale: seededUi,
        notificationLocale:
          patch.notificationLocale !== undefined
            ? patch.notificationLocale
            : (before?.notificationLocale ?? null),
        preferredContentLocale:
          patch.preferredContentLocale !== undefined
            ? patch.preferredContentLocale
            : (before?.preferredContentLocale ?? null),
      };

      // `explicit` only ever ratchets UP. A user who chose Spanish and later has a device hint
      // written against their account keeps an explicit record: a hint must not be able to
      // demote a real choice below the organization default.
      const explicit = requestedSource === "self" ? true : (before?.explicit ?? false);
      const source = requestedSource === "self" ? "self" : (before?.explicit ? before.source : "device_hint");

      try {
        await db
          .insert(userLanguagePreferences)
          .values({
            userId: user.sub,
            tenantId: isUuid(userRow.tenantId) ? userRow.tenantId : null,
            ...next,
            source,
            explicit,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: userLanguagePreferences.userId,
            set: { ...next, source, explicit, updatedAt: now },
          });
      } catch (err) {
        // Never swallow a failed preference write. The client's optimistic update must be
        // reverted, and it can only do that if this request actually fails.
        req.log?.error({ err, userId: user.sub }, "language preference write failed");
        throw err;
      }

      const after = await loadPreferences(db, user.sub);
      if (!after) {
        throw new Error("language preference write did not persist");
      }

      const changes: LanguageScopeChange[] = (["interface", "notification", "content"] as const)
        .map((scope) => {
          const field = USER_SCOPE_FIELD[scope];
          return { scope, from: before?.[field] ?? null, to: after[field] ?? null };
        })
        .filter((c) => c.from !== c.to);

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: isUuid(userRow.tenantId) ? userRow.tenantId : null,
        userId: user.sub,
        eventType: "USER_LANGUAGE_PREFERENCES_UPDATED",
        resourceType: "user",
        resourceId: user.sub,
        // Locale codes and scope names only — an audit row must never carry learner text.
        details: { changes, source, explicit },
        ipAddress: clientIpOf(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      if (changes.length > 0) {
        await enqueueAdaptiveEvent(db, {
          tenantId: isUuid(userRow.tenantId) ? userRow.tenantId : null,
          eventType: EVENTS.USER_LANGUAGE_PREFERENCES_UPDATED,
          aggregateType: "user",
          aggregateId: user.sub,
          payload: {
            userId: user.sub,
            tenantId: isUuid(userRow.tenantId) ? userRow.tenantId : null,
            changes,
            source,
            explicit,
            actorId: user.sub,
            occurredAt: now.toISOString(),
          },
          sourceService: "identity-svc",
          // comms-svc re-resolves a recipient's notification locale when this lands; every
          // other consumer subscribes to the same subject.
          audience: "comms-svc",
          idempotencyKey: `user-language:${user.sub}:${now.toISOString()}`,
        });
      }

      return preferencesResponse(user.sub, after, policy, {
        canManageFamilyLanguage: await canManageFamilyLanguage(db, user.sub),
      });
    },
  );

  /* ---------------------------------------------------------------- org policy */

  app.get(
    "/api/organizations/:organizationId/language-policy",
    {
      schema: { tags: ["Language"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const { organizationId } = req.params as { organizationId: string };
      if (!isUuid(organizationId)) {
        return fail(reply, 400, "ORG_POLICY_INVALID", "organizationId must be a uuid");
      }
      // Any member of the tenant may READ the policy — it governs the languages offered in
      // their own switcher, so hiding it would leave the UI unable to explain a greyed row.
      // Only a platform admin may read another tenant's.
      if (user.role !== "PLATFORM_ADMIN" && user.tenantId !== organizationId) {
        return fail(reply, 403, "LANGUAGE_PREFERENCE_FORBIDDEN", "Out of tenant scope");
      }
      const policy = await loadOrgPolicy(db, organizationId);
      return { organizationId, policy, options: localeOptions(policy, DEFAULT_LOCALE) };
    },
  );

  app.put(
    "/api/organizations/:organizationId/language-policy",
    {
      schema: {
        tags: ["Language"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["defaultLocale", "allowedLocales", "fallbackLocale"],
          additionalProperties: false,
          properties: {
            // As above: shape only, so every failure answers with ORG_POLICY_INVALID rather
            // than a Fastify validation string the console cannot translate.
            defaultLocale: { type: "string", maxLength: 32 },
            allowedLocales: {
              type: "array",
              maxItems: 64,
              items: { type: "string", maxLength: 32 },
            },
            fallbackLocale: { type: "string", maxLength: 32 },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const { organizationId } = req.params as { organizationId: string };
      if (!isUuid(organizationId)) {
        return fail(reply, 400, "ORG_POLICY_INVALID", "organizationId must be a uuid");
      }
      if (!ORG_POLICY_WRITE_ROLES.has(user.role)) {
        return fail(reply, 403, "LANGUAGE_PREFERENCE_FORBIDDEN", "Role may not set language policy");
      }
      if (user.role !== "PLATFORM_ADMIN" && user.tenantId !== organizationId) {
        return fail(reply, 403, "LANGUAGE_PREFERENCE_FORBIDDEN", "Out of tenant scope");
      }

      const parsed = organizationLanguagePolicyPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        // Covers both an unsupported locale and the cross-field rules (default and fallback
        // must each be inside the allow list) the contract's schema enforces.
        return fail(reply, 400, "ORG_POLICY_INVALID", "Policy failed contract validation", {
          issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
        });
      }
      const policy = parsed.data;

      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, organizationId))
        .limit(1);
      if (!tenant) {
        return fail(reply, 404, "ORG_POLICY_INVALID", "Organization not found");
      }

      const before = await loadOrgPolicy(db, organizationId);
      const now = new Date();

      await db
        .insert(organizationLanguagePolicies)
        .values({
          organizationId,
          defaultLocale: policy.defaultLocale,
          allowedLocales: policy.allowedLocales,
          fallbackLocale: policy.fallbackLocale,
          updatedBy: isUuid(user.sub) ? user.sub : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: organizationLanguagePolicies.organizationId,
          set: {
            defaultLocale: policy.defaultLocale,
            allowedLocales: policy.allowedLocales,
            fallbackLocale: policy.fallbackLocale,
            updatedBy: isUuid(user.sub) ? user.sub : null,
            updatedAt: now,
          },
        });

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: organizationId,
        userId: isUuid(user.sub) ? user.sub : null,
        eventType: "ORGANIZATION_LANGUAGE_POLICY_UPDATED",
        resourceType: "organization",
        resourceId: organizationId,
        details: { before, after: policy, actorRole: user.role },
        ipAddress: clientIpOf(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      await enqueueAdaptiveEvent(db, {
        tenantId: organizationId,
        eventType: EVENTS.ORGANIZATION_LANGUAGE_POLICY_UPDATED,
        aggregateType: "organization",
        aggregateId: organizationId,
        payload: {
          organizationId,
          defaultLocale: policy.defaultLocale,
          allowedLocales: policy.allowedLocales,
          fallbackLocale: policy.fallbackLocale,
          previous: before,
          actorId: user.sub,
          actorRole: user.role,
          occurredAt: now.toISOString(),
        },
        sourceService: "identity-svc",
        audience: "comms-svc",
        idempotencyKey: `org-language-policy:${organizationId}:${now.toISOString()}`,
      });

      const saved = await loadOrgPolicy(db, organizationId);
      return { organizationId, policy: saved, options: localeOptions(saved, DEFAULT_LOCALE) };
    },
  );
}

/** Exported for the service's own tests and for the web BFF's shared response typing. */
export type LanguagePreferencesResponse = ReturnType<typeof preferencesResponse>;
export { localeOptions, loadOrgPolicy, loadPreferences };

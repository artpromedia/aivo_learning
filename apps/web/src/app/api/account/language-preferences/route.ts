/**
 * The account's own language preferences — the web BFF's edge of the canonical store.
 *
 *   GET   /api/account/language-preferences
 *   PATCH /api/account/language-preferences
 *
 * Every response carries both the STORED record and the RESOLVED effective locales, computed
 * with the shared `EffectiveLanguageResolver`. The client never re-derives precedence: three
 * surfaces each deciding for themselves is how the web chrome, the mobile app and the tutor
 * path came to disagree about what language a family had chosen.
 *
 * Failures answer with a STABLE CODE and no user-facing prose. The client looks the code up
 * in `language.error.*` and renders the sentence in the user's own language — a
 * server-authored English message would be the one untranslated string in an otherwise
 * Spanish screen, and it would appear at exactly the moment the user is trying to fix their
 * language.
 */
import { NextResponse } from "next/server";
import { guard, getActor } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { getSession } from "@/lib/auth/session";
import {
  resolveUserLanguageRepository,
  UserLanguageWriteError,
  type UserLanguagePatch,
} from "@/server/services/language/user-language-repository";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_ENGLISH_NAMES,
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
  dirForLocale,
  readinessByLocale,
  readinessForLocale,
  type LocaleOption,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { EffectiveLanguageResolver } from "@aivo/i18n-contract/resolver";
import { userLanguagePreferencesPatchSchema } from "@aivo/i18n-contract/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A stable-code failure. `hint` is for logs and API consoles, never for a user. */
function codeFail(code: string, status: number, hint: string, details?: unknown) {
  return NextResponse.json({ status: "error", code, hint, details }, { status });
}

/**
 * Every supported locale as a switcher row.
 *
 * Used when the store cannot enumerate options itself (the local topology has no organization
 * policy table). `enabledForOrg` is true there because nothing has said otherwise — which is
 * an absence of restriction, not a claim that a school approved the language.
 */
function fallbackOptions(displayLocale: SupportedLocale): LocaleOption[] {
  let display: Intl.DisplayNames | null = null;
  try {
    display = new Intl.DisplayNames([displayLocale], { type: "language" });
  } catch {
    display = null;
  }
  return SUPPORTED_LOCALES.map((tag) => ({
    tag,
    nativeName: LOCALE_NATIVE_NAMES[tag],
    displayName: display?.of(tag) ?? LOCALE_ENGLISH_NAMES[tag],
    direction: dirForLocale(tag),
    readiness: readinessForLocale(tag),
    enabledForOrg: true,
  }));
}

function body(state: Awaited<ReturnType<ReturnType<typeof resolveUserLanguageRepository>["get"]>>) {
  const resolver = new EffectiveLanguageResolver({
    user: state.record ?? undefined,
    org: state.policy ?? undefined,
    readiness: readinessByLocale(),
  });
  const ui = resolver.forUI();
  const notification = resolver.forNotifications();
  const content = resolver.forContent();
  return {
    stored: state.record !== null,
    preferences: state.record ?? {
      uiLocale: ui.locale,
      notificationLocale: null,
      preferredContentLocale: null,
      source: "device_hint" as const,
      explicit: false,
      updatedAt: null,
    },
    effective: {
      uiLocale: ui.locale,
      notificationLocale: notification.locale,
      preferredContentLocale: content.locale,
      direction: ui.direction,
      sources: { ui: ui.source, notification: notification.source, content: content.source },
      fallbackApplied: ui.fallbackApplied,
    },
    organizationPolicy: state.policy,
    options: state.options ?? fallbackOptions(ui.locale),
  };
}

async function repository() {
  const actor = await getActor();
  if (!actor) return null;
  const session = await getSession();
  const db = await getDb();
  return {
    actor,
    repo: resolveUserLanguageRepository(db, session?.accessToken ?? null),
  };
}

export async function GET() {
  return guard(async () => {
    const ctx = await repository();
    if (!ctx) return codeFail("UNAUTHENTICATED", 401, "No signed-in actor");
    try {
      const state = await ctx.repo.get(ctx.actor.id, ctx.actor.tenantId);
      return NextResponse.json({ status: "ok", data: body(state) });
    } catch (err) {
      if (err instanceof UserLanguageWriteError) {
        return codeFail(err.code, err.status, "language preference read failed", err.details);
      }
      throw err;
    }
  });
}

export async function PATCH(req: Request) {
  return guard(async () => {
    const ctx = await repository();
    if (!ctx) return codeFail("UNAUTHENTICATED", 401, "No signed-in actor");

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return codeFail("LOCALE_UNSUPPORTED", 400, "Body is not JSON");
    }
    const input = (raw ?? {}) as Record<string, unknown>;

    // The contract owns locale semantics: normalization to a base code, the null-means-follow
    // distinction, and the refusal of an empty patch. Validating here rather than trusting the
    // client is what keeps a free-text locale out of the column.
    const parsed = userLanguagePreferencesPatchSchema.safeParse({
      ...(input.uiLocale !== undefined ? { uiLocale: input.uiLocale } : {}),
      ...(input.notificationLocale !== undefined
        ? { notificationLocale: input.notificationLocale }
        : {}),
      ...(input.preferredContentLocale !== undefined
        ? { preferredContentLocale: input.preferredContentLocale }
        : {}),
    });
    if (!parsed.success) {
      return codeFail("LOCALE_UNSUPPORTED", 400, "Locale failed contract validation", {
        issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
      });
    }

    const patch: UserLanguagePatch = {
      ...parsed.data,
      source: input.source === "device_hint" ? "device_hint" : "self",
    };

    let state;
    try {
      state = await ctx.repo.set(ctx.actor.id, ctx.actor.tenantId, patch);
    } catch (err) {
      if (err instanceof UserLanguageWriteError) {
        // The write did not happen, so the response must not look like it did — the client
        // reverts its optimistic update on exactly this branch.
        return codeFail(err.code, err.status, "language preference write failed", err.details);
      }
      throw err;
    }

    // Hash-chained audit row for the durable preference change. Locale codes
    // only — no free text travels into the chain.
    await appendAudit(await getDb(), {
      tenantId: ctx.actor.tenantId,
      actorId: ctx.actor.id,
      action: "account_language_preferences_updated",
      resource: "account/language-preferences",
      details: { fields: Object.keys(parsed.data), source: patch.source },
    });

    const data = body(state);
    const res = NextResponse.json({ status: "ok", data });

    // The cookie is a CACHE of the account preference, refreshed after the authoritative
    // write succeeded — never the record itself, and never written ahead of it. Middleware
    // and the first server render read it before the session is resolved, which is the only
    // reason it still exists.
    res.cookies.set(LOCALE_COOKIE, data.effective.uiLocale ?? DEFAULT_LOCALE, {
      path: "/",
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: "lax",
    });
    return res;
  });
}

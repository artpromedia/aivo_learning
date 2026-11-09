import fs from "node:fs";
import path from "node:path";
import type { APIRequestContext, BrowserContext } from "@playwright/test";
import { authHeaders, type Role } from "./session";
import { e2eDbNamespace } from "./db-namespace";

/**
 * Account-language state ownership for E2E.
 *
 * The account language preference is a DURABLE row in the canonical store, not a browser
 * detail: `apps/web/src/i18n/request.ts` reads it on every server render and
 * `EffectiveLanguageResolver` ranks it ABOVE the `aivo_locale` cookie. So a test that
 * changes a locale changes that account for every later test that signs in as it — closing
 * the browser context restores nothing, and clearing the cookie restores nothing either.
 *
 * Three rules follow, and this module exists to make them cheap to obey:
 *
 *   1. **A test that MUTATES a locale owns its actor.** `LOCALE_MUTATION_TEACHER` is a
 *      dedicated identity for exactly that; the seeded roster actors stay read-only with
 *      respect to language.
 *   2. **A test that DEPENDS on a locale provisions it explicitly**, through the real
 *      account-language API, and asserts the effective value the server computed —
 *      `pinAccountLocale`. Assuming a locale is how teacher-parity came to assert English
 *      against Spanish pages.
 *   3. **Canonical state first, cache cookie second.** `applyLocaleCacheCookie` refuses to
 *      run before the authoritative record agrees, because a cookie that contradicts the
 *      record produces a page that is half-translated and a diagnosis that points at the
 *      wrong tier.
 *
 * Nothing here logs authentication material: `authHeaders` builds the signed cookie inside
 * the request call and the value never reaches a log line, a manifest field, or an error
 * message. Diagnostics carry actor ids and locale codes only.
 */

/**
 * The URL this harness's web server is reachable at, derived exactly as playwright.config.ts
 * derives it. `beforeAll` hooks cannot depend on the test-scoped `baseURL` fixture, and a
 * precondition that has to run BEFORE the first navigation belongs in `beforeAll`.
 */
export function harnessBaseURL(): string {
  return process.env.E2E_BASE_URL ?? `http://127.0.0.1:${Number(process.env.E2E_PORT ?? 3000)}`;
}

/** The cache cookie the middleware and the first server render read. NOT the record. */
export const LOCALE_COOKIE = "aivo_locale";

export interface LocaleActor {
  role: Role;
  /** Explicit — never defaulted from `SEEDED`, so an actor swap is always visible in the diff. */
  userId: string;
  /** Short label for evidence manifests. */
  label: string;
}

/**
 * The dedicated identity for authenticated locale-MUTATION journeys.
 *
 * Deliberately NOT a seeded roster user. `apps/web/src/app/teacher/layout.tsx` authorizes
 * from the signed session role alone (`requireRole(["teacher"])`), so the teacher shell,
 * its topbar and the language switcher all render for this actor with no seed rows at all —
 * the minimum provisioning the journey needs. It also guards nobody, so
 * `LocalUserLanguageRepository.canManageFamilyLanguage` (a guardianship query over
 * `learners.guardian_ids`) answers false exactly as it does for the seeded teacher: the
 * capability assertion that a teacher cannot manage family language is preserved, not
 * weakened.
 */
export const LOCALE_MUTATION_TEACHER: LocaleActor = {
  role: "teacher",
  userId: "e2e-language-teacher",
  label: "locale-mutation-teacher",
};

/** The teacher-parity identity. English-only; no locale-mutation test may write it. */
export const TEACHER_PARITY_TEACHER: LocaleActor = {
  role: "teacher",
  userId: "ppl-alvarez",
  label: "teacher-parity-teacher",
};

/** The shape `GET /api/account/language-preferences` reports, reduced to what tests assert. */
export interface AccountLanguageState {
  /** False when no row exists — the locales below are then a resolution, not a choice. */
  stored: boolean;
  uiLocale: string;
  notificationLocale: string | null;
  preferredContentLocale: string | null;
  source: string;
  explicit: boolean;
  updatedAt: string | null;
  effectiveUiLocale: string;
  effectiveSource: string;
}

const ENDPOINT = "/api/account/language-preferences";

/** A redacted one-line description of an actor's language state, safe for CI logs. */
export function describeLocaleState(actor: LocaleActor, state: AccountLanguageState): string {
  return JSON.stringify({
    actor: actor.userId,
    namespace: e2eDbNamespace(),
    stored: state.stored,
    uiLocale: state.uiLocale,
    effectiveUiLocale: state.effectiveUiLocale,
    source: state.source,
    effectiveSource: state.effectiveSource,
    explicit: state.explicit,
    updatedAt: state.updatedAt,
  });
}

function toState(data: Record<string, any>): AccountLanguageState {
  const prefs = data.preferences ?? {};
  const effective = data.effective ?? {};
  return {
    stored: Boolean(data.stored),
    uiLocale: String(prefs.uiLocale ?? ""),
    notificationLocale: prefs.notificationLocale ?? null,
    preferredContentLocale: prefs.preferredContentLocale ?? null,
    source: String(prefs.source ?? ""),
    explicit: Boolean(prefs.explicit),
    updatedAt: prefs.updatedAt ?? null,
    effectiveUiLocale: String(effective.uiLocale ?? ""),
    effectiveSource: String(effective.sources?.ui ?? ""),
  };
}

/** Read the actor's canonical record. Throws with a redacted diagnostic on a non-200. */
export async function readAccountLanguage(
  api: APIRequestContext,
  actor: LocaleActor,
): Promise<AccountLanguageState> {
  const res = await api.get(ENDPOINT, { headers: authHeaders(actor.role, actor.userId) });
  if (res.status() !== 200) {
    throw new Error(
      `account-language read failed for ${actor.userId}: HTTP ${res.status()} ` +
        `(namespace ${e2eDbNamespace()})`,
    );
  }
  const body = (await res.json()) as { status?: string; data?: Record<string, any> };
  if (body.status !== "ok" || !body.data) {
    throw new Error(`account-language read returned no data for ${actor.userId}`);
  }
  return toState(body.data);
}

/**
 * Write a locale through the REAL account-language contract and verify what the server
 * resolved. The response body is the authority — this never re-derives precedence, and it
 * never reports success from a 200 alone.
 */
export async function provisionAccountLocale(
  api: APIRequestContext,
  actor: LocaleActor,
  uiLocale: string,
  opts: { source?: "self" | "device_hint" } = {},
): Promise<AccountLanguageState> {
  const res = await api.patch(ENDPOINT, {
    headers: { ...authHeaders(actor.role, actor.userId), "content-type": "application/json" },
    data: { uiLocale, source: opts.source ?? "self" },
  });
  if (res.status() !== 200) {
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    throw new Error(
      `account-language write failed for ${actor.userId} → ${uiLocale}: ` +
        `HTTP ${res.status()} code=${body.code ?? "unknown"} (namespace ${e2eDbNamespace()})`,
    );
  }
  const state = toState(((await res.json()) as { data: Record<string, any> }).data);
  if (state.effectiveUiLocale !== uiLocale) {
    throw new Error(
      `account-language write did not take effect: requested ${uiLocale}, server resolved ` +
        `${state.effectiveUiLocale} — ${describeLocaleState(actor, state)}`,
    );
  }
  return state;
}

/**
 * Establish `uiLocale` for `actor` and PROVE it, then record the evidence row.
 *
 * This is the precondition helper: a suite that asserts one language calls it before its
 * first navigation instead of hoping the database is in the state it was seeded in.
 */
export async function pinAccountLocale(
  api: APIRequestContext,
  actor: LocaleActor,
  uiLocale: string,
  invocation: string,
): Promise<AccountLanguageState> {
  const before = await readAccountLanguage(api, actor);
  const after =
    before.stored && before.effectiveUiLocale === uiLocale
      ? before
      : await provisionAccountLocale(api, actor, uiLocale);
  if (after.effectiveUiLocale !== uiLocale) {
    throw new Error(
      `locale precondition not met for ${actor.userId}: expected ${uiLocale}, ` +
        `effective ${after.effectiveUiLocale} — ${describeLocaleState(actor, after)}`,
    );
  }
  recordLocaleEvidence({
    invocation,
    actorId: actor.userId,
    expectedLocale: uiLocale,
    effectiveLocale: after.effectiveUiLocale,
    localeSource: after.effectiveSource,
    stored: after.stored,
  });
  return after;
}

/**
 * Add the `aivo_locale` CACHE cookie — only after the canonical record already agrees.
 *
 * Refusing the contradictory case is the point. A cookie that disagrees with the record
 * makes the middleware and the first paint say one language while every server render says
 * another, and the resulting bug report blames the component that rendered last.
 */
export async function applyLocaleCacheCookie(
  context: BrowserContext,
  baseURL: string,
  uiLocale: string,
  canonical: AccountLanguageState,
  actor: LocaleActor,
): Promise<void> {
  if (canonical.effectiveUiLocale !== uiLocale) {
    throw new Error(
      `refusing to write a locale cache cookie that contradicts canonical state: ` +
        `cookie would say ${uiLocale} — ${describeLocaleState(actor, canonical)}`,
    );
  }
  await context.addCookies([{ name: LOCALE_COOKIE, value: uiLocale, url: baseURL, sameSite: "Lax" }]);
}

/**
 * Run `fn` with `actor` set to `uiLocale`, then put the record back the way it was.
 *
 * The scoped write MIRRORS the original record's explicitness instead of always writing
 * `self`: in `LocalUserLanguageRepository.set` the `explicit` flag only ever ratchets UP, and
 * the canonical API has no delete path, so one explicit scoped write against a non-explicit
 * (or absent) record would leave `explicit: true` behind forever — a restore in name only.
 * With the mirrored source, both the locale AND the explicit/source shape round-trip; the
 * post-restore read below is asserted by the regression
 * (tests/ui/locale-actor-isolation.ui.spec.ts). Reaching around the API into the database
 * could fake a deeper restore, and is exactly the shortcut this module exists to avoid.
 */
export async function withAccountLocale<T>(
  api: APIRequestContext,
  actor: LocaleActor,
  uiLocale: string,
  fn: (state: AccountLanguageState) => Promise<T>,
): Promise<T> {
  const before = await readAccountLanguage(api, actor);
  const scopedSource = before.stored && before.explicit ? "self" : "device_hint";
  const provisioned = await provisionAccountLocale(api, actor, uiLocale, { source: scopedSource });
  try {
    return await fn(provisioned);
  } finally {
    await provisionAccountLocale(api, actor, before.uiLocale, { source: scopedSource });
  }
}

/* ------------------------------------------------------------------ evidence */

export interface LocaleEvidenceRow {
  /** Stable identifier for this Playwright invocation (the CI step, or a local label). */
  invocation: string;
  actorId: string;
  expectedLocale: string;
  effectiveLocale: string;
  localeSource: string;
  stored: boolean;
}

/**
 * Where the redacted state manifest for this invocation is written.
 *
 * One file per namespace so parallel invocations never interleave writes into one file,
 * and so the artifact makes the namespace visible in the FILENAME as well as in every row.
 */
export function localeEvidencePath(): string {
  const dir = process.env.E2E_STATE_MANIFEST_DIR?.trim() || path.join(__dirname, "..", "state-manifest");
  return path.join(dir, `locale-state-${e2eDbNamespace()}.jsonl`);
}

/**
 * Append one redacted row.
 *
 * The allow-list below is the redaction: run/commit identifiers, the namespace, an actor
 * ID, and locale codes. No cookie, token, PIN, email or password field exists on this type,
 * so none can be serialized by a later edit that forgets to think about it.
 */
export function recordLocaleEvidence(row: LocaleEvidenceRow): void {
  const entry = {
    runId: process.env.GITHUB_RUN_ID ?? "local",
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? "local",
    sha: process.env.GITHUB_SHA ?? "local",
    namespace: e2eDbNamespace(),
    invocation: row.invocation,
    actorId: row.actorId,
    expectedLocale: row.expectedLocale,
    effectiveLocale: row.effectiveLocale,
    localeSource: row.localeSource,
    stored: row.stored,
    recordedAt: new Date().toISOString(),
  };
  const file = localeEvidencePath();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`, "utf8");
  } catch {
    // Evidence is additive: a manifest that cannot be written must not fail a product test.
    // The CI step that consumes the manifest checks for its presence separately.
  }
}

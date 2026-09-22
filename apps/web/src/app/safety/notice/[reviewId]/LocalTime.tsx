"use client";

import * as React from "react";

/**
 * A server timestamp on the safety notice, shown in the READER's time zone
 * without a hydration mismatch (D01 §4, verify-2 F-1/F-4).
 *
 * The notice is a force-dynamic server page: it is rendered on the server
 * (UTC in production) and hydrated in the guardian's browser (their zone).
 * Formatting an instant with `Intl.DateTimeFormat(locale)` and no explicit
 * zone therefore yields two different strings for the same
 * `acknowledged_at` / review `created_at`, and React reports
 * "Hydration failed because the server rendered text didn't match the
 * client" on the one state the handoff calls "done".
 *
 * Rule: the server (and the hydrating client pass) render the instant in UTC
 * with the zone NAMED, so the no-JS / pre-hydration text is honest and can
 * never be misread as local time; once the component is running in the
 * browser it re-renders in the reader's own zone in the page's usual
 * `dateStyle: medium / timeStyle: short` form (a person's own wall clock
 * carries no zone suffix, as everywhere else in the app).
 * `useSyncExternalStore` with a server snapshot of `false` is React's
 * supported way to make the hydrating render match the server and then
 * update — no mismatch, no `suppressHydrationWarning`. The machine-readable
 * instant is always on `<time dateTime>`.
 */
const NOTICE_TIME_STYLE: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

/** The instant in the reader's (runtime) zone, in the notice's usual form. */
export function formatNoticeTime(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, NOTICE_TIME_STYLE).format(at);
  } catch {
    return at.toISOString();
  }
}

/** The instant in UTC with the zone named (localized "UTC" label), for the server-rendered text. */
export function formatNoticeTimeUtc(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  try {
    const text = new Intl.DateTimeFormat(locale, { ...NOTICE_TIME_STYLE, timeZone: "UTC" }).format(at);
    const zone =
      new Intl.DateTimeFormat(locale, { timeZone: "UTC", timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ??
      "UTC";
    return `${text} ${zone}`;
  } catch {
    return at.toISOString();
  }
}

const subscribeNever = () => () => {};
/** False on the server and during the hydrating client pass; true once the browser owns the tree. */
function useHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

export function LocalTime({ iso, locale, testId }: { iso: string; locale: string; testId?: string }) {
  const hydrated = useHydrated();
  const at = new Date(iso);
  const valid = !Number.isNaN(at.getTime());
  return (
    <time
      dateTime={valid ? at.toISOString() : iso}
      data-testid={testId}
      // Which zone the visible text is in: "utc" until the browser has taken over.
      data-zone={hydrated ? "local" : "utc"}
    >
      {hydrated ? formatNoticeTime(iso, locale) : formatNoticeTimeUtc(iso, locale)}
    </time>
  );
}

/**
 * Render a catalog sentence whose `{when}` slot is a `<LocalTime>`: the string
 * is fetched with the literal `{when}` left in place (an ICU plain argument
 * passes it through) and split around it, so the sentence order of every
 * locale is kept and no time is formatted into the SSR text.
 */
export function SentenceWithTime({ template, iso, locale, testId }: { template: string; iso: string; locale: string; testId?: string }) {
  const [before, ...rest] = template.split("{when}");
  const after = rest.join("{when}");
  return (
    <>
      {before}
      <LocalTime iso={iso} locale={locale} testId={testId} />
      {after}
    </>
  );
}

"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "next/navigation";
import { Check, Lock } from "lucide-react";
import {
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_NATIVE_NAMES,
  isSupportedLocale,
} from "@aivo/i18n-contract";
import { localePath, stripLocalePrefix, LOCALE_COOKIE } from "@/i18n/config";
import {
  useLocalePreferences,
  useLocaleErrorMessage,
  applyDocumentLocale,
} from "@/hooks/useLocalePreferences";
import { LocaleStatusChip, chipVariantForDisabledReason } from "@/components/i18n/LocaleStatusChip";

/**
 * "My language": the learner-facing interface-language section.
 *
 * It lives in My Learning Setup (design handoff D4, /learner/setup). It moved there with
 * the learner when the adult-style profile form was retired from the learner surface; its
 * contract is unchanged, which is the point. Interface language is the one account-shaped
 * thing on that page a learner legitimately owns.
 *
 * Age-appropriate by subtraction: big tap rows (>=56px), native names only (no exonym line,
 * no search field), one sentence of state. Scope is the INTERFACE language alone: a learner
 * correcting their menus never changes the language they are taught in (instructional
 * language is a guardian/staff decision on a different surface), and no family-cascade
 * action exists here regardless of who is signed in.
 *
 * Lock states come from data, never from the shell:
 *   • an organization policy that allows exactly one locale locks the whole section, with
 *     the worded `learnerPicker.schoolLocked` banner;
 *   • an option the organization has not enabled renders disabled with its worded chip;
 *   • a preference written by a guardian's cascade is described (`learnerPicker.locked`) so
 *     the learner knows who chose it, and the server enforces whatever the learner may not
 *     change, answering with a stable code this section renders in their language.
 */
export function LearnerLanguageSection() {
  const t = useTranslations("language");
  const active = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const prefs = useLocalePreferences();
  const errorMessage = useLocaleErrorMessage();
  const [failedTag, setFailedTag] = React.useState<string | null>(null);
  // Named region: on the setup surface this sits beside four other landmarks,
  // and an unnamed <section> is not one.
  const headingId = React.useId();

  const currentName = isSupportedLocale(active) ? LOCALE_NATIVE_NAMES[active] : active;

  const policy = prefs.data?.organizationPolicy ?? null;
  const schoolLocked = (policy?.allowedLocales?.length ?? 0) === 1;
  const guardianSet = prefs.data?.preferences.source === "cascade";

  async function choose(tag: string) {
    setFailedTag(null);
    if (!isSupportedLocale(tag) || tag === active) return;
    if (prefs.data) {
      const ok = await prefs.save("uiLocale", tag);
      if (!ok) {
        setFailedTag(tag);
        return;
      }
    } else {
      applyDocumentLocale(tag);
    }
    // Same commit order as the shared switcher: cookie and route move only after (and only
    // on) a successful account write, and the route is re-issued IN PLACE (path, query and
    // hash preserved) so nothing else on the setup screen is discarded.
    document.cookie = `${LOCALE_COOKIE}=${tag}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
    const { path: logical } = stripLocalePrefix(pathname || "/");
    router.push(`${localePath(tag, logical)}${window.location.search}${window.location.hash}`);
    router.refresh();
  }

  return (
    <section
      data-testid="learner-language-section"
      aria-labelledby={headingId}
      className="mt-5 rounded-[18px] border border-subtle bg-white p-5 shadow-card"
    >
      <h2 id={headingId} className="font-heading text-[19px] font-bold text-ink">
        {t("learnerPicker.title")}
      </h2>
      <p className="mt-1 text-[14.5px] text-muted">
        {t("learnerPicker.current", { locale: currentName })}
      </p>

      {guardianSet ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3.5 py-2.5 text-[14px] font-bold text-violet-900">
          <Lock className="size-4 shrink-0" aria-hidden /> {t("learnerPicker.locked")}
        </p>
      ) : null}
      {schoolLocked ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[14px] font-bold text-slate-700">
          <Lock className="size-4 shrink-0" aria-hidden /> {t("learnerPicker.schoolLocked")}
        </p>
      ) : null}

      <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label={t("learnerPicker.pick")}>
        {prefs.options.map((option) => {
          const selected = option.tag === active;
          // Rows wait for the account read: committing mid-load would take the cookie-only
          // branch on a page that is by definition authenticated, skipping the account write.
          const committable =
            !prefs.loading && !schoolLocked && option.enabledForOrg && !option.disabledReason;
          return (
            <li key={option.tag}>
              <button
                type="button"
                lang={option.tag}
                aria-pressed={selected}
                disabled={!committable && !selected}
                onClick={() => void choose(option.tag)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 text-start text-[16px] font-bold transition-colors ${
                  selected
                    ? "border-primary bg-violet-50 text-primary-dark"
                    : committable
                      ? "border-subtle bg-white text-ink hover:bg-surface"
                      : "cursor-not-allowed border-dashed border-slate-300 text-slate-500"
                } focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45`}
              >
                <span className="w-[18px] shrink-0 text-primary">
                  {selected ? <Check className="size-[18px]" aria-hidden /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{option.nativeName}</span>
                {!option.enabledForOrg ? (
                  <LocaleStatusChip variant="unavailable" />
                ) : option.disabledReason ? (
                  <LocaleStatusChip variant={chipVariantForDisabledReason(option.disabledReason)} />
                ) : null}
              </button>
              {failedTag === option.tag ? (
                <p role="alert" className="mt-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-900">
                  {errorMessage(prefs.errorCode ?? "UNKNOWN", currentName)}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

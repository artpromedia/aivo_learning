"use client";
/**
 * Settings → Language & region.
 *
 * Two things this screen must make unmistakable, because getting either wrong is what makes
 * families think the product is broken:
 *
 *   1. **"My interface language" and "Family learning language" are separate actions.** They
 *      are rendered as two distinctly-labelled controls, not one setting that quietly does
 *      both. A parent reading the dashboard in Spanish while their child is taught in English
 *      is a normal, permanent state — not a misconfiguration to reconcile.
 *   2. **Save on select, per row.** No form-wide Save button: a half-finished visit must never
 *      leave two of three scopes unsaved with nothing to say which. Each row owns its own
 *      pending state, its own saved chip and its own error.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Info, Loader2 } from "lucide-react";
import type { SupportedLocale } from "@aivo/i18n-contract";
import { useLocalePreferences, useLocaleErrorMessage } from "@/hooks/useLocalePreferences";
import type { UserLocaleField } from "@/lib/api/locale";
import { LocaleStatusChip } from "./LocaleStatusChip";
import { FamilyCascadeDialog } from "./FamilyCascadeDialog";
import { LiteracyLanguageSettingsNote } from "./LiteracyLanguageNote";
import { showsLiteracyLanguageInSettings } from "@/lib/literacy/literacy-language";

const ROWS: Array<{ field: UserLocaleField; labelKey: string; helpKey: string; nullable: boolean }> = [
  { field: "uiLocale", labelKey: "interfaceLabel", helpKey: "interfaceHelp", nullable: false },
  {
    field: "notificationLocale",
    labelKey: "notificationLabel",
    helpKey: "notificationHelp",
    nullable: true,
  },
  { field: "preferredContentLocale", labelKey: "contentLabel", helpKey: "contentHelp", nullable: true },
];

export function LanguagePreferencesPanel({
  /**
   * Whether this SURFACE may show family actions at all. Learner-facing mounts pass false.
   * This only ever narrows: the card requires the server-computed guardianship capability
   * from the preferences payload regardless — a client cannot grant itself the family card
   * by passing true, and the cascade endpoints re-verify guardianship on every call.
   */
  allowFamilyActions = true,
  learnerNames = {},
}: {
  allowFamilyActions?: boolean;
  learnerNames?: Record<string, string>;
}) {
  const t = useTranslations("language");
  const prefs = useLocalePreferences();
  const errorMessage = useLocaleErrorMessage();
  const [cascadeOpen, setCascadeOpen] = React.useState(false);
  const canSetFamilyLanguage = allowFamilyActions && prefs.capabilities.canManageFamilyLanguage;

  // The hook's overlay chain — account payload, else public source, else bundled registry —
  // so the rows exist even signed out or before the account fetch lands.
  const options = prefs.options;
  const nameOf = (locale: string | null | undefined) =>
    options.find((o) => o.tag === locale)?.nativeName ?? locale ?? "";
  const currentName = nameOf(prefs.data?.effective.uiLocale);

  // The three EFFECTIVE values, not the raw ones: a null notification locale follows the
  // interface language, and the note below is about what the user will actually experience.
  const effective = prefs.data?.effective;
  const differ =
    effective !== undefined &&
    new Set([
      effective.uiLocale,
      effective.notificationLocale,
      effective.preferredContentLocale,
    ]).size > 1;

  const error = errorMessage(prefs.errorCode, currentName);

  // E2E-13: literacy lessons stay in English whatever is chosen here. Say so to anyone
  // whose effective languages are not all English; before the account loads, the page's
  // own language stands in.
  const uiLocale = useLocale();
  const showLiteracyNote = showsLiteracyLanguageInSettings(
    effective
      ? [effective.uiLocale, effective.notificationLocale, effective.preferredContentLocale]
      : [uiLocale],
  );

  return (
    <div className="max-w-[760px]">
      {/* h2: this panel is embedded in a settings page that owns the page's h1. */}
      <h2 className="font-heading text-xl font-bold text-slate-900">{t("prefs.title")}</h2>
      <p className="mt-2.5 text-base leading-relaxed text-slate-600">{t("prefs.intro")}</p>

      {prefs.loading ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          {t("switcher.applying")}
        </p>
      ) : null}

      {/* Signed out: the cookie is the only store available, and the panel says so rather than
          implying the choice will follow the person to another device. */}
      {!prefs.loading && !prefs.data ? (
        <p className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          {t("prefs.signedOutNote")}
        </p>
      ) : null}

      {prefs.data ? (
        <div className="mt-7 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {ROWS.map((row, i) => {
            const raw = prefs.data!.preferences[row.field] as SupportedLocale | null;
            const saving = prefs.savingField === row.field;
            const saved = prefs.savedField === row.field;
            const inputId = `locale-${row.field}`;
            const helpId = `${inputId}-help`;
            return (
              <div key={row.field}>
                {i > 0 ? <div className="h-px bg-slate-100" /> : null}
                {/* items-start so a wrapped German label never shoves its control out of line. */}
                <div className="grid grid-cols-1 items-start gap-4 p-6 sm:grid-cols-[1fr_300px]">
                  <div>
                    <label
                      htmlFor={inputId}
                      className="block font-heading text-lg font-bold text-slate-900"
                    >
                      {t(`prefs.${row.labelKey}`)}
                    </label>
                    <p id={helpId} className="mt-1 text-sm leading-relaxed text-slate-600">
                      {t(`prefs.${row.helpKey}`)}
                    </p>
                  </div>
                  <div>
                    <select
                      id={inputId}
                      aria-describedby={helpId}
                      aria-busy={saving}
                      disabled={saving}
                      value={raw ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        void prefs.save(
                          row.field,
                          value === "" ? null : (value as SupportedLocale),
                        );
                      }}
                      className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                    >
                      {/* "Follow my interface language" is an OPTION, not an absence. Clearing
                          the row restores following, which a copied-down value could not do. */}
                      {row.nullable ? <option value="">{t("prefs.useInterface")}</option> : null}
                      {options.map((option) => (
                        <option
                          key={option.tag}
                          value={option.tag}
                          disabled={!option.enabledForOrg}
                          lang={option.tag}
                        >
                          {option.nativeName}
                          {option.enabledForOrg ? "" : ` — ${t("status.unavailableForOrg")}`}
                        </option>
                      ))}
                    </select>

                    <div className="mt-2 flex min-h-6 items-center gap-2">
                      {saving ? (
                        <Loader2
                          className="size-4 animate-spin text-slate-400 motion-reduce:animate-none"
                          aria-hidden
                        />
                      ) : saved ? (
                        <LocaleStatusChip variant="saved" label={t("prefs.saved")} />
                      ) : (
                        <p className="ps-0.5 text-xs text-slate-500">
                          {row.nullable && raw === null
                            ? t("prefs.followsInterface")
                            : t("prefs.savedOnAccount")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Informational, never a warning: there is nothing to fix, so there is no fix action. */}
          {differ ? (
            <div className="flex items-start gap-3 border-t border-cyan-200 bg-cyan-50 px-6 py-4">
              <Info className="mt-px size-5 shrink-0 text-cyan-700" aria-hidden />
              <p className="text-sm leading-relaxed text-cyan-900">
                <strong className="font-bold">{t("prefs.differTitle")}</strong>{" "}
                {t("prefs.differBody", {
                  interfaceLocale: nameOf(effective!.uiLocale),
                  notificationLocale: nameOf(effective!.notificationLocale),
                })}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
          <button
            type="button"
            onClick={() => void prefs.reload()}
            className="min-h-11 font-bold underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
          >
            {t("error.retry")}
          </button>
        </p>
      ) : null}

      {showLiteracyNote ? <LiteracyLanguageSettingsNote /> : null}

      {/* The SECOND explicit action. Deliberately its own card with its own verb: choosing the
          language your children are taught in is a different decision from choosing the
          language of your own menus, and one control doing both is how the two get confused. */}
      {canSetFamilyLanguage && prefs.data ? (
        <section
          data-testid="lp-family-card"
          className="mt-6 rounded-lg border border-slate-200 bg-white p-6"
        >
          <h2 className="font-heading text-lg font-bold text-slate-900">{t("family.title")}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{t("family.help")}</p>
          <button
            type="button"
            onClick={() => setCascadeOpen(true)}
            className="mt-4 min-h-11 rounded-pill bg-primary px-5 text-sm font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 focus-visible:ring-offset-2"
          >
            {t("family.action")}
          </button>
        </section>
      ) : null}

      {cascadeOpen && prefs.data ? (
        <FamilyCascadeDialog
          locale={prefs.data.effective.uiLocale}
          localeName={currentName}
          learnerNames={learnerNames}
          onClose={() => setCascadeOpen(false)}
        />
      ) : null}
    </div>
  );
}

export default LanguagePreferencesPanel;

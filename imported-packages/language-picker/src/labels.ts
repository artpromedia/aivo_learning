import type { LocaleDisabledReason, LocaleOption, LocaleReadiness } from "@aivo/i18n-contract";

/**
 * Every string the picker renders, ALREADY TRANSLATED by the host application from its own
 * catalogs. The picker itself imports no i18n runtime and holds no English: a hard-coded
 * sentence here would be the one string that stays English on every surface at once.
 */
export interface LanguagePickerLabels {
  /** Accessible name of the trigger — names the CURRENT language, e.g. "Language: Español". */
  triggerLabel: string;
  /** Panel + listbox title, e.g. "Language". */
  title: string;
  /** Search input placeholder. */
  searchPlaceholder: string;
  /** Row count line, e.g. "10 languages". */
  count: string;
  /** Chip on the selected row, e.g. "Current". */
  current: string;
  /** Footer sentence — scope of the control ("Changes the language of this site."). */
  footer: string;
  /** Empty-search title, with the query already interpolated. */
  emptyTitle: (query: string) => string;
  /** Empty-search help line. */
  emptyHelp: string;
  /** Worded chip per readiness level (never colour alone). Empty string = no chip. */
  readiness: (readiness: LocaleReadiness) => string;
  /** Worded chip for a disabled row's reason. */
  disabledReason: (reason: LocaleDisabledReason) => string;
  /** Chip for an org-disabled row. */
  unavailableForOrg: string;
}

/** The subset of option state the host's commit callback receives. */
export type CommitHandler = (option: LocaleOption) => void | Promise<void>;

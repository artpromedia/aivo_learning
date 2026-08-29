"use client";
/**
 * Readiness and state, never colour alone (WCAG 1.4.1 / 2.2 AA).
 *
 * Every variant renders a GLYPH and a WORD. That is not belt-and-braces: these chips are the
 * only thing distinguishing "certified", "lessons only" and "being added" in the switcher, and
 * a parent with a greyscale filter, a colour-vision difference, or a cheap phone screen would
 * otherwise be choosing a language for their child from three identical grey pills.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { LocaleDisabledReason, LocaleReadiness } from "@aivo/i18n-contract";

export type LocaleChipVariant =
  | LocaleReadiness
  | "current"
  | "fromFamily"
  | "own"
  | "saved"
  | "unavailable"
  | "notReleased"
  | "accountRestricted"
  | "tempUnavailable";

const TONE: Record<LocaleChipVariant, string> = {
  certified: "border-emerald-200 bg-emerald-50 text-emerald-800",
  certified_open_findings: "border-sky-200 bg-sky-50 text-sky-900",
  lessons_only: "border-amber-200 bg-amber-50 text-amber-900",
  in_preparation: "border-slate-300 bg-slate-100 text-slate-700",
  current: "border-violet-200 bg-violet-100 text-violet-900",
  fromFamily: "border-slate-200 bg-white text-slate-600",
  own: "border-violet-200 bg-white text-violet-800",
  saved: "border-emerald-200 bg-emerald-50 text-emerald-800",
  unavailable: "border-slate-300 bg-white text-slate-700",
  notReleased: "border-slate-300 bg-slate-100 text-slate-700",
  accountRestricted: "border-slate-300 bg-white text-slate-700",
  tempUnavailable: "border-slate-300 bg-white text-slate-700",
};

/** 11px glyphs; `aria-hidden` because the adjacent word already carries the meaning. */
function Glyph({ variant }: { variant: LocaleChipVariant }) {
  const common = {
    width: 11,
    height: 11,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "aria-hidden": true,
    focusable: false,
  } as const;
  switch (variant) {
    case "certified":
    case "saved":
    case "current":
    case "own":
      return (
        <svg {...common} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 13l4 4L19 7" />
        </svg>
      );
    case "lessons_only":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l7 4v5c0 4.4-3 8.3-7 9-4-.7-7-4.6-7-9V7z" />
        </svg>
      );
    case "in_preparation":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round">
          <path d="M12 4v16M4 12h16" />
        </svg>
      );
    case "certified_open_findings":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4l3 2" />
        </svg>
      );
    case "unavailable":
    case "accountRestricted":
    case "tempUnavailable":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M6 18L18 6" />
        </svg>
      );
    case "notReleased":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round">
          <path d="M12 4v16M4 12h16" />
        </svg>
      );
    case "fromFamily":
      return (
        <svg {...common} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20v-1a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v1" />
          <circle cx="12" cy="8" r="4" />
        </svg>
      );
  }
}

/** Variants whose word comes from the catalog. The rest are passed an explicit `label`. */
const CATALOG_KEY: Partial<Record<LocaleChipVariant, string>> = {
  certified: "status.certified",
  lessons_only: "status.lessonsOnly",
  in_preparation: "status.beingAdded",
  certified_open_findings: "status.lessonsOnly",
  unavailable: "status.unavailableForOrg",
  notReleased: "status.notReleased",
  accountRestricted: "status.accountRestricted",
  tempUnavailable: "status.tempUnavailable",
};

/** The longer sentence a screen reader gets, where the catalog has one. */
const CATALOG_DESCRIPTION: Partial<Record<LocaleChipVariant, string>> = {
  certified: "status.certifiedDescription",
  lessons_only: "status.lessonsOnlyDescription",
  in_preparation: "status.beingAddedDescription",
  certified_open_findings: "status.lessonsOnlyDescription",
};

/**
 * The chip a disabled row wears, from the contract's stable reason. One mapping, one place —
 * every switcher renders the same worded explanation for the same reason.
 */
export function chipVariantForDisabledReason(reason: LocaleDisabledReason): LocaleChipVariant {
  switch (reason) {
    case "released":
      return "notReleased";
    case "org":
      return "unavailable";
    case "account":
      return "accountRestricted";
    case "temp":
      return "tempUnavailable";
  }
}

export function LocaleStatusChip({
  variant,
  label,
  id,
  className = "",
}: {
  variant: LocaleChipVariant;
  /** Overrides the catalog word — for "Current", "From family", "Their own". */
  label?: string;
  /** So an option row can point `aria-describedby` at this chip. */
  id?: string;
  className?: string;
}) {
  const t = useTranslations("language");
  const key = CATALOG_KEY[variant];
  const word = label ?? (key ? t(key) : "");
  const descriptionKey = CATALOG_DESCRIPTION[variant];

  return (
    <span
      id={id}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-[3px] text-[11.5px] font-bold ${TONE[variant]} ${className}`}
    >
      <Glyph variant={variant} />
      {word}
      {descriptionKey ? <span className="sr-only"> — {t(descriptionKey)}</span> : null}
    </span>
  );
}

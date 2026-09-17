"use client";

/**
 * D03 — "N matched automatically · M needs a look". A calm, dismissible
 * digest of what changed since the teacher last looked. The dismissal is a
 * per-viewer convenience persisted in localStorage (keyed by class + the
 * counts it described), wrapped in try/catch so a blocked store simply
 * shows the banner again — never an error.
 */
import * as React from "react";
import { useTranslations } from "next-intl";

function dismissKey(classId: string, aligned: number, needsLook: number): string {
  return `classSync.changes.${classId}.${aligned}.${needsLook}`;
}

export function SourceChangeSummary({
  classId,
  counts,
}: {
  classId: string;
  counts: { aligned: number; needsLook: number };
}) {
  const t = useTranslations("teacher.classSync.changes");
  const key = dismissKey(classId, counts.aligned, counts.needsLook);
  const [dismissed, setDismissed] = React.useState(() => {
    try {
      return typeof window !== "undefined" && window.localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  if (dismissed || (counts.aligned === 0 && counts.needsLook === 0)) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-sky-200 bg-sky-50 px-4 py-3"
    >
      <p className="text-[13px] text-sky-900">
        {t("summary", { matched: counts.aligned, needsLook: counts.needsLook })}{" "}
        <span className="text-sky-800">{t("futureReflects")}</span>
      </p>
      <button
        type="button"
        className="min-h-[44px] rounded-input px-3 text-[13px] font-bold text-sky-900 hover:bg-sky-100"
        onClick={() => {
          try {
            window.localStorage.setItem(key, "1");
          } catch {
            // Blocked storage → the banner returns next visit; nothing breaks.
          }
          setDismissed(true);
        }}
      >
        {t("dismiss")}
      </button>
    </div>
  );
}

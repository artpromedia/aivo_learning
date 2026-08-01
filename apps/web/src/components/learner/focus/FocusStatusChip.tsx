"use client";

/**
 * FocusStatusChip — the lesson-header pill shown ONLY while a Focus session
 * is active for the learner (design board 1i). Copies the LessonHeader
 * right-cluster pill pattern (minutesLeft amber pill / Safe Space emerald
 * pill): status dot + tier-honest label + time left.
 *
 * Truth rules: the label translates capabilityLabelKey(verifiedCapability) —
 * never a hardcoded claim; the "device locked" wording can only ever come
 * from the parent-facing surfaces gated on capabilityMayClaimDeviceLock.
 * Status is icon + text, never color alone (WCAG 1.4.1).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { focusChipData, type WebFocusSessionSnapshot } from "@/lib/focus/guard";

export function FocusStatusChip({ session }: { session: WebFocusSessionSnapshot | null | undefined }) {
  const t = useTranslations();
  // Re-derive each minute so the countdown stays honest without a re-fetch.
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const chip = focusChipData(session, now);
  if (!chip) return null;

  const tierLabel = t(chip.labelKey);
  const timeLabel = t("learner.focus.chip.minutesLeft", { minutes: chip.minutesLeft });
  return (
    <span
      role="status"
      aria-label={t("learner.focus.chip.a11y", { tier: tierLabel, minutes: chip.minutesLeft })}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill bg-indigo-50 px-2.5 py-1 text-[11px] font-extrabold text-indigo-700"
    >
      <span aria-hidden className="inline-block size-2 shrink-0 rounded-full bg-indigo-500" />
      <span aria-hidden>🎯</span>
      {t("learner.focus.chip.on")}
      <span className="hidden sm:inline" aria-hidden>
        · {tierLabel}
      </span>
      <span aria-hidden>· {timeLabel}</span>
    </span>
  );
}

"use client";

/**
 * FocusSessionHistoryCard — recent Focus activity (design board 1c element
 * 6), tier-honest: each row names the capability the platform VERIFIED for
 * that session (recorded at start, per invariant 2) and the persisted
 * outcome/release reason. Supportive wording only — an expired or released
 * session is a fact, never a reproach.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { isFocusCapability, capabilityLabelKey } from "@aivo/focus-contract";
import type { FocusDeviceWire, FocusSessionWire } from "@/lib/api/wire/focus";
import { Card } from "@/components/primitives/Card";
import { formatDate, formatTime } from "@/lib/time";
import { cn } from "@/lib/cn";

const OUTCOME_TONE: Record<string, string> = {
  completed: "bg-emerald-50 text-emerald-700",
  released: "bg-sky-50 text-sky-700",
  overridden: "bg-sky-50 text-sky-700",
  expired: "bg-surface text-muted-strong",
  superseded: "bg-surface text-muted-strong",
  // A settled row whose release was never device-verified is not an ended
  // session: the pill says an adult is still needed, in the warn tone.
  recovery: "bg-amber-50 text-amber-800",
};

export function FocusSessionHistoryCard({
  history,
  devices,
  learnerName,
}: {
  history: FocusSessionWire[];
  devices: FocusDeviceWire[];
  learnerName: string;
}) {
  const t = useTranslations("parent.focus.history");
  const tSession = useTranslations("parent.focus.session");
  const tAll = useTranslations();
  return (
    <Card padding="lg">
      <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t("empty", { learner: learnerName })}</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {history.slice(0, 10).map((s) => {
            const device = devices.find((d) => d.id === s.deviceId);
            const cap = s.verifiedCapability && isFocusCapability(s.verifiedCapability) ? s.verifiedCapability : "in_app_focus_only";
            // recoveryRequired outranks the recorded outcome: labelling an
            // unverified settlement "Released" would claim a release nobody
            // confirmed. (Older cached payloads without the field read false.)
            const outcome = s.recoveryRequired === true ? "recovery" : s.outcome ?? "expired";
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-ink">
                    {tSession(`type.${s.sessionType}`)} · {device?.name ?? t("unknownDevice")}
                  </div>
                  <div className="text-xs text-muted">
                    {formatDate(s.startedAt)} {formatTime(s.startedAt)} · {tAll(capabilityLabelKey(cap))}
                  </div>
                </div>
                <span className={cn("rounded-pill px-2.5 py-1 text-xs font-extrabold", OUTCOME_TONE[outcome] ?? OUTCOME_TONE.expired)}>
                  {t(`outcome.${outcome}`)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

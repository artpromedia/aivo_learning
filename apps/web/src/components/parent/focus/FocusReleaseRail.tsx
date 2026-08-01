"use client";

/**
 * FocusReleaseRail — truthful rendering of ONE remote release command
 * (design board 1j): requested → delivered → device acknowledged →
 * released & verified. "Released ✓" appears ONLY at
 * platform_release_verified / completed; every earlier state says exactly
 * how far the command actually got; timed_out/failed offer retry + manual
 * recovery guidance. State changes announce once via the polite live region.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, CircleDashed } from "lucide-react";
import {
  FOCUS_RELEASE_COMMAND_STATES,
  isFocusReleaseCommandState,
  type FocusReleaseCommandState,
} from "@aivo/focus-contract";
import { cn } from "@/lib/cn";

/** The forward path shown as rail steps (terminal failures render a banner). */
const RAIL_STEPS: readonly FocusReleaseCommandState[] = [
  "requested",
  "delivered",
  "device_acknowledged",
  "completed",
];

const SUCCESS_STATES = new Set<FocusReleaseCommandState>(["platform_release_verified", "completed"]);
const FAILURE_STATES = new Set<FocusReleaseCommandState>(["timed_out", "failed"]);

function stepIndex(state: FocusReleaseCommandState): number {
  if (SUCCESS_STATES.has(state)) return RAIL_STEPS.length - 1;
  const i = RAIL_STEPS.indexOf(state);
  return i >= 0 ? i : FOCUS_RELEASE_COMMAND_STATES.indexOf(state) >= 0 ? 1 : 0;
}

export function FocusReleaseRail({
  state,
  onRetry,
}: {
  /** FocusReleaseCommandState from the server release view. */
  state: string;
  /** Re-request the release after a terminal failure. */
  onRetry?: () => void;
}) {
  const t = useTranslations("parent.focus.release");
  if (!isFocusReleaseCommandState(state)) return null;
  const released = SUCCESS_STATES.has(state);
  const failed = FAILURE_STATES.has(state);
  const reached = stepIndex(state);

  return (
    <div>
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-label={t("railLabel")}>
        {RAIL_STEPS.map((step, i) => {
          const isReleaseStep = i === RAIL_STEPS.length - 1;
          const done = !failed && (isReleaseStep ? released : i <= reached);
          const current = !failed && !released && i === reached;
          return (
            <li key={step} className="flex items-center gap-1.5 text-[12.5px] font-bold">
              {done ? (
                <Check className="size-3.5 text-emerald-600" aria-hidden />
              ) : (
                <CircleDashed className={cn("size-3.5", current ? "text-sky-600" : "text-muted-faint")} aria-hidden />
              )}
              <span className={done ? "text-emerald-700" : current ? "text-sky-700" : "text-muted-faint"}>
                {isReleaseStep ? (released ? t("step.released") : t("step.releasePending")) : t(`step.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>

      {/* One polite announcement per state change; never claims beyond it. */}
      <p role="status" aria-live="polite" className={cn("mt-2 text-[13px] font-bold", released ? "text-emerald-700" : failed ? "text-[#92400E]" : "text-sky-700")}>
        {t(`status.${state}`)}
      </p>

      {failed && (
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-[#92400E]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-bold">{t("failedTitle")}</p>
              <p className="mt-1">{t("manualRecovery")}</p>
              <p className="mt-1">{t("lazyExpiryPromise")}</p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 min-h-[44px] rounded-[11px] border border-amber-300 bg-white px-4 text-[12.5px] font-extrabold text-[#92400E] hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("retry")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

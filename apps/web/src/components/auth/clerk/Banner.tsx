import * as React from "react";
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type BannerTone = "error" | "warn" | "info" | "success";

const toneStyles: Record<BannerTone, string> = {
  error: "border-red-200 bg-red-50 text-red-700",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
  info: "border-sky-200 bg-sky-50 text-sky-800",
  success: "border-teal-200 bg-teal-50 text-teal-800",
};

const toneIcon: Record<BannerTone, React.ComponentType<{ className?: string }>> = {
  error: AlertCircle,
  warn: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

/**
 * Inline status banner (design contract §4 + §6): colour is never the sole
 * signal — every tone pairs an icon with text; error/warn announce via
 * role="alert".
 */
export function Banner({
  tone,
  children,
  className,
  "data-testid": testId,
}: {
  tone: BannerTone;
  children: React.ReactNode;
  className?: string;
  /**
   * Stable E2E id (design contract spec/11): ONE shared id per screen —
   * `auth-error-banner` for error/warn, `auth-notice-banner` for info/success.
   * Journeys assert the banner's TEXT, never a per-state id.
   */
  "data-testid"?: string;
}) {
  const Icon = toneIcon[tone];
  const alerting = tone === "error" || tone === "warn";
  return (
    <div
      data-testid={testId ?? (alerting ? "auth-error-banner" : "auth-notice-banner")}
      role={alerting ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-input border px-4 py-3 text-left text-[13.5px] font-bold leading-snug",
        toneStyles[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 size-[18px] shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

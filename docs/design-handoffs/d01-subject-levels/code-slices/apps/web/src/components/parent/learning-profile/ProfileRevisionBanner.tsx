"use client";
import { AlertTriangle, CloudOff, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";

export type RevisionBannerKind = "newerPending" | "superseded" | "changesRequested" | "offline" | "degraded";

/**
 * Governance / connectivity banner shown above the header card. Amber = governance; offline uses the
 * session-offline tokens from packages/design-tokens. Never used for learner performance.
 */
export function ProfileRevisionBanner({ kind, version, syncedAt }: { kind: RevisionBannerKind; version?: number; syncedAt?: string }) {
  const t = useTranslations("parent.learningProfile.banners");
  const Icon = kind === "offline" ? WifiOff : kind === "degraded" ? CloudOff : AlertTriangle;
  const tone =
    kind === "offline"
      ? "border-[color:var(--session-offline-border)] bg-[color:var(--session-offline-bg)] text-[color:var(--session-offline-fg)]"
      : "border-amber-200 bg-amber-50 text-amber-900";
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-[14px] border px-4 py-3 ${tone}`} data-banner={kind}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="m-0 text-[13px] leading-relaxed">{t(kind, { version: version ?? "", syncedAt: syncedAt ?? "" })}</p>
    </div>
  );
}

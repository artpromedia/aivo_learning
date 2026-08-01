"use client";

/**
 * FocusTierBadge — the 9 exhaustive capability/status labels (design board
 * 1a) as dots + icon + text, never color alone. The label ALWAYS translates
 * through the contract: a VERIFIED device shows its capability label
 * (focus.capability.*, via capabilityLabelKey); any other status shows the
 * status label (focus.capabilityStatus.*). Tier strength renders as the
 * board's dot scale; technical enum values never leak to the parent.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CircleDashed, Hourglass, Lock, ShieldCheck, XCircle } from "lucide-react";
import {
  capabilityLabelKey,
  capabilityTruthTier,
  isFocusCapability,
  isFocusCapabilityStatus,
} from "@aivo/focus-contract";
import { dotsForTier } from "@/lib/focus/guard";
import { cn } from "@/lib/cn";

const STATUS_TONE: Record<string, string> = {
  verified: "bg-emerald-50 text-emerald-700",
  testing: "bg-sky-50 text-sky-700",
  setup_incomplete: "bg-surface text-muted-strong",
  permission_required: "bg-amber-50 text-[#92400E]",
  needs_attention: "bg-amber-50 text-[#92400E]",
  unsupported: "bg-surface text-muted-strong",
};

function StatusIcon({ status, guardOnly }: { status: string; guardOnly: boolean }) {
  const cls = "size-3.5 shrink-0";
  switch (status) {
    case "verified":
      return guardOnly ? <ShieldCheck className={cls} aria-hidden /> : <Lock className={cls} aria-hidden />;
    case "testing":
      return <Hourglass className={cls} aria-hidden />;
    case "permission_required":
    case "needs_attention":
      return <AlertTriangle className={cls} aria-hidden />;
    case "unsupported":
      return <XCircle className={cls} aria-hidden />;
    default:
      return <CircleDashed className={cls} aria-hidden />;
  }
}

export function FocusTierBadge({
  capability,
  status,
  className,
}: {
  capability: string;
  status: string;
  className?: string;
}) {
  const t = useTranslations();
  const knownCapability = isFocusCapability(capability) ? capability : null;
  const knownStatus = isFocusCapabilityStatus(status) ? status : null;

  // Verified → the capability's own label + dot scale; anything else → the
  // honest status label. Unknown values from a newer backend degrade to
  // "Needs attention" wording — never an invented protection claim.
  const verified = knownStatus === "verified" && knownCapability !== null;
  const label = verified
    ? t(capabilityLabelKey(knownCapability))
    : knownStatus
      ? t(`focus.capabilityStatus.${knownStatus}`)
      : t("focus.capabilityStatus.needs_attention");
  const tone = STATUS_TONE[knownStatus ?? "needs_attention"] ?? STATUS_TONE.needs_attention;
  const tier = verified ? capabilityTruthTier(knownCapability) : null;
  const filled = dotsForTier(tier);
  const guardOnly = knownCapability === "in_app_focus_only";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold",
        tone,
        className,
      )}
    >
      <StatusIcon status={knownStatus ?? "needs_attention"} guardOnly={guardOnly} />
      {label}
      {verified && tier !== null && (
        <span aria-label={t("focus.tierDots", { filled, total: 5 })} className="tracking-[0.08em]">
          {"●".repeat(filled)}
          {"○".repeat(5 - filled)}
        </span>
      )}
    </span>
  );
}

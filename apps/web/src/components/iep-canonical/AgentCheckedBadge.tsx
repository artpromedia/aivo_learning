"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { authorshipTagKind, type ReviewOrigin } from "@/lib/iep/agentCheckLabels";

/**
 * Adult-only provenance pill for amended D4/D5/D13 items.
 * Never rendered on learner screens; never labels an agent-checked item "reviewed".
 * All copy comes from `staffIep.provenance` across all 10 locales.
 */
export function AgentCheckedBadge({
  reviewOrigin,
  activityTags,
  labelOverride,
}: {
  reviewOrigin?: ReviewOrigin;
  activityTags?: readonly string[] | null;
  labelOverride?: string;
}) {
  const t = useTranslations("staffIep.provenance");

  if (activityTags) {
    const kind = authorshipTagKind(activityTags);
    if (!kind) return null;
    const isAgentChecked = kind === "agent_checked";
    const label = t(`authorship.${kind}`);
    return (
      <span
        data-provenance={isAgentChecked ? "agent_checked" : "authored"}
        className={
          isAgentChecked
            ? "inline-flex items-center gap-1 rounded-chip border border-dashed border-sky-400 bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-900"
            : "inline-flex items-center gap-1 rounded-chip bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2"
        }
      >
        <span aria-hidden>{isAgentChecked ? "✦" : "◆"}</span>
        <span>{labelOverride ?? label}</span>
      </span>
    );
  }

  if (reviewOrigin !== "agent_checked") return null;

  return (
    <span
      data-provenance="agent_checked"
      className="inline-flex items-center gap-1 rounded-chip border border-dashed border-sky-400 bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-900"
      title={t("agentCheckedTitle")}
    >
      <span aria-hidden>✦</span>
      <span>{labelOverride ?? t("agentChecked")}</span>
    </span>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { TeacherRosterSource } from "@/lib/contracts/types";

/**
 * Provisioning badge: how this learner reached the viewer's caseload/roster.
 *
 * GL-F09: the composite teacher roster stamped every row `"district"` as a
 * hardcoded constant, so a parent-invited learner was presented as
 * district-provisioned. The read now carries the real source, which includes
 * `both` — a learner holding a district enrollment AND an accepted parent
 * invite. D03 labels the district track "District SIS".
 *
 * The legacy `district` / `parent` spellings are still accepted so surfaces
 * that have not moved to the canonical vocabulary keep rendering.
 */
export type ProvisioningValue = TeacherRosterSource | "district" | "parent";

/** Canonical + legacy spellings collapse onto the three real cases. */
function resolve(value: ProvisioningValue): "district" | "parent" | "both" {
  if (value === "both") return "both";
  if (value === "parent_invite" || value === "parent") return "parent";
  return "district";
}

export function ProvisioningBadge({ value }: { value?: ProvisioningValue }) {
  const t = useTranslations("therapist.provisioning");
  if (!value) return null;
  const kind = resolve(value);
  return (
    <span
      className={cn(
        "shrink-0 rounded-sm border px-2.5 py-1 text-xs font-extrabold",
        kind === "district" && "border-default bg-surface text-ink-2",
        kind === "parent" && "bg-amber-50 text-amber-700",
        // Both tracks at once: neither colour alone would be true.
        kind === "both" && "border-default bg-surface text-ink-2",
      )}
    >
      {t(kind)}
    </span>
  );
}

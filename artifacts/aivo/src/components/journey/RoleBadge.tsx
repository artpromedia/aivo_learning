"use client";

/**
 * RoleBadge — inventory #1 (design_handoff_family_journey/handoff/
 * 02-COMPONENT-INVENTORY.md).
 *
 * Glyph + label + colour, NEVER colour alone: the glyph is aria-hidden and the
 * localized role word is the accessible text. The whole point of the badge is
 * that a co-parent renders as ⬤ Guardian and is therefore structurally
 * impossible to confuse with ✦ Caregiver.
 *
 * Every colour comes from the --journey-role-* custom properties; there is no
 * hex in this file and none may be added (handoff slicing rule 1).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ROLE_CHIP_CLASS, ROLE_GLYPH, disciplineLabelKey, type JourneyRole } from "@/lib/journey/roles";
import { cn } from "@/lib/cn";

export interface RoleBadgeProps {
  role: JourneyRole;
  /** Therapist discipline, appended as "✚ Speech-language" when present. */
  discipline?: string | null;
  /** Overrides the role word, e.g. "Guardian · you" on the care-team rail. */
  label?: string;
  /** Glyph-only rendering still exposes the word to assistive technology. */
  compact?: boolean;
  className?: string;
}

export function RoleBadge({ role, discipline, label, compact = false, className }: RoleBadgeProps) {
  const t = useTranslations("parent.journey.roles");
  const disciplineKey = disciplineLabelKey(discipline);
  const roleWord = label ?? (disciplineKey && role === "therapist" ? t(`disciplines.${disciplineKey}`) : t(role));

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-xs font-extrabold",
        ROLE_CHIP_CLASS[role],
        className,
      )}
      data-journey-role={role}
    >
      <span aria-hidden>{ROLE_GLYPH[role]}</span>
      <span className={compact ? "sr-only" : undefined}>{roleWord}</span>
    </span>
  );
}

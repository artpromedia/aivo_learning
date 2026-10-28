"use client";

/**
 * LevelLabel: renders one `describeLevel` result as a pill plus an optional
 * status qualifier. The package embeds no copy; apps translate the
 * descriptors and pass the words in. Styled with inline token variables and
 * literal fallbacks, like the rest of the package.
 */
import * as React from "react";

export interface LevelLabelProps {
  /** Translated primary copy, e.g. "Level 3" or "Working at a grade-3 level, toward grade 7". */
  label: string;
  /** Translated qualifier, e.g. "from observations". */
  qualifier?: string | null;
  /** Delivery level has reached the enrolled grade: success tone. */
  caughtUp?: boolean;
  compact?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function LevelLabel({
  label,
  qualifier,
  caughtUp = false,
  compact = false,
  className,
  "data-testid": testId,
}: LevelLabelProps) {
  const fg = caughtUp
    ? "var(--aivo-success-dark, #047857)"
    : "var(--aivo-primary-dark, #5B21B6)";
  const bg = caughtUp
    ? "var(--aivo-success-soft, #ECFDF5)"
    : "var(--aivo-primary-soft, #F5F3FF)";
  return (
    <span
      className={className}
      data-testid={testId}
      data-caught-up={caughtUp ? "true" : "false"}
      style={{
        display: "inline-flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        gap: 6,
        color: fg,
        background: bg,
        borderRadius: 999,
        padding: compact ? "2px 8px" : "3px 10px",
        fontSize: compact ? 11.5 : 12.5,
        fontWeight: 700,
        lineHeight: 1.35,
      }}
    >
      <span>{label}</span>
      {qualifier ? (
        <span
          style={{
            color: "var(--aivo-muted, #6B7280)",
            fontWeight: 600,
            fontSize: compact ? 10.5 : 11.5,
          }}
        >
          {qualifier}
        </span>
      ) : null}
    </span>
  );
}

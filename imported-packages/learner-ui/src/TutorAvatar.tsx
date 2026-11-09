"use client";

/**
 * TutorAvatar — the tutor identity tile shared across learner surfaces.
 *
 * Design: Aivo redesign handoff W1 §5.2/§7.3 and W6 §13 — the identity family:
 * - One `role="img"` tile per tutor: a sized box whose background is the
 *   tutor's tint color with the character art layered on top (center/cover),
 *   so the tile reads as the tutor even while the art is still loading.
 * - The default shape is the squircle-ish tile (borderRadius 24%); `circle`
 *   is for tight rows (pickers, headers). The design uses the size ramp
 *   26 / 36 / 46 / 52 / 56 / 60 / 72 / 84 / 96 / 110 (default 56).
 * - Locked and unavailable tutors are shown truthfully but calmly: the tile
 *   dims (grayscale(0.4) opacity(0.8)) and the state is CARRIED IN WORDS via
 *   the accessible name ("<name>, locked" / "<name>, unavailable") — never
 *   color alone.
 * - A locked tile additionally overlays a small 🔒 badge circle (white bg,
 *   warm control border). The badge is aria-hidden — the locked state is
 *   already in the tile's aria-label — but it still carries the caller's
 *   localized `lockBadgeLabel` so tooling and tests can identify it.
 * - The package embeds no copy: `name` and `lockBadgeLabel` arrive localized
 *   from the app.
 *
 * Styling follows the package convention (see UnavailableCard): inline styles
 * reading design-token CSS variables with literal fallbacks — no Tailwind
 * pipeline required by consumers. Decorative and non-interactive, so no
 * hit-target minimum applies.
 */
import * as React from "react";

export type TutorAvatarShape = "tile" | "circle";

export interface TutorAvatarProps {
  /** The tutor's display name — becomes the tile's accessible name. */
  name: string;
  /** Character art URL, layered center/cover over the tint. */
  src: string;
  /** Background tint behind (and while loading) the art, per tutor identity. */
  tintColor: string;
  /**
   * Box size in px. The design's ramp: 26, 36, 46, 52, 56, 60, 72, 84, 96,
   * 110. Defaults to 56.
   */
  size?: number;
  /** `tile` (default, borderRadius 24%) or `circle` (pill radius). */
  shape?: TutorAvatarShape;
  /** Locked tutors dim and overlay the 🔒 badge. */
  locked?: boolean;
  /** Unavailable tutors dim without the badge. */
  unavailable?: boolean;
  /**
   * Localized aria-label for the 🔒 badge (e.g. "Locked"). Required whenever
   * `locked` is set. The badge itself is aria-hidden — the state is already
   * announced via the tile's aria-label — so this exists for tooling.
   */
  lockBadgeLabel?: string;
  /**
   * Localized state suffix appended to the accessible name when locked
   * (e.g. ", locked"). Apps supply the translation; the English default
   * exists only as an aria fallback.
   */
  lockedAriaSuffix?: string;
  /** Localized state suffix appended when unavailable (e.g. ", unavailable"). */
  unavailableAriaSuffix?: string;
  /** Class passthrough for consumers that layout with utility classes. */
  className?: string;
  style?: React.CSSProperties;
}

export function TutorAvatar({
  name,
  src,
  tintColor,
  size = 56,
  shape = "tile",
  locked,
  unavailable,
  lockBadgeLabel,
  lockedAriaSuffix = ", locked",
  unavailableAriaSuffix = ", unavailable",
  className,
  style,
}: TutorAvatarProps) {
  const dimmed = Boolean(locked || unavailable);
  // State in words, never color alone: the accessible name carries it.
  const label = `${name}${locked ? lockedAriaSuffix : unavailable ? unavailableAriaSuffix : ""}`;

  const tileStyle: React.CSSProperties = {
    position: "relative",
    display: "inline-block",
    flex: "0 0 auto",
    width: size,
    height: size,
    borderRadius: shape === "circle" ? 999 : "24%",
    backgroundColor: tintColor,
    backgroundImage: `url(${src})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    ...(dimmed ? { filter: "grayscale(0.4) opacity(0.8)" } : null),
    ...style,
  };

  const badgeSize = Math.max(16, Math.round(size * 0.36));
  const badgeStyle: React.CSSProperties = {
    position: "absolute",
    right: "-6%",
    bottom: "-6%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: badgeSize,
    height: badgeSize,
    borderRadius: 999,
    background: "var(--aivo-bg, #FFFFFF)",
    border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
    fontSize: Math.max(9, Math.round(badgeSize * 0.55)),
    lineHeight: 1,
  };

  return (
    <span role="img" aria-label={label} className={className} style={tileStyle}>
      {locked && (
        <span aria-hidden="true" aria-label={lockBadgeLabel} style={badgeStyle}>
          🔒
        </span>
      )}
    </span>
  );
}

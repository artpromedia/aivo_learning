import * as React from "react";
import { Pill } from "./Pill";
import { LIFECYCLE_STATE_META } from "./tokens";

/**
 * 04-components.md `LifecycleStateChip`: "one of the 15 canonical states …
 * glyph + text + color, always all three. Repo state vocabulary is
 * authoritative; do not invent states." An unrecognized state string (a
 * future 16th state, a stale client, a typo) renders VERBATIM in neutral
 * styling — it is never coerced into a known state, e.g. never silently
 * relabeled as "Active".
 */
export function LifecycleStateChip({ state, className }: { state: string; className?: string }) {
  const known = LIFECYCLE_STATE_META[state];
  const meta = known ?? { glyph: "○", label: state, text: "#64748B", bg: "#F1F5F9" };
  return <Pill visual={meta} className={className} />;
}

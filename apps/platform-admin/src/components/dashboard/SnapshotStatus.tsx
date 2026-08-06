import { cn } from "@/lib/cn";
import type { SnapshotView } from "@/lib/dashboard/types";

/**
 * Overall snapshot chip — worst-of across every source this dashboard
 * requested. `partial` names the unreadable sources in its tooltip.
 */
const CHROME: Record<SnapshotView["state"], { label: string; glyph: string; cls: string }> = {
  live: { label: "Live", glyph: "●", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  partial: { label: "Partial", glyph: "◆", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  stale: { label: "Stale", glyph: "◔", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  unavailable: { label: "Unavailable", glyph: "○", cls: "border-red-200 bg-red-50 text-red-700" },
};

export function SnapshotStatus({ snapshot }: { snapshot: SnapshotView }) {
  const c = CHROME[snapshot.state];
  const detail =
    snapshot.state === "live"
      ? `${snapshot.reporting}/${snapshot.total} sources reporting`
      : snapshot.missing.length > 0
        ? `Unreadable: ${snapshot.missing.join(", ")}`
        : `${snapshot.reporting}/${snapshot.total} sources reporting`;
  return (
    <span
      role="status"
      title={detail}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-extrabold", c.cls)}
    >
      <span aria-hidden>{c.glyph}</span>
      {c.label}
      <span className="font-semibold opacity-80">
        · {snapshot.reporting}/{snapshot.total} sources
      </span>
    </span>
  );
}

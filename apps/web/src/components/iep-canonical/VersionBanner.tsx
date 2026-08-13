import * as React from "react";
import { cn } from "@/lib/cn";
import { VERSION_BANNER_META } from "./tokens";

export interface VersionBannerProps {
  state: "active" | "draft" | "historical" | "superseded" | "voided" | string;
  versionNumber: number;
  effectiveStart?: string | null;
  effectiveEnd?: string | null;
  /** Required honesty rule: a historical/superseded version always names its successor. */
  supersededByVersionNumber?: number | null;
  className?: string;
}

/**
 * Mandatory chrome (01-information-architecture.md): `CURRENT ACTIVE`
 * (purple), `DRAFT AMENDMENT` (amber + watermark strip), `HISTORICAL /
 * SUPERSEDED` (gray, names the superseding version). A draft never renders
 * with active-plan chrome. `role="status"`, first landmark after the
 * header, state announced in TEXT (never color-only).
 */
export function VersionBanner({
  state,
  versionNumber,
  effectiveStart,
  effectiveEnd,
  supersededByVersionNumber,
  className,
}: VersionBannerProps) {
  const meta = VERSION_BANNER_META[state] ?? VERSION_BANNER_META.historical;
  const isDraft = state === "draft";
  const isHistorical = state === "historical" || state === "superseded" || state === "voided";

  return (
    <div
      role="status"
      className={cn(
        "relative overflow-hidden rounded-input border px-4 py-3",
        isDraft && "border-dashed",
        className,
      )}
      style={{ color: meta.text, backgroundColor: meta.bg, borderColor: `${meta.text}40` }}
    >
      {isDraft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage: `repeating-linear-gradient(45deg, ${meta.text}, ${meta.text} 2px, transparent 2px, transparent 14px)`,
          }}
        />
      )}
      <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1">
        <span aria-hidden="true">{meta.glyph}</span>
        <span className="text-[13px] font-extrabold tracking-wide">{meta.label}</span>
        <span className="text-[13px] font-bold">— Version {versionNumber}</span>
        {effectiveStart && (
          <span className="text-[12.5px] font-semibold opacity-90">
            effective {effectiveStart}
            {effectiveEnd ? ` – ${effectiveEnd}` : ""}
          </span>
        )}
      </div>
      {isDraft && (
        <p className="relative mt-1 text-[12.5px] font-semibold">
          Draft amendment — the changes shown here are proposed and are not yet part of the legal record.
        </p>
      )}
      {isHistorical && (
        <p className="relative mt-1 text-[12.5px] font-semibold">
          {supersededByVersionNumber != null
            ? `Superseded by Version ${supersededByVersionNumber}.`
            : "Superseded — successor version is unavailable in this view."}
        </p>
      )}
    </div>
  );
}

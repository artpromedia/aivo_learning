import type { IepPresentation } from "@/app/(iep-workspace)/presentation";
import * as React from "react";
import { Archive, CalendarClock, CircleDot, Clock, PenLine } from "lucide-react";
import { cn } from "@/lib/cn";
import { VERSION_BANNER_META } from "./tokens";

export interface VersionBannerProps {
  state: "active" | "scheduled" | "lapsed" | "draft" | "historical" | "superseded" | "voided" | string;
  versionNumber: number;
  effectiveStart?: string | null;
  effectiveEnd?: string | null;
  /** Required honesty rule: a historical/superseded version always names its successor. */
  supersededByVersionNumber?: number | null;
  className?: string;
  presentation?: IepPresentation;
}

function isFutureIsoDate(isoDate?: string | null): boolean {
  if (!isoDate) return false;
  const normalized = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;
  const today = new Date().toISOString().slice(0, 10);
  return normalized > today;
}

/**
 * Mandatory chrome (01-information-architecture.md): `CURRENT ACTIVE`,
 * `SCHEDULED` (future-effective activated amendment), `LAPSED` (effective
 * period ended), `DRAFT AMENDMENT` (amber + watermark strip), `HISTORICAL /
 * SUPERSEDED` (gray, names the superseding version). A draft or future-
 * effective amendment never renders with `CURRENT ACTIVE` chrome.
 * `role="status"`, first landmark after the header, state announced in TEXT
 * (never color-only).
 */
export function VersionBanner({
  state,
  versionNumber,
  effectiveStart,
  effectiveEnd,
  supersededByVersionNumber,
  className,
  presentation,
}: VersionBannerProps) {
  const effectiveState =
    state === "active" && isFutureIsoDate(effectiveStart) ? "scheduled" : state;
  const meta = VERSION_BANNER_META[effectiveState] ?? VERSION_BANNER_META.historical;
  const words = presentation?.words;
  const label = words && (effectiveState === "active" || effectiveState === "draft" ||
    effectiveState === "scheduled" || effectiveState === "lapsed") ? words[effectiveState] : meta.label;
  const isDraft = effectiveState === "draft";
  const isScheduled = effectiveState === "scheduled";
  const isLapsed = effectiveState === "lapsed";
  const isHistorical = effectiveState === "historical" || effectiveState === "superseded" || effectiveState === "voided";
  const BannerIcon = isDraft
    ? PenLine
    : isScheduled
      ? CalendarClock
      : isLapsed
        ? Clock
        : isHistorical
          ? Archive
          : CircleDot;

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
        <BannerIcon className="size-4" aria-hidden />
        <span className="text-sm font-extrabold tracking-wide">{label}</span>
        <span className="text-sm font-bold">
          {presentation
            ? <>{presentation.words.version} {new Intl.NumberFormat(presentation.locale).format(versionNumber)}</>
            : <>— Version {versionNumber}</>}
        </span>
        {effectiveStart && (
          <span className="text-xs font-semibold">
            {words ? (
              <>{words.effective} <time dir="ltr" dateTime={effectiveStart}>{effectiveStart}</time>
                {effectiveEnd && <> – <time dir="ltr" dateTime={effectiveEnd}>{effectiveEnd}</time></>}</>
            ) : (
              <>{isScheduled ? "takes effect" : "effective"} {effectiveStart}{effectiveEnd ? ` – ${effectiveEnd}` : ""}</>
            )}
          </span>
        )}
      </div>
      {isDraft && (
        <p className="relative mt-1 text-xs font-semibold">
          Draft amendment — the changes shown here are proposed and are not yet part of the legal record.
        </p>
      )}
      {isScheduled && (
        <p className="relative mt-1 text-xs font-semibold">
          Scheduled amendment — activated and takes effect on {effectiveStart ?? "its scheduled start date"}. It is not yet in force.
        </p>
      )}
      {isLapsed && (
        <p className="relative mt-1 text-xs font-semibold">
          Lapsed — this version&apos;s effective period ended{effectiveEnd ? ` on ${effectiveEnd}` : ""} and no successor is currently in force.
        </p>
      )}
      {isHistorical && (
        <p className="relative mt-1 text-xs font-semibold">
          {supersededByVersionNumber != null
            ? `Superseded by Version ${supersededByVersionNumber}.`
            : "Superseded — successor version is unavailable in this view."}
        </p>
      )}
    </div>
  );
}

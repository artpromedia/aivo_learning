"use client";

/**
 * ProfileRevisionBanner — governance and connectivity notices above the
 * learning-profile header (D01 16 / 03 "Governance / revision states").
 *
 *   - newerPending: a newer revision awaits review; the governing one still
 *     governs (reuses the existing newerPendingBanner copy);
 *   - superseded: the acknowledge answered 409 and the page refetched
 *     (reuses ackSuperseded);
 *   - changesRequested: the guardian's note went to review — nothing
 *     measured changed;
 *   - offline: the last-loaded version, with its load time (an unparseable
 *     time is left out, never shown as "Invalid Date"). The web client
 *     keeps no acknowledgement outbox, so the copy says nothing is sent
 *     until the connection is back (it never promises a queued send);
 *   - degraded: the profile service cannot be reached — nothing is shown
 *     rather than something stale or guessed.
 *
 * Each kind carries exactly the values its copy needs, so a banner can never
 * render an empty "v" or a missing time. Amber for governance, the design
 * tokens' session-offline colours for offline, neutral surface for a
 * service outage — never a learner-performance colour. `role="status"`.
 */
import { AlertTriangle, CloudOff, MessageSquareWarning, WifiOff } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export type ProfileRevisionBannerProps =
  | { kind: "newerPending"; version: number }
  | { kind: "superseded" }
  | { kind: "changesRequested" }
  | { kind: "offline"; version: number; syncedAt: string }
  | { kind: "degraded" };

export type ProfileRevisionBannerKind = ProfileRevisionBannerProps["kind"];

export function ProfileRevisionBanner(props: ProfileRevisionBannerProps) {
  const t = useTranslations("parent.learningProfile");
  const format = useFormatter();

  let message: string;
  switch (props.kind) {
    case "newerPending":
      message = t("newerPendingBanner", { version: props.version });
      break;
    case "superseded":
      message = t("ackSuperseded");
      break;
    case "changesRequested":
      message = t("banners.changesRequested");
      break;
    case "offline": {
      // An unparseable load time is left out (the undated copy) — never
      // printed as "Invalid Date" or guessed.
      const syncedAt = new Date(props.syncedAt);
      message = Number.isNaN(syncedAt.getTime())
        ? t("banners.offlineUndated", { version: props.version })
        : t("banners.offline", {
            version: props.version,
            syncedAt: format.dateTime(syncedAt, { dateStyle: "medium", timeStyle: "short" }),
          });
      break;
    }
    case "degraded":
      message = t("banners.degraded");
      break;
  }

  const governance = props.kind === "newerPending" || props.kind === "superseded" || props.kind === "changesRequested";
  const Icon =
    props.kind === "offline"
      ? WifiOff
      : props.kind === "degraded"
        ? CloudOff
        : props.kind === "changesRequested"
          ? MessageSquareWarning
          : AlertTriangle;

  return (
    <div
      role="status"
      data-banner={props.kind}
      className={cn(
        "flex items-start gap-2.5 rounded-[14px] border px-4 py-3",
        governance && "border-amber-200 bg-amber-50 text-amber-900",
        props.kind === "offline" &&
          "border-[color:var(--session-offline-border)] bg-[color:var(--session-offline-bg)] text-[color:var(--session-offline-fg)]",
        props.kind === "degraded" && "border-default bg-card text-ink",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-[17px] shrink-0",
          governance && "text-amber-600",
          props.kind === "degraded" && "text-muted-strong",
        )}
        aria-hidden
      />
      <p className="text-[13px] leading-relaxed">{message}</p>
    </div>
  );
}

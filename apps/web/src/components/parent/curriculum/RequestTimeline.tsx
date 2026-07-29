"use client";

/**
 * Curriculum request lifecycle timeline — the 4 parent-visible milestones
 * (sent → accepted → working → published), driven ONLY by the persisted
 * status_events on the request row. A milestone shows a timestamp only
 * when its event actually happened; nothing is ever presumed.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import type { CurriculumRequest } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";

const MILESTONES = ["sent", "accepted", "working", "published"] as const;
type Milestone = (typeof MILESTONES)[number];

/** Persisted request statuses → the milestone they land on. */
const STATUS_TO_MILESTONE: Record<string, Milestone> = {
  SENT: "sent",
  DELIVERED: "sent",
  ACCEPTED: "accepted",
  IN_PROGRESS: "working",
  NEEDS_REVIEW: "working",
  PUBLISHED: "published",
};

function milestoneTimes(request: CurriculumRequest): Partial<Record<Milestone, string>> {
  const times: Partial<Record<Milestone, string>> = {};
  for (const ev of request.statusEvents ?? []) {
    const m = STATUS_TO_MILESTONE[ev.to];
    if (m && !times[m]) times[m] = ev.at;
  }
  // The create itself is the "sent" moment when no explicit event recorded it.
  if (!times.sent && request.createdAt) times.sent = request.createdAt;
  return times;
}

export function RequestTimeline({ request, className }: { request: CurriculumRequest; className?: string }) {
  const t = useTranslations("parent.curriculum.requestTimeline");
  const times = milestoneTimes(request);
  const currentMilestone = STATUS_TO_MILESTONE[request.status] ?? null;
  const reachedCount = currentMilestone ? MILESTONES.indexOf(currentMilestone) + 1 : times.sent ? 1 : 0;

  return (
    <ol className={cn("flex flex-wrap items-start gap-x-4 gap-y-2", className)}>
      {MILESTONES.map((m, i) => {
        const done = i < reachedCount;
        const at = times[m];
        return (
          <li key={m} className="flex items-start gap-1.5">
            <span
              className={cn(
                "mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px]",
                done ? "border-teal-600 bg-teal-600 text-white" : "border-default bg-card text-muted-faint",
              )}
            >
              {done ? (
                <Check className="size-3" strokeWidth={3} aria-hidden />
              ) : (
                <span className="text-[9px] font-extrabold">{i + 1}</span>
              )}
            </span>
            <span className="flex flex-col">
              <span className={cn("text-[12.5px] font-extrabold", done ? "text-ink" : "text-muted-faint")}>
                {t(m)}
              </span>
              {done && at && <span className="text-[11px] text-muted-faint">{formatDate(at)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

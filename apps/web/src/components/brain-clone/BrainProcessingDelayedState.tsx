"use client";

/**
 * BrainProcessingDelayedState — S5 honest-sync banner (doc 06 §17, doc 03 §8.7).
 *
 * A paused/slow build must LOOK paused: no motion here, ever (doc 05). Shows only real
 * timestamps — until the BC-06 heartbeat wire serves them, it renders startedAt/lastHeartbeat
 * only when present and NEVER invents "last checked" times or progress. The stall-deadline
 * promise ("we'll pause it and let you know") renders only when the backend actually serves a
 * deadline (the pause policy is BC-06's). `role="alert"` announces once on entry.
 */

import * as React from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/primitives/Button";

export interface BrainProcessingDelayedStateProps {
  startedAt?: string;
  lastHeartbeatAt?: string;
  currentStage: { index: number; title: string };
  stallDeadline?: string;
  onNotifyMe?: () => void;
  onBack?: () => void;
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function BrainProcessingDelayedState({
  startedAt,
  lastHeartbeatAt,
  currentStage,
  stallDeadline,
  onNotifyMe,
  onBack,
}: BrainProcessingDelayedStateProps) {
  return (
    <div role="alert" className="rounded-[14px] border border-amber-200 bg-amber-50/80 px-4 py-3.5">
      <div className="flex items-center gap-2 text-amber-800">
        <Clock className="size-4.5" aria-hidden />
        <h2 className="font-heading text-[14px] font-bold">This is taking longer than usual</h2>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-amber-900/90">
        {startedAt ? `Started ${fmtTime(startedAt)} — still` : "Still"} on step {currentStage.index} of 7 (
        {currentStage.title}).
        {lastHeartbeatAt ? ` Last checked ${fmtTime(lastHeartbeatAt)}.` : ""}
      </p>
      <p className="mt-1 text-[12.5px] text-amber-900/80">
        The step tracker will only move when the build really does.
        {stallDeadline
          ? ` If it hasn't finished by ${fmtTime(stallDeadline)}, we'll pause it and let you know what happened — no fake progress, ever.`
          : ""}
      </p>
      {(onNotifyMe || onBack) && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {onNotifyMe && (
            <Button size="sm" shape="rounded" variant="ghost" onClick={onNotifyMe}>
              Notify me when it finishes
            </Button>
          )}
          {onBack && (
            <Button size="sm" shape="rounded" variant="ghost" onClick={onBack}>
              Back
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default BrainProcessingDelayedState;

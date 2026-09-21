"use client";

import * as React from "react";
import { Button } from "@/components/primitives/Button";

export interface AcknowledgeNoticeLabels {
  button: string;
  working: string;
  done: string;
  failed: string;
}

/**
 * "I have seen this and I am checking in." Posts to
 * /api/safety/notice/:reviewId/ack, which acknowledges only the caller's own
 * rows. The done state is shown from a server-confirmed
 * safety_notifications.acknowledged_at ONLY: the one the page read from the
 * row, or the one the ack route answered with — never from the click itself.
 */
export function AcknowledgeNotice({
  reviewId,
  acknowledgedAt,
  labels,
}: {
  reviewId: string;
  /** safety_notifications.acknowledged_at as the page read it, or null. */
  acknowledgedAt: string | null;
  labels: AcknowledgeNoticeLabels;
}) {
  const [phase, setPhase] = React.useState<"idle" | "working" | "done" | "error">(acknowledgedAt ? "done" : "idle");

  const acknowledge = async () => {
    setPhase("working");
    try {
      const res = await fetch(`/api/safety/notice/${encodeURIComponent(reviewId)}/ack`, {
        method: "POST",
        headers: { "content-type": "application/json" },
      });
      const body = (await res.json().catch(() => null)) as
        | { status: "success"; data?: { acknowledgedAt?: string | null } }
        | { status: "error" }
        | null;
      const confirmedAt = res.ok && body?.status === "success" ? body.data?.acknowledgedAt : null;
      setPhase(confirmedAt ? "done" : "error");
    } catch {
      setPhase("error");
    }
  };

  if (phase === "done") {
    return (
      <p role="status" className="rounded-[14px] border border-success/40 bg-success/10 px-4 py-3 text-[14px] font-bold text-ink" data-testid="safety-notice-ack-done">
        {labels.done}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" onClick={acknowledge} loading={phase === "working"} disabled={phase === "working"} data-testid="safety-notice-ack">
        {phase === "working" ? labels.working : labels.button}
      </Button>
      {phase === "error" && (
        <p role="alert" className="text-[13px] font-bold text-error" data-testid="safety-notice-ack-failed">
          {labels.failed}
        </p>
      )}
    </div>
  );
}

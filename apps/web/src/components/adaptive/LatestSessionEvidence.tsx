"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { getLatestSessionAdaptiveSummary, getSessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { Card } from "@/components/primitives/Card";
import { EvidenceTriad, LastingVsDone, NextChangeList, PermissionLanes, RecentChanges, SessionHeader, TaskSupportEvidence } from "./SessionPanels";

/**
 * WS8 F — the evidence panels for the latest completed session (or the one
 * named by ?session=). Honest absence: "no completed lesson yet" on a 404,
 * nothing at all when learning-svc is not configured here.
 */
export function LatestSessionEvidence({ learnerId }: { learnerId: string }) {
  const t = useTranslations("adaptive.progress");
  const params = useSearchParams();
  const sessionId = params?.get("session") ?? null;
  const r = useResult(
    () => (sessionId ? getSessionAdaptiveSummary(learnerId, sessionId) : getLatestSessionAdaptiveSummary(learnerId)),
    [learnerId, sessionId],
  );
  if (r.status === "loading") return <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-hidden />;
  if (r.status === "error") {
    const code = r.error?.code;
    if (code === "no_completed_session" || code === "session_not_found" || code === "NOT_FOUND") {
      return (
        <Card padding="md">
          <p className="text-[13px] text-muted">{t("noneYet")}</p>
        </Card>
      );
    }
    return null;
  }
  const s = r.data;
  if (!s) return null;
  return (
    <div className="space-y-4">
      <SessionHeader s={s} learnerId={learnerId} />
      <EvidenceTriad s={s} />
      <TaskSupportEvidence learnerId={learnerId} />
      <div className="grid gap-4 md:grid-cols-2">
        <NextChangeList s={s} />
        <LastingVsDone s={s} />
      </div>
      <RecentChanges s={s} />
      <PermissionLanes learnerId={learnerId} s={s} />
    </div>
  );
}

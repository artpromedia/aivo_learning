"use client";
import { useTranslations } from "next-intl";

import { StatStrip } from "@/components/ui/StatStrip";
import { ReadSourceStatus } from "@/components/platform-admin-a/ReadSourceStatus";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { FOCUS_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import type { FocusOpsSummary } from "@/lib/platform-api/types";
import { focusCount, focusSum, liveFocusEntitlements } from "./focus-evidence";

export function FocusSummary({ summary: s }: { summary: FocusOpsSummary }) {
  const copy = useTranslations("paA.focusOps");
  const releaseFailures = focusSum(s.releases?.last7d?.failed, s.releases?.last7d?.timedOut);
  const live = liveFocusEntitlements(s.entitlements?.byStatus);
  const active = focusCount(s.sessions?.active);
  const latency = focusCount(s.releases?.slaMs?.p95);
  const incomplete = [releaseFailures, live, active, latency].some((value) => value === null);
  const missing = [releaseFailures, live, active, latency].every((value) => value === null);
  const num = (value: number | null) => value === null ? null : String(value);
  return (
    <>
      <ReadSourceStatus sourceId={FOCUS_SOURCE_IDS.summary} failed={missing} partial={incomplete && !missing} />
      <StatStrip sourceId={FOCUS_SOURCE_IDS.summary} items={[
        { label: copy("activeSessions"), value: num(active), tone: active === null ? "neutral" : "info", foot: copy("reportedByTheSummarySource") },
        { label: copy("releaseFailures7d"), value: num(releaseFailures), tone: releaseFailures !== null && releaseFailures > 0 ? "warn" : "neutral", foot: copy("failedAndTimedOutRemoteReleaseCommands") },
        { label: copy("liveEntitlements"), value: num(live), foot: copy("activeGraceAndBillingRetry") },
        { label: copy("releaseSLAP95"), value: latency === null ? null : `${latency} ms`, foot: copy("completedReleasesInTheLastSevenDays") },
      ]} />
      {incomplete ? <UnavailablePanel title={copy("someFocusMetricsAreUnavailable")} reason={copy("aSummarySourceOrLatencySampleIs")} /> : null}
    </>
  );
}

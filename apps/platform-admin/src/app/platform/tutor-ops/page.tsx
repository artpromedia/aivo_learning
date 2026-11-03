import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getTutorOpsReadiness } from "@/lib/platform-api/tutor-ops";
import { deriveTutorOpsBanner } from "@/lib/platform-api/tutor-ops-shared";
import { TutorOpsClient } from "./TutorOpsClient";
import { getTranslations } from "next-intl/server";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ConsoleNote } from "@/components/platform-admin-b/ConsoleNote";

/**
 * Tutor Agent Operations — the 14-tutor readiness/control matrix.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 * Backend: tutor-svc GET /api/tutor/agent/ops/readiness (agentOps.ts) — the
 * console renders ONLY signals that endpoint actually serves; a withheld
 * matrix (503) renders as unavailable, never as an all-clear.
 */
export default async function TutorOpsPage() {
  const t = await getTranslations("platformB.tutorOps");
  const view = await requireConsole("tutor-ops");
  const canManage = mayManage(view, "tutor-ops");
  const read = await getTutorOpsReadiness();
  const rows = read.data?.tutors ?? [];
  const banner = deriveTutorOpsBanner(rows);
  const unavailable = read.data == null;
  const engaged = banner.killed.length + banner.paused.length;
  const gated = rows.filter((r) => !r.gate.available).length;
  const turns7d = rows.reduce((sum, r) => sum + r.metrics.turns, 0);

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <ConsoleNote tone="readOnly">{t("readOnlyCallout")}</ConsoleNote>
      <StatStrip
        sourceId={SOURCE_IDS.tutorOpsReadiness}
        items={[
          { label: t("agents"), value: unavailable ? null : String(rows.length) },
          {
            label: t("switches"),
            value: unavailable ? null : String(engaged),
            tone: unavailable
              ? "neutral"
              : banner.level === "killed"
                ? "danger"
                : banner.level === "paused"
                  ? "warn"
                  : "ok",
            foot: unavailable ? undefined : t("switchesFoot", { killed: banner.killed.length, paused: banner.paused.length }),
          },
          {
            label: t("gateWithheld"),
            value: unavailable ? null : String(gated),
            tone: unavailable ? "neutral" : gated > 0 ? "warn" : "ok",
          },
          {
            label: t("turnsWindow", { days: read.data?.windowDays ?? 7 }),
            value: unavailable ? null : String(turns7d),
            foot: unavailable ? undefined : t("turnsFoot"),
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />
      <TutorOpsClient
        matrix={read.data}
        readState={read.state}
        reasonCode={read.reasonCode ?? null}
        canManage={canManage}
        operatorName={view.name}
        operatorEmail={view.email}
      />
    </>
  );
}

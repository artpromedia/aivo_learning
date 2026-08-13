import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getTutorOpsReadiness } from "@/lib/platform-api/tutor-ops";
import { deriveTutorOpsBanner } from "@/lib/platform-api/tutor-ops-shared";
import { TutorOpsClient } from "./TutorOpsClient";

/**
 * Tutor Agent Operations — the 14-tutor readiness/control matrix.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 * Backend: tutor-svc GET /api/tutor/agent/ops/readiness (agentOps.ts) — the
 * console renders ONLY signals that endpoint actually serves; a withheld
 * matrix (503) renders as unavailable, never as an all-clear.
 */
export default async function TutorOpsPage() {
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
        title="Tutor operations"
        subtitle="Per-tutor agent readiness, operator switches (pause / kill), serving gate, and sanitised decision traces — tutor-svc's real ops surface, nothing invented."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Tutor agents", value: unavailable ? null : String(rows.length) },
          {
            label: "Switches engaged",
            value: unavailable ? null : String(engaged),
            tone: banner.level === "killed" ? "danger" : banner.level === "paused" ? "warn" : "ok",
            foot: unavailable ? undefined : `${banner.killed.length} killed · ${banner.paused.length} paused`,
          },
          {
            label: "Gate withheld",
            value: unavailable ? null : String(gated),
            tone: gated > 0 ? "warn" : "ok",
          },
          {
            label: `Turns (${read.data?.windowDays ?? 7}d)`,
            value: unavailable ? null : String(turns7d),
            foot: unavailable ? undefined : "from tutor_decision_traces aggregates",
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

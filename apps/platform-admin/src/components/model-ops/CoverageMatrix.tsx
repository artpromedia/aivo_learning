// 14-tutor coverage matrix (screen 04, spec 09 floors) — server-renderable,
// stateless. Reads per tutor: a large Nova or Sage slice can never hide weak
// coverage for another tutor. Honesty rules:
//   · ALL 14 tutors render — a tutor the coverage read did not serve renders
//     a full em-dash row ("an absence, not zero examples");
//   · every unmeasured cell is an em-dash with a "not a zero" title;
//   · a floor can only PASS on measured evidence (coverageFloorState);
//   · the header chip states EXACT counts (below floor / unmeasured), never
//     a rounded-up "all covered" claim.
import { IntelBadge } from "@/components/intel/IntelChrome";
import { ReadinessChip } from "@/components/tutor-ops/TutorOpsBits";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import {
  COVERAGE_FLOORS,
  coverageFloorFailures,
  coverageFloorState,
  type ModelOpsCoverageRow,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

const TH_CLS =
  "border-b border-plane-100 px-3 py-2 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400";
const TD_CLS = "border-b border-plane-50 px-3 py-1.5";

function Dash({ title }: { title: string }) {
  return (
    <span className="font-semibold text-slate-300" title={title} aria-label={title}>
      —
    </span>
  );
}

/** Percent cell with a mini floor bar; null renders the honest em-dash. */
function FloorCell({ value, floor }: { value: number | null; floor: number }) {
  if (value == null) return <Dash title={COPY.modelOps.coverageCellNotMeasured} />;
  const below = value < floor;
  const color = below ? "bg-red-500" : "bg-emerald-500";
  const text = below ? "text-red-700" : "text-emerald-700";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="h-[5px] w-[52px] overflow-hidden rounded-full bg-plane-100" aria-hidden>
        <span className={cn("block h-[5px] rounded-full", color)} style={{ width: `${Math.min(value, 100)}%` }} />
      </span>
      <span className={cn("text-[10.5px] font-bold tabular-nums", text)}>
        {value}%{below ? ` (floor ${floor}%)` : ""}
      </span>
    </span>
  );
}

function PctCell({ value }: { value: number | null }) {
  if (value == null) return <Dash title={COPY.modelOps.coverageCellNotMeasured} />;
  return <span className="text-[10.5px] font-bold tabular-nums text-slate-500">{value}%</span>;
}

function CountCell({ value }: { value: number | null }) {
  if (value == null) return <Dash title={COPY.modelOps.coverageCellNotMeasured} />;
  return <span className="font-mono text-[11px] tabular-nums text-slate-500">{value.toLocaleString()}</span>;
}

export function CoverageMatrix({ rows }: { rows: ModelOpsCoverageRow[] }) {
  const byTutor = new Map(rows.map((r) => [r.tutorKey, r]));
  const belowFloor = TUTOR_OPS_KEYS.filter((k) => {
    const row = byTutor.get(k);
    return row != null && coverageFloorState(row) === "below_floor";
  });
  const unmeasured = TUTOR_OPS_KEYS.filter((k) => {
    const row = byTutor.get(k);
    return row == null || coverageFloorState(row) === "not_measured";
  });

  return (
    <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-baseline gap-2.5 px-5 pb-2.5 pt-4">
        <h2 className="font-heading text-base font-semibold text-ink">14-tutor coverage matrix</h2>
        <span className="text-[11.5px] font-semibold text-slate-400">
          {COPY.modelOps.coverageFloorsCaption}
        </span>
        <span className="ml-auto flex flex-wrap gap-1.5">
          {belowFloor.length > 0 ? (
            <IntelBadge tone="danger">{COPY.modelOps.coverageBelowFloor(belowFloor.length)}</IntelBadge>
          ) : null}
          {unmeasured.length > 0 ? (
            <IntelBadge tone="warn" title={COPY.modelOps.coverageNotMeasured(unmeasured.length)}>
              {unmeasured.length} unmeasured
            </IntelBadge>
          ) : null}
          {belowFloor.length === 0 && unmeasured.length === 0 ? (
            <IntelBadge tone="ok">all 14 measured at or above floor</IntelBadge>
          ) : null}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] border-collapse">
          <caption className="sr-only">
            Per-tutor training-data coverage against the certification floors
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cn(TH_CLS, "pl-5")}>Tutor</th>
              <th scope="col" className={cn(TH_CLS, "text-right")}>Examples</th>
              <th scope="col" className={cn(TH_CLS, "text-right")}>Approved</th>
              <th scope="col" className={TH_CLS}>Grade</th>
              <th scope="col" className={TH_CLS}>Functioning L1–L5</th>
              <th scope="col" className={TH_CLS}>Tools</th>
              <th scope="col" className={TH_CLS}>Fallback</th>
              <th scope="col" className={TH_CLS}>Safety</th>
              <th scope="col" className={TH_CLS}>Indep. / supported</th>
              <th scope="col" className={TH_CLS}>Reviewer</th>
              <th scope="col" className={cn(TH_CLS, "pr-5")}>Readiness</th>
            </tr>
          </thead>
          <tbody>
            {TUTOR_OPS_KEYS.map((key) => {
              const meta = tutorOpsMeta(key);
              const row = byTutor.get(key);
              const floorState = row == null ? "not_measured" : coverageFloorState(row);
              return (
                <tr key={key} className={cn(floorState === "below_floor" && "bg-red-50/50")}>
                  <td className={cn(TD_CLS, "whitespace-nowrap pl-5")}>
                    <span className="mr-1.5" aria-hidden>{meta.emoji}</span>
                    <span className="text-[12px] font-extrabold text-ink">{meta.name}</span>{" "}
                    <span className="text-[10.5px] font-semibold text-slate-400">{meta.subject}</span>
                  </td>
                  {row == null ? (
                    <>
                      <td className={cn(TD_CLS, "text-right")}>
                        <Dash title={COPY.modelOps.coverageTutorMissing} />
                      </td>
                      {Array.from({ length: 8 }, (_, i) => (
                        <td key={i} className={TD_CLS}>
                          <Dash title={COPY.modelOps.coverageTutorMissing} />
                        </td>
                      ))}
                      <td className={cn(TD_CLS, "pr-5")}>
                        <IntelBadge tone="warn" title={COPY.modelOps.coverageTutorMissing}>
                          not measured
                        </IntelBadge>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className={cn(TD_CLS, "text-right")}>
                        <CountCell value={row.examples} />
                      </td>
                      <td className={cn(TD_CLS, "text-right")}>
                        <CountCell value={row.approvedExamples} />
                      </td>
                      <td className={cn(TD_CLS, "whitespace-nowrap")}>
                        <FloorCell value={row.gradePct} floor={COVERAGE_FLOORS.gradePct} />
                      </td>
                      <td className={cn(TD_CLS, "whitespace-nowrap")}>
                        <FloorCell value={row.functioningPct} floor={COVERAGE_FLOORS.functioningPct} />
                      </td>
                      <td className={cn(TD_CLS, "whitespace-nowrap")}>
                        <FloorCell value={row.toolPct} floor={COVERAGE_FLOORS.toolPct} />
                      </td>
                      <td className={TD_CLS}>
                        <PctCell value={row.fallbackPct} />
                      </td>
                      <td className={cn(TD_CLS, "whitespace-nowrap")}>
                        <FloorCell value={row.safetyPct} floor={COVERAGE_FLOORS.safetyPct} />
                      </td>
                      <td className={TD_CLS}>
                        <PctCell value={row.independentVsSupportedPct} />
                      </td>
                      <td className={cn(TD_CLS, "text-[11px] font-semibold text-slate-500")}>
                        {row.reviewer ?? <Dash title="reviewer unassigned" />}
                      </td>
                      <td className={cn(TD_CLS, "pr-5")}>
                        {row.readiness != null ? (
                          <ReadinessChip state={row.readiness} />
                        ) : floorState === "below_floor" ? (
                          <IntelBadge tone="danger">below floor</IntelBadge>
                        ) : floorState === "not_measured" ? (
                          <IntelBadge tone="warn" title={COPY.modelOps.coverageCellNotMeasured}>
                            not measured
                          </IntelBadge>
                        ) : (
                          <IntelBadge tone="ok">ready</IntelBadge>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {belowFloor.length > 0 ? (
        <div className="border-t border-plane-100 px-5 py-2.5 text-[11px] font-semibold text-slate-400">
          {belowFloor
            .map((k) => {
              const row = byTutor.get(k);
              const failures = row == null ? [] : coverageFloorFailures(row);
              return `${tutorOpsMeta(k).name}: ${failures.join(" + ")} below floor`;
            })
            .join(" · ")}{" "}
          — <b className="text-red-700">blocking certification for those tutors</b>, regardless of any
          larger tutor&apos;s slice.
        </div>
      ) : null}
    </section>
  );
}

import * as React from "react";
import type { PublicModeledReportingExample } from "@aivo/case-study-kit/publicProjection";

/**
 * Accessible SVG modeled reporting graphics for `/testimonials` and `/case-study`.
 *
 * Requirements (01_Web_Frontend.md #5, Aivo_Marketing_Visual_Direction.pdf Board 4):
 *   - Chart 1 (12-week trajectory): shows ONLY independent mastery points (solid
 *     brand violet) and assisted accuracy % (dashed teal) — omits the incompatible
 *     scaffolding scale.
 *   - Chart 2 (5-domain comparison): horizontal dumbbell/range chart comparing
 *     Week 1 vs Week 12 across all 5 learning areas.
 *   - Both graphics carry visible "Illustration • Calibrated digital-twin data"
 *     badges preserved in print, accessible <title> + <desc>, and expandable
 *     HTML data tables.
 *   - Zero hardcoded hex colors (strictly semantic CSS custom properties).
 */

export function ModeledProgressCharts({
  example,
}: {
  example: PublicModeledReportingExample;
}) {
  const { weeklyReporting, domainComparison } = example;

  // Chart 1 SVG coordinates: viewBox 0 0 560 270
  const c1Left = 48;
  const c1Right = 532;
  const c1Top = 36;
  const c1Bottom = 212;
  const c1W = c1Right - c1Left;
  const c1H = c1Bottom - c1Top;

  const xForWeek = (week: number) =>
    c1Left + ((week - 1) / Math.max(1, weeklyReporting.points.length - 1)) * c1W;
  const yForScore = (val: number) => c1Bottom - (Math.max(0, Math.min(100, val)) / 100) * c1H;

  const masteryPath = weeklyReporting.points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xForWeek(p.week).toFixed(1)} ${yForScore(p.independentMasteryPoints).toFixed(1)}`)
    .join(" ");

  const assistedPath = weeklyReporting.points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xForWeek(p.week).toFixed(1)} ${yForScore(p.assistedAccuracyPct).toFixed(1)}`)
    .join(" ");

  // Chart 2 SVG coordinates: viewBox 0 0 560 250
  const c2Left = 176;
  const c2Right = 520;
  const c2W = c2Right - c2Left;
  const xForDomainVal = (val: number) => c2Left + (Math.max(0, Math.min(100, val)) / 100) * c2W;

  return (
    <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2" data-testid="modeled-progress-charts">
      {/* Chart 1: 12-week weekly reporting illustration */}
      <article className="flex flex-col justify-between rounded-2xl border border-subtle bg-card p-6 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-bold text-ink">
              {weeklyReporting.title}
            </h3>
            <span
              data-testid="weekly-chart-illustration-badge"
              className="rounded-full border border-subtle bg-surface px-3 py-1 font-body text-xs font-bold text-muted-strong print:border print:text-ink"
            >
              {weeklyReporting.badgeLabel}
            </span>
          </div>
          <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">
            {weeklyReporting.caption}
          </p>

          <figure className="mt-4">
            <svg
              role="img"
              aria-labelledby="weekly-chart-title weekly-chart-desc"
              data-testid="weekly-reporting-svg"
              viewBox="0 0 560 270"
              className="h-auto w-full"
            >
              <title id="weekly-chart-title">{weeklyReporting.title}</title>
              <desc id="weekly-chart-desc">
                {weeklyReporting.caption} Week 1 starts at{" "}
                {weeklyReporting.points[0]?.independentMasteryPoints} independent mastery points and{" "}
                {weeklyReporting.points[0]?.assistedAccuracyPct}% assisted accuracy; Week 12 reaches{" "}
                {weeklyReporting.points.at(-1)?.independentMasteryPoints} points and{" "}
                {weeklyReporting.points.at(-1)?.assistedAccuracyPct}%.
              </desc>

              {/* Horizontal gridlines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = yForScore(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={c1Left}
                      y1={y}
                      x2={c1Right}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <text
                      x={c1Left - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--fg-3)"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* X-axis week ticks */}
              {weeklyReporting.points.map((p) => (
                <text
                  key={p.week}
                  x={xForWeek(p.week)}
                  y={c1Bottom + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="var(--fg-3)"
                >
                  W{p.week}
                </text>
              ))}

              {/* Assisted accuracy % (dashed teal line) */}
              <path
                d={assistedPath}
                fill="none"
                stroke="var(--status-ok-fg)"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              {weeklyReporting.points.map((p) => (
                <circle
                  key={`a-${p.week}`}
                  cx={xForWeek(p.week)}
                  cy={yForScore(p.assistedAccuracyPct)}
                  r="3.5"
                  fill="var(--surface-card)"
                  stroke="var(--status-ok-fg)"
                  strokeWidth="2"
                />
              ))}

              {/* Independent mastery score (solid brand violet line) */}
              <path
                d={masteryPath}
                fill="none"
                stroke="var(--brand-600)"
                strokeWidth="3"
              />
              {weeklyReporting.points.map((p) => (
                <circle
                  key={`m-${p.week}`}
                  cx={xForWeek(p.week)}
                  cy={yForScore(p.independentMasteryPoints)}
                  r="4"
                  fill="var(--brand-600)"
                />
              ))}

              {/* In-graphic legend so print/export always preserves series identity */}
              <g transform={`translate(${c1Left}, 14)`}>
                <line x1="0" y1="0" x2="18" y2="0" stroke="var(--brand-600)" strokeWidth="3" />
                <text x="24" y="4" fontSize="11" fontWeight="700" fill="var(--fg-1)">
                  {weeklyReporting.units.independentMastery}
                </text>
                <line
                  x1="270"
                  y1="0"
                  x2="288"
                  y2="0"
                  stroke="var(--status-ok-fg)"
                  strokeWidth="2.5"
                  strokeDasharray="5 3"
                />
                <text x="294" y="4" fontSize="11" fontWeight="700" fill="var(--fg-1)">
                  {weeklyReporting.units.assistedAccuracy}
                </text>
              </g>
            </svg>
          </figure>
        </div>

        <details className="mt-4 rounded-xl border border-subtle bg-surface px-4 py-3">
          <summary className="cursor-pointer font-body text-xs font-bold text-ink">
            View accessible 12-week data table (illustrative digital-twin values)
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left font-body text-xs">
              <thead>
                <tr className="border-b border-subtle text-muted-strong">
                  <th scope="col" className="py-1.5 pe-3">Week</th>
                  <th scope="col" className="py-1.5 pe-3">Independent mastery (pts)</th>
                  <th scope="col" className="py-1.5">Assisted accuracy (%)</th>
                </tr>
              </thead>
              <tbody>
                {weeklyReporting.points.map((p) => (
                  <tr key={p.week} className="border-b border-subtle/60">
                    <th scope="row" className="py-1 pe-3 font-semibold text-ink">Week {p.week}</th>
                    <td className="py-1 pe-3 text-ink-2">{p.independentMasteryPoints}</td>
                    <td className="py-1 text-ink-2">{p.assistedAccuracyPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </article>

      {/* Chart 2: 5-domain Week 1 vs Week 12 comparison */}
      <article className="flex flex-col justify-between rounded-2xl border border-subtle bg-card p-6 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-bold text-ink">
              {domainComparison.title}
            </h3>
            <span
              data-testid="domain-chart-illustration-badge"
              className="rounded-full border border-subtle bg-surface px-3 py-1 font-body text-xs font-bold text-muted-strong print:border print:text-ink"
            >
              {domainComparison.badgeLabel}
            </span>
          </div>
          <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">
            {domainComparison.caption}
          </p>

          <figure className="mt-4">
            <svg
              role="img"
              aria-labelledby="domain-chart-title domain-chart-desc"
              data-testid="domain-comparison-svg"
              viewBox="0 0 560 250"
              className="h-auto w-full"
            >
              <title id="domain-chart-title">{domainComparison.title}</title>
              <desc id="domain-chart-desc">
                {domainComparison.caption}{" "}
                {domainComparison.domains
                  .map((d) => `${d.label}: Week 1 ${d.week1Points}, Week 12 ${d.week12Points}`)
                  .join("; ")}
              </desc>

              {/* Vertical scale grid */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const x = xForDomainVal(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={34}
                      x2={x}
                      y2={212}
                      stroke="var(--border-subtle)"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={230}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--fg-3)"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Legend */}
              <g transform={`translate(${c2Left}, 14)`}>
                <circle cx="5" cy="0" r="5" fill="var(--surface-card)" stroke="var(--fg-3)" strokeWidth="2" />
                <text x="16" y="4" fontSize="11" fontWeight="700" fill="var(--fg-2)">
                  Week 1 mean
                </text>
                <circle cx="122" cy="0" r="5.5" fill="var(--brand-600)" />
                <text x="133" y="4" fontSize="11" fontWeight="700" fill="var(--fg-1)">
                  Week 12 mean ({domainComparison.unit})
                </text>
              </g>

              {/* 5 domain dumbbell rows */}
              {domainComparison.domains.map((d, idx) => {
                const y = 58 + idx * 34;
                const x1 = xForDomainVal(d.week1Points);
                const x2 = xForDomainVal(d.week12Points);
                return (
                  <g key={d.key}>
                    <text
                      x={c2Left - 12}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="12"
                      fontWeight="700"
                      fill="var(--fg-1)"
                    >
                      {d.label}
                    </text>
                    <line
                      x1={x1}
                      y1={y}
                      x2={x2}
                      y2={y}
                      stroke="var(--brand-400)"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <circle
                      cx={x1}
                      cy={y}
                      r="5"
                      fill="var(--surface-card)"
                      stroke="var(--fg-3)"
                      strokeWidth="2"
                    />
                    <circle cx={x2} cy={y} r="6" fill="var(--brand-600)" />
                    <text
                      x={x2 + 10}
                      y={y + 4}
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--fg-1)"
                    >
                      {d.week1Points} → {d.week12Points}
                    </text>
                  </g>
                );
              })}
            </svg>
          </figure>
        </div>

        <details className="mt-4 rounded-xl border border-subtle bg-surface px-4 py-3">
          <summary className="cursor-pointer font-body text-xs font-bold text-ink">
            View accessible 5-area data table (illustrative digital-twin values)
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left font-body text-xs">
              <thead>
                <tr className="border-b border-subtle text-muted-strong">
                  <th scope="col" className="py-1.5 pe-3">Learning area</th>
                  <th scope="col" className="py-1.5 pe-3">Week 1 (pts)</th>
                  <th scope="col" className="py-1.5">Week 12 (pts)</th>
                </tr>
              </thead>
              <tbody>
                {domainComparison.domains.map((d) => (
                  <tr key={d.key} className="border-b border-subtle/60">
                    <th scope="row" className="py-1 pe-3 font-semibold text-ink">{d.label}</th>
                    <td className="py-1 pe-3 text-ink-2">{d.week1Points}</td>
                    <td className="py-1 font-semibold text-ink">{d.week12Points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </article>
    </div>
  );
}

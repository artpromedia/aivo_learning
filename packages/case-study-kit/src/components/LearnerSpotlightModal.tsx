"use client";

import React, { useEffect, useState } from "react";
import type {
  BlendedLearnerSummary,
  MonitoringCheckinEvent,
} from "../types";

export interface LearnerSpotlightModalProps {
  learner: BlendedLearnerSummary | null;
  checkinEvent?: MonitoringCheckinEvent;
  onClose: () => void;
  onNavigate?: (direction: "prev" | "next") => void;
}

const DOMAIN_TITLES: Record<string, string> = {
  ELA: "ELA Literacy",
  Math: "Mathematics",
  Science: "Science",
  SEL: "Social-Emotional",
  Speech_Fluency: "Speech Fluency",
};

export function LearnerSpotlightModal({
  learner,
  checkinEvent,
  onClose,
  onNavigate,
}: LearnerSpotlightModalProps) {
  const [chartView, setChartView] = useState<"RADAR" | "BARS">("RADAR");

  useEffect(() => {
    if (!learner) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && onNavigate) onNavigate("prev");
      if (e.key === "ArrowRight" && onNavigate) onNavigate("next");
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [learner, onClose, onNavigate]);

  if (!learner) return null;

  // Pentagon SVG Radar Geometry (cx=150, cy=135, radius=92)
  const cx = 150;
  const cy = 135;
  const maxR = 92;
  const domains = learner.domain_before_after;

  const pointFor = (idx: number, score: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / domains.length;
    const r = (Math.max(0, Math.min(100, score)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      labelX: cx + (maxR + 26) * Math.cos(angle),
      labelY: cy + (maxR + 18) * Math.sin(angle),
    };
  };

  const beforePolygon = domains
    .map((d, i) => {
      const p = pointFor(i, d.before_mastery);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  const afterPolygon = domains
    .map((d, i) => {
      const p = pointFor(i, d.after_mastery);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-modal-title"
      data-testid="learner-spotlight-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7"
      >
        {/* TOP HEADER & PREV/NEXT CONTROLS */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-800">
                {learner.learning_profile}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {learner.developmental_band}
              </span>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                De-Identified Twin
              </span>
            </div>
            <h2
              id="spotlight-modal-title"
              className="mt-2 font-mono text-2xl font-extrabold text-slate-900"
            >
              Case Card: {learner.learner_id}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              <strong>Virtual Brain Config:</strong> {learner.accommodation_summary}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {onNavigate && (
              <>
                <button
                  type="button"
                  aria-label="Previous learner"
                  onClick={() => onNavigate("prev")}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  aria-label="Next learner"
                  onClick={() => onNavigate("next")}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Next →
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="Close spotlight modal"
              data-testid="close-spotlight-modal"
              onClick={onClose}
              className="ml-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Close ✕
            </button>
          </div>
        </div>

        {/* 4-PILLAR BEFORE -> AFTER SUMMARY STRIP */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="block text-[10.5px] font-bold uppercase text-slate-500">
              Unassisted Mastery
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-slate-800">
              {learner.before_mastery} →{" "}
              <span className="text-indigo-700">{learner.after_mastery} pts</span>
            </p>
            <span className="font-mono text-xs font-bold text-emerald-700">
              +{learner.net_mastery_gain} pts
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="block text-[10.5px] font-bold uppercase text-slate-500">
              Grade Deficit (GLE)
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-slate-800">
              <span className="text-rose-600">{learner.before_gle_gap}</span> →{" "}
              <span>{learner.after_gle_gap}G</span>
            </p>
            <span className="font-mono text-xs font-bold text-emerald-700">
              {learner.gle_gap_closed} GLE closed
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="block text-[10.5px] font-bold uppercase text-slate-500">
              Task Completion
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-slate-800">
              {learner.before_completion_pct}% →{" "}
              <span className="text-emerald-700">{learner.after_completion_pct}%</span>
            </p>
            <span className="text-[11px] text-slate-500">Independent persistence</span>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <span className="block text-[10.5px] font-bold uppercase text-amber-900">
              Scaffolding Offset
            </span>
            <p className="mt-1 font-mono text-sm font-bold text-amber-950">
              {learner.before_scaffolding_gle}G → {learner.after_scaffolding_gle}G
            </p>
            <span className="text-[11px] text-amber-900">
              {learner.rigor_step_ups} rigor step-ups
            </span>
          </div>
        </div>

        {/* MIDDLE: 5-DOMAIN RADAR / BAR SHIFT + 4-STAGE MILESTONE LADDER */}
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
          <div className="rounded-xl border border-slate-200 p-4 md:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                5-Domain Before vs. After Shift
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChartView("RADAR")}
                  className={`rounded-md px-2.5 py-1 ${
                    chartView === "RADAR" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Radar Polygon
                </button>
                <button
                  type="button"
                  onClick={() => setChartView("BARS")}
                  className={`rounded-md px-2.5 py-1 ${
                    chartView === "BARS" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  Shift Bars
                </button>
              </div>
            </div>

            {chartView === "RADAR" ? (
              <div className="mt-2">
                <svg
                  viewBox="0 0 300 265"
                  data-testid="spotlight-radar-svg"
                  className="mx-auto h-60 w-full max-w-[320px]"
                >
                  {/* Concentric 25 / 50 / 75 / 100 rings */}
                  {[25, 50, 75, 100].map((ring) => {
                    const pts = domains
                      .map((_, i) => {
                        const p = pointFor(i, ring);
                        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                      })
                      .join(" ");
                    return (
                      <polygon
                        key={ring}
                        points={pts}
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* Spokes & Domain Labels */}
                  {domains.map((d, i) => {
                    const outer = pointFor(i, 100);
                    return (
                      <g key={d.domain}>
                        <line
                          x1={cx}
                          y1={cy}
                          x2={outer.x}
                          y2={outer.y}
                          stroke="#cbd5e1"
                          strokeDasharray="2 2"
                        />
                        <text
                          x={outer.labelX}
                          y={outer.labelY}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight="600"
                          fill="#334155"
                        >
                          {DOMAIN_TITLES[d.domain] ?? d.domain}
                        </text>
                      </g>
                    );
                  })}

                  {/* Week 1 Before Polygon */}
                  <polygon
                    points={beforePolygon}
                    fill="rgba(148, 163, 184, 0.28)"
                    stroke="#64748b"
                    strokeWidth="2"
                    strokeDasharray="4 2"
                  />

                  {/* Week 12 After Polygon */}
                  <polygon
                    points={afterPolygon}
                    fill="rgba(79, 70, 229, 0.24)"
                    stroke="#4f46e5"
                    strokeWidth="2.6"
                  />
                </svg>

                <div className="flex justify-center gap-5 text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-400" /> Before
                    (Week 1)
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold text-indigo-700">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-600" /> After
                    (Week 12)
                  </span>
                </div>
              </div>
            ) : (
              <div data-testid="spotlight-bars-view" className="mt-4 space-y-3">
                {domains.map((d) => (
                  <div key={d.domain}>
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {DOMAIN_TITLES[d.domain] ?? d.domain}
                      </span>
                      <span className="font-mono">
                        {d.before_mastery} →{" "}
                        <strong className="text-indigo-700">{d.after_mastery}</strong>{" "}
                        <span className="font-bold text-emerald-700">(+{d.net_gain})</span>
                      </span>
                    </div>
                    <div className="relative mt-1 h-2.5 w-full rounded-full bg-slate-100">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-slate-300"
                        style={{ width: `${Math.min(100, d.before_mastery)}%` }}
                      />
                      <div
                        className="absolute inset-y-0 rounded-full bg-indigo-600"
                        style={{
                          left: `${Math.min(100, d.before_mastery)}%`,
                          width: `${Math.max(0, d.after_mastery - d.before_mastery)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT 5 COLS: 4-STAGE MILESTONE PROGRESSION + CHECK-IN LOG */}
          <div className="flex flex-col justify-between space-y-4 md:col-span-5">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                12-Week Calibration Milestones
              </h3>
              <div className="mt-3 space-y-2.5">
                {learner.milestone_checkpoints.map((ms) => (
                  <div
                    key={ms.pilot_week}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-700">{ms.stage_label}</span>
                    <div className="text-right font-mono">
                      <span className="font-bold text-indigo-700">{ms.mastery} pts</span>
                      <span className="ml-2 text-[11px] text-amber-800">
                        ({ms.scaffolding_gle}G)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {checkinEvent ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs">
                <p className="font-bold text-amber-950">
                  Educator / Parent Check-In (Pilot Week {checkinEvent.pilot_week})
                </p>
                <p className="mt-1 text-amber-900">
                  Reviewed in <strong>{checkinEvent.review_time_seconds}s</strong> • Resulting 4-wk
                  mastery recovery: <strong>+{checkinEvent.post_4wk_lift_pts} pts</strong>.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                <p className="font-bold">Zero Manual Escalation Needed</p>
                <p className="mt-0.5 text-emerald-900">
                  Autonomously progressed across {learner.rigor_step_ups} Virtual Brain rigor
                  step-ups.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

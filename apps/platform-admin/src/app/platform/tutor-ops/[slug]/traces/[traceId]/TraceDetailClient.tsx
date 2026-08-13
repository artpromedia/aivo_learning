"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MonoCode } from "@/components/intel/IntelChrome";
import { FieldList } from "@/components/ui/Drawer";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import type { TutorTraceDetail } from "@/lib/platform-api/tutor-ops-shared";

/**
 * Single sanitised trace island.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP)
 * — renders exactly the single-trace allowlist (list fields + envelope
 * bindings). Fields the allowlist deliberately excludes (rationale, action
 * payload, observation digest) are NAMED as excluded, so an operator knows
 * the absence is a privacy decision, not missing instrumentation.
 */
export function TraceDetailClient({
  trace,
  tutorKey,
  tutorName,
}: {
  trace: TutorTraceDetail;
  tutorKey: string;
  tutorName: string;
}) {
  const decisionClass = trace.decision.split(":")[0];
  return (
    <>
      <Link
        href={`/platform/tutor-ops/${tutorKey}`}
        className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-400 hover:text-slate-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {tutorName} operations
      </Link>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Turn decision
          </h3>
          <div className="mt-2">
            <FieldList
              rows={[
                { k: "Trace id", v: <MonoCode>{trace.id}</MonoCode> },
                { k: "Sequence", v: String(trace.seq) },
                {
                  k: "Decision",
                  v: (
                    <span title="accepted | rejected:<reason> | fallback:<reason> | skipped:<reason> — the deterministic policy/guard verdict class rides in this string">
                      <MonoCode>{trace.decision}</MonoCode>
                    </span>
                  ),
                },
                { k: "Decision class", v: <MonoCode>{decisionClass}</MonoCode> },
                {
                  k: "Action kind",
                  v: trace.actionKind ? (
                    <MonoCode>{trace.actionKind}</MonoCode>
                  ) : (
                    <NotInstrumented label="No validated action on this turn (fallback/rejected) — an honest null" />
                  ),
                },
                { k: "Rung", v: trace.rung },
                {
                  k: "Fallback reason",
                  v: trace.fallbackReason ? (
                    <MonoCode>{trace.fallbackReason}</MonoCode>
                  ) : (
                    <span className="text-slate-400">none</span>
                  ),
                },
                { k: "Latency", v: `${trace.latencyMs} ms` },
                { k: "Recorded at", v: trace.createdAt },
              ]}
            />
          </div>
          <p className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 px-3 py-2 text-[11.5px] font-semibold leading-snug text-slate-500">
            Excluded by the sanitisation allowlist (a privacy decision, not a gap): the model
            rationale, the full action payload, and the observation digest never leave tutor-svc.
            Per-gate verdict details are not exposed by the ops API — only the decision string above.
          </p>
        </div>

        <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Envelope bindings (exact versions this turn was decided under)
          </h3>
          <div className="mt-2">
            <FieldList
              rows={[
                {
                  k: "Profile version",
                  v: trace.profileVersion ? (
                    <MonoCode>{trace.profileVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded (pre-program trace row)" />
                  ),
                },
                {
                  k: "Policy version",
                  v: trace.policyVersion ? (
                    <MonoCode>{trace.policyVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded (pre-program trace row)" />
                  ),
                },
                {
                  k: "Prompt version",
                  v: trace.promptVersion ? (
                    <MonoCode>{trace.promptVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded (pre-program trace row)" />
                  ),
                },
                {
                  k: "Serving mode",
                  v: trace.servingMode ? (
                    <MonoCode>{trace.servingMode}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded (pre-program trace row)" />
                  ),
                },
                {
                  k: "Model id",
                  v: trace.modelId ? (
                    <MonoCode>{trace.modelId}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded — deterministic turns bind no model" />
                  ),
                },
                {
                  k: "Deployment id",
                  v: trace.deploymentId ? (
                    <MonoCode>{trace.deploymentId}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded — no serving deployment bound to this turn" />
                  ),
                },
                {
                  k: "Artifact digest",
                  v: trace.artifactDigest ? (
                    <MonoCode>{trace.artifactDigest}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded — no artifact attribution on this turn" />
                  ),
                },
                {
                  k: "Correlation id",
                  v: trace.correlationId ? (
                    <MonoCode>{trace.correlationId}</MonoCode>
                  ) : (
                    <NotInstrumented label="Not recorded (pre-program trace row)" />
                  ),
                },
              ]}
            />
          </div>
          <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
            An absent binding renders as an em-dash with its reason — never a fabricated version.
          </p>
        </div>
      </section>
    </>
  );
}

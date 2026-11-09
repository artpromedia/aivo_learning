"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("platformB.tutorOps.trace");
  const decisionClass = trace.decision.split(":")[0];
  return (
    <>
      <Link
        href={`/platform/tutor-ops/${tutorKey}`}
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {t("operationsLink", { name: tutorName })}
      </Link>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
          <h3 className="text-xs font-extrabold text-slate-500">
            {t("turnDecision")}</h3>
          <div className="mt-2">
            <FieldList
              rows={[
                { k: t("traceId"), v: <MonoCode>{trace.id}</MonoCode> },
                { k: t("sequence"), v: String(trace.seq) },
                {
                  k: t("decision"),
                  v: (
                    <span title={t("decisionVocabulary", { reason: "<reason>" })}>
                      <MonoCode>{trace.decision}</MonoCode>
                    </span>
                  ),
                },
                { k: t("decisionClass"), v: <MonoCode>{decisionClass}</MonoCode> },
                {
                  k: t("actionKind"),
                  v: trace.actionKind ? (
                    <MonoCode>{trace.actionKind}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("noValidatedAction")} />
                  ),
                },
                { k: t("rung"), v: trace.rung },
                {
                  k: t("fallbackReason"),
                  v: trace.fallbackReason ? (
                    <MonoCode>{trace.fallbackReason}</MonoCode>
                  ) : (
                    <span className="text-slate-500">{t("none")}</span>
                  ),
                },
                { k: t("latency"), v: t("latencyValue", { count: trace.latencyMs }) },
                { k: t("recordedAt"), v: trace.createdAt },
              ]}
            />
          </div>
          <p className="mt-3 rounded-xl border border-plane-100 bg-plane-50/60 px-3 py-2 text-xs font-semibold leading-snug text-slate-500">
            {t("privacyExclusion")}</p>
        </div>

        <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
          <h3 className="text-xs font-extrabold text-slate-500">
            {t("envelopeBindings")}</h3>
          <div className="mt-2">
            <FieldList
              rows={[
                {
                  k: t("profileVersion"),
                  v: trace.profileVersion ? (
                    <MonoCode>{trace.profileVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("notRecordedPreProgramTraceRow")} />
                  ),
                },
                {
                  k: t("policyVersion"),
                  v: trace.policyVersion ? (
                    <MonoCode>{trace.policyVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("notRecordedPreProgramTraceRow")} />
                  ),
                },
                {
                  k: t("promptVersion"),
                  v: trace.promptVersion ? (
                    <MonoCode>{trace.promptVersion}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("notRecordedPreProgramTraceRow")} />
                  ),
                },
                {
                  k: t("servingMode"),
                  v: trace.servingMode ? (
                    <MonoCode>{trace.servingMode}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("notRecordedPreProgramTraceRow")} />
                  ),
                },
                {
                  k: t("modelId"),
                  v: trace.modelId ? (
                    <MonoCode>{trace.modelId}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("modelBindingUnavailable")} />
                  ),
                },
                {
                  k: t("deploymentId"),
                  v: trace.deploymentId ? (
                    <MonoCode>{trace.deploymentId}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("deploymentBindingUnavailable")} />
                  ),
                },
                {
                  k: t("artifactDigest"),
                  v: trace.artifactDigest ? (
                    <MonoCode>{trace.artifactDigest}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("artifactBindingUnavailable")} />
                  ),
                },
                {
                  k: t("correlationId"),
                  v: trace.correlationId ? (
                    <MonoCode>{trace.correlationId}</MonoCode>
                  ) : (
                    <NotInstrumented label={t("notRecordedPreProgramTraceRow")} />
                  ),
                },
              ]}
            />
          </div>
          <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">
            {t("absentBindingNotice")}</p>
        </div>
      </section>
    </>
  );
}

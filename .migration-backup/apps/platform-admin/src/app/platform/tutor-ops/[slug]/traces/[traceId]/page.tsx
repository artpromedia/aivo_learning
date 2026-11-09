import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { getTutorOpsTrace } from "@/lib/platform-api/tutor-ops";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { TraceDetailClient } from "./TraceDetailClient";
import { getTranslations } from "next-intl/server";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";

/**
 * One sanitised decision trace — action kind, decision, gate outcome class,
 * latency, and the envelope's version/serving bindings. Never raw learner
 * content: tutor-svc strips rationale/action payloads server-side and this
 * page renders ONLY what the single-trace allowlist returns.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 * Backend: tutor-svc GET /api/tutor/agent/ops/:tutorKey/traces/:traceId.
 */
export default async function TutorOpsTracePage({
  params,
}: {
  params: Promise<{ slug: string; traceId: string }>;
}) {
  const { slug, traceId } = await params;
  const t = await getTranslations("platformB.tutorTrace");
  await requireConsole("tutor-ops");
  const meta = tutorOpsMeta(slug);

  if (!(TUTOR_OPS_KEYS as readonly string[]).includes(slug)) {
    return (
      <>
        <PageHeader title={t("title")} subtitle={t("subtitle")} />
        <div className="rounded-xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
          {t("unknownTutor")}
        </div>
      </>
    );
  }

  const read = await getTutorOpsTrace(slug, traceId);

  if (read.data == null) {
    const notFound = read.reasonCode === "http_404";
    return (
      <>
        <PageHeader title={`${meta.name} — ${t("title")}`} subtitle={traceId} />
        <div className="rounded-xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
          {notFound ? (
            <>{t("notFound")}</>
          ) : (
            <ReadFailure reason={`${t("subtitle")}${read.reasonCode ? ` (${read.reasonCode})` : ""}`} />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`${meta.name} — ${t("title")}`}
        subtitle={t("subtitle")}
      />
      <TraceDetailClient trace={read.data} tutorKey={slug} tutorName={meta.name} />
    </>
  );
}

import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { MonoCode } from "@/components/intel/IntelChrome";
import { getTutorOpsTrace } from "@/lib/platform-api/tutor-ops";
import { TUTOR_OPS_KEYS, tutorOpsMeta } from "@/lib/platform-api/tutor-ops-shared";
import { TraceDetailClient } from "./TraceDetailClient";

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
  await requireConsole("tutor-ops");
  const meta = tutorOpsMeta(slug);

  if (!(TUTOR_OPS_KEYS as readonly string[]).includes(slug)) {
    return (
      <>
        <PageHeader title="Decision trace" subtitle="Unknown tutor" />
        <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
          &quot;{slug}&quot; is not one of the 14 canonical tutors — there is no ops surface for it.
        </div>
      </>
    );
  }

  const read = await getTutorOpsTrace(slug, traceId);

  if (read.data == null) {
    const notFound = read.reasonCode === "http_404";
    return (
      <>
        <PageHeader title={`${meta.emoji} ${meta.name} — decision trace`} subtitle={traceId} />
        <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
          {notFound ? (
            <>This trace does not exist for {meta.name} (tutor-svc returned a typed not-found).</>
          ) : (
            <>
              This trace could not be read
              {read.reasonCode ? (
                <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
              ) : null}
              . It may exist — the read failed; nothing here is real data.
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`${meta.emoji} ${meta.name} — decision trace`}
        subtitle={`Sanitised turn record read from tutor-svc (${read.source}).`}
      />
      <TraceDetailClient trace={read.data} tutorKey={slug} tutorName={meta.name} />
    </>
  );
}

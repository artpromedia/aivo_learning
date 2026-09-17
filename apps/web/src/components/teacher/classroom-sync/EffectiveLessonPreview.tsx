"use client";

/**
 * D03 — "What a learner will get". The preview calls the SAME effective-
 * target resolver as lesson delivery (R07) via
 * GET /api/learning/teacher/target-preview — never a mockup, never a
 * re-derivation. A degraded resolver renders the same honest state a real
 * lesson would report; the copy says so instead of pretending.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getTargetPreview, type TargetPreviewData } from "@/lib/api/class-sync";
import { Loading } from "@/components/states/Loading";

export interface PreviewLearner {
  id: string;
  name: string;
}

type PreviewState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "loaded"; data: TargetPreviewData }
  | { kind: "error" };

export function EffectiveLessonPreview({
  classId,
  subject,
  learners,
}: {
  /** Omitted for direct (homeschool/out-of-school) contexts — the teaching
   * relationship itself authorizes the preview (D07 reuse). */
  classId?: string;
  subject: string;
  learners: PreviewLearner[];
}) {
  const t = useTranslations("teacher.classSync.preview");
  const [learnerId, setLearnerId] = React.useState<string>("");
  const [state, setState] = React.useState<PreviewState>({ kind: "idle" });
  // B10: every load carries a sequence number; a response that isn't the
  // NEWEST request is discarded, so reverse-order responses can never put
  // an old child's preview under a new context.
  const seqRef = React.useRef(0);

  // B10: a context change (subject or class) clears the result INSTANTLY —
  // old preview content never lingers under another class/subject, and any
  // in-flight response for the old context is ignored when it lands.
  React.useEffect(() => {
    seqRef.current += 1;
    setLearnerId("");
    setState({ kind: "idle" });
  }, [subject, classId]);

  async function load(id: string) {
    setLearnerId(id);
    const seq = ++seqRef.current;
    if (!id) {
      setState({ kind: "idle" });
      return;
    }
    setState({ kind: "loading" });
    const result = await getTargetPreview({ learnerId: id, subject, classId });
    if (seq !== seqRef.current) return; // a newer context/selection owns the pane
    if (result.status === "success" && result.data) setState({ kind: "loaded", data: result.data });
    else setState({ kind: "error" });
  }

  return (
    <section aria-labelledby="lesson-preview-title" className="rounded-card border border-default bg-card p-4">
      <h2 id="lesson-preview-title" className="text-[15px] font-bold text-ink">
        {t("title")}
      </h2>
      <p className="mt-0.5 text-[12px] leading-5 text-muted-strong">{t("sameResolver")}</p>

      <label className="mt-3 block text-[12px] font-bold text-muted-strong" htmlFor="preview-learner">
        {t("pickLearner")}
      </label>
      <select
        id="preview-learner"
        className="mt-1 min-h-[44px] w-full max-w-sm rounded-input border border-default bg-card px-3 text-[13px] text-ink"
        value={learnerId}
        onChange={(e) => void load(e.target.value)}
      >
        <option value="">—</option>
        {learners.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>

      <div className="mt-3" aria-live="polite">
        {state.kind === "loading" && <Loading label={t("title")} />}
        {state.kind === "error" && (
          <p className="text-[13px] text-muted-strong">{t("unavailable")}</p>
        )}
        {state.kind === "loaded" && <PreviewBody data={state.data} />}
      </div>
    </section>
  );
}

function PreviewBody({ data }: { data: TargetPreviewData }) {
  const t = useTranslations("teacher.classSync.preview");
  const objective =
    data.plannerTarget?.objectiveText ??
    (data.plannerTarget?.objectiveIds?.length ? t("objectiveById") : null);
  const degraded = data.target.degradation;
  if (degraded) {
    return (
      <p className="rounded-input border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
        ◐ {t("degraded")}
      </p>
    );
  }
  return (
    <dl className="grid gap-1 text-[13px] text-ink">
      {objective && (
        <div className="flex gap-2">
          <dt className="font-bold text-muted-strong">{t("objective")}:</dt>
          <dd>{objective}</dd>
        </div>
      )}
      <div className="flex gap-2">
        <dt className="font-bold text-muted-strong">{t("source")}:</dt>
        <dd>{t(`plannerSource.${data.plannerTargetSource}`)}</dd>
      </div>
      {data.target.curriculum.gradeTarget && (
        <div className="flex gap-2">
          <dt className="font-bold text-muted-strong">{t("gradeTarget")}:</dt>
          <dd>{data.target.curriculum.gradeTarget}</dd>
        </div>
      )}
    </dl>
  );
}

import { useTranslations } from "next-intl";
import type { AdjudicationInput } from "@/lib/platform-api/corrections";

export function AdjudicationForm({
  total,
  delivered,
  authoritativeRefs,
  busy,
  onSubmit,
}: {
  total: number;
  delivered: number;
  authoritativeRefs: Record<string, unknown>;
  busy: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  const copy = useTranslations("paA.corrections");
  return (
    <section className="rounded-xl border border-plane-200 bg-white p-5 ">
      <h3 className="font-heading text-lg font-semibold text-ink">
        {" "}{copy("evidenceAdjudications")}{" "}</h3>
      <p className="mt-1 text-sm text-slate-500">
        {total} {" "}{copy("recorded")}{" "}{delivered} {" "}{copy("deliveredAuthoritativeReferencesRemainServerValidated")}{" "}</p>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={onSubmit}>
        <label className="grid gap-1 text-sm font-semibold">
          {" "}{copy("learnerID")}{" "}<input
            required
            name="learnerId"
            className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {" "}{copy("evidenceKind")}{" "}<select
            name="evidenceKind"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option value="mastery_observation">{copy("masteryObservation")}</option>
            <option value="intake_batch">{copy("intakeBatch")}</option>
            <option value="lesson_session_item">{copy("lessonSessionItem")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {" "}{copy("evidenceReference")}{" "}<input
            required
            name="evidenceRef"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {" "}{copy("decision")}{" "}<select
            name="adjudication"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option value="retract">{copy("retract")}</option>
            <option value="correct">{copy("correct")}</option>
            <option value="annotate">{copy("annotate")}</option>
            <option value="uphold">{copy("uphold")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {" "}{copy("correctedScoreForCorrect")}{" "}<select
            name="correct"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option value="">{copy("notSet")}</option>
            <option value="true">{copy("correct2")}</option>
            <option value="false">{copy("incorrect")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          {" "}{copy("authoritativeReferencesJSON")}{" "}<textarea
            name="authoritativeRefs"
            defaultValue={JSON.stringify(authoritativeRefs)}
            rows={2}
            className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          {" "}{copy("reason")}{" "}<input
            required
            name="reason"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2"
        >
          {" "}{copy("recordAdjudication")}{" "}</button>
      </form>
    </section>
  );
}

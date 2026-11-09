import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { SavedWorkPolicy } from "@/lib/platform-api/corrections";

export function ContainmentForm({
  savedWorkPolicy,
  onSavedWorkPolicyChange,
  replacementRef,
  onReplacementRefChange,
  busy,
  onSubmit,
}: {
  savedWorkPolicy: SavedWorkPolicy;
  onSavedWorkPolicyChange: (policy: SavedWorkPolicy) => void;
  replacementRef: string;
  onReplacementRefChange: (value: string) => void;
  busy: boolean;
  onSubmit: (
    trigger: HTMLButtonElement,
    replacementRef: Record<string, unknown>,
  ) => void;
}) {
  const copy = useTranslations("paA.corrections");
  const [fieldError, setFieldError] = useState("");
  const errorId = useId();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let parsed: unknown;
    try {
      parsed = JSON.parse(replacementRef);
    } catch {
      setFieldError("Replacement reference must be valid JSON.");
      return;
    }
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      setFieldError("Replacement reference must be a JSON object.");
      return;
    }
    setFieldError("");
    const trigger = (event.nativeEvent as SubmitEvent).submitter;
    if (trigger instanceof HTMLButtonElement)
      onSubmit(trigger, parsed as Record<string, unknown>);
  }

  return (
    <section className="rounded-xl border border-plane-200 bg-white p-5 ">
      <h3 className="font-heading text-lg font-semibold text-ink">
        {" "}{copy("containment")}{" "}</h3>
      <p className="mt-1 text-sm text-slate-500">
        {" "}{copy("quarantineStopsNewServingForTheAffected")}{" "}</p>
      <form onSubmit={submit}>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">
            {" "}{copy("savedWorkPolicy")}{" "}<select
              value={savedWorkPolicy}
              onChange={(event) =>
                onSavedWorkPolicyChange(event.target.value as SavedWorkPolicy)
              }
              className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
            >
              <option value="keep_saved_work">{copy("keepSavedWork")}</option>
              <option value="resubmit_against_replacement">
                {" "}{copy("resubmitAgainstReplacement")}{" "}</option>
              <option value="review_required">{copy("routeForHumanReview")}</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            {" "}{copy("replacementReferenceJSON")}{" "}<textarea
              value={replacementRef}
              onChange={(event) => {
                onReplacementRefChange(event.target.value);
                setFieldError("");
              }}
              rows={2}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? errorId : undefined}
              className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
            />
            {fieldError ? (
              <span
                id={errorId}
                role="alert"
                className="text-sm font-normal text-red-700"
              >
                {fieldError}
              </span>
            ) : null}
          </label>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="mt-4 rounded-lg bg-aivo-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {" "}{copy("quarantine")}{" "}</button>
      </form>
    </section>
  );
}

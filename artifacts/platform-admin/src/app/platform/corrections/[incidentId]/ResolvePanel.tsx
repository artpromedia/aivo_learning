import { useTranslations } from "next-intl";
import type { FormEvent, MouseEvent } from "react";

export function ResolvePanel({
  reviewRequired,
  canClose,
  canCancel,
  busy,
  onClose,
  onCancel,
}: {
  reviewRequired: number | null;
  canClose: boolean;
  canCancel: boolean;
  busy: boolean;
  onClose: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const copy = useTranslations("paA.corrections");
  const reviewCount = reviewRequired ?? 0;

  if (!canClose && !canCancel) return null;

  return (
    <section className="rounded-xl border border-plane-200 bg-white p-5 ">
      <h3 className="font-heading text-lg font-semibold text-ink">
        {" "}{copy("resolveIncident")}{" "}</h3>
      <p className="mt-1 text-sm text-slate-500">
        {" "}{copy("closingRequiresAllJobsToCompleteThe")}{" "}</p>
      {canClose ? (
        <form
          className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={onClose}
        >
          <label className="grid flex-1 gap-1 text-sm font-semibold">
            {" "}{copy("closureReason")}{" "}<input
              required
              name="closureReason"
              className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
            />
          </label>
          {reviewCount > 0 ? (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="acknowledgeReviewRequired" />
              {" "}{copy("acknowledge")}{" "}{reviewCount} {" "}{copy("reviewRequiredReceiptS")}{" "}</label>
          ) : null}
          <button
            type="submit"
            disabled={busy || reviewRequired === null}
            className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50"
          >
            {" "}{copy("closeIncident")}{" "}</button>
        </form>
      ) : null}
      {canCancel ? (
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="mt-4 rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-50"
        >
          {" "}{copy("cancelIncident")}{" "}</button>
      ) : null}
    </section>
  );
}

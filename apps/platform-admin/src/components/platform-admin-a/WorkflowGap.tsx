"use client";

import { useTranslations } from "next-intl";

export function WorkflowGap({ retry }: { retry: () => void }) {
  const copy = useTranslations("paA.batchFive");
  return (
    <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
      <h2 className="font-semibold">{copy("unavailable")}</h2>
      <p>{copy("reason")}</p>
      <button type="button" onClick={retry} className="mt-3 rounded-lg border border-amber-700 px-3 py-2 font-semibold">{copy("retry")}</button>
    </section>
  );
}

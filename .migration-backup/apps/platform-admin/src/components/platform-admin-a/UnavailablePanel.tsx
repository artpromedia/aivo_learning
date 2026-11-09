"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CircleSlash } from "lucide-react";

export function UnavailablePanel({ title, reason }: { title: string; reason: string }) {
  const t = useTranslations("adminDataGrid");
  const unavailable = useTranslations("d05Operations.consentStates");
  const router = useRouter();
  return (
    <section className="my-4 rounded-xl border border-plane-200 bg-white p-4" data-state-id="data.unavailable">
      <h2 className="flex items-center gap-2 text-base font-bold text-ink"><CircleSlash className="h-4 w-4" aria-hidden />{title}</h2>
      <p className="mt-2 text-sm font-bold text-slate-700">{unavailable("unavailable")}</p>
      <p className="mt-1 text-sm text-slate-600">{reason}</p>
      <button type="button" onClick={() => router.refresh()} className="mt-3 rounded-md border border-plane-200 px-3 py-2 text-sm font-bold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("retry")}</button>
    </section>
  );
}

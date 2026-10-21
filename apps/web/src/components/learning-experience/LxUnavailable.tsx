"use client";

import { Button } from "@/components/primitives/Button";
import { useTranslations } from "next-intl";

export function LxUnavailable({
  onRetry,
  backHref = "/learner",
}: {
  onRetry: () => void;
  backHref?: string;
}) {
  const t = useTranslations("learningExperience");

  return (
    <section className="mx-auto max-w-xl rounded-card border border-subtle bg-card p-6 text-center shadow-card">
      <h2 className="font-heading text-xl font-bold text-ink">{t("shared.unavailable.title")}</h2>
      <p className="mt-2 text-sm text-muted">{t("shared.unavailable.body")}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={onRetry}>{t("shared.actions.tryAgain")}</Button>
        <Button href={backHref} variant="secondary">{t("shared.actions.goBack")}</Button>
      </div>
    </section>
  );
}

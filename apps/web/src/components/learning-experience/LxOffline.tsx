"use client";

import { Button } from "@/components/primitives/Button";
import { useTranslations } from "next-intl";

export function LxOffline({ onRetry, backHref }: { onRetry: () => void; backHref: string }) {
  const t = useTranslations("learningExperience");

  return (
    <section role="status" className="mx-auto max-w-xl rounded-card border border-subtle bg-card p-6 text-center text-sm font-semibold text-ink">
      <p>{t("shared.offline")}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button onClick={onRetry}>{t("shared.actions.tryAgain")}</Button>
        <Button href={backHref} variant="secondary">{t("shared.actions.goBack")}</Button>
      </div>
    </section>
  );
}

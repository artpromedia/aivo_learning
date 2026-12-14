"use client";

/** Explain what stays on the device and how to reach help.
 * A lesson help request and a device release are separate actions.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/primitives/Card";

export function FocusPrivacyCard() {
  const t = useTranslations("parent.focus.privacy");
  return (
    <Card padding="lg">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-[18px] text-emerald-600" aria-hidden />
        <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      </div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
        <li>{t("iosCounts")}</li>
        <li>{t("neverBlocked")}</li>
        <li>{t("identityRelease")}</li>
        <li>{t("honestTiers")}</li>
        <li>{t("noContentChange")}</li>
      </ul>
    </Card>
  );
}

"use client";

/**
 * FocusPrivacyCard — the security & privacy explainer (design board 1c
 * element 7). States the load-bearing privacy facts in parent language:
 * iOS app choices never leave the device (counts only), emergency and
 * accessibility paths are never blocked, and every release is by an adult's
 * own identity — no shared master passcode.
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
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted">
        <li>{t("iosCounts")}</li>
        <li>{t("neverBlocked")}</li>
        <li>{t("identityRelease")}</li>
        <li>{t("honestTiers")}</li>
        <li>{t("noContentChange")}</li>
      </ul>
    </Card>
  );
}

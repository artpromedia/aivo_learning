"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, Trash2 } from "lucide-react";
import { AccountDeletionSection } from "@/components/account/AccountDeletionSection";

import { LearnerDeletionSection } from "@/components/parent/privacy/LearnerDeletionSection";
import { SchoolRecordsRequestSection } from "@/components/parent/privacy/SchoolRecordsRequestSection";

export default function PrivacyDeletePage() {
  const t = useTranslations("parent.privacy");
  return (
    <ParentPageSurface><div>
      <Link href="/parent/privacy" className="inline-flex items-center gap-1.5 text-sm font-bold text-action hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-lg bg-red-50 text-[var(--journey-status-failure-fg)]"><Trash2 className="size-5" aria-hidden /></span>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("cards.deleteTitle")}</h1>
      </div>
      <p className="mt-2 max-w-[880px] text-sm leading-relaxed text-muted">{t("cards.deleteBody")}</p>

      <div className="mt-5 max-w-[880px]">
        <AccountDeletionSection />
        <LearnerDeletionSection />
        <SchoolRecordsRequestSection />
      </div>
    </div></ParentPageSurface>
  );
}

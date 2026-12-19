"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ClipboardCheck, FileText, HandHelping, Layers, Target } from "lucide-react";
import styles from "./PlanReading.module.css";

/** Jump within the existing record. Switching sections must never remount an unsaved decision. */
export function PlanSections({ plane }: { plane: "canonical" | "legacy" }) {
  const locale = useLocale();
  const t = useTranslations();
  const sections = plane === "canonical"
    ? [
        ["family-consent-heading", t("iep.parentReviewCanonical.consentHeading"), ClipboardCheck],
        ["family-goals-heading", t("iep.livingCanonical.goalsHeading"), Target],
        ["family-notices-heading", t("iep.parentReviewCanonical.noticesHeading"), FileText],
        ["family-meetings-heading", t("iep.parentReviewCanonical.meetingsHeading"), CalendarDays],
      ] as const
    : [
        ["plan-next-step", t("iep.parentReviewCanonical.nextStepHeading"), ClipboardCheck],
        ["goals", t("iep.livingCanonical.goalsHeading"), Target],
        ["supports", t("familyIep.engage.track.topic_support"), HandHelping],
        ["services", t("iep.parentReview.servicesTitle"), Layers],
        ["meetings", t("iep.parentReviewCanonical.meetingsHeading"), CalendarDays],
      ] as const;
  return (
    <nav className={styles.sections} aria-label={t("staffIep.author.edit.navLabel")} lang={locale}>
      {sections.map(([id, label, Icon]) => (
        <a key={id} href={`#${id}`}>
          <Icon size={19} aria-hidden />
          {label}
        </a>
      ))}
    </nav>
  );
}

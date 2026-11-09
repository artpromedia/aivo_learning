"use client";

import { useTranslations } from "next-intl";
import { RoleMessages } from "@/components/shell/RoleMessages";

export default function TherapistMessagesPage() {
  const t = useTranslations("parent.messages");
  const tr = useTranslations("therapist.messages");
  return <RoleMessages title={t("title")} subtitle={tr("subtitle")} accent="var(--action-bg)" role="therapist" />;
}

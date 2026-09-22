"use client";

import { useTranslations } from "next-intl";
import { RoleMessages } from "@/components/shell/RoleMessages";

export default function CaregiverMessagesPage() {
  const t = useTranslations("parent.messages");
  const tr = useTranslations("caregiver.messages");
  return <RoleMessages title={t("title")} subtitle={tr("subtitle")} accent="#0D9488" role="caregiver" />;
}

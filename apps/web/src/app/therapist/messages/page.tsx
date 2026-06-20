"use client";

import { useTranslations } from "next-intl";
import { RoleMessages } from "@/components/shell/RoleMessages";

export default function TherapistMessagesPage() {
  const t = useTranslations("parent.messages");
  return <RoleMessages title={t("title")} subtitle={t("subtitle", { learner: "Liam" })} accent="#BE185D" />;
}

"use client";

import { useTranslations } from "next-intl";
import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { RoleMessages } from "@/components/shell/RoleMessages";

export default function TeacherMessagesPage() {
  const t = useTranslations("teacher.nav");
  return <TeacherSurface><RoleMessages title={t("messages")} subtitle={t("messagesSubtitle")} accent="var(--action-bg)" role="teacher" /></TeacherSurface>;
}

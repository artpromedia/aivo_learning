"use client";

import { useTranslations } from "next-intl";
import { RoleMessages } from "@/components/shell/RoleMessages";

export default function TeacherMessagesPage() {
  const t = useTranslations("teacher.nav");
  // Teacher-scoped framing (the threads are already comms-svc-backed and scoped to the signed-in
  // teacher). Subtitle is English source-of-truth; lift to a teacher.messages key when teacher
  // copy is translated. (Was incorrectly reusing parent.messages with a hardcoded learner name.)
  return <RoleMessages title={t("messages")} subtitle="Message the families of students in your class." accent="#0D9488" role="teacher" />;
}

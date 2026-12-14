import { useFormatter, useTranslations } from "next-intl";

/** Keep a known count visible when the other half of an ICU plural pair is missing. */
export function useTeacherCount() {
  const labels = useTranslations("teacher.reads");
  const states = useTranslations("states.data");
  const format = useFormatter();
  return (key: "questions" | "submissions" | "graded" | "observations", value?: number | null) =>
    `${labels(key)} · ${value == null ? states("unavailable") : format.number(value)}`;
}

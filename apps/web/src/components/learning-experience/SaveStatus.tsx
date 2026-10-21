import { useTranslations } from "next-intl";

export type SaveState = "saving" | "saved" | "retry" | "device";

export function SaveStatus({ state }: { state: SaveState }) {
  const t = useTranslations("learningExperience");
  return <span aria-live="polite" className="text-sm font-semibold text-muted">{t(`saveStatus.${state}`)}</span>;
}

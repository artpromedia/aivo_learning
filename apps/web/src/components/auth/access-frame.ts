import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import messages from "./access-frame.json";

const labels: Record<SupportedLocale, typeof messages.en> = messages;

export function accessFrameLabels(locale: string) {
  return labels[coerceToSupported(locale)];
}

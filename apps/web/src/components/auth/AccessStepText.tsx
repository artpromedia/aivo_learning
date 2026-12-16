"use client";

import { useLocale } from "next-intl";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import messages from "./access-step.json";

const labels: Record<SupportedLocale, typeof messages.en> = messages;

export function AccessStepText({ name }: { name: keyof typeof messages.en }) {
  return labels[coerceToSupported(useLocale())][name];
}

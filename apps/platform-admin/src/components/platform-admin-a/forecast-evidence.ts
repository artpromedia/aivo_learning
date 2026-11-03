import type { ContentSufficiencyForecast } from "@/lib/platform-api/content-sufficiency";

export function inventoryComplete(forecast: ContentSufficiencyForecast | null | undefined): boolean {
  return Boolean(forecast && forecast.coverage === "complete" && forecast.inventorySources.every((source) => source.status !== "unavailable"));
}

export function forecastShortageState(forecast: ContentSufficiencyForecast | null | undefined): "unknown" | "shortage" | "none" {
  if (!inventoryComplete(forecast)) return "unknown";
  return forecast?.firstShortage ? "shortage" : "none";
}

import { NextIntlClientProvider } from "next-intl";
import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";
import en from "../../../messages/en.json";
import fragment from "../../../messages/en.learning-profile.fragment.json";

function deepMerge<T extends Record<string, unknown>>(a: T, b: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" ? deepMerge(out[k] as Record<string, unknown>, v as Record<string, unknown>) : v;
  }
  return out as T;
}

/** Until the fragment is merged into en.json this harness merges it at test time; afterwards it is a no-op. */
export const messages = deepMerge(en as Record<string, unknown>, fragment as Record<string, unknown>);

export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(<NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">{ui}</NextIntlClientProvider>, options);
}

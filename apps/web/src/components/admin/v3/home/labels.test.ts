import { describe, expect, it } from "vitest";
import {
  DASHBOARD_VALUE_STATES,
  KPI_COMPARISON_NONE_REASONS,
  VALUE_WITHHELD_REASONS,
} from "@aivo/admin-contracts/dashboard";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { homeLabels } from "./labels";

describe("shared console home copy", () => {
  it.each(SUPPORTED_LOCALES)("covers every unreadable value and omitted comparison in %s", locale => {
    const { states, labels, change } = homeLabels(locale);
    for (const state of DASHBOARD_VALUE_STATES) {
      if (state !== "ok" && state !== "withheld") expect(states[state].trim()).not.toBe("");
    }
    for (const reason of VALUE_WITHHELD_REASONS) {
      expect(states[reason].trim()).not.toBe("");
      expect(states[reason]).not.toMatch(/[0-9٠-٩]/);
    }
    expect(new Set(Object.values(change.omitted)).size).toBe(KPI_COMPARISON_NONE_REASONS.length);
    for (const reason of KPI_COMPARISON_NONE_REASONS) {
      expect(change.omitted[reason].trim()).not.toBe("");
      if (locale !== "en") expect(change.omitted[reason]).not.toBe(homeLabels("en").change.omitted[reason]);
    }
    expect(labels.table).not.toBe(labels.chart);
    expect(labels.tableOnly).not.toBe(labels.table);
  });

  it("normalizes regional tags and falls back to English for an unknown tag", () => {
    expect(homeLabels("pt-BR")).toEqual(homeLabels("pt"));
    expect(homeLabels("ar_EG")).toEqual(homeLabels("ar"));
    expect(homeLabels("unknown")).toEqual(homeLabels("en"));
  });
});

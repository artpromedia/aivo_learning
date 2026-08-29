/**
 * The open picker panel renders EVERY registry option — native names, per-row lang
 * attributes, LTR-pinned secondary lines — and a disabled row stays visible with a WORDED
 * chip while refusing to commit.
 *
 * react-dom/server cannot click the trigger, so this file (and only this file) shims
 * React.useState to flip the picker's single boolean state (`open`) to true at render.
 */
import { describe, expect, it, vi } from "vitest";
import * as React from "react";

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useState = ((initial: unknown) =>
    actual.useState(initial === false ? (true as never) : (initial as never))) as typeof actual.useState;
  return { ...actual, useState, default: { ...actual, useState } };
});

import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_LOCALE, publicLocaleOptions, type LocaleOption } from "@aivo/i18n-contract";
import { LanguagePicker, type LanguagePickerLabels } from "@aivo/language-picker";
import enMessages from "../../../../messages/en.json";
import { disabledReasonLabel, readinessLabel } from "../LanguageSwitcher";

const sw = enMessages.language.switcher;
const st = enMessages.language.status;
const tStatus = (key: keyof typeof st) => st[key];

// The same shape the wrapper builds from next-intl, here filled from the raw en catalog.
function labels(count: number): LanguagePickerLabels {
  return {
    triggerLabel: sw.triggerLabel.replace("{locale}", "English"),
    title: sw.title,
    searchPlaceholder: sw.searchPlaceholder,
    count: sw.count.replace("{count}", String(count)),
    current: sw.current,
    footer: sw.footer,
    emptyTitle: (query: string) => sw.emptyTitle.replace("{query}", query),
    emptyHelp: sw.emptyHelp,
    readiness: (readiness) => readinessLabel(tStatus, readiness),
    disabledReason: (reason) => disabledReasonLabel(tStatus, reason),
    unavailableForOrg: st.unavailableForOrg,
  };
}

function renderOpenPicker(options: readonly LocaleOption[], onCommit = async () => {}) {
  return renderToStaticMarkup(
    <LanguagePicker
      currentLocale={DEFAULT_LOCALE}
      options={options}
      labels={labels(options.length)}
      onCommit={onCommit}
    />,
  );
}

describe("open picker panel (registry options)", () => {
  const options = publicLocaleOptions(DEFAULT_LOCALE);

  it("renders one option row per registry locale, each with lang attribute and native name", () => {
    const html = renderOpenPicker(options);
    expect((html.match(/role="option"/g) ?? []).length).toBe(options.length);
    for (const option of options) {
      expect(html).toContain(`lang="${option.tag}"`);
      expect(html).toContain(option.nativeName);
      // Secondary "{displayName} · {tag}" line exists for the row.
      expect(html).toContain(`${option.displayName} · ${option.tag}`);
    }
    // Secondary lines are pinned LTR so a mirrored Latin tag never renders backwards.
    expect(html).toContain('dir="ltr"');
    // No flags anywhere — languages are not countries.
    expect(html).not.toMatch(/\p{RI}\p{RI}/u);
  });

  it("marks the current locale row selected with the translated Current chip", () => {
    const html = renderOpenPicker(options);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain(sw.current);
  });

  it("shows the catalog search placeholder and public footer", () => {
    const html = renderOpenPicker(options);
    expect(html).toContain(`placeholder="${sw.searchPlaceholder}"`);
    expect(html).toContain(sw.footer);
  });

  it("keeps a disabled row visible with a worded translated reason and a disabled control", () => {
    const last = options[options.length - 1];
    const withDisabled = options.map((o) =>
      o.tag === last.tag ? { ...o, disabledReason: "released" as const } : o,
    );
    const html = renderOpenPicker(withDisabled);
    // Still rendered (never silently hidden), still carrying its lang attribute…
    expect(html).toContain(`lang="${last.tag}"`);
    expect(html).toContain(last.nativeName);
    // …with the WORDED reason from the catalog, not colour alone…
    expect(html).toContain(st.notReleased);
    // …and the row's button is actually disabled (not committable).
    const row = html.match(new RegExp(`<button[^>]*-option-${last.tag}[^>]*>`));
    expect(row).not.toBeNull();
    expect(row![0]).toContain("disabled");
  });

  it("committable rows are not disabled", () => {
    const html = renderOpenPicker(options);
    const target = options.find((o) => o.tag !== DEFAULT_LOCALE && !o.disabledReason)!;
    const row = html.match(new RegExp(`<button[^>]*-option-${target.tag}[^>]*>`));
    expect(row).not.toBeNull();
    expect(row![0]).not.toContain("disabled");
  });
});

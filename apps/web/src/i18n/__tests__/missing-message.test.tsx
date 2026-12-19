// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { messageFallback, onIntlError } from "../missing-message";
import { _resetMissingMessages, recentMissingMessages } from "../fallbackTelemetry";

/**
 * Design sweep P1: a message key that cannot be resolved must never reach a
 * production screen as its key path. It renders nothing and the key path
 * (never a value) is recorded.
 */
function Probe({ value }: { value: string }) {
  const t = useTranslations("learningExperience");
  return <p data-testid="probe">{t(`projects.responseModes.${value}` as never)}</p>;
}

async function renderProbe(production: boolean) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <NextIntlClientProvider
        locale="en"
        timeZone="UTC"
        messages={{ learningExperience: { projects: { responseModes: { drawing: "Drawing" } } } }}
        getMessageFallback={(info) => messageFallback(info, production)}
        onError={(error) => onIntlError(error, production)}
      >
        <Probe value="not_a_method" />
      </NextIntlClientProvider>,
    ),
  );
  const text = container.textContent ?? "";
  act(() => root.unmount());
  container.remove();
  return text;
}

afterEach(() => {
  _resetMissingMessages();
  vi.restoreAllMocks();
});

describe("missing message fallback", () => {
  it("renders nothing in production and records only the key path", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const text = await renderProbe(true);
    expect(text).toBe("");
    expect(text).not.toContain("learningExperience");
    expect(recentMissingMessages().map((event) => event.key)).toEqual([
      "learningExperience.projects.responseModes.not_a_method",
    ]);
    expect(recentMissingMessages()[0]?.code).toBe("MISSING_MESSAGE");
  });

  it("keeps the key path and the console error outside production, so a defect is seen", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const text = await renderProbe(false);
    expect(text).toBe("learningExperience.projects.responseModes.not_a_method");
    expect(error).toHaveBeenCalled();
    expect(recentMissingMessages()).toEqual([]);
  });

  it("records each key once", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = Object.assign(new Error("missing"), { code: "MISSING_MESSAGE" }) as never;
    messageFallback({ error, key: "a.b" }, true);
    messageFallback({ error, key: "a.b" }, true);
    expect(recentMissingMessages()).toHaveLength(1);
  });

  it("is wired into the request config and the root layout's client provider", () => {
    const src = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
    expect(src("src/i18n/request.ts")).toMatch(/getMessageFallback:\s*\(info\)\s*=>\s*messageFallback\(info\)/);
    expect(src("src/i18n/request.ts")).toMatch(/onError:\s*\(error\)\s*=>\s*onIntlError\(error\)/);
    const layout = src("src/app/layout.tsx");
    expect(layout).toContain("<IntlClientProvider");
    expect(layout).not.toContain("<NextIntlClientProvider");
    const provider = src("src/i18n/IntlClientProvider.tsx");
    expect(provider).toContain("getMessageFallback={(info) => messageFallback(info)}");
    expect(provider).toContain("onError={(error) => onIntlError(error)}");
  });
});

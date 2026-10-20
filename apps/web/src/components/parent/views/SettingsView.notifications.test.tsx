// @vitest-environment jsdom

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  toast: vi.fn(),
  reload: vi.fn(),
  prefs: {
    status: "success",
    data: {
      email: { enabled: true, digest: "custom", maxPerDay: 5, minIntervalMinutes: 60 },
      push: { enabled: true, maxPerDay: 12, minIntervalMinutes: 15 },
      sms: { enabled: true, available: true, maxPerDay: 5, minIntervalMinutes: 60 },
      quietHours: { enabled: false },
    },
    reload: vi.fn(),
  },
}));

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (namespace?: string) => {
      const translate = (key: string, values?: Record<string, unknown>) => {
        const full = namespace ? `${namespace}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`));
      };
      return Object.assign(translate, { raw: (key: string) => lookup(namespace ? `${namespace}.${key}` : key) });
    },
  };
});

vi.mock("next/link", () => ({
  default: ({ children }: { children: React.ReactNode }) => React.createElement("a", null, children),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    updateNotificationPreferences: (...args: unknown[]) => mocks.update(...args),
  };
});

vi.mock("@/lib/api/useResult", () => ({
  useResult: () => mocks.prefs,
}));

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => ({ activeLearner: { firstName: "Mia" }, learners: [] }),
}));

import { SettingsView } from "./SettingsView";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function renderSettings() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(SettingsView, {
      user: { id: "parent-1" } as never,
      tenantId: "tenant-1",
      initialTab: "notifications",
    }));
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("SettingsView notification frequency limits", () => {
  it("commits a multi-keystroke value once on blur without disabling or remounting the input", async () => {
    const pending = deferred<{ status: string }>();
    mocks.update.mockReturnValue(pending.promise);
    await renderSettings();

    const input = container!.querySelector<HTMLInputElement>("#push-max-per-day")!;
    expect(input.value).toBe("12");
    act(() => {
      input.focus();
      setInputValue(input, "1");
      setInputValue(input, "12");
      setInputValue(input, "120");
    });
    expect(input.value).toBe("120");

    await act(async () => {
      input.blur();
      await Promise.resolve();
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith(
      "parent-1",
      expect.objectContaining({ push: expect.objectContaining({ maxPerDay: 120 }) }),
    );
    expect(container!.querySelector("#push-max-per-day")).toBe(input);
    expect(input.isConnected).toBe(true);
    expect(input.disabled).toBe(false);

    await act(async () => {
      pending.resolve({ status: "success" });
      await pending.promise;
    });
  });

  it("reverts an out-of-range draft without persisting it", async () => {
    await renderSettings();
    const input = container!.querySelector<HTMLInputElement>("#push-max-per-day")!;
    act(() => {
      input.focus();
      setInputValue(input, "0");
      input.blur();
    });

    expect(input.value).toBe("12");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

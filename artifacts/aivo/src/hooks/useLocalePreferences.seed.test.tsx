// @vitest-environment jsdom
/**
 * Device→account seeding: a signed-in account with NO stored preference row and a device
 * cookie choice gets that choice written ONCE as `device_hint` — and a stored preference is
 * never overwritten (the server value wins). Seeding is not a user action: it announces
 * nothing and never moves the document.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { publicLocaleOptions, LOCALE_COOKIE } from "@aivo/i18n-contract";
import enMessages from "../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(ns ? `${ns}.${key}` : key);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)(?:,[^}]*)?\}/g, (_, n: string) => String(vals?.[n] ?? ""));
    },
  };
});

import {
  useLocalePreferences,
  __resetDeviceSeedForTests,
} from "./useLocalePreferences";

const OPTIONS = publicLocaleOptions("en");

function payload(stored: boolean, uiLocale = "en") {
  return {
    stored,
    preferences: {
      uiLocale,
      notificationLocale: null,
      preferredContentLocale: null,
      source: stored ? "self" : "device_hint",
      explicit: stored,
      updatedAt: stored ? "2026-01-01T00:00:00.000Z" : null,
    },
    effective: {
      uiLocale,
      notificationLocale: uiLocale,
      preferredContentLocale: uiLocale,
      direction: "ltr",
      sources: { ui: "user", notification: "user", content: "user" },
      fallbackApplied: false,
    },
    organizationPolicy: null,
    options: OPTIONS,
    capabilities: { canManageFamilyLanguage: false },
  };
}

let patches: Array<Record<string, unknown>> = [];
function network(getPayload: () => unknown) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const respond = (status: number, body: unknown) =>
      ({ ok: status < 300, status, json: async () => body }) as Response;
    if (url.includes("/api/account/language-preferences")) {
      if ((init?.method ?? "GET") === "PATCH") {
        patches.push(JSON.parse(String(init?.body)));
        return respond(200, { status: "ok", data: payload(true, "es") });
      }
      return respond(200, { status: "ok", data: getPayload() });
    }
    if (url.includes("/api/public/locale-options")) {
      return respond(200, { status: "ok", data: { options: OPTIONS } });
    }
    throw new Error(`Unhandled: ${url}`);
  });
}

function Probe() {
  useLocalePreferences();
  return null;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => {
  patches = [];
  __resetDeviceSeedForTests();
  document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0`;
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

async function mount(children: React.ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<>{children}</>));
  await act(async () => {});
  await act(async () => {});
}

describe("device→account seeding", () => {
  it("promotes the cookie choice into a preference GAP, once, as device_hint", async () => {
    document.cookie = `${LOCALE_COOKIE}=es; path=/`;
    network(() => payload(false));
    // Two hook instances on one page — the write must still happen exactly once.
    await mount(
      <>
        <Probe />
        <Probe />
      </>,
    );
    expect(patches).toEqual([{ uiLocale: "es", source: "device_hint" }]);
  });

  it("never writes when the account already stores a preference — the server value wins", async () => {
    document.cookie = `${LOCALE_COOKIE}=de; path=/`;
    network(() => payload(true, "es"));
    await mount(<Probe />);
    expect(patches).toEqual([]);
  });

  it("never writes without a device cookie choice", async () => {
    network(() => payload(false));
    await mount(<Probe />);
    expect(patches).toEqual([]);
  });

  it("never touches notification or content locale when seeding", async () => {
    document.cookie = `${LOCALE_COOKIE}=fr; path=/`;
    network(() => payload(false));
    await mount(<Probe />);
    expect(patches).toHaveLength(1);
    expect(Object.keys(patches[0]!).sort()).toEqual(["source", "uiLocale"]);
  });
});

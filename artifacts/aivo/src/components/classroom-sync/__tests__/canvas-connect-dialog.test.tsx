// @vitest-environment jsdom
/**
 * Canvas connect form: district-supplied instance URL + Developer Key
 * (OAuth2) or admin API token; https-only origin; secrets never rendered
 * back; service errors stay visible.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        messages,
      );
  return {
    useTranslations: (ns: string) => (key: string) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw;
    },
  };
});

import {
  CanvasConnectDialog,
  buildCanvasConnectInput,
  canvasOrigin,
} from "../CanvasConnectDialog";

const base = { mode: "oauth2" as const, canvasUrl: "", clientId: "", clientSecret: "", apiToken: "" };

describe("buildCanvasConnectInput", () => {
  it("normalizes the instance to an https origin and rejects http / credentialed URLs", () => {
    expect(canvasOrigin("district.instructure.com/courses")).toBe("https://district.instructure.com");
    expect(canvasOrigin("http://district.instructure.com")).toBeNull();
    expect(canvasOrigin("https://u:p@district.instructure.com")).toBeNull();
    expect(canvasOrigin("")).toBeNull();
  });

  it("builds the Developer Key (OAuth2) payload", () => {
    expect(
      buildCanvasConnectInput({
        ...base,
        canvasUrl: "https://district.instructure.com/",
        clientId: " 10000000000001 ",
        clientSecret: "dev-key-secret",
      }),
    ).toEqual({
      input: {
        credentials: { clientId: "10000000000001", clientSecret: "dev-key-secret" },
        config: { canvasUrl: "https://district.instructure.com", authMode: "oauth2" },
      },
    });
  });

  it("builds the API-token pilot payload the service already accepts", () => {
    expect(
      buildCanvasConnectInput({ ...base, mode: "api_key", canvasUrl: "https://d.instructure.com", apiToken: "abcdefgh1234" }),
    ).toEqual({
      input: {
        credentials: { apiToken: "abcdefgh1234" },
        config: { canvasUrl: "https://d.instructure.com", authMode: "api_key" },
      },
    });
  });

  it("points at the first invalid field", () => {
    expect(buildCanvasConnectInput({ ...base, canvasUrl: "http://x" })).toEqual({ error: "url" });
    expect(buildCanvasConnectInput({ ...base, canvasUrl: "https://x.test" })).toEqual({ error: "clientId" });
    expect(buildCanvasConnectInput({ ...base, canvasUrl: "https://x.test", clientId: "1", clientSecret: "short" })).toEqual({
      error: "clientSecret",
    });
    expect(buildCanvasConnectInput({ ...base, mode: "api_key", canvasUrl: "https://x.test", apiToken: "short" })).toEqual({
      error: "apiToken",
    });
  });
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const q = <T extends Element>(sel: string) => document.body.querySelector(sel) as T;

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("CanvasConnectDialog", () => {
  it("submits the OAuth payload, shows the service error, and never renders the secret as text", async () => {
    const onSubmit = vi.fn(async () => "Canvas Developer Key client id and secret are required");
    render(<CanvasConnectDialog open onClose={() => {}} onSubmit={onSubmit} />);
    await flush();

    type(q<HTMLInputElement>("#canvas-url"), "https://district.instructure.com");
    type(q<HTMLInputElement>("#canvas-client-id"), "10000000000001");
    type(q<HTMLInputElement>("#canvas-client-secret"), "super-secret-value");
    expect(q<HTMLInputElement>("#canvas-client-secret").type).toBe("password");

    await act(async () => {
      q<HTMLFormElement>('[data-testid="canvas-connect-dialog"] form').dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await flush();

    expect(onSubmit).toHaveBeenCalledWith({
      credentials: { clientId: "10000000000001", clientSecret: "super-secret-value" },
      config: { canvasUrl: "https://district.instructure.com", authMode: "oauth2" },
    });
    expect(q('[role="alert"]').textContent).toContain("client id and secret are required");
    expect(document.body.textContent).not.toContain("super-secret-value");
  });

  it("blocks submit on an invalid URL and flags the field", async () => {
    const onSubmit = vi.fn(async () => null);
    render(<CanvasConnectDialog open onClose={() => {}} onSubmit={onSubmit} />);
    await flush();
    type(q<HTMLInputElement>("#canvas-url"), "http://district.instructure.com");
    await act(async () => {
      q<HTMLFormElement>('[data-testid="canvas-connect-dialog"] form').dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(q("#canvas-url-error").textContent).toContain("https://");
    expect(q<HTMLInputElement>("#canvas-url").getAttribute("aria-invalid")).toBe("true");
  });
});

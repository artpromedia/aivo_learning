// @vitest-environment jsdom
/**
 * Parent Privacy Consent UI tests for `SpeechCaptureConsentSection`.
 *
 * Verifies disabled state when base consent or org flag is off, and unified
 * guardian grant (`PUT`) + revoke (`DELETE`) across `/api/compliance/consent/speech-capture`
 * and `/api/bff/family/api/family/learners/:id/speech-capture/consent`.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SpeechCaptureConsentSection } from "../SpeechCaptureConsentSection";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const realFetch = globalThis.fetch;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  globalThis.fetch = realFetch;
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function renderAsync(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe("SpeechCaptureConsentSection", () => {
  it("disables the switch with clear guidance when base parental consent is not yet active", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/compliance/consent/speech-capture")) {
        return new Response(
          JSON.stringify({
            status: "success",
            data: {
              baseConsentActive: false,
              stageRealSpeechCaptureEnabled: true,
              consent: { consentType: "speech_capture", status: "none" },
            },
          }),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    await renderAsync(<SpeechCaptureConsentSection learnerId="maya" learnerName="Maya Chen" />);

    const toggle = container!.querySelector('input[role="switch"]') as HTMLInputElement;
    expect(toggle.disabled).toBe(true);
    expect(toggle.checked).toBe(false);
    expect(container!.querySelector('[data-testid="speech-capture-state-maya"]')?.textContent).toContain(
      "Grant base parental consent",
    );
  });

  it("grants and withdraws speech_capture consent across web compliance and family BFF routes", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    let currentStatus: "none" | "granted" | "revoked" = "none";

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method });

      if (url.startsWith("/api/compliance/consent/speech-capture")) {
        if (method === "PUT") currentStatus = "granted";
        if (method === "DELETE") currentStatus = "revoked";
        return new Response(
          JSON.stringify({
            status: "success",
            data: {
              baseConsentActive: true,
              stageRealSpeechCaptureEnabled: true,
              consent: { id: "c-1", consentType: "speech_capture", status: currentStatus },
            },
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/bff/family/api/family/learners/maya/speech-capture/consent")) {
        return new Response(
          JSON.stringify({
            stageRealSpeechCaptureEnabled: true,
            consent: { id: "c-1", consentType: "speech_capture", status: currentStatus },
          }),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const onSaved = vi.fn();
    await renderAsync(<SpeechCaptureConsentSection learnerId="maya" learnerName="Maya Chen" onSaved={onSaved} />);

    const toggle = container!.querySelector('input[role="switch"]') as HTMLInputElement;
    expect(toggle.disabled).toBe(false);
    expect(toggle.checked).toBe(false);

    // Grant via switch click
    await act(async () => {
      toggle.click();
    });
    expect(toggle.checked).toBe(true);
    expect(onSaved).toHaveBeenLastCalledWith(true);
    expect(calls.some((c) => c.url === "/api/compliance/consent/speech-capture" && c.method === "PUT")).toBe(true);
    expect(
      calls.some(
        (c) => c.url === "/api/bff/family/api/family/learners/maya/speech-capture/consent" && c.method === "PUT",
      ),
    ).toBe(true);
    expect(container!.textContent).toContain("zero raw audio retention");

    // Withdraw via switch click
    await act(async () => {
      toggle.click();
    });
    expect(toggle.checked).toBe(false);
    expect(onSaved).toHaveBeenLastCalledWith(false);
    expect(
      calls.some(
        (c) => c.url === "/api/compliance/consent/speech-capture?learnerId=maya" && c.method === "DELETE",
      ),
    ).toBe(true);
    expect(
      calls.some(
        (c) => c.url === "/api/bff/family/api/family/learners/maya/speech-capture/consent" && c.method === "DELETE",
      ),
    ).toBe(true);
    expect(container!.textContent).toContain("withdrawn");
  });
});

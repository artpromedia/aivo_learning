// @vitest-environment jsdom
/**
 * W5 §6.11 — confirmation truthfulness: the screen renders ONLY facts from
 * the capture call's server response (who / when / bound-to), and renders
 * the honest "nothing to show" state when no response was handed off —
 * never an invented record.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
}));

import { FamilySignatureDone } from "./FamilySignatureDone";
import { signatureHandoffKey } from "./shared";

const L1 = "11111111-1111-1111-1111-111111111111";

const SIGNATURE_ROW = {
  id: "sig1",
  versionId: "v1",
  versionHash: "abc123def4567890abc123def4567890",
  signerPersonId: "guardian-1",
  signerRole: "parent_guardian",
  authorityBasis: "guardian_relationship",
  intent: "agreement",
  consentEstablishing: false,
  signedText: "…",
  signatureKind: "typed",
  typedName: "Tanya Mills",
  signedAt: "2026-08-25T16:41:00.000Z",
  validity: "valid",
  stepUpVerified: false,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  sessionStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<FamilySignatureDone learnerId={L1} />);
  });
}

describe("FamilySignatureDone", () => {
  it("renders only the server response facts: who, when, and what it bound to", async () => {
    sessionStorage.setItem(
      signatureHandoffKey(L1),
      JSON.stringify({ signature: SIGNATURE_ROW, versionNumber: 3, learnerName: "Jordan Mills" }),
    );
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("Signed and recorded");
    // Who — the typed name from the response row.
    expect(text).toContain("Tanya Mills");
    // When — the response's signedAt, localized.
    expect(text).toContain(new Date(SIGNATURE_ROW.signedAt).toLocaleString());
    // What it bound to — the response's versionHash (shortened) + known version number.
    expect(text).toContain("abc123def456");
    expect(text).toContain("Version 3");
    expect(text).toContain("Parent / guardian");
  });

  it("with no handed-off response, says honestly that there is nothing to show", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("No signature record to show here");
    // Never a fabricated success.
    expect(text).not.toContain("Signed and recorded");
    expect(text).not.toContain("Tanya Mills");
    // Offers the real ways forward.
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(`/family/${L1}/signature`);
  });

  it("treats a malformed handoff as nothing to show — never renders a partial record", async () => {
    sessionStorage.setItem(signatureHandoffKey(L1), JSON.stringify({ signature: { typedName: "X" } }));
    await render();
    expect(container.textContent).toContain("No signature record to show here");
  });
});

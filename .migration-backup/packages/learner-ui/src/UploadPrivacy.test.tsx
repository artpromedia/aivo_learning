// @vitest-environment jsdom
/**
 * Contract tests for UploadPrivacy.
 * Design: AIVO Design Program Spec 3 §1, pattern 8 — upload + privacy:
 * local preview first, explicit two-step share (onShare only after confirm),
 * uploaded only on caller truth, unavailable keeps the work.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { UploadPrivacy, type UploadPrivacyProps, type UploadPreviewData } from "./UploadPrivacy.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  buttonsOf,
  click,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const PREVIEW: UploadPreviewData = {
  name: "my-volcano.png",
  url: "blob:local-preview",
  description: "My volcano drawing",
};

function render(props: Partial<UploadPrivacyProps> = {}) {
  h.render(
    <UploadPrivacy
      preview={props.preview !== undefined ? props.preview : null}
      onFileSelected={props.onFileSelected ?? (() => {})}
      onShare={props.onShare ?? (() => {})}
      {...props}
    />,
  );
}

describe("UploadPrivacy — local preview first", () => {
  it("empty state offers the picker and the stays-on-device promise", () => {
    render();
    expect(stateOf(h.container)).toBe("empty");
    expect(buttonByText(h.container, "Add a photo or file")).toBeTruthy();
    expect(h.container.textContent).toContain("It stays on this device until YOU say share.");
    expect(h.container.querySelector("[data-preview]")).toBeNull();
  });

  it("picking a file hands it to the caller (who builds the LOCAL preview)", () => {
    const onFileSelected = vi.fn();
    render({ onFileSelected });
    const input = h.container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["fake-bytes"], "my-volcano.png", { type: "image/png" });
    act(() => {
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onFileSelected).toHaveBeenCalledWith(file);
  });

  it("previewing shows the local image and 'only you can see this' — and announces it", async () => {
    render();
    render({ preview: PREVIEW });
    expect(stateOf(h.container)).toBe("previewing");
    const img = h.container.querySelector("[data-preview] img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("blob:local-preview");
    expect(img.getAttribute("alt")).toBe("My volcano drawing");
    expect(h.container.querySelector("[data-local-only]")?.textContent).toContain(
      "Only you can see this right now.",
    );
    await flush();
    expect(liveText(h.container)).toContain("Only you can see it right now.");
  });
});

describe("UploadPrivacy — explicit two-step share", () => {
  it("onShare fires ONLY after the explicit confirm, never on the first button", () => {
    const onShare = vi.fn();
    render({ preview: PREVIEW, onShare });

    click(buttonByText(h.container, "Share with my grown-ups"));
    // Step 1 opens the worded confirm — no share yet.
    expect(onShare).not.toHaveBeenCalled();
    const confirm = h.container.querySelector("[data-share-confirm]");
    expect(confirm?.textContent).toContain("Ready to send this to your grown-ups?");

    click(buttonByText(h.container, "Yes, share it"));
    expect(onShare).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("consented");
    expect(h.container.querySelector("[data-sharing-note]")?.textContent).toContain(
      "Sending to your grown-ups…",
    );
  });

  it("'Not yet' backs out without sharing and keeps the work private", () => {
    const onShare = vi.fn();
    render({ preview: PREVIEW, onShare });
    click(buttonByText(h.container, "Share with my grown-ups"));
    click(buttonByText(h.container, "Not yet"));
    expect(onShare).not.toHaveBeenCalled();
    expect(stateOf(h.container)).toBe("previewing");
    expect(h.container.querySelector("[data-share-confirm]")).toBeNull();
    expect(h.container.querySelector("[data-local-only]")).toBeTruthy();
  });

  it("a NEW piece of work resets consent — consent is per-work", () => {
    const onShare = vi.fn();
    render({ preview: PREVIEW, onShare });
    click(buttonByText(h.container, "Share with my grown-ups"));
    click(buttonByText(h.container, "Yes, share it"));
    expect(stateOf(h.container)).toBe("consented");
    render({ preview: { name: "second-drawing.png" }, onShare });
    expect(stateOf(h.container)).toBe("previewing"); // must confirm again
  });
});

describe("UploadPrivacy — uploaded is caller truth only", () => {
  it("stays 'consented' until the caller reports uploaded", async () => {
    const onShare = vi.fn();
    render({ preview: PREVIEW, onShare, uploadStatus: "idle" });
    click(buttonByText(h.container, "Share with my grown-ups"));
    click(buttonByText(h.container, "Yes, share it"));
    expect(stateOf(h.container)).toBe("consented");
    expect(h.container.textContent).not.toContain("Shared with your grown-ups.");

    render({ preview: PREVIEW, onShare, uploadStatus: "uploaded" });
    expect(stateOf(h.container)).toBe("uploaded");
    expect(h.container.querySelector("[data-uploaded-note]")?.textContent).toContain(
      "Shared with your grown-ups.",
    );
    await flush();
    expect(liveText(h.container)).toContain("Shared with your grown-ups.");
  });
});

describe("UploadPrivacy — upload-unavailable keeps the work", () => {
  it("renders the truthful card with save-locally FIRST while the preview stays", () => {
    const onSaveLocally = vi.fn();
    render({ preview: PREVIEW, uploadStatus: "unavailable", onSaveLocally });
    expect(stateOf(h.container)).toBe("upload-unavailable");
    // The work is still on screen.
    expect(h.container.querySelector("[data-preview] img")).toBeTruthy();
    // Alternate-first inside the card.
    expect(h.container.textContent).toContain("Sharing isn't working right now");
    const saveButton = buttonByText(h.container, "Keep making — save it on this device");
    const cardButtons = buttonsOf(h.container);
    expect(cardButtons[0]).toBe(saveButton);
    click(saveButton);
    expect(onSaveLocally).toHaveBeenCalledTimes(1);
  });

  it("offers an honest retry when the caller can re-probe", async () => {
    const onRetryShare = vi.fn(async () => ({ available: false }));
    render({ preview: PREVIEW, uploadStatus: "unavailable", onSaveLocally: () => {}, onRetryShare });
    click(buttonByText(h.container, "Try sharing again"));
    await flush();
    expect(onRetryShare).toHaveBeenCalledTimes(1);
    // Settles honestly (UnavailableCard contract) — retry disappears.
    expect(h.container.textContent).not.toContain("Try sharing again");
  });
});

describe("UploadPrivacy — scan seam, reduced motion, targets", () => {
  it("registers the controls of each phase and moves with the flow", () => {
    const scan = createScanSpy();
    render({ registerScanTarget: scan.register, onDiscard: () => {} });
    expect(scan.activeIds()).toContain("upload:pick");
    expect(scan.activeIds()).not.toContain("upload:share");

    render({ preview: PREVIEW, registerScanTarget: scan.register, onDiscard: () => {} });
    expect(scan.activeIds()).toEqual(expect.arrayContaining(["upload:share", "upload:discard"]));
    expect(scan.activeIds()).not.toContain("upload:pick");

    scan.activate("upload:share");
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining(["upload:confirm-yes", "upload:confirm-no"]),
    );
  });

  it("scan activation completes the two-step share through the same path", () => {
    const onShare = vi.fn();
    const scan = createScanSpy();
    render({ preview: PREVIEW, onShare, registerScanTarget: scan.register });
    scan.activate("upload:share");
    expect(onShare).not.toHaveBeenCalled(); // step 1 only opens the confirm
    scan.activate("upload:confirm-yes");
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it("reduced-motion flag is honored on the root", () => {
    render({ reducedMotion: true });
    expect(h.container.querySelector("[data-state]")?.getAttribute("data-reduced-motion")).toBe(
      "true",
    );
  });

  it("privacy states carry icons + words, never color alone; targets ≥ 48px", () => {
    render({ preview: PREVIEW, onDiscard: () => {} });
    const localOnly = h.container.querySelector("[data-local-only]") as HTMLElement;
    expect(localOnly.querySelector('[aria-hidden="true"]')?.textContent).toBe("🔒");
    expect(localOnly.textContent).toContain("Only you can see this right now.");
    for (const b of buttonsOf(h.container)) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});

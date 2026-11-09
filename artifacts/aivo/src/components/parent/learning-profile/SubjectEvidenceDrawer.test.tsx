// @vitest-environment jsdom
/**
 * SubjectEvidenceDrawer — a read-only modal dialog (D01 16 / 1d / 24):
 *   • it is a named modal dialog (role=dialog, aria-modal, aria-labelledby);
 *   • Escape closes it (the overlay-kit trap), as does the close button;
 *   • nothing in it is editable — there is no input and the footer says so.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { familyLearningProfileViewV2Fixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import type { FamilyLearningProfileView } from "@/lib/api/family-learning-profile";
import { SubjectEvidenceDrawer } from "./SubjectEvidenceDrawer";

const view = familyLearningProfileViewV2Fixture as unknown as FamilyLearningProfileView;

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

// The drawer portals into document.body, so query the document, not container.
const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null;

describe("SubjectEvidenceDrawer", () => {
  it("renders a named modal dialog with the read-only footer and no input", async () => {
    r = await renderWithIntl(<SubjectEvidenceDrawer areaKey="math" view={view} open onClose={() => {}} />);
    const d = dialog();
    expect(d).not.toBeNull();
    expect(d!.getAttribute("aria-modal")).toBe("true");
    expect(d!.getAttribute("aria-labelledby")).toBeTruthy();
    expect(d!.textContent).toContain("Nothing in this drawer can be edited");
    expect(d!.querySelectorAll("input, select, textarea").length).toBe(0);
    expect(r.intlErrors).toEqual([]);
  });

  it("renders nothing when closed", async () => {
    r = await renderWithIntl(<SubjectEvidenceDrawer areaKey={null} view={view} open={false} onClose={() => {}} />);
    expect(dialog()).toBeNull();
  });

  it("the close button calls onClose", async () => {
    const onClose = vi.fn();
    r = await renderWithIntl(<SubjectEvidenceDrawer areaKey="math" view={view} open onClose={onClose} />);
    const close = document.body.querySelector('[role="dialog"] button') as HTMLButtonElement;
    await act(async () => close.click());
    expect(onClose).toHaveBeenCalled();
  });

  it("Escape closes it via the overlay trap", async () => {
    const onClose = vi.fn();
    r = await renderWithIntl(<SubjectEvidenceDrawer areaKey="math" view={view} open onClose={onClose} />);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalled();
  });
});

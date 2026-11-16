// @vitest-environment jsdom
/**
 * Signing out forgets the unsaved child kept in the tab.
 *
 * The add-learner page keeps a save whose answer was lost in the tab's
 * sessionStorage (lib/api/pending-learner-create.ts): the child's first name
 * and date of birth. A tab outlives a sign-in, so after sign-out the next
 * person to use it could read the previous account's child. Both web
 * sign-out paths must remove the record before they navigate: the form that
 * posts the server action, and the screen that ends the Clerk session.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  PENDING_LEARNER_CREATE_SESSION_KEY,
  clearSessionPendingLearnerCreate,
  readSessionPendingLearnerCreate,
  writeSessionPendingLearnerCreate,
} from "@/lib/api/pending-learner-create";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const signOut = vi.fn(() => Promise.resolve());
vi.mock("@clerk/nextjs", () => ({ useClerk: () => ({ signOut }) }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("@/lib/api/effective-availability", () => ({ clearAvailabilityCache: vi.fn() }));
vi.mock("@/lib/lesson-shell/clientStoreScope", () => ({ purgeLessonShellClientStores: vi.fn(() => Promise.resolve()) }));

import { SignOutForm } from "../SignOutForm";
import { SignOutScreen } from "../clerk/SignOutScreen";

const pending = {
  key: "learner-create.3f0c7d52-9f1e-4c55-9d0a-1f6f3d1f2a10",
  body: { firstName: "Mila", dateOfBirth: "2020-01-15", grade: "1", iep: "no", zipCode: "90210", country: "US" },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.sessionStorage.clear();
  writeSessionPendingLearnerCreate(pending as never);
  // The record is really there before each case signs out.
  expect(window.sessionStorage.getItem(PENDING_LEARNER_CREATE_SESSION_KEY)).toContain("Mila");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  signOut.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.sessionStorage.clear();
});

describe("web sign-out removes the unsaved child from the tab", () => {
  it("clearSessionPendingLearnerCreate removes the record", () => {
    clearSessionPendingLearnerCreate();
    expect(window.sessionStorage.getItem(PENDING_LEARNER_CREATE_SESSION_KEY)).toBeNull();
    expect(readSessionPendingLearnerCreate()).toBeNull();
  });

  it("submitting the sign-out form removes it before the server action runs", async () => {
    await act(async () => {
      root.render(
        <SignOutForm>
          <button type="submit">out</button>
        </SignOutForm>,
      );
    });
    const form = container.querySelector("form")!;
    form.addEventListener("submit", (event) => event.preventDefault());
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(window.sessionStorage.getItem(PENDING_LEARNER_CREATE_SESSION_KEY)).toBeNull();
  });

  it("the sign-out screen removes it when it ends the Clerk session", async () => {
    const original = window.location;
    Object.defineProperty(window, "location", { value: { ...original, assign: vi.fn() }, writable: true });
    try {
      await act(async () => {
        root.render(<SignOutScreen />);
      });
      expect(signOut).toHaveBeenCalled();
      expect(window.sessionStorage.getItem(PENDING_LEARNER_CREATE_SESSION_KEY)).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { value: original, writable: true });
    }
  });
});

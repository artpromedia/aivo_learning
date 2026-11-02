// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../messages/en.json";
import { ContainmentForm } from "../ContainmentForm";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ContainmentForm", () => {
  it("rejects invalid replacement JSON with an accessible inline field error", async () => {
    const onSubmit = vi.fn();
    await act(async () => {
      root.render(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}><ContainmentForm
          savedWorkPolicy="keep_saved_work"
          onSavedWorkPolicyChange={vi.fn()}
          replacementRef="{ invalid"
          onReplacementRefChange={vi.fn()}
          busy={false}
          onSubmit={onSubmit}
        /></NextIntlClientProvider>,
      );
    });

    const field = container.querySelector("textarea");
    expect(field).not.toBeNull();
    await act(async () => {
      field?.form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });

    const errorId = field?.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();
    expect(document.getElementById(errorId!)?.textContent).toBe(
      "Replacement reference must be valid JSON.",
    );
    expect(field?.getAttribute("aria-invalid")).toBe("true");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

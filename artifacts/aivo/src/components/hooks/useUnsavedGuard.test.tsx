// @vitest-environment jsdom
/**
 * useUnsavedGuard (AC-11):
 *   • clean: request() runs the action immediately, no dialog;
 *   • dirty: request() defers — Keep editing drops the action, Discard runs it;
 *   • beforeunload is registered only while dirty (defaultPrevented probes it);
 *   • dirty same-origin link clicks are intercepted into the dialog.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useUnsavedGuard } from "./useUnsavedGuard";

function Harness({ dirty, onAction }: { dirty: boolean; onAction: () => void }) {
  const guard = useUnsavedGuard(dirty);
  return (
    <div>
      <button data-testid="go" onClick={() => guard.request(onAction)} />
      <span data-testid="confirming">{String(guard.confirming)}</span>
      <button data-testid="keep" onClick={guard.keepEditing} />
      <button data-testid="discard" onClick={guard.discard} />
      <a data-testid="away" href="/somewhere-else">away</a>
    </div>
  );
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount()); // previous harness must release its listeners
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const byId = (id: string) => container!.querySelector(`[data-testid="${id}"]`)!;
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const confirming = () => byId("confirming").textContent;

describe("useUnsavedGuard", () => {
  it("clean: runs the action immediately, never confirms", () => {
    const onAction = vi.fn();
    render(<Harness dirty={false} onAction={onAction} />);
    click(byId("go"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(confirming()).toBe("false");
  });

  it("dirty: defers; Keep editing drops the action; Discard runs it", async () => {
    const onAction = vi.fn();
    render(<Harness dirty onAction={onAction} />);
    click(byId("go"));
    expect(onAction).not.toHaveBeenCalled();
    expect(confirming()).toBe("true");

    click(byId("keep"));
    expect(confirming()).toBe("false");
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    expect(onAction).not.toHaveBeenCalled(); // Keep editing NEVER runs the action

    click(byId("go"));
    click(byId("discard"));
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(confirming()).toBe("false");
  });

  it("registers beforeunload only while dirty", () => {
    render(<Harness dirty onAction={() => {}} />);
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    render(<Harness dirty={false} onAction={() => {}} />);
    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it("intercepts same-origin link clicks while dirty (route-away guard)", () => {
    render(<Harness dirty onAction={() => {}} />);
    const away = byId("away");
    const clickEvent = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => { away.dispatchEvent(clickEvent); });
    expect(clickEvent.defaultPrevented).toBe(true); // navigation stopped
    expect(confirming()).toBe("true"); // …and routed into the dialog
  });
});

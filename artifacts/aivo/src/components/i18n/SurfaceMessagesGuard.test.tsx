// @vitest-environment jsdom
/**
 * The root layout ships a narrow message slice to documents that start on the
 * marketing/auth surfaces and is never re-rendered by soft navigation. After
 * /welcome → /parent/home the parent shell rendered raw keys; the guard must
 * reload that navigation once instead of rendering the page.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

let currentPath = "/";
vi.mock("next/navigation", () => ({ usePathname: () => currentPath }));
const docReplace = vi.fn();
vi.mock("@/lib/auth/document-navigation", () => ({
  documentNavigation: { replace: (url: string) => docReplace(url) },
}));

import { SURFACE_RELOAD_MARK, SurfaceMessagesGuard } from "./SurfaceMessagesGuard";
import type { ClientSurface } from "@/lib/i18n/client-namespaces";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  docReplace.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

function at(pathname: string, search = "") {
  currentPath = pathname;
  window.history.replaceState(null, "", `${pathname}${search}`);
}

async function render(surface: ClientSurface) {
  const tree = (
    <SurfaceMessagesGuard surface={surface}>
      <p data-testid="page">page</p>
    </SurfaceMessagesGuard>
  );
  if (!root) {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  }
  await act(async () => root!.render(tree));
}

const page = () => container?.querySelector('[data-testid="page"]') ?? null;

describe("SurfaceMessagesGuard", () => {
  it("renders the page when the shipped messages cover it", async () => {
    at("/welcome");
    await render("auth");
    expect(page()).not.toBeNull();
    expect(docReplace).not.toHaveBeenCalled();
  });

  it("never reloads documents that shipped the full catalog", async () => {
    at("/parent/home");
    await render("app");
    expect(page()).not.toBeNull();
    expect(docReplace).not.toHaveBeenCalled();
  });

  it("reloads a soft navigation from the auth surface into the app once, without rendering keys", async () => {
    at("/welcome");
    await render("auth");
    at("/parent/home", "?tab=overview");
    await render("auth");
    expect(page()).toBeNull();
    expect(docReplace).toHaveBeenCalledTimes(1);
    expect(docReplace).toHaveBeenCalledWith(`${window.location.origin}/parent/home?tab=overview`);
    expect(window.sessionStorage.getItem(SURFACE_RELOAD_MARK)).toBe("/parent/home");
  });

  it("reloads a marketing document navigating into the auth surface", async () => {
    at("/es/signin");
    await render("marketing");
    expect(page()).toBeNull();
    expect(docReplace).toHaveBeenCalledTimes(1);
  });

  it("gives up after one reload for the same path rather than looping", async () => {
    window.sessionStorage.setItem(SURFACE_RELOAD_MARK, "/parent/home");
    at("/parent/home");
    await render("auth");
    expect(docReplace).not.toHaveBeenCalled();
    expect(page()).not.toBeNull();
  });

  it("clears the reload mark once a document covers its path", async () => {
    window.sessionStorage.setItem(SURFACE_RELOAD_MARK, "/parent/home");
    at("/parent/home");
    await render("app");
    expect(window.sessionStorage.getItem(SURFACE_RELOAD_MARK)).toBeNull();
  });
});

/**
 * Original components render some plain <a href="/platform/..."> anchors
 * (Next served the app at the host root). Under the /control-plane base those
 * must be rebased: left-clicks become client navigations, and any other
 * activation (middle-click, open-in-new-tab, copy link) sees a rebased href.
 */
import { clientNavigate } from "./navigation";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const APP_PATH = /^\/(platform|login)(\/|\?|#|$)|^\/$/;

function appAnchor(target: EventTarget | null): HTMLAnchorElement | null {
  const a = (target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a) return null;
  const raw = a.getAttribute("href") ?? "";
  return APP_PATH.test(raw) ? a : null;
}

export function installAnchorRebase(): void {
  const rebaseAttr = (e: Event) => {
    const a = appAnchor(e.target);
    if (a) {
      a.setAttribute("href", BASE + a.getAttribute("href"));
      a.dataset.paRebased = "";
    }
  };
  document.addEventListener("mousedown", rebaseAttr, true);
  document.addEventListener("contextmenu", rebaseAttr, true);
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!el || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (el.target && el.target !== "_self") return;
      if (el.hasAttribute("download")) return;
      let raw = el.getAttribute("href") ?? "";
      if (BASE && raw.startsWith(BASE + "/")) {
        // Rebased by mousedown above — only handle anchors we rebased (app paths).
        const rest = raw.slice(BASE.length);
        if (!APP_PATH.test(rest) || el.dataset.paRebased === undefined) return;
        raw = rest;
      } else if (!APP_PATH.test(raw)) return;
      e.preventDefault();
      clientNavigate(raw);
    },
    false,
  );
}

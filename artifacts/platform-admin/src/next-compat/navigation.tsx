/**
 * `next/navigation` replacement backed by wouter.
 */
import * as React from "react";
import { useLocation, useSearch } from "wouter";
import { NotFoundSignal, RedirectSignal, triggerRefresh } from "./runtime";

export interface NavigateOptions {
  scroll?: boolean;
}

export interface AppRouterInstance {
  push(href: string, options?: NavigateOptions): void;
  replace(href: string, options?: NavigateOptions): void;
  back(): void;
  forward(): void;
  refresh(): void;
  prefetch(href: string, options?: unknown): void;
}

export const AppRouterContext = React.createContext<AppRouterInstance | null>(null);

type Params = Record<string, string | string[]>;
export const RouteParamsContext = React.createContext<Params>({});

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function isExternal(href: string): boolean {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) {
    try {
      return new URL(href, window.location.href).origin !== window.location.origin;
    } catch {
      return true;
    }
  }
  return false;
}

/** Strip same-origin absolute URLs and the deploy base path down to an app-relative href. */
export function toAppHref(href: string): string {
  if (/^https?:/i.test(href)) {
    const u = new URL(href);
    href = u.pathname + u.search + u.hash;
  }
  if (BASE && href.startsWith(BASE + "/")) href = href.slice(BASE.length);
  return href;
}

export function hardNavigate(href: string, replace = false): void {
  if (isExternal(href)) {
    if (replace) window.location.replace(href);
    else window.location.assign(href);
    return;
  }
  const app = toAppHref(href);
  const target = app.startsWith("/") ? BASE + app : app;
  if (replace) window.location.replace(target);
  else window.location.assign(target);
}

let navigateRef: ((to: string, opts?: { replace?: boolean }) => void) | null = null;

/** Imperative navigation usable outside React (e.g. after a thrown redirect). */
export function clientNavigate(href: string, replace = false, scroll = true): void {
  if (isExternal(href) || !navigateRef) {
    hardNavigate(href, replace);
    return;
  }
  const app = toAppHref(href);
  if (app.startsWith("?") || app.startsWith("#")) {
    const url = window.location.pathname.replace(BASE, "") + app;
    navigateRef(url, { replace });
  } else {
    navigateRef(app, { replace });
  }
  if (scroll && !app.includes("#")) window.scrollTo(0, 0);
}

export function useDefaultRouter(): AppRouterInstance {
  const [, navigate] = useLocation();
  navigateRef = navigate;
  return React.useMemo<AppRouterInstance>(
    () => ({
      push: (href, o) => clientNavigate(href, false, o?.scroll !== false),
      replace: (href, o) => clientNavigate(href, true, o?.scroll !== false),
      back: () => window.history.back(),
      forward: () => window.history.forward(),
      refresh: () => triggerRefresh(),
      prefetch: () => undefined,
    }),
    [],
  );
}

export function useRouter(): AppRouterInstance {
  const scoped = React.useContext(AppRouterContext);
  const fallback = useDefaultRouter();
  return scoped ?? fallback;
}

export function usePathname(): string {
  const [loc] = useLocation();
  return loc;
}

export function useSearchParams(): URLSearchParams {
  const search = useSearch();
  return React.useMemo(() => new URLSearchParams(search), [search]);
}

export function useParams<T extends Params = Params>(): T {
  return React.useContext(RouteParamsContext) as T;
}

export function useSelectedLayoutSegment(): string | null {
  return null;
}

export enum RedirectType {
  push = "push",
  replace = "replace",
}

export function redirect(url: string, type?: RedirectType): never {
  throw new RedirectSignal(url, type !== RedirectType.push);
}

export function permanentRedirect(url: string, type?: RedirectType): never {
  throw new RedirectSignal(url, type !== RedirectType.push);
}

export function notFound(): never {
  throw new NotFoundSignal();
}

export type ReadonlyURLSearchParams = URLSearchParams;

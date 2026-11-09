/**
 * Runtime for former React Server Components. Every top-level `async function
 * Component()` in a .tsx file is rewritten at build time (see
 * vite-plugin-async-components) into a sync component that renders
 * <AsyncComponent impl={...} />. The impl is awaited in an effect; thrown
 * redirect()/notFound() signals become client navigation / the not-found UI.
 */
import * as React from "react";
import {
  getIntlState,
  getRefreshVersion,
  isNotFoundSignal,
  isRedirectSignal,
  subscribeIntl,
  subscribeRefresh,
} from "./runtime";
import { clientNavigate } from "./navigation";

/** Rendered while a route-level async component is resolving (loading.tsx). */
export const AsyncFallbackContext = React.createContext<React.ReactNode>(null);
/** Rendered when an async component throws notFound(). */
export const NotFoundUIContext = React.createContext<React.ReactNode>(null);

type Impl = (props: any) => Promise<React.ReactNode> | React.ReactNode;

function shallowEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is(a[k], b[k]));
}

type Result =
  | { status: "pending" }
  | { status: "done"; node: React.ReactNode }
  | { status: "redirect"; url: string; replace: boolean }
  | { status: "notFound" }
  | { status: "error"; error: unknown };

function AsyncComponent({ impl, props }: { impl: Impl; props: Record<string, unknown> }) {
  const refresh = React.useSyncExternalStore(subscribeRefresh, getRefreshVersion);
  const intl = React.useSyncExternalStore(subscribeIntl, () => getIntlState().version);
  const fallback = React.useContext(AsyncFallbackContext);
  const notFoundUI = React.useContext(NotFoundUIContext);

  const propsRef = React.useRef(props);
  const gen = React.useRef(0);
  if (!shallowEqual(propsRef.current, props)) {
    propsRef.current = props;
    gen.current += 1;
  }
  const propsGen = gen.current;

  const [result, setResult] = React.useState<Result>({ status: "pending" });

  React.useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(() => impl(propsRef.current))
      .then(
        (node) => alive && setResult({ status: "done", node }),
        (error) => {
          if (!alive) return;
          if (isRedirectSignal(error)) setResult({ status: "redirect", url: error.url, replace: error.replace });
          else if (isNotFoundSignal(error)) setResult({ status: "notFound" });
          else setResult({ status: "error", error });
        },
      );
    return () => {
      alive = false;
    };
  }, [impl, propsGen, refresh, intl]);

  React.useEffect(() => {
    if (result.status === "redirect") clientNavigate(result.url, result.replace);
  }, [result]);

  switch (result.status) {
    case "pending":
      return <>{fallback}</>;
    case "redirect":
      return null;
    case "notFound":
      return <>{notFoundUI}</>;
    case "error":
      throw result.error;
    default:
      return (
        <AsyncFallbackContext.Provider value={null}>{result.node}</AsyncFallbackContext.Provider>
      );
  }
}

export function __aivoAsyncEl(impl: Impl, props: Record<string, unknown> | undefined) {
  return <AsyncComponent impl={impl} props={props ?? {}} />;
}

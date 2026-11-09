/**
 * File-system router reproducing the Next.js App Router conventions of
 * src/app for the Platform Admin control plane: "[id]" / "[...slug]" params,
 * nested layout.tsx wrappers, loading.tsx pending UI, error.tsx boundaries
 * (nearest wins), not-found.tsx. app/api/** and route.ts handlers are served
 * by the API server under /control-plane/api and are never routed here.
 * The middleware's route-isolation rule (lib/routes.ts) is applied first:
 * anything outside /, /login, /login/mfa, /platform/** is a non-disclosing 404.
 */
import * as React from "react";
import { useLocation, useSearch } from "wouter";
import { isAllowedPath } from "@/lib/routes";
import { AsyncFallbackContext, NotFoundUIContext } from "./async";
import { clientNavigate, RouteParamsContext } from "./navigation";
import { getIntlState, isNotFoundSignal, isRedirectSignal } from "./runtime";
import NotFoundPage from "@/app/not-found";
import AppError from "@/app/error";

type Mod = Record<string, any>;
type Loader = () => Promise<Mod>;

const pages = import.meta.glob<Mod>(["../app/**/page.tsx", "!../app/api/**", "!**/__tests__/**"]);
const layouts = import.meta.glob<Mod>(["../app/**/layout.tsx", "!../app/api/**", "!../app/layout.tsx"]);
const loadings = import.meta.glob<Mod>(["../app/**/loading.tsx", "!../app/api/**"]);
const errors = import.meta.glob<Mod>(["../app/**/error.tsx", "!../app/api/**", "!../app/error.tsx"]);

type Seg =
  | { kind: "static"; value: string }
  | { kind: "param"; name: string }
  | { kind: "catchall"; name: string; optional: boolean };

interface RouteDef {
  file: string;
  segments: Seg[];
  page: Loader;
  /** Ordered outer -> inner; each layout may be paired with an error boundary at its level. */
  levels: Array<{ layout?: string; error?: string }>;
  loadingFile?: string;
}

function dirSegments(file: string): string[] {
  return file.replace(/^\.\.\/app\/?/, "").split("/").slice(0, -1);
}

function parseSeg(s: string): Seg | null {
  if (/^\(.*\)$/.test(s)) return null;
  let m = /^\[\[\.\.\.(.+)\]\]$/.exec(s);
  if (m) return { kind: "catchall", name: m[1], optional: true };
  m = /^\[\.\.\.(.+)\]$/.exec(s);
  if (m) return { kind: "catchall", name: m[1], optional: false };
  m = /^\[(.+)\]$/.exec(s);
  if (m) return { kind: "param", name: m[1] };
  return { kind: "static", value: s };
}

function buildRoutes(): RouteDef[] {
  const defs: RouteDef[] = [];
  for (const [file, loader] of Object.entries(pages)) {
    const dirs = dirSegments(file);
    if (dirs.some((d) => d.startsWith("_") || d.startsWith("@"))) continue;
    const segments = dirs.map(parseSeg).filter((s): s is Seg => s !== null);
    const levels: RouteDef["levels"] = [];
    let loadingFile: string | undefined;
    for (let i = 1; i <= dirs.length; i++) {
      const prefix = `../app/${dirs.slice(0, i).join("/")}`;
      const layout = layouts[`${prefix}/layout.tsx`] ? `${prefix}/layout.tsx` : undefined;
      const error = errors[`${prefix}/error.tsx`] ? `${prefix}/error.tsx` : undefined;
      if (layout || error) levels.push({ layout, error });
      if (loadings[`${prefix}/loading.tsx`]) loadingFile = `${prefix}/loading.tsx`;
    }
    defs.push({ file, segments, page: loader, levels, loadingFile });
  }
  const rank = (s: Seg) => (s.kind === "static" ? 3 : s.kind === "param" ? 2 : 1);
  defs.sort((a, b) => {
    const n = Math.max(a.segments.length, b.segments.length);
    for (let i = 0; i < n; i++) {
      const ra = a.segments[i] ? rank(a.segments[i]) : 0;
      const rb = b.segments[i] ? rank(b.segments[i]) : 0;
      if (ra !== rb) return rb - ra;
    }
    return a.segments.length - b.segments.length;
  });
  return defs;
}

const ROUTES = buildRoutes();
/** Exposed for the route-inventory check (every original page must be reachable). */
export const ROUTE_FILES = ROUTES.map((r) => r.file);

type Params = Record<string, string | string[]>;

function matchRoute(pathname: string): { route: RouteDef; params: Params } | null {
  const parts = pathname.split("/").filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  outer: for (const route of ROUTES) {
    const params: Params = {};
    let i = 0;
    for (const seg of route.segments) {
      if (seg.kind === "catchall") {
        const rest = parts.slice(i);
        if (!rest.length && !seg.optional) continue outer;
        if (rest.length) params[seg.name] = rest;
        i = parts.length;
        break;
      }
      const part = parts[i];
      if (part === undefined) continue outer;
      if (seg.kind === "static" && seg.value !== part) continue outer;
      if (seg.kind === "param") params[seg.name] = part;
      i++;
    }
    if (i !== parts.length) continue;
    return { route, params };
  }
  return null;
}

const lazyCache = new Map<string, React.ComponentType<any>>();
function lazyFor(file: string, loader: Loader): React.ComponentType<any> {
  let c = lazyCache.get(file);
  if (!c) {
    c = React.lazy(async () => {
      const mod = await loader();
      return { default: (mod.default ?? (() => null)) as React.ComponentType<any> };
    });
    lazyCache.set(file, c);
  }
  return c;
}

/** Next 15 hands params/searchParams to pages as Promises; support both usages. */
function thenableProps<T extends object>(value: T): T & Promise<T> {
  return Object.assign(Promise.resolve(value), value);
}

function searchParamsRecord(search: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  new URLSearchParams(search).forEach((v, k) => {
    const prev = out[k];
    if (prev === undefined) out[k] = v;
    else out[k] = Array.isArray(prev) ? [...prev, v] : [prev, v];
  });
  return out;
}

type ErrorComp = React.ComponentType<{ error: Error; reset: () => void }>;

class RouteErrorBoundary extends React.Component<
  { resetKey: string; Fallback: ErrorComp; children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  componentDidCatch(error: Error) {
    if (isRedirectSignal(error)) clientNavigate(error.url, error.replace);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (isRedirectSignal(error)) return null;
    if (isNotFoundSignal(error)) return <NotFoundPage />;
    const { Fallback } = this.props;
    return <Fallback error={error} reset={() => this.setState({ error: null })} />;
  }
}

function useDocumentMetadata(route: RouteDef | null, params: Params, search: string) {
  React.useEffect(() => {
    if (!route) return;
    let alive = true;
    void (async () => {
      const mod = await route.page();
      let meta: any = mod.metadata;
      if (typeof mod.generateMetadata === "function") {
        try {
          meta = await mod.generateMetadata({
            params: thenableProps(params),
            searchParams: thenableProps(searchParamsRecord(search)),
          });
        } catch {
          meta = mod.metadata;
        }
      }
      if (!alive) return;
      const messages = getIntlState().messages as { platformB?: { metadata?: { title?: string } } };
      const appName = messages.platformB?.metadata?.title ?? "AIVO Platform Admin";
      const t = meta?.title;
      let title = appName;
      if (typeof t === "string") title = `${t} · ${appName}`;
      else if (t?.absolute) title = t.absolute;
      else if (t?.default) title = t.default;
      document.title = title;
    })();
    return () => {
      alive = false;
    };
  }, [route, params, search]);
}

export function AppRouter() {
  const [location] = useLocation();
  const search = useSearch();
  const path = location || "/";

  const allowed = isAllowedPath(path) && !path.startsWith("/api") && path !== "/health";
  const match = React.useMemo(() => (allowed ? matchRoute(path) : null), [path, allowed]);
  const params = React.useMemo(() => match?.params ?? {}, [match]);
  const pParams = React.useMemo(() => thenableProps(params), [params]);
  const pSearch = React.useMemo(() => thenableProps(searchParamsRecord(search)), [search]);

  useDocumentMetadata(match?.route ?? null, params, search);

  React.useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [path]);

  if (!match) return <NotFoundPage />;

  const { route } = match;
  const resetKey = location + "?" + search;
  const Loading = route.loadingFile ? lazyFor(route.loadingFile, loadings[route.loadingFile]) : null;
  // A former async loading.tsx must never inherit itself as its pending UI.
  const fallback = Loading ? <AsyncFallbackContext.Provider value={null}><Loading /></AsyncFallbackContext.Provider> : null;
  const Page = lazyFor(route.file, route.page);

  let tree: React.ReactNode = (
    <React.Suspense fallback={fallback}>
      <Page params={pParams} searchParams={pSearch} />
    </React.Suspense>
  );
  for (let i = route.levels.length - 1; i >= 0; i--) {
    const { layout, error } = route.levels[i];
    // Next semantics: error.tsx at a level wraps that level's page subtree,
    // INSIDE the layout of the same level.
    if (error) {
      const Fallback = lazyFor(error, errors[error]) as ErrorComp;
      tree = (
        <RouteErrorBoundary resetKey={resetKey} Fallback={(p) => (
          <React.Suspense fallback={null}><Fallback {...p} /></React.Suspense>
        )}>
          {tree}
        </RouteErrorBoundary>
      );
    }
    if (layout) {
      const Layout = lazyFor(layout, layouts[layout]);
      tree = (
        <React.Suspense fallback={fallback}>
          <Layout params={pParams}>{tree}</Layout>
        </React.Suspense>
      );
    }
  }

  return (
    <RouteParamsContext.Provider value={params}>
      <NotFoundUIContext.Provider value={<NotFoundPage />}>
        <AsyncFallbackContext.Provider value={fallback}>
          <RouteErrorBoundary resetKey={resetKey} Fallback={AppError as ErrorComp}>{tree}</RouteErrorBoundary>
        </AsyncFallbackContext.Provider>
      </NotFoundUIContext.Provider>
    </RouteParamsContext.Provider>
  );
}

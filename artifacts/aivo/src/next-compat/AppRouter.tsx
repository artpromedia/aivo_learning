/**
 * File-system router reproducing the Next.js App Router conventions of
 * src/app: route groups "(x)" are transparent, "[id]" / "[...slug]" /
 * "[[...slug]]" are params, nested layout.tsx files wrap their subtree,
 * loading.tsx is the pending UI, not-found.tsx / error.tsx are the fallbacks.
 * Redirect-only route.ts handlers (GET -> redirect()) are honoured too.
 * The root app/layout.tsx is replaced by RootShell (main.tsx/App.tsx).
 */
import * as React from "react";
import { useLocation, useSearch } from "wouter";
import { defaultLocale, LOCALE_COOKIE } from "@/i18n/config";
import { isPlatformSurfaceRequest } from "@/lib/admin-isolation";
import { isUnshippedWholeLearnerRoute } from "@/lib/api/whole-learner-policy-shipped";
import { AsyncFallbackContext, NotFoundUIContext } from "./async";
import { clientNavigate, hardNavigate, RouteParamsContext } from "./navigation";
import { getIntlState, isNotFoundSignal, isRedirectSignal, localeFromPath } from "./runtime";
import { matchConfigRedirect } from "./redirects";

type Mod = Record<string, any>;
type Loader = () => Promise<Mod>;

const pages = import.meta.glob<Mod>(["../app/**/page.tsx", "!../app/api/**", "!**/__tests__/**"]);
const layouts = import.meta.glob<Mod>(["../app/**/layout.tsx", "!../app/api/**", "!../app/layout.tsx"]);
const loadings = import.meta.glob<Mod>(["../app/**/loading.tsx", "!../app/api/**"]);
const routeHandlers = import.meta.glob<Mod>([
  "../app/**/route.ts",
  "!../app/api/**",
  "!../app/.well-known/**",
]);
import NotFoundPage from "@/app/not-found";
import AppError from "@/app/error";

type Seg =
  | { kind: "static"; value: string }
  | { kind: "param"; name: string }
  | { kind: "catchall"; name: string; optional: boolean };

interface RouteDef {
  file: string;
  segments: Seg[];
  page?: Loader;
  handler?: Loader;
  layoutFiles: string[];
  loadingFile?: string;
}

function dirSegments(file: string): string[] {
  // "../app/(marketing)/blog/[slug]/page.tsx" -> ["(marketing)","blog","[slug]"]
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
  const add = (file: string, kind: "page" | "handler", loader: Loader) => {
    const dirs = dirSegments(file);
    if (dirs.some((d) => d.startsWith("_") || d.startsWith("@"))) return;
    const segments = dirs.map(parseSeg).filter((s): s is Seg => s !== null);
    const layoutFiles: string[] = [];
    let loadingFile: string | undefined;
    for (let i = 1; i <= dirs.length; i++) {
      const prefix = `../app/${dirs.slice(0, i).join("/")}`;
      if (layouts[`${prefix}/layout.tsx`]) layoutFiles.push(`${prefix}/layout.tsx`);
      if (loadings[`${prefix}/loading.tsx`]) loadingFile = `${prefix}/loading.tsx`;
    }
    defs.push({ file, segments, layoutFiles, loadingFile, [kind]: loader });
  };
  for (const [file, loader] of Object.entries(pages)) add(file, "page", loader);
  for (const [file, loader] of Object.entries(routeHandlers)) add(file, "handler", loader);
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

/* ---- stable lazy component per file so shared layouts keep their state ---- */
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

/* ---- error boundary rendering app/error.tsx ---- */
class RouteErrorBoundary extends React.Component<
  { resetKey: string; children: React.ReactNode },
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
    return <AppError error={error} reset={() => this.setState({ error: null })} />;
  }
}

/* ---- metadata -> document.title ---- */
function useDocumentMetadata(route: RouteDef | null, params: Params, search: string) {
  React.useEffect(() => {
    if (!route?.page) return;
    let alive = true;
    void (async () => {
      const mod = await route.page!();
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
      const messages = getIntlState().messages as { common?: { appName?: string; tagline?: string } };
      const appName = messages.common?.appName ?? "AIVO Learning";
      const t = meta?.title;
      let title = appName;
      if (typeof t === "string") title = `${t} · ${appName}`;
      else if (t?.absolute) title = t.absolute;
      else if (t?.default) title = t.default;
      document.title = title;
      const desc = meta?.description ?? messages.common?.tagline;
      if (desc) {
        let el = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        if (!el) {
          el = document.createElement("meta");
          el.name = "description";
          document.head.appendChild(el);
        }
        el.content = desc;
      }
    })();
    return () => {
      alive = false;
    };
  }, [route, params, search]);
}

/* ---- redirect-only route.ts handlers ---- */
function RouteHandler({ loader, params, search }: { loader: Loader; params: Params; search: string }) {
  React.useEffect(() => {
    void (async () => {
      const mod = await loader();
      const url = new URL(window.location.href);
      url.search = search;
      const req = Object.assign(new Request(url.href), { nextUrl: url });
      try {
        await mod.GET?.(req, { params: thenableProps(params) });
        hardNavigate("/", true);
      } catch (e) {
        if (isRedirectSignal(e)) clientNavigate(e.url, true);
        else throw e;
      }
    })();
  }, [loader, params, search]);
  return null;
}

function stripLocale(pathname: string): { path: string; locale: string | null } {
  const locale = localeFromPath(pathname);
  if (!locale) return { path: pathname, locale: null };
  return { path: pathname.slice(locale.length + 1) || "/", locale };
}

export function AppRouter() {
  const [location] = useLocation();
  const search = useSearch();
  const { path, locale } = stripLocale(location);

  // middleware: /en/* is canonicalised; other prefixes persist the locale cookie
  React.useEffect(() => {
    if (locale === defaultLocale) clientNavigate(path + (search ? `?${search}` : ""), true);
    else if (locale) document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  }, [locale, path, search]);

  const configRedirect = matchConfigRedirect(path, search);
  React.useEffect(() => {
    if (configRedirect) clientNavigate(configRedirect, true);
  }, [configRedirect]);

  const blocked = isPlatformSurfaceRequest(path) || isUnshippedWholeLearnerRoute(path);
  const match = React.useMemo(() => (blocked ? null : matchRoute(path)), [path, blocked]);
  const params = React.useMemo(() => match?.params ?? {}, [match]);
  const pParams = React.useMemo(() => thenableProps(params), [params]);
  const pSearch = React.useMemo(() => thenableProps(searchParamsRecord(search)), [search]);

  useDocumentMetadata(match?.route ?? null, params, search);

  React.useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [path]);

  if (configRedirect || locale === defaultLocale) return null;
  if (!match) return <NotFoundPage />;

  const { route } = match;
  if (route.handler) {
    return <RouteHandler loader={route.handler} params={params} search={search} />;
  }

  const Loading = route.loadingFile ? lazyFor(route.loadingFile, loadings[route.loadingFile]) : null;
  const fallback = Loading ? <Loading /> : null;
  const Page = lazyFor(route.file, route.page!);

  let tree: React.ReactNode = (
    <React.Suspense fallback={fallback}>
      <Page params={pParams} searchParams={pSearch} />
    </React.Suspense>
  );
  for (let i = route.layoutFiles.length - 1; i >= 0; i--) {
    const file = route.layoutFiles[i];
    const Layout = lazyFor(file, layouts[file]);
    tree = (
      <React.Suspense fallback={fallback}>
        <Layout params={pParams}>{tree}</Layout>
      </React.Suspense>
    );
  }

  return (
    <RouteParamsContext.Provider value={params}>
      <NotFoundUIContext.Provider value={<NotFoundPage />}>
        <AsyncFallbackContext.Provider value={fallback}>
          <RouteErrorBoundary resetKey={location + "?" + search}>{tree}</RouteErrorBoundary>
        </AsyncFallbackContext.Provider>
      </NotFoundUIContext.Provider>
    </RouteParamsContext.Provider>
  );
}

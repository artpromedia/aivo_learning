import type { Plugin } from "vite";
import path from "node:path";
import fs from "node:fs";

/**
 * Build-time half of the Platform Admin Next -> Vite port (adapted from the
 * customer artifact's plugin; the customer file is not shared or edited).
 *
 * 1. Former React Server Components: every top-level `async function Name(`
 *    (capitalised) in a .tsx module becomes a sync component that renders the
 *    awaited result through <AsyncComponent> (src/next-compat/async.tsx).
 * 2. Server modules (session cookie crypto, service tokens, BFF reads) NEVER
 *    ship to the browser. A browser import resolves to the hand-written
 *    bridge in src/server-loaders/<same path>.ts, whose async exports call
 *    POST /control-plane/api/_loaders (the API server runs the ORIGINAL
 *    function behind requirePlatform). Server modules without a bridge
 *    resolve to a stub that throws when used.
 * 3. node:* / jose / server-only imports outside server modules become
 *    use-time-throwing stubs.
 */
export const SERVER_MODULES = [
  "app/platform/intel/datasets/release-families-read",
  "app/platform/intel/evals/registry-read",
  "lib/adaptive-intel/readers",
  "lib/auth/console",
  "lib/auth/receipts",
  "lib/auth/session",
  "lib/auth/mint",
  "lib/auth/cookie-crypto",
  "lib/auth/sso",
  "lib/auth/identity",
  "lib/auth/mfa-complete",
  "lib/auth/mfa-method",
  "lib/auth/step-up",
  "lib/auth/audit",
  "lib/cf-access",
  "lib/dashboard/build-dashboard",
  "lib/generation-health/server",
  "lib/generation-health/scorecard",
  "lib/platform-api/compliance-evidence-server",
  "lib/platform-api/content-lifecycle-server",
  "lib/platform-api/corrections-server",
  "lib/platform-api/curriculum-ops",
  "lib/platform-api/d05-dependencies-server",
  "lib/platform-api/intel",
  "lib/platform-api/server",
  "lib/platform-api/tutor-ops",
  "lib/platform-api/tutor-release-evidence-server",
  "lib/platform-api/model-program-operations",
  "lib/platform-api/model-serving-identity",
  "lib/rbac/nav",
  "lib/serve-mode/server",
];

export function nextCompat(srcDir: string): Plugin {
  const SERVER_STUB = "\0pa-server-only";
  const NODE_STUB = "\0pa-node-stub";
  const serverSet = new Set(SERVER_MODULES);
  const ASYNC_RE =
    /^(export default |export )?async function ([A-Z][A-Za-z0-9_]*)\s*(<[^>(]*>)?\s*\(/gm;

  const relOf = (file: string): string | null => {
    if (!file.startsWith(srcDir + path.sep)) return null;
    return file.slice(srcDir.length + 1).replace(/\\/g, "/").replace(/\.(ts|tsx)$/, "").replace(/\/index$/, "");
  };
  const isServerFile = (file: string) => {
    const rel = relOf(file);
    return rel !== null && (serverSet.has(rel) || rel.startsWith("app/api/") || rel === "middleware");
  };

  return {
    name: "platform-admin-next-compat",
    enforce: "pre",
    resolveId(id, importer) {
      if (!importer) return null;
      const imp = importer.split("?")[0];
      if (imp.includes(`${path.sep}src${path.sep}server-loaders${path.sep}`)) return null;
      if (/^(node:|crypto$|fs$|path$|os$|jose$|jose\/)/.test(id)) return NODE_STUB + ":" + id;
      if (isServerFile(imp)) return null;
      let rel: string | null = null;
      if (id.startsWith("@/")) rel = id.slice(2);
      else if (id.startsWith(".")) rel = relOf(path.resolve(path.dirname(imp), id));
      else if (id.startsWith(srcDir)) rel = relOf(id);
      if (rel === null) return null;
      rel = rel.replace(/\.(ts|tsx)$/, "").replace(/\/index$/, "");
      if (!serverSet.has(rel) && !rel.startsWith("app/api/")) return null;
      const bridge = path.join(srcDir, "server-loaders", rel + ".ts");
      if (fs.existsSync(bridge)) return bridge;
      return SERVER_STUB + ":" + rel;
    },
    load(id) {
      if (id.startsWith(NODE_STUB) || id.startsWith(SERVER_STUB)) {
        const name = id.slice(id.indexOf(":") + 1);
        return {
          code: `const fail = () => { throw new Error(${JSON.stringify(name + " is server-only and is not available in the browser")}); };\nconst stub = new Proxy(fail, { get: (_t, k) => (k === "__esModule" ? false : k === "then" ? undefined : stub), apply: fail, construct: fail });\nexport default stub;`,
          syntheticNamedExports: "default",
        };
      }
      return null;
    },
    transform(code, id) {
      const file = id.split("?")[0];
      if (!file.startsWith(srcDir) || file.includes("node_modules")) return null;
      if (!/\.(t|j)sx$/.test(file)) return null;
      if (file.includes(`${path.sep}next-compat${path.sep}`)) return null;
      let out = code.replace(/^\s*["']use (server|client)["'];?\s*$/m, "");
      ASYNC_RE.lastIndex = 0;
      if (!ASYNC_RE.test(out)) return out === code ? null : { code: out, map: null };
      ASYNC_RE.lastIndex = 0;
      out = out.replace(ASYNC_RE, (_m, exp: string | undefined, name: string, generics: string | undefined) => {
        const prefix = exp ?? "";
        return `${prefix}function ${name}(__p) { return __paAsyncEl(${name}__paImpl, __p); }\nasync function ${name}__paImpl${generics ?? ""}(`;
      });
      out = `import { __aivoAsyncEl as __paAsyncEl } from "@/next-compat/async";\n${out}`;
      return { code: out, map: null };
    },
  };
}

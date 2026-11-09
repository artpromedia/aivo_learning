import type { Plugin } from "vite";
import path from "node:path";
import fs from "node:fs";

const CLIENT_SAFE = new Set([
  "services/analytics/evidenceDashboard",
  "brain/crisisResources",
  "onboarding/baselinePolicy",
]);

/**
 * Build-time half of the Next -> Vite port.
 *
 * 1. Former React Server Components: every top-level `async function Name(`
 *    (capitalised) in a .tsx module becomes a sync component that renders the
 *    awaited result through <AsyncComponent> (src/next-compat/async.tsx).
 *    Function declarations stay hoisted, so module-level references keep
 *    working.
 * 2. `@/server/*` (DB/PGlite/service-token code) never ships to the browser:
 *    a value import resolves to a module that throws on load, so a dynamic
 *    `import()` rejects (callers already degrade) and a static one is loud.
 * 3. "use server" / "server-only" markers are dropped.
 */
export function nextCompat(srcDir: string): Plugin {
  const SERVER_STUB = "\0aivo-server-only";
  const NODE_STUB = "\0aivo-node-stub";
  const ASYNC_RE =
    /^(export default |export )?async function ([A-Z][A-Za-z0-9_]*)\s*(<[^>(]*>)?\s*\(/gm;
  return {
    name: "aivo-next-compat",
    enforce: "pre",
    resolveId(id, importer) {
      if (!importer) return null;
      if (/^(node:|drizzle-orm|ioredis$|postgres$|@electric-sql\/|@anthropic-ai\/|crypto$|fs$|path$)/.test(id) &&
          !importer.includes(`${path.sep}src${path.sep}server${path.sep}`)) {
        return NODE_STUB + ":" + id;
      }
      const fromServerSide =
        importer.includes(`${path.sep}src${path.sep}server${path.sep}`) ||
        importer.includes(`${path.sep}app${path.sep}api${path.sep}`);
      const serverDir = path.join(srcDir, "server") + path.sep;
      const isServerModule = id.startsWith("@/server/") || id.startsWith(serverDir);
      if (isServerModule && !fromServerSide) {
        const rel = id.startsWith("@/server/") ? id.slice("@/server/".length) : id.slice(serverDir.length);
        const bare = rel.replace(/\.(ts|tsx)$/, "");
        // Browser replacements that call the API server (src/server-client/*).
        for (const ext of [".ts", ".tsx"]) {
          const candidate = path.join(srcDir, "server-client", bare + ext);
          if (fs.existsSync(candidate)) return candidate;
        }
        // Pure modules (no DB / node APIs) are safe to bundle as-is.
        if (CLIENT_SAFE.has(bare)) {
          return path.join(serverDir, bare + ".ts");
        }
        return SERVER_STUB + ":" + id;
      }
      return null;
    },
    load(id) {
      if (id.startsWith(NODE_STUB)) {
        const name = id.slice(NODE_STUB.length + 1);
        // Any named import resolves; using it fails loudly (server-only code path).
        return {
          code: `const fail = () => { throw new Error(${JSON.stringify(name + " is not available in the browser")}); };\nconst stub = new Proxy(fail, { get: (_t, k) => (k === "__esModule" ? false : k === "then" ? undefined : stub), apply: fail, construct: fail });\nexport default stub;`,
          syntheticNamedExports: "default",
        };
      }
      if (id.startsWith(SERVER_STUB)) {
        const name = id.slice(SERVER_STUB.length + 1);
        return `throw new Error(${JSON.stringify(`${name} is server-only and is not bundled into the browser build`)});\nexport default undefined;`;
      }
      return null;
    },
    transform(code, id) {
      const file = id.split("?")[0];
      if (!file.startsWith(srcDir) || file.includes("node_modules")) return null;
      if (!/\.(t|j)sx$/.test(file)) return null;
      if (file.includes(`${path.sep}next-compat${path.sep}`)) return null;
      let out = code.replace(/^\s*["']use server["'];?\s*$/m, "");
      if (!ASYNC_RE.test(out)) return out === code ? null : { code: out, map: null };
      ASYNC_RE.lastIndex = 0;
      out = out.replace(ASYNC_RE, (_m, exp: string | undefined, name: string, generics: string | undefined) => {
        const prefix = exp ?? "";
        return `${prefix}function ${name}(__p) { return __aivoAsyncEl(${name}__aivoImpl, __p); }\nasync function ${name}__aivoImpl${generics ?? ""}(`;
      });
      out = `import { __aivoAsyncEl } from "@/next-compat/async";\n${out}`;
      return { code: out, map: null };
    },
  };
}

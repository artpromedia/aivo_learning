import { defineConfig } from "vitest/config";
import path from "node:path";
import ts from "typescript";

const MOBILE_SRC = path.resolve(__dirname, "../mobile/src") + path.sep;

/**
 * Cross-seam suites import the SHIPPING mobile client (apps/mobile/src/focus/api.ts)
 * to drive this app's real route handlers; the point is that no mock sits between
 * the two (src/server/__tests__/focus-pair-route.test.ts). Vite's esbuild plugin
 * looks up the nearest tsconfig.json for every TypeScript file it transforms, and
 * for a file under apps/mobile that is apps/mobile/tsconfig.json, which extends
 * "expo/tsconfig.base": a package only the mobile app's own npm install provides.
 * The web CI job installs the pnpm workspace alone, so that lookup threw
 * (TSConfckParseError) and the whole suite failed to load, while the same tree
 * passed on any machine that had run the mobile install. Modules under
 * apps/mobile/src are therefore excluded from vite:esbuild (see `esbuild.exclude`
 * below) and transpiled here with the TypeScript compiler this app already depends
 * on, under the mobile app's own settings (ESNext, react-jsx). Only dependency-free
 * TypeScript belongs on this seam: a mobile module that imported a mobile-only
 * package would still fail to resolve in the verify job, loudly, as it should.
 */
const transpileMobileSource = {
  name: "aivo:transpile-mobile-source",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!id.startsWith(MOBILE_SRC) || !/\.tsx?$/.test(id)) return null;
    const out = ts.transpileModule(code, {
      fileName: id,
      reportDiagnostics: true,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        sourceMap: true,
      },
    });
    const errors = (out.diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error);
    if (errors.length > 0) {
      const detail = errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n")).join("\n");
      throw new Error(`transpile-mobile-source: ${id}\n${detail}`);
    }
    return { code: out.outputText, map: out.sourceMapText ?? null };
  },
};

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // The `server-only` marker throws under any non-react-server condition,
      // which vitest's node environment is. Map it to its own no-op build so
      // server-module suites (admin-dashboard sources) can import the real
      // code they test.
      "server-only": path.resolve(__dirname, "src/test/server-only-stub.ts"),
    },
  },
  // Match the Next.js build: the automatic JSX runtime. Under esbuild's default
  // ("transform") every JSX-bearing module needs React in lexical scope, so a
  // server component that renders JSX without importing React — exactly what
  // Next expects you to write — threw "React is not defined" when a test
  // imported it.
  // jsxDev:false pins the stable `react/jsx-runtime` entry point; the dev
  // variant expects a jsxDEV export the test runtime does not provide here.
  // `exclude`: modules under apps/mobile/src are transpiled by the plugin above,
  // so vite:esbuild must not touch them (its per-file tsconfig lookup is what
  // failed). The include filter is the default, so .js stays untransformed.
  esbuild: { jsx: "automatic", jsxDev: false, exclude: [/[\\/]apps[\\/]mobile[\\/]src[\\/]/] },
  plugins: [transpileMobileSource],
  test: {
    environment: "node",
    // {ts,tsx} everywhere: these globs used to accept .tsx only under
    // src/components, so a server/lib/i18n test written as .tsx was collected
    // by nothing and reported no failures — a silently green non-test.
    include: ["src/server/**/*.test.{ts,tsx}", "src/i18n/**/*.test.{ts,tsx}", "src/lib/**/*.test.{ts,tsx}", "src/components/**/*.test.{ts,tsx}", "src/hooks/**/*.test.{ts,tsx}", "src/app/**/__tests__/*.test.{ts,tsx}", "scripts/**/*.test.{ts,tsx}"],
    // DB-backed suites boot a fresh PGlite + full migration chain + seed in
    // their beforeEach; under CI worker contention that setup alone can pass
    // 20s (run #933's single failure was exactly this hook timing out), so
    // the ceilings are sized for the loaded case, not the local one.
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});

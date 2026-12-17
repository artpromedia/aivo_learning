import createNextIntlPlugin from "next-intl/plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";

const NON_DEFAULT_LOCALE_SEGMENT = `:locale(${SUPPORTED_LOCALES.filter((l) => l !== DEFAULT_LOCALE).join("|")})`;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Legacy help paths move to the dedicated help center (help.aivolearning.com).
// Paths and query strings are preserved (Next forwards the query automatically).
// Redirects start temporary (308) and flip to permanent (301) once launch route
// parity is verified — set HELP_REDIRECTS_PERMANENT=true. See docs/help-center-route-map.json.
const HELP_CENTER_URL = (process.env.NEXT_PUBLIC_HELP_CENTER_URL ?? "https://help.aivolearning.com").replace(/\/$/, "");
const HELP_REDIRECTS_PERMANENT = process.env.HELP_REDIRECTS_PERMANENT === "true";
const serverBuild = process.env.NEXT_BUILD_TARGET === "server";
// CI verification, container image and E2E builds set NEXT_SKIP_BUILD_CHECKS=1: CI's
// `pnpm turbo typecheck` / `pnpm turbo lint` already gate every candidate commit, and
// re-running both inside `next build` exhausts the 4 GB builder heap.
const skipBuildChecks = process.env.NEXT_SKIP_BUILD_CHECKS === "1";
// Builds whose directory is thrown away afterwards (CI) set NEXT_BUILD_CACHE=off.
// See the `webpack` hook below for what that saves.
const persistBuildCache = process.env.NEXT_BUILD_CACHE !== "off";
// www hosts must reach the middleware, which canonicalizes them onto the apex
// (lib/auth/canonical-host). Next applies these redirects BEFORE middleware, so
// without this a www deep link such as /pricing would redirect while staying on www.
const NOT_WWW_HOST = { type: "host", value: "(?:staging-)?www\\.aivolearning\\.com" };

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  typescript: { tsconfigPath: process.env.NEXT_TSCONFIG_PATH || "tsconfig.json", ignoreBuildErrors: skipBuildChecks },
  eslint: { ignoreDuringBuilds: skipBuildChecks },
  // Emit a self-contained server bundle (.next/standalone) so the container/server deploy ships
  // just that + static assets instead of the whole monorepo + node_modules. The k6 workflow uses
  // `next start` directly and opts out of the unused tracing copy with NEXT_BUILD_TARGET=server.
  ...(serverBuild ? {} : { output: "standalone" }),
  // Monorepo: trace from the repo root so PGlite's WASM and any hoisted deps are copied in.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  outputFileTracingExcludes: {
    "/learner/studio-preview": ["./src/app/learner/(app)/studio-preview/StudioSlicePreview.tsx"],
  },
  // PGlite ships WASM and must not be bundled — it runs in the Node server runtime
  // (route handlers). Swapping to managed Postgres is a DATABASE_URL change only.
  serverExternalPackages: ["@electric-sql/pglite"],
  transpilePackages: ["@aivo/admin-ui", "@aivo/case-study-kit", "@aivo/prelearner", "@aivo/studio-slices"],
  // Compile the server, edge and browser bundles in separate worker processes,
  // one after another, so each releases its memory before the next starts.
  // Next does this by default, but only for apps with no custom webpack hook,
  // and the next-intl plugin adds one, so it has to be asked for. Without it
  // the whole build ran in one process that climbed to its heap ceiling.
  // Measured on 2 cores with CI's settings (peak memory of the build's
  // processes): 11.5 GB in one process under an 8 GB ceiling, with an
  // earlier build's cache present; with workers, 8.4 GB under a 6 GB ceiling
  // from a cold cache. The real-infra job's runner killed the
  // single-process build twice on 2026-11-12/13 (run 43353381298 and the
  // first attempt on 52c8039d).
  experimental: { webpackBuildWorker: true },
  // A production build also keeps webpack's cache and writes it to
  // .next/cache/webpack, and for this app the cache is what makes the build
  // large. Measured cold on 2 cores under a 4 GB heap ceiling: with the cache,
  // the server bundle's worker runs out of heap with 7.1 GB of memory in use;
  // without it the whole build completes at a 4.8 GB peak (5.8 GB under a
  // 5 GB ceiling; under 3 GB it runs out of heap). Nothing in CI restores
  // .next/cache, so a CI build pays for a cache it never reads back.
  // `cache: false` is webpack's own default for a production build. A local
  // build keeps the cache, which makes the next one faster.
  webpack(config, { dev, webpack }) {
    if (!dev) {
      config.plugins.push(new webpack.IgnorePlugin({ resourceRegExp: /StudioSlicePreview/ }));
    }
    if (!dev && !persistBuildCache) config.cache = false;
    return config;
  },
  async redirects() {
    // Public routes. Resolve the schools pricing query before the family default.
    // Single source of truth: every rule below is emitted both unprefixed (English)
    // and prefixed for every non-default locale in SUPPORTED_LOCALES so `/<locale>/<path>`
    // redirects before middleware can rewrite it to a retired page.
    const PUBLIC_MARKETING_REDIRECTS = [
      { source: "/accessibility", destination: "/trust/accessibility", permanent: true },
      { source: "/careers", destination: "/about#careers", permanent: true },
      { source: "/case-study", destination: "/family-experiences", permanent: true },
      { source: "/educators", destination: "/institutions/schools-districts", permanent: true },
      { source: "/families/homeschool", destination: "/families#homeschool", permanent: true },
      { source: "/families/iep-neurodiverse", destination: "/families#iep", permanent: true },
      { source: "/families/iep-support", destination: "/families#iep", permanent: true },
      { source: "/features", destination: "/platform", permanent: true },
      { source: "/focus", destination: "/platform#focus", permanent: true },
      { source: "/for-districts", destination: "/institutions/schools-districts", permanent: true },
      { source: "/for-families", destination: "/families#iep", permanent: true },
      { source: "/for-iep-integration", destination: "/platform#iep-support", permanent: true },
      { source: "/for-schools", destination: "/institutions/schools-districts", permanent: true },
      { source: "/for-special-education", destination: "/institutions/special-education", permanent: true },
      { source: "/functioning-levels", destination: "/institutions/special-education", permanent: true },
      { source: "/how-it-works", destination: "/platform/tour", permanent: true },
      { source: "/institutions", destination: "/institutions/schools-districts", permanent: true },
      { source: "/institutions/implementation", destination: "/institutions/schools-districts#implementation", permanent: true },
      { source: "/institutions/pilots", destination: "/institutions/schools-districts#pilots", permanent: true },
      { source: "/institutions/providers", destination: "/partners#providers", permanent: true },
      { source: "/legal/cookie", destination: "/cookie", permanent: true },
      { source: "/legal/coppa", destination: "/coppa", permanent: true },
      { source: "/legal/delete-account", destination: "/delete-account", permanent: true },
      { source: "/legal/ferpa", destination: "/ferpa", permanent: true },
      { source: "/legal/privacy", destination: "/privacy", permanent: true },
      { source: "/legal/terms", destination: "/terms", permanent: true },
      { source: "/partners/foundations", destination: "/partners#foundations", permanent: true },
      { source: "/partners/government", destination: "/partners#government", permanent: true },
      { source: "/partners/referral", destination: "/partners#referral", permanent: true },
      { source: "/partners/research", destination: "/partners#research", permanent: true },
      { source: "/platform/focus", destination: "/platform#focus", permanent: true },
      { source: "/platform/iep-support", destination: "/platform#iep-support", permanent: true },
      { source: "/platform/insights", destination: "/platform#insights", permanent: true },
      { source: "/platform/learner-profile", destination: "/platform#learner-profile", permanent: true },
      { source: "/platform/teams", destination: "/platform#teams", permanent: true },
      { source: "/platform/tutors", destination: "/tutors", permanent: true },
      { source: "/pricing", has: [{ type: "query", key: "for", value: "schools" }], destination: "/institutions/schools-districts#cost", permanent: true },
      { source: "/pricing", destination: "/families/pricing", permanent: true },
      { source: "/pricing/family", destination: "/families/pricing", permanent: true },
      { source: "/security", destination: "/trust/security", permanent: true },
      { source: "/testimonials", destination: "/family-experiences", permanent: true },
      { source: "/virtual-brain", destination: "/platform#learner-profile", permanent: true },
      { source: "/why-aivo", destination: "/about#why", permanent: true },
    ];

    const LOCALE_MARKETING_REDIRECTS = PUBLIC_MARKETING_REDIRECTS.map((rule) => ({
      ...rule,
      source: `/${NON_DEFAULT_LOCALE_SEGMENT}${rule.source}`,
      destination: `/:locale${rule.destination}`,
    }));

    return [
      // The onboarding help landing maps to the new Getting Started category.
      { source: "/help/onboarding", destination: `${HELP_CENTER_URL}/getting-started`, permanent: HELP_REDIRECTS_PERMANENT },
      // Everything else under /help (including /help itself) maps 1:1 to the help center.
      { source: "/help/:path*", destination: `${HELP_CENTER_URL}/:path*`, permanent: HELP_REDIRECTS_PERMANENT },
      ...PUBLIC_MARKETING_REDIRECTS,
      ...LOCALE_MARKETING_REDIRECTS,
      // District breadcrumbs name the district itself; its home is the overview.
      // A redirect, not an index page: every top-level admin page must sit in
      // the admin navigation (scripts/check-admin-e2e-wiring.mjs), and the
      // district console is not a platform-admin nav entry.
      { source: "/admin/district", destination: "/admin/district/overview", permanent: false },
    ].map((redirect) => ({ ...redirect, missing: [...(redirect.missing ?? []), NOT_WWW_HOST] }));
  },
  async rewrites() {
    return [
      // Browser and native requests share the authenticated assessment-service proxy.
      { source: "/api/prelearner/command", destination: "/api/bff/assessment/api/prelearner/command" },
      { source: "/api/prelearner/requests/:requestId/draft", destination: "/api/bff/assessment/api/prelearner/requests/:requestId/draft" },
      // The staging fixture routes' PUBLIC contract is /api/__test__/* (shared
      // with the four services' Fastify routes), but the App Router treats
      // _-prefixed folders as private and never routes them — so the handlers
      // live under api/e2e-fixtures/ and this rewrite preserves the contract.
      // Safe in production: the handlers themselves fail closed (WEB_TEST_MODE
      // + AIVO_DEPLOY_ENV + x-fixture-auth), so the rewrite exposes nothing.
      { source: "/api/__test__/:path*", destination: "/api/e2e-fixtures/:path*" },
    ];
  },
};

export default withNextIntl(nextConfig);

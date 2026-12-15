import path from "node:path";
import { fileURLToPath } from "node:url";
import createNextIntlPlugin from "next-intl/plugin";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Cookie-only locale resolution (aivo_admin_locale → Accept-Language → en);
// no locale-prefixed routes — admin deep links and query params never change.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // D18 T13 (SD-9): enable Next.js `forbidden()` + `app/platform/forbidden.tsx`
  // so unauthorized console routes render an in-place HTTP 403 denied state
  // instead of silently redirecting to `/platform`.
  experimental: {
    authInterrupts: true,
  },
  // @aivo/language-picker and @aivo/admin-ui (the shared dashboard parts, D14)
  // ship TypeScript source; compile them with the app.
  transpilePackages: ["@aivo/admin-ui", "@aivo/language-picker"],
  // The picker's TS source uses ESM-style `./x.js` specifiers (NodeNext
  // convention); map them back to the .ts/.tsx sources for webpack.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
  // Self-contained server bundle so the Platform Admin container ships only the
  // standalone server + static assets. See apps/platform-admin/Dockerfile.
  output: "standalone",
  // The e2e plane harness boots a SECOND dev server (degraded-state suite) —
  // give it its own build dir so two `next dev` processes never share .next.
  // Unset everywhere else, so builds and the primary dev server are unchanged.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  typescript: { tsconfigPath: process.env.NEXT_TSCONFIG_PATH || "tsconfig.json" },
  // Monorepo: trace from the repo root so workspace files the tracer needs are copied in.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // Never leak the framework/version fingerprint from an internal control plane.
  poweredByHeader: false,
  // SEO §16: the Platform Admin app must never be publicly discoverable. This is
  // defense-in-depth ON TOP OF Cloudflare Access + app RBAC — never a substitute.
  // Mirrored in middleware.ts (X-Robots-Tag) and app/robots.ts.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);

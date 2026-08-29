import createNextIntlPlugin from "next-intl/plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @aivo/language-picker ships TypeScript source (no dist) — Next transpiles it in-app.
  transpilePackages: ["@aivo/language-picker"],
  // The picker uses ESM-style `./x.js` specifiers in its .ts sources; map them back to the
  // TS files for webpack (real .js files still win, so nothing else changes).
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
  // Emit a self-contained server bundle (.next/standalone) so the help-center container ships
  // just that + static assets. See apps/help-center/Dockerfile.
  output: "standalone",
  // Monorepo: trace from the repo root so workspace files the tracer needs are copied in.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // Published help articles render statically — never block public render on an authenticated API.
  experimental: {
    // Keep the public help surface cacheable/CDN-friendly.
  },
};

export default withNextIntl(nextConfig);

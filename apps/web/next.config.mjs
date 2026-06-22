import createNextIntlPlugin from "next-intl/plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a self-contained server bundle (.next/standalone) so the container/server deploy ships
  // just that + static assets instead of the whole monorepo + node_modules. See apps/web/Dockerfile.
  output: "standalone",
  // Monorepo: trace from the repo root so PGlite's WASM and any hoisted deps are copied in.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  // PGlite ships WASM and must not be bundled — it runs in the Node server runtime
  // (route handlers). Swapping to managed Postgres is a DATABASE_URL change only.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default withNextIntl(nextConfig);

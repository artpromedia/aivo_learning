import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const preview = process.env.AIVO_STATIC_PREVIEW === '1';
export default {
  ...(preview ? { output: 'export' } : { output: 'standalone' }),
  outputFileTracingRoot: path.join(__dirname, '../../'),
  trailingSlash: true,
  distDir: process.env.NEXT_DIST_DIR || (process.env.AIVO_DEV_SERVER === '1' ? '.next-dev' : '.next'),
  images: { unoptimized: true },
  poweredByHeader: false,
  experimental: { cpus: 2 },
};

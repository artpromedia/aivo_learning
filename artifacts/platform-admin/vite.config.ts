import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { defineConfig, type Plugin } from 'vite';
import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';
import { nextCompat } from './vite-plugin-next-compat';
import { isHostAllowed, parseAllowedHosts } from './src/lib/host';
import { verifyCfAccess, CF_ACCESS_HEADER } from './src/lib/cf-access';

const rawPort = process.env.PORT;
if (!rawPort) {
  throw new Error('PORT environment variable is required but was not provided.');
}
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}
const basePath = process.env.BASE_PATH;
if (!basePath) {
  throw new Error('BASE_PATH environment variable is required but was not provided.');
}

const src = path.resolve(import.meta.dirname, 'src');
const compat = (f: string) => path.resolve(src, 'next-compat', f);

// Only non-secret build switches reach the browser. Session secrets, service
// tokens, CF Access and SSO settings stay server-side (API server).
const PUBLIC_ENV_KEYS = ['AIVO_DEPLOY_ENV', 'PLATFORM_ENV', 'AIVO_ENV', 'DEPLOYMENT_MARKER'];
const publicEnv: Record<string, string> = { NODE_ENV: process.env.NODE_ENV ?? 'development' };
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined && (k.startsWith('NEXT_PUBLIC_') || PUBLIC_ENV_KEYS.includes(k))) publicEnv[k] = v;
}

/** Response policy from the original middleware (noindex, no framing in prod). */
function securityHeaders(): Plugin {
  const mw = (production: boolean) => async (req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), browsing-topics=()');
    if (production) {
      const allowed = parseAllowedHosts(process.env.PLATFORM_ADMIN_ALLOWED_HOSTS || 'admin.aivolearning.com');
      if (!isHostAllowed(req.headers.host, allowed)) {
        res.statusCode = 404; res.end('Not Found'); return;
      }
      if (process.env.CF_ACCESS_ENFORCE === 'true') {
        const verdict = await verifyCfAccess(req.headers[CF_ACCESS_HEADER] ?? null);
        if (!verdict.ok) { res.statusCode = 404; res.end('Not Found'); return; }
      }
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }
    next();
  };
  return {
    name: 'platform-admin-security-headers',
    configureServer(server) { server.middlewares.use(mw(false) as never); },
    configurePreviewServer(server) { server.middlewares.use(mw(true) as never); },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [
    securityHeaders(),
    nextCompat(src),
    react(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' && process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({ root: path.resolve(import.meta.dirname, '..') }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) => m.devBanner()),
        ]
      : []),
  ],
  define: {
    'process.env': JSON.stringify(publicEnv),
  },
  css: {
    postcss: {
      plugins: [
        tailwindcss({ config: path.resolve(import.meta.dirname, 'tailwind.config.ts') }),
        autoprefixer(),
      ],
    },
  },
  resolve: {
    alias: [
      { find: /^next\/link$/, replacement: compat('link.tsx') },
      { find: /^next\/image$/, replacement: compat('image.tsx') },
      { find: /^next\/navigation$/, replacement: compat('navigation.tsx') },
      { find: /^next\/headers$/, replacement: compat('headers.ts') },
      { find: /^next\/server$/, replacement: compat('server.ts') },
      { find: /^next\/og$/, replacement: compat('og.tsx') },
      { find: /^next\/font\/local$/, replacement: compat('font-local.ts') },
      { find: /^next$/, replacement: compat('next.ts') },
      { find: /^next-intl\/server$/, replacement: compat('intl-server.ts') },
      { find: /^next-intl$/, replacement: compat('intl.tsx') },
      { find: /^server-only$/, replacement: compat('server-only.ts') },
      { find: '@assets', replacement: path.resolve(import.meta.dirname, '..', '..', 'attached_assets') },
      { find: /^@\//, replacement: src + '/' },
    ],
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: { strict: true, allow: [path.resolve(import.meta.dirname, '..', '..')] },
  },
  preview: { port, host: '0.0.0.0', allowedHosts: true },
});

import path from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';
import { nextCompat } from './vite-plugin-next-compat';
import { securityHeaders } from './vite-plugin-security';

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

const src = path.resolve(import.meta.dirname, 'src');
const compat = (f: string) => path.resolve(src, 'next-compat', f);

// The original app read NEXT_PUBLIC_* (and a few deploy switches) from
// process.env at build time; expose exactly those to the browser bundle.
const PUBLIC_ENV_KEYS = ['AIVO_DEPLOY_ENV', 'AIVO_AUTH_PROVIDER', 'WEB_TEST_MODE'];
const publicEnv: Record<string, string> = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
};
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined && (k.startsWith('NEXT_PUBLIC_') || PUBLIC_ENV_KEYS.includes(k))) {
    publicEnv[k] = v;
  }
}

export default defineConfig({
  base: basePath,
  plugins: [
    securityHeaders(),
    nextCompat(src),
    react(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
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
      { find: /^next\/dist\/shared\/lib\/app-router-context\.shared-runtime$/, replacement: compat('navigation.tsx') },
      { find: /^next\/headers$/, replacement: compat('headers.ts') },
      { find: /^next\/server$/, replacement: compat('server.ts') },
      { find: /^next\/og$/, replacement: compat('og.tsx') },
      { find: /^next\/font\/local$/, replacement: compat('font-local.ts') },
      { find: /^next$/, replacement: compat('next.ts') },
      { find: /^next-intl\/server$/, replacement: compat('intl-server.ts') },
      { find: /^next-intl$/, replacement: compat('intl.tsx') },
      { find: /^@clerk\/nextjs(\/.*)?$/, replacement: compat('clerk.tsx') },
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
    fs: {
      strict: true,
      allow: [path.resolve(import.meta.dirname, '..', '..')],
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});

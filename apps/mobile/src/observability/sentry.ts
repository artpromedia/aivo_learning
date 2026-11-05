/**
 * Sentry for the mobile app: JS-only, guarded, and NOT wired into App.tsx.
 *
 * Why it is not installed: @sentry/react-native ships a native module
 * (RNSentry). Adding it needs a native rebuild (new EAS build and
 * runtimeVersion, so no OTA update can carry it), its Expo config plugin and
 * Metro config for source maps. It also contradicts the store-privacy
 * commitment in src/crashReport.ts ("NO third-party crash/analytics SDK",
 * docs/mobile-app/21-store-review-package.md §2.1) and the Kids Category
 * rules on third-party analytics, so turning it on is a product and store
 * review decision, not a code change. Until then the first-party,
 * PII-scrubbed crash reporter (src/crashReport.ts) remains the only one.
 *
 * What this module guarantees once it is wired: Sentry stays OFF unless
 * EXPO_PUBLIC_SENTRY_DSN is set at build time AND the SDK is passed in, and
 * it starts with the shared options (scrubber as beforeSend /
 * beforeBreadcrumb, sendDefaultPii false, console breadcrumbs off, no
 * replay, no tracing) from packages/observability/src/sentry-options.ts.
 *
 * Native step, after the privacy decision:
 *   1. `npx expo install @sentry/react-native` in apps/mobile;
 *   2. add "@sentry/react-native/expo" to app.json `plugins` (source-map
 *      upload needs SENTRY_AUTH_TOKEN / org / project on EAS only);
 *   3. wrap the Metro config with getSentryExpoConfig if source maps are
 *      wanted;
 *   4. new EAS build (native change; bump runtimeVersion);
 *   5. in App.tsx: `import * as Sentry from "@sentry/react-native";
 *      startMobileSentry(Sentry);`
 *   6. update the store privacy declarations (crash data, third party).
 */
import { buildSentryOptions, initSentryWith, type SentrySdkLike } from "../../../../packages/observability/src/sentry-options";

export interface MobileSentryEnv {
  EXPO_PUBLIC_SENTRY_DSN?: string;
  EXPO_PUBLIC_SENTRY_ENVIRONMENT?: string;
  EXPO_PUBLIC_SENTRY_RELEASE?: string;
}

/** Expo inlines EXPO_PUBLIC_* only for static member reads, so read each one by name. */
function bundledEnv(): MobileSentryEnv {
  return {
    EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
    EXPO_PUBLIC_SENTRY_ENVIRONMENT: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
    EXPO_PUBLIC_SENTRY_RELEASE: process.env.EXPO_PUBLIC_SENTRY_RELEASE,
  };
}

/** Start Sentry when both the SDK and a DSN are present. Returns whether it started. */
export function startMobileSentry(sdk: SentrySdkLike | null | undefined, env: MobileSentryEnv = bundledEnv()): boolean {
  if (!sdk) return false;
  return initSentryWith(
    sdk,
    buildSentryOptions({
      dsn: env.EXPO_PUBLIC_SENTRY_DSN,
      service: "mobile",
      environment: env.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
      release: env.EXPO_PUBLIC_SENTRY_RELEASE,
    }),
  );
}

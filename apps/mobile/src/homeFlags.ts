/**
 * Role Home Framework wave flags — native side.
 *
 * The mobile app has no runtime feature-flag transport, so the wave gates
 * mirror `@aivo/feature-flags` home-framework semantics through Expo public
 * env vars (inlined at build time). Default OFF: the legacy screen
 * composition renders until a build opts in, and rollback is a build with
 * the var unset — no data migrations on the read path.
 *
 * NOTE: Expo only inlines statically-referenced `process.env.EXPO_PUBLIC_*`
 * reads, so each wave must be referenced literally — no dynamic lookups.
 */

const TRUTHY = new Set(["1", "true", "yes", "on"]);

function enabled(raw: string | undefined): boolean {
  return raw != null && TRUTHY.has(String(raw).trim().toLowerCase());
}

export type HomeFrameworkWave = "w2" | "w3" | "w4" | "w5";

const WAVES: Record<HomeFrameworkWave, boolean> = {
  w2: enabled(process.env.EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_W2),
  w3: enabled(process.env.EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_W3),
  w4: enabled(process.env.EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_W4),
  w5: enabled(process.env.EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_W5),
};

export function homeWaveEnabled(wave: HomeFrameworkWave): boolean {
  return WAVES[wave];
}

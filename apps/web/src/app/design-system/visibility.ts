/**
 * /design-system production gate (G-094): the internal component gallery is
 * hidden in production unless explicitly enabled. Lives OUTSIDE page.tsx
 * because the App Router's generated type guard rejects non-whitelisted
 * exports from a page file (`next build` fails with TS2344).
 */
export function designSystemVisible(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" || env.AIVO_SHOW_DESIGN_SYSTEM === "1";
}

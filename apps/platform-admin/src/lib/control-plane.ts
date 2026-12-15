import "server-only";

/** Runtime-only rollout gate. Never accept a query parameter, local preference or a public build flag. */
export function controlPlaneEnabled(): boolean {
  return process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true";
}

/**
 * D14: the rebuilt platform home, switched on by itself. It is separate from
 * AIVO_PLATFORM_CONTROL_PLANE_V2 on purpose: that variable also changes
 * sign-in, the console shell and more than twenty other pages, and the owner
 * chose to roll the home out on its own. Neither switch turns the other on.
 * Runtime-only, like the gate above: only the literal "true" enables it, and
 * no query parameter, local preference or public build flag is read. Off, the
 * home that renders today renders unchanged.
 *
 * Read it in one place: the page that chooses the home (app/platform/page.tsx).
 */
export function platformHomeV3Enabled(): boolean {
  return process.env.AIVO_PLATFORM_HOME_V3 === "true";
}

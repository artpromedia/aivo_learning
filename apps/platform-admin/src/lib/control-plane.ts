import "server-only";

/** Runtime-only rollout gate. Never accept a query parameter, local preference or a public build flag. */
export function controlPlaneEnabled(): boolean {
  return process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true";
}

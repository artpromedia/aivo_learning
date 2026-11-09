// The imported platform defaults to legacy auth. Never pretend to authenticate
// when the separate Clerk rollout has not been configured.
export function auth(): never { throw new Error("Clerk is not configured for this deployment."); }
export const clerkClient = auth;
export const currentUser = auth;

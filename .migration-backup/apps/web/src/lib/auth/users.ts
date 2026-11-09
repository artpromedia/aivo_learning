/**
 * Identity directory has been removed (M4). All adult/admin identity now comes from identity-svc
 * via the real login flow (lib/auth/identity.ts) — the session cookie carries the real userId, role,
 * tenantId, and accessToken. Learner identity comes from the per-learner record in the web BFF DB.
 * Components and helpers that need a display name read it from the User returned by getCurrentUser
 * (synthesized from the session for ad-hoc ids).
 */
export {};

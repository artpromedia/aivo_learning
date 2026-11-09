# Lead fix: cross-tenant LTI platform takeover

Found by B13. `registerPlatform` upserted on the natural (issuer, client_id) key and SET `tenant_id` and the jwks/token/login URLs from the caller, so any tenant admin could re-register another tenant's platform, repoint its JWKS, and own its launches and AGS token minting.

Changed (`services/integration-svc/src/lti/persistence.ts`): insert with `onConflictDoNothing`; on conflict, update only WHERE the row belongs to the caller's tenant; a cross-tenant attempt throws `PlatformOwnedByAnotherTenantError`, mapped by the route to `409 { error: "platform_already_registered", code: "lti.platform_tenant_conflict" }`. `tenant_id` is never updated.

Test: `src/__tests__/lti-platform-tenant-takeover.test.ts` (live Postgres): same-tenant re-register stays idempotent and updates URLs; another tenant's attempt is refused and the row (owner + rotated jwks) is unchanged. integration-svc suite 545 passed / 10 skipped; tsc clean.

/**
 * Cross-tenant LTI platform takeover (found during B13): registerPlatform
 * upserted on the natural (issuer, client_id) key and SET tenant_id and the
 * jwks/token URLs from the caller, so any tenant admin could re-register
 * another tenant's platform and own its launches and AGS token minting.
 *
 * Pinned here against real Postgres: re-registration stays idempotent inside
 * one tenant, and a second tenant's attempt on the same (issuer, client_id)
 * throws PlatformOwnedByAnotherTenantError and changes nothing.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { createDb, ltiPlatforms, tenants } from "@aivo/db";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  PlatformOwnedByAnotherTenantError,
  registerPlatform,
} from "../lti/persistence.js";

const url = dbSuiteDatabaseUrl() ?? "";

describe.skipIf(!url)("registerPlatform tenant ownership (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  const tenantIds: string[] = [];
  const issuer = `https://lms-${randomUUID()}.example.test`;
  const clientId = "aivo-client-1";

  function input(tenantId: string, over: Record<string, unknown> = {}) {
    return {
      tenantId,
      issuer,
      clientId,
      jwksUrl: `${issuer}/jwks`,
      authTokenUrl: `${issuer}/oauth/token`,
      authLoginUrl: `${issuer}/authorize`,
      ...over,
    };
  }

  beforeAll(async () => {
    db = createDb(url);
    for (const name of ["lti-owner", "lti-attacker"]) {
      const [t] = await db
        .insert(tenants)
        .values({ name: `${name}-${randomUUID()}`, type: "B2B_DISTRICT" })
        .returning();
      tenantIds.push(t.id);
    }
  });

  afterAll(async () => {
    if (!db) return;
    await db
      .delete(ltiPlatforms)
      .where(and(eq(ltiPlatforms.issuer, issuer), eq(ltiPlatforms.clientId, clientId)));
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  });

  it("stays idempotent inside the owning tenant and refuses a second tenant", async () => {
    const [owner, attacker] = tenantIds;

    const first = await registerPlatform(db, input(owner));
    expect(first.platformId).toBeTruthy();

    // Same tenant re-registers: same row, URLs updated.
    const again = await registerPlatform(
      db,
      input(owner, { jwksUrl: `${issuer}/jwks-rotated` }),
    );
    expect(again.platformId).toBe(first.platformId);

    // Another tenant tries the same (issuer, client_id): refused, row intact.
    await expect(
      registerPlatform(db, input(attacker, { jwksUrl: "https://evil.example.net/jwks" })),
    ).rejects.toBeInstanceOf(PlatformOwnedByAnotherTenantError);

    const [row] = await db
      .select({
        tenantId: ltiPlatforms.tenantId,
        jwksUrl: ltiPlatforms.jwksUrl,
      })
      .from(ltiPlatforms)
      .where(and(eq(ltiPlatforms.issuer, issuer), eq(ltiPlatforms.clientId, clientId)));
    expect(row.tenantId).toBe(owner);
    expect(row.jwksUrl).toBe(`${issuer}/jwks-rotated`);
  });
});

/**
 * Namespace role-family guards (admin separation §13). DB-free: mints JWTs with
 * @aivo/security and drives the guards with a fake request/reply, asserting that
 * platform-global endpoints reject customer roles and enterprise endpoints
 * reject pure platform-internal roles — the non-ambiguous middleware boundary.
 */
import { test } from "node:test";
import assert from "node:assert";

async function load() {
  const { signJWT } = await import("@aivo/security");
  const { requirePlatformActor, requireEnterpriseActor } = await import(
    "../src/lib/namespace-guards"
  );
  return { signJWT, requirePlatformActor, requireEnterpriseActor };
}

function fakeReply() {
  const state: { statusCode: number | null; body: unknown } = { statusCode: null, body: null };
  const reply = {
    code(c: number) {
      state.statusCode = c;
      return reply;
    },
    send(b: unknown) {
      state.body = b;
      return reply;
    },
  };
  return { reply, state };
}

async function run(
  guard: (req: any, reply: any) => Promise<void>,
  token: string | null,
) {
  const { reply, state } = fakeReply();
  const req: any = { headers: token ? { authorization: `Bearer ${token}` } : {} };
  await guard(req, reply);
  // The guards only call reply.code()/send() on rejection; success leaves it null.
  return state.statusCode;
}

test("requirePlatformActor admits platform roles, rejects customer roles", async () => {
  const { signJWT, requirePlatformActor } = await load();
  const mk = (role: string) => signJWT({ sub: "u1", role, tenantId: "t1" } as any);

  assert.equal(await run(requirePlatformActor, await mk("PLATFORM_ADMIN")), null, "PLATFORM_ADMIN allowed");
  assert.equal(await run(requirePlatformActor, await mk("FINANCE")), null, "FINANCE (platform) allowed");
  assert.equal(await run(requirePlatformActor, await mk("DISTRICT_ADMIN")), 403, "DISTRICT_ADMIN blocked");
  assert.equal(await run(requirePlatformActor, await mk("SCHOOL_ADMIN")), 403, "SCHOOL_ADMIN blocked");
  assert.equal(await run(requirePlatformActor, await mk("SPED_LEAD")), 403, "SPED_LEAD blocked");
  assert.equal(await run(requirePlatformActor, await mk("PARENT")), 403, "PARENT blocked");
  assert.equal(await run(requirePlatformActor, null), 401, "missing token → 401");
});

test("requireEnterpriseActor admits org admins ONLY — every platform role is refused (P0-4)", async () => {
  const { signJWT, requireEnterpriseActor } = await load();
  const mk = (role: string) => signJWT({ sub: "u1", role, tenantId: "t1" } as any);

  assert.equal(await run(requireEnterpriseActor, await mk("DISTRICT_ADMIN")), null, "DISTRICT_ADMIN allowed");
  assert.equal(await run(requireEnterpriseActor, await mk("SCHOOL_ADMIN")), null, "SCHOOL_ADMIN allowed");
  assert.equal(await run(requireEnterpriseActor, await mk("SPED_LEAD")), null, "SPED_LEAD allowed");
  assert.equal(await run(requireEnterpriseActor, await mk("NONPROFIT_ADMIN")), null, "NONPROFIT_ADMIN allowed");
  assert.equal(await run(requireEnterpriseActor, await mk("FOUNDATION_ADMIN")), null, "FOUNDATION_ADMIN allowed");
  // Redesign P0-4: the enterprise namespace is customer-only. A platform
  // operator reaches it exclusively through audited impersonation, which
  // arrives holding one of the customer roles above — a raw PLATFORM_ADMIN
  // token is refused like any other non-customer role.
  assert.equal(await run(requireEnterpriseActor, await mk("PLATFORM_ADMIN")), 403, "PLATFORM_ADMIN blocked (impersonation-only)");
  assert.equal(await run(requireEnterpriseActor, await mk("FINANCE")), 403, "FINANCE (platform-only) blocked");
  assert.equal(await run(requireEnterpriseActor, await mk("PARENT")), 403, "PARENT blocked");
});

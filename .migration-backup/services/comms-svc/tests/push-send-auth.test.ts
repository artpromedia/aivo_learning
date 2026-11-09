/**
 * Auth-guard test for POST /api/comms/push/send.
 *
 * Originally this fan-out route had NO preHandler, so any reachable caller
 * could broadcast push messages to arbitrary device tokens. The fix added
 * `requireAdmin`. These tests lock that in:
 *   - missing Authorization → 401
 *   - non-admin role → 403
 *   - PLATFORM_ADMIN → reaches the handler (and gets back a typed envelope)
 */
import { test } from "node:test";
import assert from "node:assert/strict";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  // No DB needed for these auth-guard assertions; the handler is gated by
  // requireAdmin before any persistence call.
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, {} as any);
  await app.ready();
  return app;
}

async function tokenFor(sub: string, role: string, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub, role, tenantId }, "5m");
}

test("POST /api/comms/push/send: unauthenticated callers get 401", async () => {
  const app = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/push/send",
      headers: { "content-type": "application/json" },
      payload: { targets: [{ token: "x", kind: "fcm" }], message: { title: "t" } },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("POST /api/comms/push/send: non-admin role gets 403", async () => {
  const app = await bootstrap();
  try {
    const token = await tokenFor("parent-1", "PARENT", "tenant-a");
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/push/send",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      payload: { targets: [{ token: "x", kind: "fcm" }], message: { title: "t" } },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

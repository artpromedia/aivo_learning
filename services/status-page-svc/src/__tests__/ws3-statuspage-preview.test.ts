/**
 * C6 (WS3) — GET /api/statuspage/preview: what the public status page
 * would show right now, for platform staff.
 *
 *   - `page` equals the public summary body (same builder), for the global
 *     page and for a tenant-scoped page;
 *   - readAt / sourceAsOf / publicCache are present; sourceAsOf is null only
 *     when no row fed the page; responses are no-store;
 *   - verified bearer only: the x-actor-role dev header is NOT accepted;
 *     customer roles get a typed 403; malformed tenantId a typed 422;
 *   - a repository failure is 503 temporarily_unavailable;
 *   - nothing is written (the route has no write path).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import {
  InMemoryStatusPageRepository,
  setStatusRepo,
  type StatusPageRepository,
} from "../statuspage/repository.js";
import { registerPublicSummaryRoutes } from "../routes/public-summary.js";

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

async function appWith(repo: StatusPageRepository) {
  setStatusRepo(repo);
  const app = Fastify({ logger: false });
  registerPublicSummaryRoutes(app);
  await app.ready();
  return app;
}

const bearer = async (role: string) => ({
  authorization: `Bearer ${await signJWT({ sub: "11111111-1111-4111-8111-111111111111", role } as never)}`,
});
const strip = (b: any) => {
  const { generatedAt: _g, ...rest } = b;
  return rest;
};

beforeAll(async () => {
  await initKeys();
});

describe("GET /api/statuspage/preview", () => {
  it("returns exactly the public page body, global and tenant-scoped", async () => {
    const repo = new InMemoryStatusPageRepository({ seeded: true });
    const app = await appWith(repo);
    const h = await bearer("PLATFORM_ADMIN");

    const preview = await app.inject({ url: "/api/statuspage/preview", headers: h });
    expect(preview.statusCode).toBe(200);
    expect(preview.headers["cache-control"]).toBe("no-store");
    const pb = preview.json();
    capture("statuspage-preview.200", preview.statusCode, pb);
    expect(pb.contract).toBe("statuspage-preview/v1");
    expect(pb.scope).toEqual({ tenantId: null });
    expect(pb.publicCache).toEqual({ maxAgeSeconds: 30 });
    expect(typeof pb.readAt).toBe("string");
    expect(typeof pb.sourceAsOf).toBe("string");

    const pub = await app.inject({ url: "/api/statuspage/public/summary" });
    expect(strip(pb.page)).toEqual(strip(pub.json()));

    const tenant = "tenant-preview-1";
    const scoped = await app.inject({ url: `/api/statuspage/preview?tenantId=${tenant}`, headers: h });
    const pubScoped = await app.inject({ url: `/api/statuspage/public/summary?tenantId=${tenant}` });
    expect(scoped.json().scope).toEqual({ tenantId: tenant });
    expect(strip(scoped.json().page)).toEqual(strip(pubScoped.json()));

    // Non-admin platform staff with platform.read may preview too.
    const devops = await app.inject({ url: "/api/statuspage/preview", headers: await bearer("DEVOPS") });
    expect(devops.statusCode).toBe(200);
    await app.close();
  });

  it("sourceAsOf is null only when no row fed the page", async () => {
    const app = await appWith(new InMemoryStatusPageRepository({ seeded: false }));
    const res = await app.inject({ url: "/api/statuspage/preview", headers: await bearer("PLATFORM_ADMIN") });
    expect(res.statusCode).toBe(200);
    expect(res.json().sourceAsOf).toBeNull();
    expect(res.json().page.components).toEqual([]);
    await app.close();
  });

  it("verified session only; typed 401/403/422", async () => {
    const app = await appWith(new InMemoryStatusPageRepository({ seeded: true }));
    const anon = await app.inject({ url: "/api/statuspage/preview" });
    expect(anon.statusCode).toBe(401);
    expect(anon.json().code).toBe("missing_bearer_token");
    // The dev header the management routes accept is not a session here.
    const header = await app.inject({ url: "/api/statuspage/preview", headers: { "x-actor-role": "platform_admin" } });
    expect(header.statusCode).toBe(401);
    const bad = await app.inject({ url: "/api/statuspage/preview", headers: { authorization: "Bearer nope" } });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().code).toBe("invalid_token");
    for (const role of ["DISTRICT_ADMIN", "TEACHER", "PARENT"]) {
      const r = await app.inject({ url: "/api/statuspage/preview", headers: await bearer(role) });
      expect(r.statusCode, role).toBe(403);
      expect(r.json().code).toBe("platform.forbidden");
      if (role === "DISTRICT_ADMIN") capture("statuspage-preview.403", r.statusCode, r.json());
    }
    const invalid = await app.inject({
      url: "/api/statuspage/preview?tenantId=%3Cscript%3E",
      headers: await bearer("PLATFORM_ADMIN"),
    });
    expect(invalid.statusCode).toBe(422);
    expect(invalid.json().code).toBe("invalid_tenant_id");
    await app.close();
  });

  it("a repository failure is 503, never an empty page", async () => {
    const repo = new InMemoryStatusPageRepository({ seeded: true });
    repo.listIncidents = async () => {
      throw new Error("db down");
    };
    const app = await appWith(repo);
    const res = await app.inject({ url: "/api/statuspage/preview", headers: await bearer("PLATFORM_ADMIN") });
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe("temporarily_unavailable");
    expect(res.json().page).toBeUndefined();
    capture("statuspage-preview.503", res.statusCode, res.json());
    await app.close();
  });
});

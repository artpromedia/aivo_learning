/**
 * #607 review thread 4948358611: the API actor for a legacy sponsor cookie.
 *
 * A sponsor session issued before `sponsor_admin` existed carries
 * `role: "district_admin"` with an identity token that says NONPROFIT_ADMIN or
 * FOUNDATION_ADMIN. getSession() already resolves its pages as sponsor_admin;
 * getActor() (the local API routes) must resolve it the same way, so the
 * role-default fallback never hands it district-wide IEP/progress access.
 * A real district admin keeps district_admin, and an expired "View As"
 * session still acts for nobody.
 *
 * Synthetic ids and tokens only.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => {
      jar.set(name, value);
    },
    delete: (name: string) => {
      jar.delete(name);
    },
  }),
  headers: async () => ({ get: () => null }),
}));

const TENANT = "3f8b6a1e-9d2c-4a4f-8c1b-2e7d9a5f6b21";
const USER = "d0000000-0000-4000-8000-000000000004";
const ADMIN = "a0000000-0000-4000-8000-000000000001";
const SUBJECT = "b0000000-0000-4000-8000-000000000002";

const now = () => Math.floor(Date.now() / 1000);
function token(claims: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64(claims)}.sig`;
}

async function seal(data: Record<string, unknown>): Promise<string> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  return sealSession(data);
}

async function legacyCookie(identityRole: string): Promise<string> {
  return seal({
    userId: USER,
    role: "district_admin",
    tenantId: TENANT,
    accessToken: token({ sub: USER, tenantId: TENANT, role: identityRole, exp: now() + 900 }),
  });
}

beforeEach(() => {
  jar = new Map();
});

describe("getActor normalizes legacy sponsor cookies", () => {
  for (const identityRole of ["NONPROFIT_ADMIN", "FOUNDATION_ADMIN"]) {
    it(`a legacy district_admin cookie whose token says ${identityRole} acts as sponsor_admin`, async () => {
      const { getActor } = await import("../core/http");
      const { can } = await import("../core/rbac");
      jar.set("aivo_session", await legacyCookie(identityRole));
      const actor = await getActor();
      expect(actor).toMatchObject({ id: USER, role: "sponsor_admin", tenantId: TENANT });
      // Role-default fallback: the sponsor bag only.
      expect(can(actor!, "iep:read")).toBe(false);
      expect(can(actor!, "iep:write")).toBe(false);
      expect(can(actor!, "progress:read")).toBe(false);
      expect(can(actor!, "billing:manage")).toBe(true);
      expect(can(actor!, "audit:read")).toBe(true);
    });
  }

  it("a real district admin keeps district_admin and its district access", async () => {
    const { getActor } = await import("../core/http");
    const { can } = await import("../core/rbac");
    jar.set("aivo_session", await legacyCookie("DISTRICT_ADMIN"));
    const actor = await getActor();
    expect(actor).toMatchObject({ id: USER, role: "district_admin" });
    expect(can(actor!, "iep:read")).toBe(true);
    expect(can(actor!, "progress:read")).toBe(true);
  });

  it("a district_admin cookie with no identity token is left as it is", async () => {
    const { getActor } = await import("../core/http");
    jar.set("aivo_session", await seal({ userId: USER, role: "district_admin", tenantId: TENANT }));
    expect(await getActor()).toMatchObject({ id: USER, role: "district_admin" });
  });

  it("an expired View As session still acts for nobody", async () => {
    const { getActor } = await import("../core/http");
    const imp = token({
      sub: SUBJECT,
      tenantId: TENANT,
      role: "PARENT",
      act: ADMIN,
      imp: true,
      imp_exp: now() - 1,
      imp_sid: "c0000000-0000-4000-8000-000000000003",
      imp_writes_ok: false,
      exp: now() + 600,
    });
    jar.set(
      "aivo_session",
      await seal({
        userId: SUBJECT,
        role: "parent",
        tenantId: TENANT,
        accessToken: imp,
        impersonator: {
          userId: ADMIN,
          role: "district_admin",
          tenantId: TENANT,
          accessToken: token({ sub: ADMIN, tenantId: TENANT, role: "NONPROFIT_ADMIN", exp: now() + 900 }),
        },
        impSessionId: "c0000000-0000-4000-8000-000000000003",
      }),
    );
    expect(await getActor()).toBeNull();
  });
});
